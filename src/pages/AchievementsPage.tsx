import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Lock, Sparkles, Trophy } from 'lucide-react';
import { db } from '../data/db';
import { ACHIEVEMENTS, achievementProgress } from '../lib/achievements';
import { getAchievementContext } from '../lib/progress';
import { relativeDate } from '../lib/utils';
import { AchievementIcon } from '../components/AchievementIcon';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';

const TIER_STYLES: Record<string, { label: string; color: string }> = {
  bronze: { label: 'Bronze', color: '#fb923c' },
  silver: { label: 'Silver', color: '#cbd5e1' },
  gold: { label: 'Gold', color: '#fbbf24' },
  platinum: { label: 'Platinum', color: '#67e8f9' },
};

export function AchievementsPage() {
  const context = useLiveQuery(() => getAchievementContext(), [], undefined);
  const unlockedRows = useLiveQuery(() => db.achievements.toArray(), [], []);
  const unlockedMap = useMemo(() => new Map(unlockedRows.map((row) => [row.id, row.unlockedAt])), [unlockedRows]);

  const unlockedCount = ACHIEVEMENTS.filter((achievement) => unlockedMap.has(achievement.id)).length;
  const percent = (unlockedCount / ACHIEVEMENTS.length) * 100;

  return (
    <div>
      <PageHeader
        eyebrow="Achievements"
        title="Proof of the work."
        description="Milestones for consistency, accuracy, breadth and curiosity. Each one unlocks automatically as you play — no claiming required."
      />

      <section className="glass relative mb-6 overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-amber-400/15 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-400/10 text-amber-300">
              <Trophy className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <p className="section-label">Trophy shelf</p>
              <p className="mt-1 text-3xl font-extrabold tracking-tight text-slate-50">
                {unlockedCount} <span className="text-lg font-semibold text-slate-500">/ {ACHIEVEMENTS.length} unlocked</span>
              </p>
            </div>
          </div>
          <div className="w-full sm:max-w-sm">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Collection progress</span>
              <span className="font-bold text-slate-300">{Math.round(percent)}%</span>
            </div>
            <ProgressBar value={percent} color="#fbbf24" height="h-2.5" />
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {ACHIEVEMENTS.map((achievement) => {
          const unlockedAt = unlockedMap.get(achievement.id);
          const unlocked = Boolean(unlockedAt);
          const [current, target] = context ? achievementProgress(achievement, context) : [0, 1];
          const progress = target > 0 ? Math.min(100, (current / target) * 100) : 0;
          const tier = TIER_STYLES[achievement.tier] ?? TIER_STYLES.bronze;

          return (
            <article
              key={achievement.id}
              className={`glass relative overflow-hidden rounded-3xl p-5 transition-all ${
                unlocked ? 'border-slate-700/70' : 'opacity-[0.78]'
              }`}
            >
              {unlocked ? (
                <div
                  className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full opacity-25 blur-3xl"
                  style={{ background: achievement.accent }}
                  aria-hidden="true"
                />
              ) : null}
              <div className="relative flex items-start justify-between gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border"
                  style={{
                    background: unlocked ? `${achievement.accent}18` : 'rgba(30,41,59,0.5)',
                    borderColor: unlocked ? `${achievement.accent}38` : 'rgba(71,85,105,0.5)',
                    color: unlocked ? achievement.accent : '#64748b',
                  }}
                >
                  <AchievementIcon icon={achievement.icon} className="h-6 w-6" />
                </div>
                <span
                  className="rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{ borderColor: `${tier.color}2e`, background: `${tier.color}10`, color: tier.color }}
                >
                  {tier.label}
                </span>
              </div>
              <h2 className={`relative mt-4 text-base font-bold ${unlocked ? 'text-slate-50' : 'text-slate-300'}`}>{achievement.name}</h2>
              <p className="relative mt-1 text-xs leading-relaxed text-slate-400">{achievement.description}</p>
              <div className="relative mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold">
                  <span className={unlocked ? 'text-emerald-300' : 'text-slate-500'}>
                    {unlocked ? `Unlocked ${relativeDate(unlockedAt!)}` : 'In progress'}
                  </span>
                  <span className="text-slate-500">{Math.min(current, target)} / {target}</span>
                </div>
                <ProgressBar value={progress} color={unlocked ? achievement.accent : '#64748b'} height="h-1.5" glow={unlocked} />
              </div>
              {!unlocked ? (
                <div className="absolute right-4 top-4 hidden" aria-hidden="true"><Lock className="h-4 w-4" /></div>
              ) : null}
            </article>
          );
        })}
      </div>

      <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
        <Sparkles className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" /> Achievements are evaluated after every answer, scan and generated question set.
      </p>
    </div>
  );
}
