import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileText,
  FolderOpen,
  FolderSearch,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { db, type NoteDoc, type NoteSource } from '../data/db';
import type { CategoryId } from '../data/categories';
import { CATEGORIES } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty } from '../data/bank/types';
import { useAppSettings } from '../hooks/useAppSettings';
import {
  accessModeLabel,
  forgetPersistedHandles,
  getAccessMode,
  rescanPersistedHandles,
  savedFolderCount,
  scanFolders,
  scanFileList,
  type ScanGroup,
  type ScanProgress,
} from '../lib/fileScanner';
import { generateQuestionsFromDoc, type GenerationEngine } from '../lib/llm';
import { addGeneratedQuestions, addScanGroups, deleteNoteSource } from '../lib/notes';
import { cn, formatNumber, relativeDate, truncate } from '../lib/utils';
import { useUIStore } from '../store/uiStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';

type EngineChoice = 'auto' | GenerationEngine;

interface RunResult {
  added: number;
  error: string | null;
  engine?: GenerationEngine;
  fallback?: boolean;
}

export function NotesPage() {
  const settings = useAppSettings();
  const pushToast = useUIStore((state) => state.pushToast);
  const llmReady = Boolean(settings.llm.baseUrl.trim() && settings.llm.model.trim());

  const sources = useLiveQuery(async () => (await db.noteSources.toArray()).sort((a, b) => b.lastScanAt - a.lastScanAt), [], []);
  const noteQuestions = useLiveQuery(() => db.questions.where('source').equals('notes').toArray(), [], []);

  const [selectedSourceId, setSelectedSourceId] = useState('');
  const docs = useLiveQuery<NoteDoc[], NoteDoc[]>(
    () => (selectedSourceId ? db.noteDocs.where('sourceId').equals(selectedSourceId).toArray() : Promise.resolve([])),
    [selectedSourceId],
    [],
  );

  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [scanErrors, setScanErrors] = useState<string[]>([]);
  const [engineChoice, setEngineChoice] = useState<EngineChoice>('auto');
  const [genCount, setGenCount] = useState(3);
  const [genDifficulty, setGenDifficulty] = useState<Difficulty | 'mixed'>('mixed');
  const [genCategory, setGenCategory] = useState<CategoryId | 'auto'>('auto');
  const [generatingDocId, setGeneratingDocId] = useState<string | null>(null);
  const [docErrors, setDocErrors] = useState<Record<string, string>>({});
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NoteSource | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const accessMode = getAccessMode();
  const savedFolders = useLiveQuery(() => savedFolderCount(), [], 0);

  useEffect(() => {
    if (sources.length === 0) {
      if (selectedSourceId) setSelectedSourceId('');
      return;
    }
    if (!selectedSourceId || !sources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId(sources[0].id);
    }
  }, [sources, selectedSourceId]);

  const activeEngine: GenerationEngine = engineChoice === 'auto' ? (llmReady ? 'llm' : 'local') : engineChoice;

  const generatedByDoc = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of noteQuestions) {
      if (!question.sourceNote) continue;
      counts.set(question.sourceNote, (counts.get(question.sourceNote) ?? 0) + 1);
    }
    return counts;
  }, [noteQuestions]);

  const totals = useMemo(
    () => ({
      docs: sources.reduce((sum, source) => sum + source.docCount, 0),
      words: sources.reduce((sum, source) => sum + source.wordCount, 0),
    }),
    [sources],
  );

  const selectedSource = sources.find((source) => source.id === selectedSourceId) ?? null;

  const applyGroups = async (groups: ScanGroup[]) => {
    const errors = groups.flatMap((group) => group.errors);
    if (groups.length === 0 || groups.every((group) => group.files.length === 0)) {
      setScanErrors(errors.length > 0 ? errors : ['No supported note files were found in that selection.']);
      pushToast(
        {
          title: 'Nothing new to index',
          message: errors[0] ?? 'No supported note files were found. Try Markdown, text, PDF, DOCX, XLSX, PPTX, SQLite or code notes.',
          variant: 'info',
        },
        5200,
      );
      return;
    }
    const result = await addScanGroups(groups);
    setScanErrors([...result.errors]);
    if (result.sources[0]) setSelectedSourceId(result.sources[0].id);
    pushToast(
      {
        title: 'Notes indexed',
        message: `${result.docsAdded} document${result.docsAdded === 1 ? '' : 's'} added from ${result.sources.length} source${result.sources.length === 1 ? '' : 's'}${result.skipped ? ` · ${result.skipped} skipped` : ''}.`,
        variant: 'success',
      },
      5200,
    );
  };

  const runScan = async (scanner: () => Promise<ScanGroup[]>) => {
    setScanning(true);
    setScanErrors([]);
    setScanProgress({ phase: 'Preparing to read your notes', current: 0, total: 0 });
    try {
      const groups = await scanner();
      if (groups.length > 0 || groups.length === 0) await applyGroups(groups);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not scan those notes.';
      setScanErrors([message]);
      pushToast({ title: 'Scan failed', message, variant: 'error' }, 5600);
    } finally {
      setScanning(false);
      setScanProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleScanFolder = () => {
    void runScan(() => scanFolders((progress) => setScanProgress(progress)));
  };

  const handleRescanSaved = () => {
    void runScan(() => rescanPersistedHandles((progress) => setScanProgress(progress)));
  };

  const handleForgetSaved = async () => {
    await forgetPersistedHandles();
    pushToast({ title: 'Saved folders forgotten', message: 'You can re-grant folder access by scanning a folder again.', variant: 'success' });
  };

  const handleFilesPicked = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    void runScan(() => scanFileList(fileList, (progress) => setScanProgress(progress)));
  };

  const runGeneration = async (doc: NoteDoc, signal?: AbortSignal): Promise<RunResult> => {
    const engine = activeEngine;
    const request = {
      text: doc.text,
      fileName: doc.name,
      count: genCount,
      difficulty: genDifficulty,
      category: genCategory,
      config: settings.llm,
      signal,
    };
    if (engine === 'llm' && !llmReady) {
      return { added: 0, error: 'No LLM endpoint is configured. Add one in Settings or switch to the Offline extractor.' };
    }

    let usedEngine = engine;
    let generated: Awaited<ReturnType<typeof generateQuestionsFromDoc>> = [];
    try {
      generated = await generateQuestionsFromDoc({ ...request, engine });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Generation failed.';
      if (engine === 'llm' && engineChoice === 'auto' && !signal?.aborted) {
        try {
          generated = await generateQuestionsFromDoc({ ...request, engine: 'local' });
          usedEngine = 'local';
        } catch {
          return { added: 0, error: message };
        }
        if (generated.length === 0) {
          return {
            added: 0,
            error: `${message} The offline fallback found no usable questions in this document either.`,
          };
        }
      } else {
        return { added: 0, error: message };
      }
    }

    if (generated.length === 0) {
      return {
        added: 0,
        error:
          usedEngine === 'local'
            ? 'The offline extractor could not find enough definition-like sentences in this document. Try a configured LLM for deeper notes.'
            : 'No usable questions were produced for this document.',
      };
    }
    try {
      const rows = await addGeneratedQuestions(doc, generated, usedEngine);
      if (rows.length === 0) return { added: 0, error: null, engine: usedEngine, fallback: usedEngine !== engine };
      return { added: rows.length, error: null, engine: usedEngine, fallback: usedEngine !== engine };
    } catch (error) {
      return { added: 0, error: error instanceof Error ? error.message : 'Could not save generated questions.' };
    }
  };

  const generateOne = async (doc: NoteDoc) => {
    if (generatingDocId || batchRunning) return;
    setGeneratingDocId(doc.id);
    setDocErrors((prev) => {
      const next = { ...prev };
      delete next[doc.id];
      return next;
    });
    const result = await runGeneration(doc);
    if (result.error) {
      setDocErrors((prev) => ({ ...prev, [doc.id]: result.error! }));
      pushToast({ title: 'Could not generate from this note', message: result.error, variant: 'error' }, 6200);
    } else if (result.added === 0) {
      pushToast({ title: 'Already in your bank', message: 'Every generated question from this note already exists. Try another note or raise the count.', variant: 'info' }, 5200);
    } else {
      const engineLabel = result.engine === 'llm' ? 'LLM' : 'offline extractor';
      pushToast(
        {
          title: `${result.added} question${result.added === 1 ? '' : 's'} added`,
          message: result.fallback
            ? `The LLM endpoint was unreachable, so ${doc.name} was distilled with the offline extractor instead.`
            : `Distilled from ${doc.name} using the ${engineLabel}.`,
          variant: 'success',
        },
        5200,
      );
    }
    setGeneratingDocId(null);
  };

  const generateAll = async () => {
    if (batchRunning || generatingDocId || docs.length === 0) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBatchRunning(true);
    setBatchProgress({ current: 0, total: docs.length });
    setDocErrors({});
    let added = 0;
    let failed = 0;
    let processed = 0;
    const errors: Record<string, string> = {};
    try {
      for (let i = 0; i < docs.length; i += 1) {
        if (controller.signal.aborted) break;
        const doc = docs[i];
        setBatchProgress({ current: i + 1, total: docs.length });
        const result = await runGeneration(doc, controller.signal);
        if (result.error) {
          failed += 1;
          errors[doc.id] = result.error;
        } else {
          added += result.added;
        }
        processed += 1;
      }
    } finally {
      setDocErrors(errors);
      setBatchRunning(false);
      setBatchProgress(null);
      abortRef.current = null;
    }
    if (controller.signal.aborted) {
      pushToast({ title: 'Batch stopped', message: `${added} question${added === 1 ? '' : 's'} added before stopping.`, variant: 'info' }, 4600);
    } else {
      pushToast(
        {
          title: `${added} question${added === 1 ? '' : 's'} added`,
          message: `Processed ${processed} document${processed === 1 ? '' : 's'}${failed ? ` · ${failed} needed attention` : ''}.`,
          variant: failed && added === 0 ? 'error' : 'success',
        },
        5600,
      );
    }
  };

  const stopBatch = () => abortRef.current?.abort();

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteNoteSource(deleteTarget.id);
      pushToast({ title: 'Source removed', message: `${deleteTarget.name} and its generated questions were deleted.`, variant: 'success' });
      setDeleteTarget(null);
    } catch (error) {
      pushToast({ title: 'Could not remove source', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const busy = scanning || batchRunning || Boolean(generatingDocId);

  return (
    <div>
      <PageHeader
        eyebrow="Notes Studio"
        title="Turn your notes into questions."
        description="Scan notes, PDFs, Office files, SQLite databases or code locally. Then distill multiple-choice questions with an LLM or a fully offline extractor."
        actions={
          <>
            <button type="button" className="btn-primary" onClick={handleScanFolder} disabled={busy}>
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FolderSearch className="h-4 w-4" aria-hidden="true" />}
              {scanning ? 'Scanning…' : 'Scan folder'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" aria-hidden="true" /> Pick files
            </button>
          </>
        }
      />

      <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => handleFilesPicked(event.target.files)} />

      {/* Access mode & saved folder handles */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/70 bg-slate-900/30 px-4 py-3">
        <p className="flex items-center gap-2 text-xs text-slate-400">
          <Lock className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
          <span className="font-semibold text-slate-200">{accessModeLabel(accessMode)}</span>
          <span className="text-slate-600">·</span>
          <span>Files are read locally on your device</span>
        </p>
        {accessMode === 'fsapi' && savedFolders > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={handleRescanSaved} disabled={busy}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Rescan saved folders ({savedFolders})
            </button>
            <button type="button" className="btn-secondary btn-sm border-rose-400/20 text-rose-200 hover:bg-rose-500/10" onClick={() => void handleForgetSaved()} disabled={busy}>
              Forget saved
            </button>
          </div>
        ) : null}
      </div>

      {/* Scan status */}
      {(scanning || scanErrors.length > 0) ? (
        <div className="mb-5 rounded-2xl border border-slate-800/70 bg-slate-900/40 p-4">
          {scanning ? (
            <>
              <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" aria-hidden="true" /> {scanProgress?.phase ?? 'Reading your notes'}…</span>
                {scanProgress && scanProgress.total > 0 ? <span>{scanProgress.current} / {scanProgress.total}</span> : null}
              </div>
              <ProgressBar value={scanProgress && scanProgress.total > 0 ? (scanProgress.current / scanProgress.total) * 100 : 18} color="#22d3ee" />
            </>
          ) : null}
          {!scanning && scanErrors.length > 0 ? (
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-amber-200/90">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <p className="font-semibold text-amber-200">Scan notes</p>
                <ul className="mt-1 space-y-1 text-slate-400">
                  {scanErrors.slice(0, 5).map((error, index) => <li key={index}>• {error}</li>)}
                  {scanErrors.length > 5 ? <li>• …and {scanErrors.length - 5} more</li> : null}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Stats strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Sources', value: formatNumber(sources.length), icon: FolderOpen, accent: '#22d3ee' },
          { label: 'Documents', value: formatNumber(totals.docs), icon: FileText, accent: '#60a5fa' },
          { label: 'Words indexed', value: formatNumber(totals.words), icon: BookOpen, accent: '#a78bfa' },
          { label: 'Questions generated', value: formatNumber(noteQuestions.length), icon: Sparkles, accent: '#f472b6' },
        ].map((item) => (
          <div key={item.label} className="glass-soft rounded-2xl p-4">
            <div className="flex items-center gap-2">
              <item.icon className="h-4 w-4" style={{ color: item.accent }} aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{item.label}</span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-50">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Engine controls */}
      <section className="glass mb-5 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-xl">
            <p className="section-label flex items-center gap-1.5"><Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> Question engine</p>
            <h2 className="mt-1 text-lg font-bold text-slate-50">Choose how notes become questions</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              {llmReady
                ? `LLM ready: ${settings.llm.model} at ${settings.llm.baseUrl}`
                : 'No LLM configured yet — the offline extractor works immediately. Add an endpoint in Settings for deeper, higher-quality questions.'}
              {' '}
              <Link to="/settings" className="font-semibold text-cyan-300 hover:text-cyan-200">Open Settings</Link>
            </p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-2 xl:grid-cols-5 xl:w-auto">
            <label>
              <span className="label">Engine</span>
              <select className="input" value={engineChoice} onChange={(event) => setEngineChoice(event.target.value as EngineChoice)} disabled={busy}>
                <option value="auto">Auto ({llmReady ? 'LLM' : 'Offline'})</option>
                <option value="llm">LLM (OpenAI-compatible)</option>
                <option value="local">Offline extractor</option>
              </select>
            </label>
            <label>
              <span className="label">Questions / doc</span>
              <select className="input" value={genCount} onChange={(event) => setGenCount(Number(event.target.value))} disabled={busy}>
                {[2, 3, 5, 8, 10].map((count) => <option key={count} value={count}>{count}</option>)}
              </select>
            </label>
            <label>
              <span className="label">Difficulty</span>
              <select className="input" value={genDifficulty} onChange={(event) => setGenDifficulty(event.target.value as Difficulty | 'mixed')} disabled={busy}>
                <option value="mixed">Mixed</option>
                {DIFFICULTIES.map((difficulty) => <option key={difficulty} value={difficulty}>{DIFFICULTY_META[difficulty].label}</option>)}
              </select>
            </label>
            <label>
              <span className="label">Category</span>
              <select className="input" value={genCategory} onChange={(event) => setGenCategory(event.target.value as CategoryId | 'auto')} disabled={busy}>
                <option value="auto">Auto-detect</option>
                {CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            <div className="flex items-end">
              <div className={cn('flex w-full items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold', activeEngine === 'llm' && !llmReady ? 'border-rose-400/30 bg-rose-500/10 text-rose-200' : 'border-slate-700/60 bg-slate-950/50 text-slate-300')}>
                {activeEngine === 'llm' ? <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="truncate">{activeEngine === 'llm' ? (llmReady ? 'LLM' : 'LLM not configured') : 'Offline extractor'}</span>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-400/15 bg-emerald-400/[0.045] px-3.5 py-3 text-[11px] leading-relaxed text-slate-400">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span><span className="font-semibold text-emerald-200/90">Private by design.</span> Files are read and parsed on this device. Nothing leaves your machine unless you choose an LLM engine — then only a trimmed excerpt of the selected document is sent to the endpoint you configured.</span>
        </div>
      </section>

      {/* Library */}
      <div className="grid gap-5 xl:grid-cols-[0.42fr_0.58fr]">
        <section className="glass rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <p className="section-label">Your library</p>
              <h2 className="mt-1 text-lg font-bold text-slate-50">Sources</h2>
            </div>
            <span className="chip">{sources.length}</span>
          </div>
          {sources.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-700/70 bg-slate-900/25 px-4 py-8 text-center">
              <FolderOpen className="mx-auto h-7 w-7 text-slate-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-slate-300">No sources yet</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Scan a folder or pick a few files to build your note library.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sources.map((source) => {
                const active = source.id === selectedSourceId;
                return (
                  <div
                    key={source.id}
                    className={cn('rounded-2xl border p-3.5 transition-colors', active ? 'border-cyan-400/30 bg-cyan-400/[0.06]' : 'border-slate-800/70 bg-slate-900/30 hover:border-slate-700')}
                  >
                    <button type="button" className="flex w-full items-start gap-3 text-left" onClick={() => setSelectedSourceId(source.id)}>
                      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border', active ? 'border-cyan-400/30 bg-cyan-400/15 text-cyan-300' : 'border-slate-700/70 bg-slate-800/60 text-slate-400')}>
                        <FolderOpen className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-100">{source.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500" title={source.path}>{source.path}</p>
                        <p className="mt-1.5 text-[11px] text-slate-500">{source.docCount} doc{source.docCount === 1 ? '' : 's'} · {formatNumber(source.wordCount)} words · {relativeDate(source.lastScanAt)}</p>
                      </div>
                    </button>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/60 pt-2.5">
                      <button type="button" className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200" onClick={() => setSelectedSourceId(source.id)}>
                        {active ? 'Viewing documents' : 'View documents'}
                      </button>
                      <button type="button" className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 transition-colors hover:text-rose-300" onClick={() => setDeleteTarget(source)}>
                        <Trash2 className="h-3 w-3" aria-hidden="true" /> Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="glass rounded-3xl p-5 sm:p-6">
          {sources.length === 0 ? (
            <div>
              <p className="section-label">Getting started</p>
              <h2 className="mt-1 text-lg font-bold text-slate-50">Three steps to a personal question bank</h2>
              <div className="mt-5 space-y-3">
                {[
                  { step: '01', title: 'Scan your notes', body: 'Choose a folder or files: Markdown, text, code notes, PDF, DOCX, Excel, PowerPoint or SQLite databases. Up to 300 files, 5 MB each. Dependency folders and hidden files are skipped.' },
                  { step: '02', title: 'Generate questions', body: 'Pick a document and press Generate. Use an OpenAI-compatible LLM for nuanced questions, or the offline extractor with no setup at all.' },
                  { step: '03', title: 'Quiz yourself', body: 'Every generated question joins your bank under “From My Notes”, with source attribution and editable answers.' },
                ].map((item) => (
                  <div key={item.step} className="flex gap-4 rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4">
                    <span className="font-mono text-sm font-bold text-cyan-300">{item.step}</span>
                    <div>
                      <p className="text-sm font-bold text-slate-100">{item.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" className="btn-primary" onClick={handleScanFolder} disabled={busy}>
                  <FolderSearch className="h-4 w-4" aria-hidden="true" /> Scan a folder
                </button>
                <button type="button" className="btn-secondary" onClick={() => fileInputRef.current?.click()} disabled={busy}>
                  <Upload className="h-4 w-4" aria-hidden="true" /> Pick files instead
                </button>
              </div>
              <p className="mt-4 text-[11px] leading-relaxed text-slate-500">
                In the desktop app, folders are opened with a native dialog. In Chromium browsers, granted folder handles are remembered for one-click rescans; in other browsers, use “Pick files” — it reads only the files you select.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="section-label">Documents</p>
                  <h2 className="mt-1 truncate text-lg font-bold text-slate-50">{selectedSource?.name ?? 'Select a source'}</h2>
                  <p className="mt-0.5 text-[11px] text-slate-500">{docs.length} document{docs.length === 1 ? '' : 's'} ready to mine</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {batchRunning ? (
                    <button type="button" className="btn-danger btn-sm" onClick={stopBatch}>
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" /> Stop
                    </button>
                  ) : (
                    <button type="button" className="btn-primary btn-sm" onClick={() => void generateAll()} disabled={busy || docs.length === 0}>
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> Generate from all
                    </button>
                  )}
                  <button type="button" className="btn-secondary btn-sm" onClick={handleScanFolder} disabled={busy}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Rescan
                  </button>
                </div>
              </div>
              {batchRunning && batchProgress ? (
                <div className="mt-4 rounded-2xl border border-violet-400/20 bg-violet-400/[0.06] p-3">
                  <div className="mb-2 flex items-center justify-between text-xs text-violet-200">
                    <span className="inline-flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Generating from document {batchProgress.current} of {batchProgress.total}…</span>
                    <span>{Math.round((batchProgress.current / Math.max(1, batchProgress.total)) * 100)}%</span>
                  </div>
                  <ProgressBar value={(batchProgress.current / Math.max(1, batchProgress.total)) * 100} color="#a78bfa" />
                </div>
              ) : null}
              <div className="mt-4 space-y-2.5">
                {docs.map((doc) => {
                  const isGenerating = generatingDocId === doc.id;
                  const error = docErrors[doc.id];
                  const generatedCount = generatedByDoc.get(doc.path) ?? 0;
                  return (
                    <div key={doc.id} className="rounded-2xl border border-slate-800/70 bg-slate-900/30 p-3.5">
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/60 text-slate-400">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-bold text-slate-100">{doc.name}</p>
                            <span className="rounded-md bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-400">{doc.ext || doc.kind}</span>
                            {generatedCount > 0 ? (
                              <span className="rounded-full bg-violet-400/10 px-2 py-0.5 text-[10px] font-semibold text-violet-300">{generatedCount} question{generatedCount === 1 ? '' : 's'}</span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500" title={doc.path}>{doc.path} · {formatNumber(doc.words)} words</p>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary btn-sm shrink-0"
                          onClick={() => void generateOne(doc)}
                          disabled={busy}
                        >
                          {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />}
                          {isGenerating ? 'Generating…' : `Generate ${genCount}`}
                        </button>
                      </div>
                      {error ? (
                        <p className="mt-2.5 flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-500/[0.07] px-3 py-2 text-[11px] leading-relaxed text-rose-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
                        </p>
                      ) : null}
                      <details className="group mt-2.5">
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11px] font-semibold text-slate-500 transition-colors hover:text-slate-300 [&::-webkit-details-marker]:hidden">
                          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" /> Preview extracted text
                        </summary>
                        <p className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-800/60 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
                          {truncate(doc.text, 900)}
                        </p>
                      </details>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 pt-4">
                <p className="text-[11px] text-slate-500">Generated questions appear in Question Bank under “From notes”.</p>
                <div className="flex gap-2">
                  <Link to="/bank?source=notes" className="btn-ghost btn-sm">Open bank <ArrowRight className="h-3 w-3" aria-hidden="true" /></Link>
                  <Link to="/play" className="btn-ghost btn-sm">Play notes quiz <ArrowRight className="h-3 w-3" aria-hidden="true" /></Link>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove “${deleteTarget?.name ?? ''}”?`}
        message="This deletes the scanned source, its stored document text and every question generated from it. Built-in questions and your stats stay intact."
        confirmLabel="Remove source"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
      />
    </div>
  );
}
