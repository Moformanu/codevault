import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Clock, Flame, Target, Trophy, Zap } from 'lucide-react';
import { db } from '../data/db';
import { CATEGORIES, CATEGORY_MAP } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META, type Difficulty } from '../data/bank/types';
import { useProgress } from '../hooks/useAppSettings';
import { useLaunchQuiz } from '../hooks/useLaunchQuiz';
import { accuracyPercent, getRecentActivity, masteryLabel, masteryPercent } from '../lib/scoring';
import { quickPlayConfig } from '../lib/quizBuilder';
import { formatNumber, formatPercent } from '../lib/utils';
import { CategoryIcon } from '../components/CategoryIcon';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { StatCard } from '../components/StatCard';

export function StatsPage() {
  const progress = useProgress();
  const { launch, loading } = useLaunchQuiz();
  const categoryStats = useLiveQuery(() => db.categoryStats.toArray(), [], []);
  const dailyActivity = useLiveQuery(() => db.dailyActivity.toArray(), [], []);
  const attempts = useLiveQuery(() => db.attempts.toArray(), [], []);
  const achievementCount = useLiveQuery(() => db.achievements.count(), [], 0);

  const statByCategory = useMemo(() => new Map(categoryStats.map((stat) => [stat.category, stat])), [categoryStats]);
  const weekly = useMemo(() => getRecentActivity(dailyActivity, 14), [dailyActivity]);
  const maxDaily = Math.max(1, ...weekly.map((day) => day.answered));
  const accuracy = accuracyPercent(progress.totalCorrect, progress.totalAnswered);

  const avgTime = useMemo(() => {
    if (attempts.length === 0) return 0;
    return Math.round(attempts.reduce((sum, attempt) => sum + attempt.timeMs, 0) / attempts.length / 1000);
  }, [attempts]);

  const difficultyRows = useMemo(() => {
    const rows: Record<Difficulty, { answered: number; correct: number }> = {
      beginner: { answered: 0, correct: 0 },
      intermediate: { answered: 0, correct: 0 },
      advanced: { answered: 0, correct: 0 },
      expert: { answered: 0, correct: 0 },
    };
    for (const attempt of attempts) {
      rows[attempt.difficulty].answered += 1;
      if (attempt.correct) rows[attempt.difficulty].correct += 1;
    }
    return rows;
  }, [attempts]);

  const activeDays = weekly.filter((day) => day.answered > 0).length;

  return (
    <div>
      <PageHeader
        eyebrow="Statistics"
        title="Your engineering signal."
        description="Accuracy, volume, pace and domain mastery — all computed locally from your own answers. Nothing here is shared or uploaded."
      />

      {attempts.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No data yet — your first run will paint this page"
          description="Answer a few questions and this dashboard fills with accuracy, daily activity, difficulty performance and mastery across all thirteen domains."
          action={<button type="button" className="btn-primary" onClick={() => void launch(quickPlayConfig())} disabled={loading}><Zap className="h-4 w-4" aria-hidden="true" /> Start Quick Play</button>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <StatCard icon={Target} label="Accuracy" value={formatPercent(accuracy)} hint={`${formatNumber(progress.totalCorrect)} correct of ${formatNumber(progress.totalAnswered)}`} accent="#34d399" />
            <StatCard icon={Zap} label="Total XP" value={formatNumber(progress.xp)} hint={`Best streak: ${progress.bestStreak}`} accent="#22d3ee" delay={0.05} />
            <StatCard icon={Clock} label="Avg. answer time" value={`${avgTime}s`} hint={`${formatNumber(attempts.length)} attempts logged`} accent="#60a5fa" delay={0.1} />
            <StatCard icon={Trophy} label="Achievements" value={`${achievementCount} / 12`} hint={`${progress.dailyStreak}-day daily streak`} accent="#fbbf24" delay={0.15} />
          </div>

          <div className="mt-5 grid gap-5 xl:grid-cols-[1.35fr_.65fr]">
            <section className="glass rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="section-label">Last 14 days</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-50">Answer volume</h2>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-emerald-400" /> Correct</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-rose-400/70" /> Missed</span>
                </div>
              </div>
              <div className="mt-6 flex h-52 items-end gap-1.5 sm:gap-2.5">
                {weekly.map((day) => {
                  const totalPct = day.answered > 0 ? Math.max(8, (day.answered / maxDaily) * 100) : 0;
                  const correctPct = day.answered > 0 ? (day.correct / day.answered) * 100 : 0;
                  const wrongPct = 100 - correctPct;
                  return (
                    <div key={day.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${day.date}: ${day.answered} answered · ${day.correct} correct · ${day.xp} XP`}>
                      <span className={`text-[10px] font-semibold ${day.answered > 0 ? 'text-slate-400' : 'text-slate-700'}`}>{day.answered || ''}</span>
                      <div className="flex h-full w-full items-end">
                        {day.answered > 0 ? (
                          <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-md" style={{ height: `${totalPct}%` }}>
                            <div className="w-full bg-rose-400/55" style={{ height: `${wrongPct}%` }} />
                            <div className="w-full bg-gradient-to-t from-cyan-500/80 to-emerald-400" style={{ height: `${correctPct}%` }} />
                          </div>
                        ) : (
                          <div className="h-1 w-full rounded-full bg-slate-800/80" />
                        )}
                      </div>
                      <span className={`text-[9px] font-semibold uppercase ${day.isToday ? 'text-cyan-300' : 'text-slate-600'}`}>{day.label}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-slate-800/70 pt-4 text-xs text-slate-500">
                <span><span className="font-bold text-slate-200">{activeDays}</span> active days in the last two weeks</span>
                <span><span className="font-bold text-slate-200">{formatNumber(weekly.reduce((sum, day) => sum + day.answered, 0))}</span> answers in that window</span>
              </div>
            </section>

            <section className="glass rounded-3xl p-5 sm:p-6">
              <p className="section-label">By difficulty</p>
              <h2 className="mt-1 text-xl font-bold text-slate-50">Where you shine</h2>
              <div className="mt-5 space-y-4">
                {DIFFICULTIES.map((difficulty) => {
                  const meta = DIFFICULTY_META[difficulty];
                  const row = difficultyRows[difficulty];
                  const acc = accuracyPercent(row.correct, row.answered);
                  return (
                    <div key={difficulty}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-200">{meta.label}</span>
                        <span className="text-slate-500">{row.answered > 0 ? `${row.answered} answered · ${formatPercent(acc)}` : 'No attempts'}</span>
                      </div>
                      <ProgressBar value={row.answered > 0 ? acc : 0} color={meta.color} height="h-1.5" glow={row.answered > 0} />
                    </div>
                  );
                })}
              </div>
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-3 py-2.5 text-[11px] text-amber-200/80">
                <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Current daily streak: {progress.dailyStreak} day{progress.dailyStreak === 1 ? '' : 's'} · Best answer streak: {progress.bestStreak}
              </div>
            </section>
          </div>

          <section className="glass mt-5 rounded-3xl p-5 sm:p-6">
            <div className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="section-label">Domain mastery</p>
                <h2 className="mt-1 text-xl font-bold text-slate-50">All thirteen domains</h2>
              </div>
              <span className="text-xs text-slate-500">Mastery = correct ÷ max(10, answered)</span>
            </div>
            <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
              {CATEGORIES.map((category) => {
                const stat = statByCategory.get(category.id);
                const mastery = masteryPercent(stat);
                const acc = accuracyPercent(stat?.correct ?? 0, stat?.answered ?? 0);
                return (
                  <div key={category.id}>
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border" style={{ background: `${category.accent}14`, borderColor: `${category.accent}2a`, color: category.accent }}>
                        <CategoryIcon icon={category.icon} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-slate-200">{category.name}</span>
                          <span className="shrink-0 text-[11px] font-bold" style={{ color: category.accent }}>{mastery}%</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <ProgressBar value={mastery} color={category.accent} height="h-1.5" className="flex-1" />
                          <span className="w-[108px] shrink-0 text-right text-[10px] text-slate-500">{stat?.answered ? `${stat.answered} · ${formatPercent(acc)}` : masteryLabel(0)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
