import type { CategoryStat, Progress } from '../data/db';
import { accuracyPercent, getLevelInfo, masteryPercent } from './scoring';

export interface AchievementContext {
  progress: Progress;
  categoryStats: CategoryStat[];
  noteSourceCount: number;
  noteQuestionCount: number;
}

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
  /** Lucide icon key resolved by components/AchievementIcon. */
  icon: string;
  accent: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  /** [current, target] for progress display. */
  progress: (context: AchievementContext) => [number, number];
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-steps',
    name: 'First Steps',
    description: 'Answer your first question.',
    icon: 'sparkles',
    accent: '#22d3ee',
    tier: 'bronze',
    progress: ({ progress }) => [Math.min(progress.totalAnswered, 1), 1],
  },
  {
    id: 'warming-up',
    name: 'Warming Up',
    description: 'Answer 25 questions.',
    icon: 'flame',
    accent: '#fb923c',
    tier: 'bronze',
    progress: ({ progress }) => [Math.min(progress.totalAnswered, 25), 25],
  },
  {
    id: 'centurion',
    name: 'Centurion',
    description: 'Answer 100 questions.',
    icon: 'shield',
    accent: '#a78bfa',
    tier: 'silver',
    progress: ({ progress }) => [Math.min(progress.totalAnswered, 100), 100],
  },
  {
    id: 'sharpshooter',
    name: 'Sharpshooter',
    description: 'Reach 90% accuracy over at least 50 answers.',
    icon: 'target',
    accent: '#34d399',
    tier: 'gold',
    progress: ({ progress }) => {
      if (progress.totalAnswered < 50) return [Math.min(progress.totalAnswered, 50), 50];
      return [Math.min(Math.round(accuracyPercent(progress.totalCorrect, progress.totalAnswered)), 90), 90];
    },
  },
  {
    id: 'on-fire',
    name: 'On Fire',
    description: 'Build a 10-answer correct streak.',
    icon: 'zap',
    accent: '#fbbf24',
    tier: 'silver',
    progress: ({ progress }) => [Math.min(progress.bestStreak, 10), 10],
  },
  {
    id: 'unstoppable',
    name: 'Unstoppable',
    description: 'Build a 25-answer correct streak.',
    icon: 'crown',
    accent: '#fb7185',
    tier: 'platinum',
    progress: ({ progress }) => [Math.min(progress.bestStreak, 25), 25],
  },
  {
    id: 'polyglot',
    name: 'Polyglot',
    description: 'Practice at least 6 different categories.',
    icon: 'layers',
    accent: '#60a5fa',
    tier: 'silver',
    progress: ({ categoryStats }) => [Math.min(categoryStats.filter((stat) => stat.answered > 0).length, 6), 6],
  },
  {
    id: 'specialist',
    name: 'Specialist',
    description: 'Reach 80% mastery in any category.',
    icon: 'brain',
    accent: '#c084fc',
    tier: 'gold',
    progress: ({ categoryStats }) => [
      Math.min(100, Math.max(0, ...categoryStats.map((stat) => masteryPercent(stat)))),
      80,
    ],
  },
  {
    id: 'note-taker',
    name: 'Note Taker',
    description: 'Scan your first folder or set of notes.',
    icon: 'notebook',
    accent: '#38bdf8',
    tier: 'bronze',
    progress: ({ noteSourceCount }) => [Math.min(noteSourceCount, 1), 1],
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    description: 'Generate 10 questions from your own notes.',
    icon: 'wand',
    accent: '#f472b6',
    tier: 'gold',
    progress: ({ noteQuestionCount }) => [Math.min(noteQuestionCount, 10), 10],
  },
  {
    id: 'level-five',
    name: 'Level Five',
    description: 'Reach level 5.',
    icon: 'trending',
    accent: '#22d3ee',
    tier: 'silver',
    progress: ({ progress }) => [Math.min(getLevelInfo(progress.xp).level, 5), 5],
  },
  {
    id: 'marathon',
    name: 'Marathon',
    description: 'Earn 500 XP.',
    icon: 'medal',
    accent: '#fbbf24',
    tier: 'gold',
    progress: ({ progress }) => [Math.min(progress.xp, 500), 500],
  },
];

export const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((achievement) => [achievement.id, achievement]),
);

export function achievementProgress(achievement: AchievementDef, context: AchievementContext): [number, number] {
  const [current, target] = achievement.progress(context);
  return [Math.max(0, Math.min(current, target)), Math.max(1, target)];
}

export function isAchievementComplete(achievement: AchievementDef, context: AchievementContext): boolean {
  const [current, target] = achievementProgress(achievement, context);
  if (achievement.id === 'sharpshooter') {
    return context.progress.totalAnswered >= 50 && accuracyPercent(context.progress.totalCorrect, context.progress.totalAnswered) >= 90;
  }
  return current >= target;
}
