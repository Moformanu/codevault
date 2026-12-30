import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Library,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../data/db';
import { CATEGORIES, CATEGORY_MAP, type CategoryId } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty, type Question, type QuestionSource } from '../data/bank/types';
import { deleteQuestion, updateQuestion } from '../lib/notes';
import { accuracyPercent } from '../lib/scoring';
import { cn, formatNumber, formatPercent, truncate, uid } from '../lib/utils';
import { useUIStore } from '../store/uiStore';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';

const PAGE_SIZE = 12;
const SOURCE_LABEL: Record<QuestionSource, string> = { seed: 'Built-in', notes: 'From notes', manual: 'Custom' };

type SourceFilter = 'all' | QuestionSource;

interface Draft {
  prompt: string;
  options: [string, string, string, string];
  answer: number;
  explanation: string;
  difficulty: Difficulty;
  category: CategoryId;
}

function emptyDraft(): Draft {
  return {
    prompt: '',
    options: ['', '', '', ''],
    answer: 0,
    explanation: '',
    difficulty: 'intermediate',
    category: 'computer-fundamentals',
  };
}

function QuestionEditorModal({
  open,
  question,
  onClose,
}: {
  open: boolean;
  question: Question | null;
  onClose: () => void;
}) {
  const pushToast = useUIStore((state) => state.pushToast);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    if (question) {
      setDraft({
        prompt: question.prompt,
        options: [...question.options] as [string, string, string, string],
        answer: question.answer,
        explanation: question.explanation,
        difficulty: question.difficulty,
        category: question.category,
      });
    } else {
      setDraft(emptyDraft());
    }
  }, [open, question]);

  const errors: string[] = [];
  if (draft.prompt.trim().length < 12) errors.push('The question prompt needs at least 12 characters.');
  if (draft.options.some((option) => option.trim().length === 0)) errors.push('All four answer options are required.');
  if (new Set(draft.options.map((option) => option.trim().toLowerCase())).size !== 4) errors.push('Options must be distinct.');
  if (draft.explanation.trim().length < 12) errors.push('Add a short explanation (at least 12 characters).');
  const valid = errors.length === 0;

  const updateOption = (index: number, value: string) => {
    setDraft((prev) => {
      const options = [...prev.options] as [string, string, string, string];
      options[index] = value;
      return { ...prev, options };
    });
  };

  const handleSave = async () => {
    setTouched(true);
    if (!valid || saving) return;
    setSaving(true);
    try {
      const base = {
        prompt: draft.prompt.trim(),
        options: draft.options.map((option) => option.trim()) as [string, string, string, string],
        answer: draft.answer as 0 | 1 | 2 | 3,
        explanation: draft.explanation.trim(),
        difficulty: draft.difficulty,
        category: draft.category,
      };
      if (question) {
        await updateQuestion({ ...question, ...base });
        pushToast({ title: 'Question updated', message: question.source === 'seed' ? 'Your edit is saved. Restore the built-in bank in Settings to return to the authored version.' : 'Changes saved to your question bank.', variant: 'success' });
      } else {
        const newQuestion: Question = {
          ...base,
          id: uid('manual'),
          source: 'manual',
          createdAt: Date.now(),
          timesSeen: 0,
          timesCorrect: 0,
        };
        await db.questions.add(newQuestion);
        pushToast({ title: 'Question added', message: 'Your custom question is now part of the bank and eligible for quizzes.', variant: 'success' });
      }
      onClose();
    } catch (error) {
      pushToast({ title: 'Could not save question', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={question ? 'Edit question' : 'Add a question'}
      description={question ? `${SOURCE_LABEL[question.source]}${question.sourceNote ? ` · ${question.sourceNote}` : ''}` : 'Write a multiple-choice question for your own bank.'}
      size="lg"
      dismissible={!saving}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={saving}>
            <Check className="h-4 w-4" aria-hidden="true" /> {saving ? 'Saving…' : question ? 'Save changes' : 'Add question'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="label">Prompt</span>
          <textarea
            className="input min-h-[96px] resize-y leading-relaxed"
            value={draft.prompt}
            onChange={(event) => setDraft((prev) => ({ ...prev, prompt: event.target.value }))}
            placeholder="Ask a clear, self-contained question…"
          />
        </label>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="label mb-0">Answer options</span>
            <span className="text-[11px] text-slate-500">Select the radio next to the correct answer</span>
          </div>
          <div className="space-y-2">
            {draft.options.map((option, index) => {
              const selected = draft.answer === index;
              return (
                <div
                  key={index}
                  className={cn('flex items-center gap-2.5 rounded-xl border p-2 transition-colors', selected ? 'border-emerald-400/35 bg-emerald-400/[0.06]' : 'border-slate-800 bg-slate-900/30')}
                >
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, answer: index }))}
                    className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold transition-colors', selected ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-200' : 'border-slate-700 text-slate-500 hover:text-slate-300')}
                    aria-label={`Mark option ${String.fromCharCode(65 + index)} as correct`}
                    aria-pressed={selected}
                  >
                    {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : String.fromCharCode(65 + index)}
                  </button>
                  <input
                    className="w-full bg-transparent px-1 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none"
                    value={option}
                    onChange={(event) => updateOption(index, event.target.value)}
                    placeholder={`Option ${String.fromCharCode(65 + index)}`}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <label className="block">
          <span className="label">Explanation</span>
          <textarea
            className="input min-h-[84px] resize-y leading-relaxed"
            value={draft.explanation}
            onChange={(event) => setDraft((prev) => ({ ...prev, explanation: event.target.value }))}
            placeholder="Why is the selected answer correct?"
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="label">Category</span>
            <select className="input" value={draft.category} onChange={(event) => setDraft((prev) => ({ ...prev, category: event.target.value as CategoryId }))}>
              {CATEGORIES.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Difficulty</span>
            <select className="input" value={draft.difficulty} onChange={(event) => setDraft((prev) => ({ ...prev, difficulty: event.target.value as Difficulty }))}>
              {DIFFICULTIES.map((difficulty) => <option key={difficulty} value={difficulty}>{DIFFICULTY_META[difficulty].label} · {DIFFICULTY_META[difficulty].xp} XP</option>)}
            </select>
          </label>
        </div>
        {touched && !valid ? (
          <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-200" role="alert">
            <ul className="space-y-0.5">
              {errors.map((error) => <li key={error}>• {error}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function BankPage() {
  const pushToast = useUIStore((state) => state.pushToast);
  const [searchParams] = useSearchParams();
  const allQuestions = useLiveQuery(() => db.questions.toArray(), [], []);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all');
  const [source, setSource] = useState<SourceFilter>(() => {
    const raw = searchParams.get('source');
    return raw === 'seed' || raw === 'notes' || raw === 'manual' ? raw : 'all';
  });
  const [page, setPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, category, difficulty, source]);

  const counts = useMemo(() => {
    const result: Record<SourceFilter, number> = { all: allQuestions.length, seed: 0, notes: 0, manual: 0 };
    for (const question of allQuestions) result[question.source] += 1;
    return result;
  }, [allQuestions]);

  const categoryOrder = useMemo(() => new Map(CATEGORIES.map((item, index) => [item.id, index])), []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return allQuestions
      .filter((question) => (category === 'all' ? true : question.category === category))
      .filter((question) => (difficulty === 'all' ? true : question.difficulty === difficulty))
      .filter((question) => (source === 'all' ? true : question.source === source))
      .filter((question) => {
        if (!needle) return true;
        return (
          question.prompt.toLowerCase().includes(needle) ||
          question.explanation.toLowerCase().includes(needle) ||
          question.options.some((option) => option.toLowerCase().includes(needle)) ||
          (question.sourceNote ?? '').toLowerCase().includes(needle)
        );
      })
      .sort((a, b) => {
        const catDiff = (categoryOrder.get(a.category) ?? 0) - (categoryOrder.get(b.category) ?? 0);
        if (catDiff !== 0) return catDiff;
        const diffDiff = DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty);
        if (diffDiff !== 0) return diffDiff;
        return a.createdAt - b.createdAt;
      });
  }, [allQuestions, category, difficulty, source, search, categoryOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const openNew = () => {
    setEditing(null);
    setEditorOpen(true);
  };
  const openEdit = (question: Question) => {
    setEditing(question);
    setEditorOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteQuestion(deleteTarget.id);
      pushToast({ title: 'Question deleted', message: 'The question and its review card were removed.', variant: 'success' });
      setDeleteTarget(null);
    } catch (error) {
      pushToast({ title: 'Could not delete', message: error instanceof Error ? error.message : 'Unknown error', variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = search.trim() !== '' || category !== 'all' || difficulty !== 'all' || source !== 'all';

  return (
    <div>
      <PageHeader
        eyebrow="Question Bank"
        title="Every question, under your control."
        description="Browse the full bank, edit any question, add your own, or inspect what was generated from your notes. Built-in questions can be edited and restored at any time."
        actions={
          <button type="button" className="btn-primary" onClick={openNew}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add question
          </button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'All questions', value: counts.all, icon: Library, accent: '#22d3ee' },
          { label: 'Built-in', value: counts.seed, icon: BookOpen, accent: '#60a5fa' },
          { label: 'From notes', value: counts.notes, icon: Sparkles, accent: '#c084fc' },
          { label: 'Custom', value: counts.manual, icon: Pencil, accent: '#34d399' },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => setSource(item.label === 'All questions' ? 'all' : item.label === 'Built-in' ? 'seed' : item.label === 'From notes' ? 'notes' : 'manual')}
            className={cn('glass-soft rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-slate-600/60', item.label === 'All questions' && source === 'all' ? 'border-cyan-400/30' : '')}
          >
            <div className="flex items-center gap-2">
              <item.icon className="h-4 w-4" style={{ color: item.accent }} aria-hidden="true" />
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">{item.label}</span>
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-50">{formatNumber(item.value)}</p>
          </button>
        ))}
      </div>

      <section className="glass mb-5 rounded-3xl p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.6fr_1fr_1fr_1fr]">
          <label className="relative">
            <span className="sr-only">Search questions</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input
              className="input pl-10"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search prompts, options, explanations…"
            />
          </label>
          <select className="input" value={category} onChange={(event) => setCategory(event.target.value as CategoryId | 'all')} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <select className="input" value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty | 'all')} aria-label="Filter by difficulty">
            <option value="all">Any difficulty</option>
            {DIFFICULTIES.map((item) => <option key={item} value={item}>{DIFFICULTY_META[item].label}</option>)}
          </select>
          <select className="input" value={source} onChange={(event) => setSource(event.target.value as SourceFilter)} aria-label="Filter by source">
            <option value="all">Any source</option>
            <option value="seed">Built-in</option>
            <option value="notes">From notes</option>
            <option value="manual">Custom</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>Showing <span className="font-semibold text-slate-300">{filtered.length}</span> question{filtered.length === 1 ? '' : 's'}{hasFilters ? ' after filters' : ''}</span>
          {hasFilters ? (
            <button type="button" className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200" onClick={() => { setSearch(''); setCategory('all'); setDifficulty('all'); setSource('all'); }}>
              <X className="h-3 w-3" aria-hidden="true" /> Clear filters
            </button>
          ) : null}
        </div>
      </section>

      {pageItems.length === 0 ? (
        <EmptyState
          icon={CircleHelp}
          title="No questions match those filters"
          description="Try clearing a filter or searching for a different phrase. You can also add your own question to the bank."
          action={<button type="button" className="btn-primary" onClick={hasFilters ? () => { setSearch(''); setCategory('all'); setDifficulty('all'); setSource('all'); } : openNew}>{hasFilters ? 'Clear filters' : 'Add a question'}</button>}
        />
      ) : (
        <div className="space-y-2.5">
          {pageItems.map((question) => {
            const cat = CATEGORY_MAP[question.category];
            const diff = DIFFICULTY_META[question.difficulty];
            return (
              <article key={question.id} className="glass-soft rounded-2xl p-4 transition-colors hover:border-slate-700/80 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: cat.accent }}>
                        <CategoryIcon icon={cat.icon} className="h-3 w-3" /> {cat.shortName}
                      </span>
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: `${diff.color}16`, color: diff.color }}>{diff.label}</span>
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', question.source === 'notes' ? 'bg-violet-400/10 text-violet-300' : question.source === 'manual' ? 'bg-emerald-400/10 text-emerald-300' : 'bg-slate-800/80 text-slate-400')}>{SOURCE_LABEL[question.source]}</span>
                      {question.timesSeen > 0 ? <span className="text-[10px] text-slate-500">Seen {question.timesSeen}× · {formatPercent(accuracyPercent(question.timesCorrect, question.timesSeen))}</span> : null}
                    </div>
                    <h2 className="mt-2 text-sm font-semibold leading-relaxed text-slate-100">{question.prompt}</h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                      <span className="font-semibold text-emerald-400/80">Answer: {String.fromCharCode(65 + question.answer)}.</span> {truncate(question.options[question.answer], 110)}
                    </p>
                    {question.sourceNote ? <p className="mt-1 text-[11px] text-slate-600">Source: {question.sourceNote}</p> : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(question)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm text-slate-500 hover:text-rose-300"
                      onClick={() => setDeleteTarget(question)}
                      disabled={question.source === 'seed'}
                      title={question.source === 'seed' ? 'Built-in questions can be edited but not deleted. Reset the bank in Settings to restore authored versions.' : 'Delete this question'}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {filtered.length > PAGE_SIZE ? (
        <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-slate-800/70 bg-slate-900/30 px-4 py-3">
          <p className="text-xs text-slate-500">Page {safePage} of {totalPages}</p>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary btn-sm" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={safePage <= 1}>
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Previous
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={safePage >= totalPages}>
              Next <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <QuestionEditorModal open={editorOpen} question={editing} onClose={() => setEditorOpen(false)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this question?"
        message="It will be removed from the bank and from your review queue. This cannot be undone."
        confirmLabel="Delete question"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
      />
    </div>
  );
}
