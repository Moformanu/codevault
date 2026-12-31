import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Info,
  Loader2,
  RefreshCw,
  Save,
  Server,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { SEED_QUESTIONS } from '../data/bank';
import { clearGeneratedData, db, restoreSeedBank } from '../data/db';
import { useAppSettings } from '../hooks/useAppSettings';
import { exportBackup, importBackup, resetProgress } from '../lib/progress';
import { saveSettings, type AppSettings } from '../lib/settings';
import { testLLMConnection, type ConnectionTestResult } from '../lib/llm';
import { cn, dateKey, formatNumber } from '../lib/utils';
import { useUIStore } from '../store/uiStore';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PageHeader } from '../components/PageHeader';

type ConfirmKind = 'reset' | 'restore' | 'clear' | null;

const PRESETS = [
  { name: 'Ollama', baseUrl: 'http://localhost:11434/v1', model: 'llama3.1:8b', hint: 'Local · free' },
  { name: 'LM Studio', baseUrl: 'http://localhost:1234/v1', model: 'local-model', hint: 'Local · free' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', hint: 'Cloud · API key' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', hint: 'Cloud · API key' },
];

function Toggle({ checked, onChange, label, description, icon: Icon }: { checked: boolean; onChange: (value: boolean) => void; label: string; description: string; icon: typeof Volume2 }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4">
      <div className="flex gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-slate-800/60 text-slate-300">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-100">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{description}</p>
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors', checked ? 'border-cyan-400/40 bg-cyan-400/30' : 'border-slate-700 bg-slate-800')}
      >
        <span className={cn('absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </div>
  );
}

export function SettingsPage() {
  const settings = useAppSettings();
  const pushToast = useUIStore((state) => state.pushToast);
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [confirmKind, setConfirmKind] = useState<ConfirmKind>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const questionCount = useLiveQuery(() => db.questions.count(), [], 0);
  const noteSourceCount = useLiveQuery(() => db.noteSources.count(), [], 0);
  const noteDocCount = useLiveQuery(() => db.noteDocs.count(), [], 0);
  const attemptCount = useLiveQuery(() => db.attempts.count(), [], 0);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const llmReady = Boolean(form.llm.baseUrl.trim() && form.llm.model.trim());

  const updateLLM = (patch: Partial<AppSettings['llm']>) => {
    setForm((prev) => ({ ...prev, llm: { ...prev.llm, ...patch } }));
    setTestResult(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveSettings(form);
      pushToast({ title: 'Settings saved', message: 'Your preferences are stored locally on this device.', variant: 'success' });
    } catch (error) {
      pushToast({ title: 'Could not save settings', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (testing) return;
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testLLMConnection(form.llm);
      setTestResult(result);
    } catch (error) {
      setTestResult({ ok: false, message: error instanceof Error ? error.message : 'Connection test failed.' });
    } finally {
      setTesting(false);
    }
  };

  const handleExport = async () => {
    try {
      const json = await exportBackup();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `codevault-backup-${dateKey()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      pushToast({ title: 'Backup downloaded', message: 'Progress, attempts, custom questions, note sources and documents were exported as JSON.', variant: 'success' });
    } catch (error) {
      pushToast({ title: 'Export failed', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    }
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      await importBackup(await file.text());
      pushToast({ title: 'Backup restored', message: 'Your progress, stats, custom questions and notes were imported.', variant: 'success' });
    } catch (error) {
      pushToast({ title: 'Import failed', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    }
  };

  const confirmConfig = {
    reset: {
      title: 'Reset all progress?',
      message: 'This clears XP, levels, streaks, attempts, category stats, achievements and the review queue. Your question bank, custom questions and note library are kept.',
      label: 'Reset progress',
    },
    restore: {
      title: 'Restore the built-in bank?',
      message: `All ${formatNumber(SEED_QUESTIONS.length)} built-in questions return to their authored wording and answers. Your edits to built-in questions are overwritten; custom and note-generated questions are untouched.`,
      label: 'Restore built-in bank',
    },
    clear: {
      title: 'Clear notes and generated questions?',
      message: 'This removes every scanned source, stored document text and generated question, plus manually added questions. Built-in questions and your XP, stats and achievements stay intact.',
      label: 'Clear note data',
    },
  } as const;

  const handleConfirm = async () => {
    if (!confirmKind || confirmLoading) return;
    setConfirmLoading(true);
    try {
      if (confirmKind === 'reset') {
        await resetProgress();
        pushToast({ title: 'Progress reset', message: 'A clean slate — your bank and notes are still here.', variant: 'success' });
      } else if (confirmKind === 'restore') {
        await restoreSeedBank();
        pushToast({ title: 'Built-in bank restored', message: `All ${formatNumber(SEED_QUESTIONS.length)} authored questions are back to their original state.`, variant: 'success' });
      } else if (confirmKind === 'clear') {
        await clearGeneratedData();
        pushToast({ title: 'Note data cleared', message: 'Sources, documents, generated and manual questions were removed.', variant: 'success' });
      }
      setConfirmKind(null);
    } catch (error) {
      pushToast({ title: 'Action failed', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Settings"
        title="Tune your vault."
        description="Preferences, the LLM connection for Notes Studio, and your local data controls. Everything is stored on this device."
        actions={
          <>
            {dirty ? <span className="chip border-amber-400/25 bg-amber-400/10 text-amber-200">Unsaved changes</span> : null}
            <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={saving || !dirty}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </>
        }
      />

      <div className="space-y-5">
        {/* Experience */}
        <section className="glass rounded-3xl p-5 sm:p-6">
          <p className="section-label">Experience</p>
          <h2 className="mt-1 text-xl font-bold text-slate-50">Sound, motion & daily target</h2>
          <div className="mt-5 grid gap-3 lg:grid-cols-2">
            <Toggle
              checked={form.sound}
              onChange={(value) => setForm((prev) => ({ ...prev, sound: value }))}
              label="Sound effects"
              description="Synthesized chimes for correct answers, misses, level-ups and completion. No audio files needed."
              icon={form.sound ? Volume2 : VolumeX}
            />
            <Toggle
              checked={form.reduceMotion}
              onChange={(value) => setForm((prev) => ({ ...prev, reduceMotion: value }))}
              label="Reduce motion"
              description="Calms page transitions, animated counters and ambient effects across the whole app."
              icon={Sparkles}
            />
          </div>
          <div className="mt-4 rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-100">Daily question goal</p>
                <p className="mt-0.5 text-xs text-slate-500">How many questions count as a completed day. Between 3 and 100.</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={3}
                  max={100}
                  step={1}
                  value={form.dailyGoal}
                  onChange={(event) => setForm((prev) => ({ ...prev, dailyGoal: Number(event.target.value) }))}
                  className="w-40 accent-cyan-400"
                  aria-label="Daily question goal"
                />
                <input
                  type="number"
                  min={3}
                  max={100}
                  value={form.dailyGoal}
                  onChange={(event) => {
                    const next = Number(event.target.value);
                    setForm((prev) => ({ ...prev, dailyGoal: Number.isFinite(next) ? Math.max(3, Math.min(100, Math.round(next))) : prev.dailyGoal }));
                  }}
                  className="input w-[76px] px-2 py-1.5 text-center"
                  aria-label="Daily question goal number"
                />
              </div>
            </div>
          </div>
        </section>

        {/* LLM */}
        <section className="glass rounded-3xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="section-label flex items-center gap-1.5"><Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> Notes Studio · LLM</p>
              <h2 className="mt-1 text-xl font-bold text-slate-50">Connect an OpenAI-compatible endpoint</h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">
                Use a local model (Ollama, LM Studio) or a cloud API to generate questions from your notes. The offline extractor works without this. Your key stays in local storage and is sent only to the endpoint you enter.
              </p>
            </div>
            <span className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold', llmReady ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' : 'border-slate-700/70 bg-slate-900/60 text-slate-400')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', llmReady ? 'bg-emerald-400' : 'bg-slate-600')} /> {llmReady ? 'Configured' : 'Not configured'}
            </span>
          </div>

          <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {PRESETS.map((preset) => {
              const active = form.llm.baseUrl === preset.baseUrl && form.llm.model === preset.model;
              return (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => updateLLM({ baseUrl: preset.baseUrl, model: preset.model })}
                  className={cn('rounded-2xl border p-3 text-left transition-all', active ? 'border-cyan-400/35 bg-cyan-400/[0.07]' : 'border-slate-800/70 bg-slate-900/30 hover:border-slate-600/70')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">{preset.name}</span>
                    <span className="text-[10px] font-semibold text-slate-500">{preset.hint}</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-[10px] text-slate-500" title={preset.model}>{preset.model}</p>
                </button>
              );
            })}
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <label>
              <span className="label">API base URL</span>
              <input className="input font-mono text-xs" value={form.llm.baseUrl} onChange={(event) => updateLLM({ baseUrl: event.target.value })} placeholder="http://localhost:11434/v1" spellCheck={false} />
              <span className="mt-1 block text-[11px] text-slate-500">Include the version segment, e.g. <code>/v1</code>. A trailing <code>/chat/completions</code> is stripped automatically.</span>
            </label>
            <label>
              <span className="label">Model</span>
              <input className="input font-mono text-xs" value={form.llm.model} onChange={(event) => updateLLM({ model: event.target.value })} placeholder="llama3.1:8b" spellCheck={false} />
              <span className="mt-1 block text-[11px] text-slate-500">For Ollama, use the exact tag from <code>ollama list</code>.</span>
            </label>
            <label>
              <span className="label">API key <span className="normal-case tracking-normal text-slate-600">(optional for local models)</span></span>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  className="input pr-10 font-mono text-xs"
                  value={form.llm.apiKey}
                  onChange={(event) => updateLLM({ apiKey: event.target.value })}
                  placeholder="sk-…"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button type="button" onClick={() => setShowKey((value) => !value)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-slate-300" aria-label={showKey ? 'Hide API key' : 'Show API key'}>
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <label>
              <span className="label">Temperature <span className="normal-case tracking-normal text-slate-500">· {form.llm.temperature.toFixed(1)}</span></span>
              <div className="flex h-[42px] items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-950/55 px-3.5">
                <input type="range" min={0} max={1.5} step={0.1} value={form.llm.temperature} onChange={(event) => updateLLM({ temperature: Number(event.target.value) })} className="flex-1 accent-cyan-400" aria-label="LLM temperature" />
                <span className="w-8 text-right font-mono text-xs text-slate-400">{form.llm.temperature.toFixed(1)}</span>
              </div>
              <span className="mt-1 block text-[11px] text-slate-500">Lower is more consistent; 0.1–0.3 is ideal for quiz writing.</span>
            </label>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-secondary" onClick={() => void handleTest()} disabled={testing}>
              {testing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Server className="h-4 w-4" aria-hidden="true" />}
              {testing ? 'Testing connection…' : 'Test connection'}
            </button>
            <span className="text-[11px] text-slate-500">Checks <code>GET /models</code> on the endpoint. Save afterwards to keep these values.</span>
          </div>
          {testResult ? (
            <div className={cn('mt-4 rounded-2xl border px-4 py-3 text-xs leading-relaxed', testResult.ok ? 'border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-200' : 'border-rose-400/25 bg-rose-500/[0.08] text-rose-200')} role="status">
              <div className="flex items-start gap-2.5">
                {testResult.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
                <div>
                  <p className="font-semibold">{testResult.ok ? 'Connection successful' : 'Connection failed'}</p>
                  <p className="mt-0.5 opacity-90">{testResult.message}</p>
                  {testResult.models && testResult.models.length > 0 ? (
                    <p className="mt-1.5 font-mono text-[10px] opacity-80">Models: {testResult.models.slice(0, 8).join(', ')}{testResult.models.length > 8 ? ` +${testResult.models.length - 8} more` : ''}</p>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          <div className="mt-5 rounded-2xl border border-slate-800/70 bg-slate-950/40 p-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"><Info className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" /> CORS quick notes</p>
            <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-slate-500">
              <li>• <span className="text-slate-400">Ollama:</span> start it with <code className="rounded bg-slate-800/80 px-1 py-0.5 text-slate-300">OLLAMA_ORIGINS=*</code> (or allow your app origin) so the browser can call it.</li>
              <li>• <span className="text-slate-400">LM Studio:</span> enable “Enable CORS” in the local server settings.</li>
              <li>• <span className="text-slate-400">Cloud APIs:</span> keys are sent directly from this app to the provider; for production deployments, proxy through your own backend.</li>
            </ul>
          </div>
        </section>

        {/* Data */}
        <section className="glass rounded-3xl p-5 sm:p-6">
          <p className="section-label">Data & privacy</p>
          <h2 className="mt-1 text-xl font-bold text-slate-50">Your data, your device</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-400">CodeVault stores questions, attempts, settings and notes in IndexedDB on this device. There is no account and no sync server.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4"><p className="text-2xl font-extrabold text-slate-50">{formatNumber(questionCount)}</p><p className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-500">Questions stored</p></div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4"><p className="text-2xl font-extrabold text-slate-50">{formatNumber(noteDocCount)}</p><p className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-500">Note documents · {noteSourceCount} sources</p></div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4"><p className="text-2xl font-extrabold text-slate-50">{formatNumber(attemptCount)}</p><p className="mt-0.5 text-[11px] uppercase tracking-wider text-slate-500">Answer attempts logged</p></div>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="btn-secondary" onClick={() => void handleExport()}><Download className="h-4 w-4" aria-hidden="true" /> Export backup (JSON)</button>
            <button type="button" className="btn-secondary" onClick={() => backupInputRef.current?.click()}><Upload className="h-4 w-4" aria-hidden="true" /> Import backup (JSON)</button>
            <input ref={backupInputRef} type="file" accept="application/json,.json" className="hidden" onChange={(event) => {
              void handleImport(event.target.files?.[0]);
              event.target.value = '';
            }} />
            <button type="button" className="btn-secondary" onClick={() => setConfirmKind('restore')}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Restore built-in bank</button>
          </div>
          <div className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-500/[0.04] p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-300"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Danger zone</p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-200">Reset progress</p>
                <p className="mt-0.5 text-xs text-slate-500">Clear XP, streaks, stats, achievements and review cards. Keeps questions and notes.</p>
              </div>
              <button type="button" className="btn-secondary btn-sm shrink-0 border-rose-400/25 text-rose-200 hover:bg-rose-500/10" onClick={() => setConfirmKind('reset')}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Reset progress</button>
            </div>
            <div className="my-3 h-px bg-slate-800/70" />
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-200">Clear note data & custom questions</p>
                <p className="mt-0.5 text-xs text-slate-500">Delete scanned sources, documents, generated questions and manually added questions.</p>
              </div>
              <button type="button" className="btn-danger btn-sm shrink-0" onClick={() => setConfirmKind('clear')}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear note data</button>
            </div>
          </div>
        </section>

        <section className="glass-soft rounded-3xl p-5 text-center sm:p-6">
          <p className="text-sm font-bold text-slate-200">CodeVault <span className="text-slate-500">v1.0.0</span></p>
          <p className="mt-1 text-xs text-slate-500">Open source under the MIT License · {formatNumber(SEED_QUESTIONS.length)} seeded questions · 13 domains · local-first by default</p>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmKind)}
        title={confirmKind ? confirmConfig[confirmKind].title : ''}
        message={confirmKind ? confirmConfig[confirmKind].message : ''}
        confirmLabel={confirmKind ? confirmConfig[confirmKind].label : 'Confirm'}
        tone="danger"
        loading={confirmLoading}
        onConfirm={handleConfirm}
        onClose={() => { if (!confirmLoading) setConfirmKind(null); }}
      />
    </div>
  );
}
