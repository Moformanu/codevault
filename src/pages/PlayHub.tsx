import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  Clock,
  Flame,
  FolderOpen,
  Heart,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Target,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../data/db';
import { CATEGORIES, CATEGORY_MAP, type CategoryId } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty } from '../data/bank/types';
import { useLaunchQuiz } from '../hooks/useLaunchQuiz';
import {
  categoryConfig,
  dailyConfig,
  difficultyConfig,
  notesModeConfig,
  quickPlayConfig,
  reviewConfig,
  survivalConfig,
  timedRushConfig,
  type SessionConfig,
} from '../lib/quizBuilder';
import { masteryPercent } from '../lib/scoring';
import { cn, formatNumber } from '../lib/utils';
import { CategoryIcon } from '../components/CategoryIcon';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';

interface PlayMode {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  meta: string;
  config?: SessionConfig;
  actionLabel: string;
  disabled?: boolean;
  to?: string;
}

export function PlayHub() {
  const { launch, loading, error } = useLaunchQuiz();
  const reviewCount = useLiveQuery(() => db.reviewItems.count(), [], 0);
  const noteQuestionCount = useLiveQuery(() => db.questions.where('source').equals('notes').count(), [], 0);
  const questionCount = useLiveQuery(() => db.questions.count(), [], 0);
  const categoryStats = useLiveQuery(() => db.categoryStats.toArray(), [], []);
  const allQuestions = useLiveQuery(() => db.questions.toArray(), [], []);

  const [customCategory, setCustomCategory] = useState<CategoryId | 'all'>('all');
  const [customDifficulty, setCustomDifficulty] = useState<Difficulty | 'all'>('all');
  const [customCount, setCustomCount] = useState(10);

  const difficultyCounts = useMemo(() => {
    const counts: Record<Difficulty, number> = { beginner: 0, intermediate: 0, advanced: 0, expert: 0 };
    for (const question of allQuestions) counts[question.difficulty] += 1;
    return counts;
  }, [allQuestions]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<CategoryId, number>();
    for (const question of allQuestions) counts.set(question.category, (counts.get(question.category) ?? 0) + 1);
    return counts;
  }, [allQuestions]);

  const statByCategory = useMemo(
    () => new Map(categoryStats.map((stat) => [stat.category, stat])),
    [categoryStats],
  );

  const modes: PlayMode[] = [
    {
      id: 'quick',
      title: 'Quick Play',
      description: 'A fast ten-question mix drawn from every domain in the vault.',
      icon: Zap,
      accent: '#22d3ee',
      meta: '10 questions · mixed',
      config: quickPlayConfig(),
      actionLabel: 'Start Quick Play',
    },
    {
      id: 'timed',
      title: 'Timed Rush',
      description: 'Ten questions and ninety seconds. Speed rewards nerve and recall.',
      icon: Clock,
      accent: '#60a5fa',
      meta: '10 questions · 90 seconds',
      config: timedRushConfig(),
      actionLabel: 'Start Timed Rush',
    },
    {
      id: 'survival',
      title: 'Endless Survival',
      description: 'Three lives, an endless deck. How far can you push before the first crack?',
      icon: Heart,
      accent: '#fb7185',
      meta: '3 lives · endless',
      config: survivalConfig(),
      actionLabel: 'Enter Survival',
    },
    {
      id: 'daily',
      title: 'Daily Challenge',
      description: 'Ten categories, one question each. The same seeded set for everyone, every day.',
      icon: Flame,
      accent: '#fbbf24',
      meta: '10 questions · fresh daily',
      config: dailyConfig(),
      actionLabel: "Play Today's Set",
    },
    {
      id: 'review',
      title: 'Review Mistakes',
      description: 'Every miss becomes a card. Get it right twice and it retires from the queue.',
      icon: Target,
      accent: '#34d399',
      meta: reviewCount > 0 ? `${reviewCount} card${reviewCount === 1 ? '' : 's'} waiting` : 'Queue is clear',
      config: reviewConfig(),
      actionLabel: reviewCount > 0 ? 'Review Mistakes' : 'Nothing to review yet',
      disabled: reviewCount === 0,
    },
    {
      id: 'notes',
      title: 'From My Notes',
      description: 'Quiz yourself on the questions distilled from your own documents and code notes.',
      icon: FolderOpen,
      accent: '#c084fc',
      meta: noteQuestionCount > 0 ? `${noteQuestionCount} generated question${noteQuestionCount === 1 ? '' : 's'}` : 'No notes generated yet',
      config: notesModeConfig(),
      actionLabel: noteQuestionCount > 0 ? 'Quiz My Notes' : 'Open Notes Studio',
      disabled: noteQuestionCount === 0,
      to: noteQuestionCount === 0 ? '/notes' : undefined,
    },
    {
      id: 'group',
      title: 'Group Play',
      description: 'Create a room code, invite friends, and compete on the same questions with a live scoreboard.',
      icon: Users,
      accent: '#2dd4bf',
      meta: 'Online room · live scores',
      actionLabel: 'Open Group Play',
      to: '/group',
    },
  ];

  const launchCustom = () => {
    const parts: string[] = [];
    if (customCategory !== 'all') parts.push(CATEGORY_MAP[customCategory].shortName);
    if (customDifficulty !== 'all') parts.push(DIFFICULTY_META[customDifficulty].label);
    const config: SessionConfig = {
      mode: 'quick',
      title: parts.length > 0 ? `Custom · ${parts.join(' · ')}` : 'Custom Mix',
      subtitle: `${customCount} questions tuned to your selection.`,
      category: customCategory === 'all' ? undefined : customCategory,
      difficulty: customDifficulty === 'all' ? undefined : customDifficulty,
      count: customCount,
    };
    void launch(config);
  };

  return (
    <div>
      <PageHeader
        eyebrow="Play"
        title="Choose your run."
        description={`${formatNumber(questionCount)} questions are loaded and ready. Pick a format, set your focus, and let the streak build.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/group" className="btn-secondary">
              <Users className="h-4 w-4" aria-hidden="true" /> Group Play
            </Link>
            <Link to="/notes" className="btn-secondary">
              <FolderOpen className="h-4 w-4" aria-hidden="true" /> Notes Studio
            </Link>
          </div>
        }
      />

      {error ? (
        <div className="mb-5 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-200" role="alert">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {modes.map((mode, index) => {
          const isLink = Boolean(mode.to);
          const button = isLink ? (
            <Link to={mode.to!} className="btn-primary w-full">
              {mode.actionLabel} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              className={cn('w-full', mode.disabled ? 'btn-secondary' : 'btn-primary')}
              onClick={() => mode.config && void launch(mode.config)}
              disabled={loading || mode.disabled}
            >
              {mode.actionLabel}
              {!mode.disabled ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
            </button>
          );

          return (
            <motion.article
              key={mode.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: index * 0.055, ease: [0.22, 1, 0.36, 1] }}
              className="glass card-hover group relative flex flex-col overflow-hidden rounded-3xl p-5 sm:p-6"
            >
              <div
                className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full opacity-25 blur-3xl transition-opacity duration-300 group-hover:opacity-40"
                style={{ background: mode.accent }}
                aria-hidden="true"
              />
              <div className="relative flex items-start justify-between gap-3">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-2xl border"
                  style={{ background: `${mode.accent}18`, borderColor: `${mode.accent}34`, color: mode.accent }}
                >
                  <mode.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <span
                  className="rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]"
                  style={{ borderColor: `${mode.accent}2e`, background: `${mode.accent}10`, color: mode.accent }}
                >
                  {mode.meta}
                </span>
              </div>
              <h2 className="relative mt-5 text-xl font-extrabold tracking-tight text-slate-50">{mode.title}</h2>
              <p className="relative mt-2 flex-1 text-sm leading-relaxed text-slate-400">{mode.description}</p>
              <div className="relative mt-5">{button}</div>
            </motion.article>
          );
        })}
      </div>

      {/* Custom mix */}
      <section className="glass mt-6 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <p className="section-label flex items-center gap-1.5"><SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Build your own</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Custom mix</h2>
            <p className="mt-1 text-sm text-slate-400">Combine a domain, a difficulty tier and a length. We assemble a fresh run on the spot.</p>
          </div>
          <div className="grid w-full gap-3 sm:grid-cols-3 lg:w-auto lg:min-w-[560px]">
            <label>
              <span className="label">Domain</span>
              <select
                className="input"
                value={customCategory}
                onChange={(event) => setCustomCategory(event.target.value as CategoryId | 'all')}
              >
                <option value="all">All domains</option>
                {CATEGORIES.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Difficulty</span>
              <select
                className="input"
                value={customDifficulty}
                onChange={(event) => setCustomDifficulty(event.target.value as Difficulty | 'all')}
              >
                <option value="all">Any difficulty</option>
                {DIFFICULTIES.map((difficulty) => (
                  <option key={difficulty} value={difficulty}>{DIFFICULTY_META[difficulty].label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Length</span>
              <select className="input" value={customCount} onChange={(event) => setCustomCount(Number(event.target.value))}>
                {[5, 10, 20, 30, 50].map((count) => (
                  <option key={count} value={count}>{count} questions</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-5">
          <p className="text-xs text-slate-500">
            {customCategory === 'all' ? 'Every domain included' : CATEGORY_MAP[customCategory].name}
            {' · '}
            {customDifficulty === 'all' ? 'all difficulty tiers' : DIFFICULTY_META[customDifficulty].label}
            {' · '}
            {customCount} questions
          </p>
          <button type="button" className="btn-primary" onClick={launchCustom} disabled={loading}>
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Build &amp; start
          </button>
        </div>
      </section>

      {/* Difficulty tiers */}
      <section className="mt-6">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="section-label">Tune the challenge</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Practice by difficulty</h2>
          </div>
          <Link to="/categories" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            Browse domains <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {DIFFICULTIES.map((difficulty) => {
            const meta = DIFFICULTY_META[difficulty];
            return (
              <button
                key={difficulty}
                type="button"
                onClick={() => void launch(difficultyConfig(difficulty, meta.label))}
                disabled={loading}
                className="glass-soft group rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-slate-600/60 disabled:cursor-wait disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-100">{meta.label}</span>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: `${meta.color}18`, color: meta.color }}>
                    {meta.xp} XP base
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{formatNumber(difficultyCounts[difficulty])} questions in the bank</p>
                <div className="mt-3 flex items-center justify-between text-xs font-semibold" style={{ color: meta.color }}>
                  Start 10 questions <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Domains */}
      <section className="mt-6">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <p className="section-label">Focus by domain</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Pick a specialty</h2>
          </div>
          <Link to="/categories" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" /> Full overview
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {CATEGORIES.map((category) => {
            const stat = statByCategory.get(category.id);
            const mastery = masteryPercent(stat);
            return (
              <div key={category.id} className="glass-soft rounded-2xl p-4">
                <Link to={`/categories/${category.id}`} className="group flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                    style={{ background: `${category.accent}16`, borderColor: `${category.accent}2c`, color: category.accent }}
                  >
                    <CategoryIcon icon={category.icon} className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-100 transition-colors group-hover:text-white">{category.name}</p>
                    <p className="text-[11px] text-slate-500">{formatNumber(categoryCounts.get(category.id) ?? 0)} questions · {mastery}% mastery</p>
                  </div>
                </Link>
                <ProgressBar value={mastery} color={category.accent} className="mt-3" height="h-1.5" />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary btn-sm flex-1"
                    onClick={() => void launch(categoryConfig(category.id, category.name))}
                    disabled={loading}
                  >
                    Start 10
                  </button>
                  <Link to={`/categories/${category.id}`} className="btn-ghost btn-sm" aria-label={`Open ${category.name}`}>
                    Details
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
