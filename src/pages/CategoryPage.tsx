import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Play, Target, Zap } from 'lucide-react';
import { db, type CategoryStat } from '../data/db';
import { CATEGORY_MAP, isCategoryId } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty, type Question } from '../data/bank/types';
import { useLaunchQuiz } from '../hooks/useLaunchQuiz';
import { categoryConfig, type SessionConfig } from '../lib/quizBuilder';
import { accuracyPercent, masteryLabel, masteryPercent } from '../lib/scoring';
import { formatNumber, formatPercent } from '../lib/utils';
import { CategoryIcon } from '../components/CategoryIcon';
import { EmptyState } from '../components/EmptyState';
import { ProgressBar } from '../components/ProgressBar';
import { RingProgress } from '../components/RingProgress';

export function CategoryPage() {
  const { categoryId } = useParams();
  const category = categoryId && isCategoryId(categoryId) ? CATEGORY_MAP[categoryId] : null;
  const categoryKey = category?.id;
  const { launch, loading } = useLaunchQuiz();

  const questions = useLiveQuery<Question[], Question[]>(
    () => (categoryKey ? db.questions.where('category').equals(categoryKey).toArray() : Promise.resolve([])),
    [categoryKey],
    [],
  );
  const stat = useLiveQuery<CategoryStat | undefined, undefined>(
    () => (categoryKey ? db.categoryStats.get(categoryKey) : Promise.resolve(undefined)),
    [categoryKey],
    undefined,
  );

  const difficultyCounts = useMemo(() => {
    const counts: Record<Difficulty, number> = { beginner: 0, intermediate: 0, advanced: 0, expert: 0 };
    for (const question of questions) counts[question.difficulty] += 1;
    return counts;
  }, [questions]);

  const previews = useMemo(
    () => [...questions].sort((a, b) => DIFFICULTIES.indexOf(a.difficulty) - DIFFICULTIES.indexOf(b.difficulty)).slice(0, 5),
    [questions],
  );

  if (!category) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Domain not found"
        description="That category does not exist in the vault. Pick one of the thirteen engineering domains instead."
        action={
          <Link to="/categories" className="btn-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to categories
          </Link>
        }
      />
    );
  }

  const mastery = masteryPercent(stat);
  const accuracy = accuracyPercent(stat?.correct ?? 0, stat?.answered ?? 0);
  const startBase = () => void launch(categoryConfig(category.id, category.name));
  const startTier = (difficulty: Difficulty) => {
    const config: SessionConfig = {
      mode: 'category',
      title: `${category.name} · ${DIFFICULTY_META[difficulty].label}`,
      subtitle: `Ten ${DIFFICULTY_META[difficulty].label.toLowerCase()}-level questions in ${category.name}.`,
      category: category.id,
      difficulty,
      count: 10,
    };
    void launch(config);
  };

  return (
    <div>
      <Link to="/categories" className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition-colors hover:text-slate-200">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All categories
      </Link>

      <motion.section
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: category.accent }}
          aria-hidden="true"
        />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.5fr_auto]">
          <div>
            <div className="flex items-center gap-3">
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl border"
                style={{ background: `${category.accent}18`, borderColor: `${category.accent}38`, color: category.accent }}
              >
                <CategoryIcon icon={category.icon} className="h-7 w-7" />
              </div>
              <div>
                <p className="section-label">Domain · {formatNumber(questions.length)} questions</p>
                <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-slate-50 sm:text-4xl">{category.name}</h1>
              </div>
            </div>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">{category.description}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button type="button" className="btn-primary btn-lg" onClick={startBase} disabled={loading}>
                <Play className="h-[18px] w-[18px]" aria-hidden="true" /> Start 10 questions
              </button>
              <Link to="/play" className="btn-secondary btn-lg">
                Other modes <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5"><BookOpen className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" /> {formatNumber(stat?.answered ?? 0)} answered</span>
              <span className="inline-flex items-center gap-1.5"><Target className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> {formatPercent(accuracy)} accuracy</span>
              <span className="inline-flex items-center gap-1.5"><Zap className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" /> {masteryLabel(mastery)}</span>
            </div>
          </div>
          <div className="flex flex-col items-center gap-3 justify-self-center">
            <RingProgress value={mastery} size={154} stroke={12} color={category.accent} ariaLabel={`${mastery}% mastery`}>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Mastery</span>
              <span className="text-4xl font-extrabold leading-none text-slate-50">{mastery}%</span>
              <span className="mt-1 text-[11px] font-semibold" style={{ color: category.accent }}>{masteryLabel(mastery)}</span>
            </RingProgress>
            <p className="max-w-[180px] text-center text-[11px] leading-relaxed text-slate-500">
              {mastery >= 100 ? 'This domain is fully mastered.' : 'Ten correct answers at 100% reach full mastery.'}
            </p>
          </div>
        </div>
      </motion.section>

      <section className="mt-6">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="section-label">Difficulty ladder</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Practice a specific tier</h2>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {DIFFICULTIES.map((difficulty) => {
            const meta = DIFFICULTY_META[difficulty];
            const count = difficultyCounts[difficulty];
            return (
              <button
                key={difficulty}
                type="button"
                onClick={() => startTier(difficulty)}
                disabled={loading || count === 0}
                className="glass-soft group rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-slate-600/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-100">{meta.label}</span>
                  <span className="h-2 w-2 rounded-full" style={{ background: meta.color, boxShadow: `0 0 10px ${meta.color}` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">{formatNumber(count)} questions available</p>
                <div className="mt-3 flex items-center justify-between text-xs font-semibold" style={{ color: meta.color }}>
                  Start 10 <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="glass mt-6 rounded-3xl p-5 sm:p-6">
        <div className="mb-1 flex items-center justify-between gap-3">
          <div>
            <p className="section-label">Sample questions</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">A taste of {category.shortName}</h2>
          </div>
          <span className="text-xs text-slate-500">Answers revealed on expand</span>
        </div>
        <div className="mt-4 divide-y divide-slate-800/70">
          {previews.map((question) => {
            const meta = DIFFICULTY_META[question.difficulty];
            return (
              <details key={question.id} className="group py-4 first:pt-2 last:pb-1">
                <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
                  <span
                    className="mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                    style={{ background: `${meta.color}16`, color: meta.color }}
                  >
                    {meta.label}
                  </span>
                  <span className="flex-1 text-sm font-medium leading-relaxed text-slate-200">{question.prompt}</span>
                  <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-3 pl-0 sm:pl-[74px]">
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {question.options.map((option, optionIndex) => (
                      <li
                        key={optionIndex}
                        className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                          optionIndex === question.answer
                            ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                            : 'border-slate-800 bg-slate-900/40 text-slate-400'
                        }`}
                      >
                        <span className="mr-2 font-bold">{String.fromCharCode(65 + optionIndex)}.</span>
                        {option}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs leading-relaxed text-slate-400">
                    <span className="font-semibold text-slate-300">Why: </span>
                    {question.explanation}
                  </p>
                </div>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}
