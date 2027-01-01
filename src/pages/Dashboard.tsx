import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  BookOpen,
  Clock,
  Flame,
  FolderOpen,
  Heart,
  Sparkles,
  Target,
  Trophy,
  Wand2,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../data/db';
import { CATEGORIES } from '../data/categories';
import { useProgress } from '../hooks/useAppSettings';
import { useLaunchQuiz } from '../hooks/useLaunchQuiz';
import { ACHIEVEMENT_MAP } from '../lib/achievements';
import {
  accuracyPercent,
  getLevelInfo,
  getRecentActivity,
  masteryLabel,
  masteryPercent,
} from '../lib/scoring';
import {
  dailyConfig,
  quickPlayConfig,
  reviewConfig,
  survivalConfig,
  timedRushConfig,
  type SessionConfig,
} from '../lib/quizBuilder';
import { dateKey, formatNumber, formatPercent, greeting, relativeDate } from '../lib/utils';
import { AchievementIcon } from '../components/AchievementIcon';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProgressBar } from '../components/ProgressBar';
import { RingProgress } from '../components/RingProgress';
import { StatCard } from '../components/StatCard';
import { Reveal } from '../components/Reveal';
import { TiltCard } from '../components/TiltCard';

interface ModeCard {
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  meta: string;
  config: SessionConfig;
}

export function Dashboard() {
  const progress = useProgress();
  const { launch, loading } = useLaunchQuiz();
  const categoryStats = useLiveQuery(() => db.categoryStats.toArray(), [], []);
  const activityRows = useLiveQuery(() => db.dailyActivity.toArray(), [], []);
  const questionCount = useLiveQuery(() => db.questions.count(), [], 0);
  const reviewCount = useLiveQuery(() => db.reviewItems.count(), [], 0);
  const noteQuestionCount = useLiveQuery(() => db.questions.where('source').equals('notes').count(), [], 0);
  const noteSourceCount = useLiveQuery(() => db.noteSources.count(), [], 0);
  const achievementRows = useLiveQuery(() => db.achievements.toArray(), [], []);



  const level = getLevelInfo(progress.xp);
  const accuracy = accuracyPercent(progress.totalCorrect, progress.totalAnswered);
  const today = dateKey();
  const todayRow = activityRows.find((row) => row.date === today);
  const todayAnswered = todayRow?.answered ?? 0;
  const dailyPercent = Math.min(100, progress.dailyGoal > 0 ? (todayAnswered / progress.dailyGoal) * 100 : 0);
  const weekly = useMemo(() => getRecentActivity(activityRows, 7), [activityRows]);

  const statByCategory = useMemo(
    () => new Map(categoryStats.map((stat) => [stat.category, stat])),
    [categoryStats],
  );
  const rankedCategories = useMemo(
    () =>
      [...CATEGORIES].sort((a, b) => {
        const ma = masteryPercent(statByCategory.get(a.id));
        const mb = masteryPercent(statByCategory.get(b.id));
        if (mb !== ma) return mb - ma;
        return (statByCategory.get(b.id)?.answered ?? 0) - (statByCategory.get(a.id)?.answered ?? 0);
      }),
    [statByCategory],
  );

  const modes: ModeCard[] = [
    { title: 'Quick Play', description: 'Ten mixed questions across every domain.', icon: Zap, accent: '#22d3ee', meta: '10 questions', config: quickPlayConfig() },
    { title: 'Timed Rush', description: 'Beat the clock with ninety seconds on the board.', icon: Clock, accent: '#60a5fa', meta: '10 questions · 90s', config: timedRushConfig() },
    { title: 'Endless Survival', description: 'Three lives. One long run until the streak breaks.', icon: Heart, accent: '#fb7185', meta: '3 lives', config: survivalConfig() },
    { title: 'Review Mistakes', description: 'Revisit missed questions until they stick.', icon: Target, accent: '#34d399', meta: reviewCount > 0 ? `${reviewCount} card${reviewCount === 1 ? '' : 's'} due` : 'Nothing due yet', config: reviewConfig() },
  ];

  const unlocked = useMemo(
    () =>
      achievementRows
        .map((row) => ({ ...row, def: ACHIEVEMENT_MAP[row.id] }))
        .filter((row) => Boolean(row.def))
        .sort((a, b) => b.unlockedAt - a.unlockedAt)
        .slice(0, 3),
    [achievementRows],
  );

  const startDaily = () => void launch(dailyConfig());

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Hero (scroll-driven 3D) */}
      <div className="perspective-1200">
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10"
        >
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-cyan-400/10 blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -bottom-28 left-1/3 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" aria-hidden="true" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1.45fr_1fr]">
            <div>
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
                className="inline-flex items-center gap-2 rounded-full border border-cyan-400/15 bg-cyan-400/[0.06] px-3 py-1.5 text-[11px] font-semibold text-cyan-200"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {greeting()} — ready for a run?
              </motion.div>
              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.05 }}
                className="mt-5 text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-slate-50 sm:text-5xl"
              >
                Master the craft <span className="text-gradient">behind the code.</span>
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.1 }}
                className="mt-4 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base"
              >
                {formatNumber(questionCount)} engineering questions across {CATEGORIES.length} domains — lighter, sharper, and built to be played.
              </motion.p>
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.15 }}
                className="mt-7 flex flex-wrap items-center gap-3"
              >
                <button type="button" className="btn-primary btn-lg" onClick={startDaily} disabled={loading}>
                  <Flame className="h-[18px] w-[18px]" aria-hidden="true" />
                  {loading ? 'Preparing…' : 'Start daily challenge'}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
                <Link to="/categories" className="btn-secondary btn-lg">
                  <BookOpen className="h-[18px] w-[18px]" aria-hidden="true" />
                  Browse domains
                </Link>
              </motion.div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Offline-first</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> 4 difficulty tiers</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-violet-400" /> Notes → questions</span>
              </div>
            </div>

            <TiltCard className="mx-auto w-full max-w-sm" intensity={7}>
              <div className="glass-soft relative rounded-3xl p-5 sm:p-6">
                <div className="flex items-center gap-5">
                  <RingProgress value={level.percent} size={126} stroke={10} color="#22d3ee" ariaLabel={`Level ${level.level} progress`}>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Level</span>
                    <span className="text-3xl font-extrabold leading-none text-slate-50">{level.level}</span>
                    <span className="mt-1 text-[10px] font-semibold text-cyan-300">{level.title}</span>
                  </RingProgress>
                  <div className="min-w-0 flex-1">
                    <p className="section-label">Your vault</p>
                    <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-50">
                      {formatNumber(progress.xp)} <span className="text-sm font-semibold text-slate-500">XP</span>
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-slate-400">
                      {level.xpNeeded > 0 ? `${formatNumber(level.xpNeeded)} XP to reach level ${level.level + 1}.` : 'Top level reached. Legend status.'}
                    </p>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatNumber(level.xpIntoLevel)} / {formatNumber(level.xpForNextLevel)} XP this level</span>
                    <span className="font-semibold text-slate-300">{Math.round(level.percent)}%</span>
                  </div>
                  <ProgressBar value={level.percent} color="#22d3ee" />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-amber-400/10 bg-amber-400/[0.05] px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300/80"><Flame className="h-3.5 w-3.5" aria-hidden="true" /> Daily streak</p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-50">{progress.dailyStreak} days</p>
                  </div>
                  <div className="rounded-xl border border-emerald-400/10 bg-emerald-400/[0.05] px-3 py-2">
                    <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80"><Target className="h-3.5 w-3.5" aria-hidden="true" /> Accuracy</p>
                    <p className="mt-0.5 text-lg font-extrabold text-slate-50">{formatPercent(accuracy)}</p>
                  </div>
                </div>
              </div>
            </TiltCard>
          </div>
        </motion.section>
      </div>

      {/* Stats */}
      <Reveal>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={Zap} label="Total XP" value={formatNumber(progress.xp)} hint={`Level ${level.level} · ${level.title}`} accent="#22d3ee" delay={0} />
          <StatCard icon={Target} label="Accuracy" value={formatPercent(accuracy)} hint={`${formatNumber(progress.totalCorrect)} correct of ${formatNumber(progress.totalAnswered)}`} accent="#34d399" delay={0.05} />
          <StatCard icon={Flame} label="Best streak" value={progress.bestStreak} hint={`Current streak: ${progress.currentStreak}`} accent="#fbbf24" delay={0.1} />
          <StatCard icon={BookOpen} label="Question bank" value={formatNumber(questionCount)} hint={`${CATEGORIES.length} domains · ${noteQuestionCount} from notes`} accent="#a78bfa" delay={0.15} />
        </div>
      </Reveal>

      {/* Modes + daily goal */}
      <Reveal y={34}>
        <div className="grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
          <section className="glass rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="section-label">Pick up and play</p>
                <h2 className="mt-1 text-xl font-bold text-slate-50">Choose your next run</h2>
              </div>
              <Link to="/play" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 transition-colors hover:text-cyan-200">
                All modes <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {modes.map((mode, index) => (
                <TiltCard key={mode.title} intensity={5} className="h-full">
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: 0.05 * index }}
                    onClick={() => void launch(mode.config)}
                    disabled={loading}
                    className="group relative h-full w-full overflow-hidden rounded-2xl border border-slate-800/50 bg-slate-900/25 p-4 text-left transition-all duration-200 hover:border-slate-600/50 hover:bg-slate-800/30 disabled:cursor-wait disabled:opacity-60"
                  >
                    <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-15 blur-2xl transition-opacity group-hover:opacity-30" style={{ background: mode.accent }} aria-hidden="true" />
                    <div className="relative flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border" style={{ background: `${mode.accent}14`, borderColor: `${mode.accent}26`, color: mode.accent }}>
                        <mode.icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-slate-100">{mode.title}</h3>
                          <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">{mode.description}</p>
                        <span className="mt-2 inline-block text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: mode.accent }}>{mode.meta}</span>
                      </div>
                    </div>
                  </motion.button>
                </TiltCard>
              ))}
            </div>
          </section>

          <section className="glass flex flex-col rounded-3xl p-5 sm:p-6">
            <div>
              <p className="section-label">Daily goal</p>
              <h2 className="mt-1 text-xl font-bold text-slate-50">Keep the rhythm</h2>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center py-5">
              <RingProgress value={dailyPercent} size={138} stroke={11} color={dailyPercent >= 100 ? '#34d399' : '#a78bfa'} ariaLabel={`Daily goal ${Math.round(dailyPercent)} percent`}>
                <span className="text-3xl font-extrabold text-slate-50">{todayAnswered}</span>
                <span className="text-[11px] font-semibold text-slate-500">of {progress.dailyGoal} today</span>
              </RingProgress>
              <p className="mt-3 text-center text-xs text-slate-400">
                {dailyPercent >= 100 ? 'Daily goal complete. Momentum secured.' : `${Math.max(0, progress.dailyGoal - todayAnswered)} more to close out today's goal.`}
              </p>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {weekly.map((day) => {
                const hit = day.answered > 0;
                return (
                  <div key={day.date} className="flex flex-col items-center gap-1" title={`${day.date}: ${day.answered} answered`}>
                    <div className={`flex h-7 w-full items-center justify-center rounded-lg border text-[10px] font-bold ${day.isToday ? 'border-violet-400/40 bg-violet-400/10 text-violet-200' : hit ? 'border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-300' : 'border-slate-800/70 bg-slate-900/30 text-slate-600'}`}>
                      {hit ? day.answered : '·'}
                    </div>
                    <span className={`text-[9px] font-semibold uppercase ${day.isToday ? 'text-violet-300' : 'text-slate-600'}`}>{day.label}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </Reveal>

      {/* Categories */}
      <Reveal y={36}>
        <section className="glass rounded-3xl p-5 sm:p-6">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="section-label">Your domains</p>
              <h2 className="mt-1 text-xl font-bold text-slate-50">Thirteen corners of engineering</h2>
            </div>
            <Link to="/categories" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 transition-colors hover:text-cyan-200">
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rankedCategories.slice(0, 6).map((category, i) => {
              const stat = statByCategory.get(category.id);
              const mastery = masteryPercent(stat);
              return (
                <Reveal key={category.id} delay={i * 0.04} y={20} scale={0.99}>
                  <Link to={`/categories/${category.id}`} className="group block rounded-2xl border border-slate-800/50 bg-slate-900/20 p-4 transition-all hover:-translate-y-1 hover:border-slate-600/50 hover:bg-slate-800/25">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border" style={{ background: `${category.accent}14`, borderColor: `${category.accent}24`, color: category.accent }}>
                        <CategoryIcon icon={category.icon} className="h-[18px] w-[18px]" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-slate-100">{category.name}</h3>
                        <p className="text-[11px] text-slate-500">{stat?.answered ? `${stat.answered} answered · ${formatPercent(accuracyPercent(stat.correct, stat.answered))}` : 'Not started'}</p>
                      </div>
                      <span className="text-xs font-bold" style={{ color: category.accent }}>{mastery}%</span>
                    </div>
                    <ProgressBar value={mastery} color={category.accent} className="mt-3" height="h-1.5" />
                    <div className="mt-2 flex items-center justify-between text-[10px]">
                      <span className="text-slate-500">{masteryLabel(mastery)}</span>
                      <span className="inline-flex items-center gap-1 text-slate-500 transition-colors group-hover:text-slate-300">Practice <ArrowRight className="h-3 w-3" aria-hidden="true" /></span>
                    </div>
                  </Link>
                </Reveal>
              );
            })}
          </div>
        </section>
      </Reveal>

      {/* Achievements + notes CTA */}
      <Reveal y={36}>
        <div className="grid gap-5 xl:grid-cols-[1fr_1fr]">
          <section className="glass rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="section-label">Recent unlocks</p>
                <h2 className="mt-1 text-xl font-bold text-slate-50">Achievements</h2>
              </div>
              <Link to="/achievements" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300 hover:text-cyan-200">
                {achievementRows.length} / 12 <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {unlocked.length > 0 ? (
              <div className="space-y-2.5">
                {unlocked.map((row) => (
                  <div key={row.id} className="flex items-center gap-3 rounded-2xl border border-slate-800/50 bg-slate-900/20 p-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border" style={{ background: `${row.def.accent}14`, borderColor: `${row.def.accent}26`, color: row.def.accent }}>
                      <AchievementIcon icon={row.def.icon} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-100">{row.def.name}</p>
                      <p className="truncate text-xs text-slate-500">{row.def.description}</p>
                    </div>
                    <span className="shrink-0 text-[10px] font-semibold text-slate-600">{relativeDate(row.unlockedAt)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700/50 bg-slate-900/15 px-4 py-9 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/15 bg-amber-400/[0.08] text-amber-300">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold text-slate-200">Your trophy shelf is waiting</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">Answer one question to unlock First Steps and start building your collection.</p>
                <button type="button" className="btn-secondary btn-sm mt-4" onClick={() => void launch(quickPlayConfig())} disabled={loading}>
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" /> Quick Play
                </button>
              </div>
            )}
          </section>

          <TiltCard className="h-full" intensity={4}>
            <section className="glass relative flex h-full flex-col overflow-hidden rounded-3xl p-5 sm:p-6">
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" aria-hidden="true" />
              <div className="relative flex h-full flex-col">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-400/20 bg-violet-400/[0.08] text-violet-300">
                  <FolderOpen className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="section-label mt-5">Notes Studio</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-50">Turn your own notes into a quiz.</h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
                  Point CodeVault at a folder of notes. It reads them locally, then distills multiple-choice questions — with an LLM or fully offline.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
                  <span className="chip border-cyan-400/15 bg-cyan-400/[0.07] text-cyan-200"><Wand2 className="h-3 w-3" aria-hidden="true" /> LLM optional</span>
                  <span className="chip"><Sparkles className="h-3 w-3" aria-hidden="true" /> {noteQuestionCount} generated</span>
                  <span className="chip">{noteSourceCount} source{noteSourceCount === 1 ? '' : 's'}</span>
                </div>
                <div className="mt-auto pt-6">
                  <Link to="/notes" className="btn-primary">
                    Open Notes Studio <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </section>
          </TiltCard>
        </div>
      </Reveal>
    </div>
  );
}

