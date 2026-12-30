import { DIFFICULTY_META, type Difficulty } from '../data/bank/types';
import type { CategoryStat, DailyActivity, Progress } from '../data/db';
import { addDays, dateKey } from './utils';

/** XP required to reach a given level (level 1 starts at 0 XP). */
export function xpThresholdForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return 50 * safe * (safe - 1);
}

export function levelFromXp(xp: number): number {
  const safeXp = Math.max(0, xp);
  let level = 1;
  while (xpThresholdForLevel(level + 1) <= safeXp) level += 1;
  return level;
}

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  levelStartXp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpNeeded: number;
  percent: number;
}

const LEVEL_TITLES: Array<{ min: number; title: string }> = [
  { min: 20, title: 'Legend' },
  { min: 14, title: 'Principal' },
  { min: 9, title: 'Architect' },
  { min: 5, title: 'Engineer' },
  { min: 3, title: 'Builder' },
  { min: 1, title: 'Initiate' },
];

export function levelTitle(level: number): string {
  return LEVEL_TITLES.find((entry) => level >= entry.min)?.title ?? 'Initiate';
}

export function getLevelInfo(xp: number): LevelInfo {
  const currentXp = Math.max(0, xp);
  const level = levelFromXp(currentXp);
  const levelStartXp = xpThresholdForLevel(level);
  const nextLevelXp = xpThresholdForLevel(level + 1);
  const xpIntoLevel = currentXp - levelStartXp;
  const xpForNextLevel = nextLevelXp - levelStartXp;
  return {
    level,
    title: levelTitle(level),
    currentXp,
    levelStartXp,
    nextLevelXp,
    xpIntoLevel,
    xpForNextLevel,
    xpNeeded: Math.max(0, nextLevelXp - currentXp),
    percent: xpForNextLevel > 0 ? Math.min(100, (xpIntoLevel / xpForNextLevel) * 100) : 100,
  };
}

/**
 * Correct answer XP = difficulty base + a small combo bonus (max +10).
 * `newCombo` is the streak length including the answer just given.
 */
export function xpForCorrectAnswer(difficulty: Difficulty, newCombo: number): number {
  const base = DIFFICULTY_META[difficulty].xp;
  const comboBonus = Math.min(10, Math.max(0, newCombo - 1) * 2);
  return base + comboBonus;
}

export function accuracyPercent(correct: number, answered: number): number {
  if (answered <= 0) return 0;
  return (correct / answered) * 100;
}

/**
 * Mastery combines accuracy with practice volume: ten correct answers at 100%
 * accuracy reach 100% mastery. A single lucky answer does not.
 */
export function masteryPercent(stat: Pick<CategoryStat, 'correct' | 'answered'> | undefined): number {
  if (!stat || stat.answered <= 0) return 0;
  return Math.min(100, Math.round((stat.correct / Math.max(10, stat.answered)) * 100));
}

export function masteryLabel(percent: number): string {
  if (percent >= 90) return 'Mastered';
  if (percent >= 70) return 'Strong';
  if (percent >= 40) return 'Developing';
  if (percent > 0) return 'Warming up';
  return 'Not started';
}

export interface DayActivity extends DailyActivity {
  label: string;
  isToday: boolean;
}

/** Returns the last `days` local calendar days in chronological order. */
export function getRecentActivity(rows: DailyActivity[], days = 7, now: Date = new Date()): DayActivity[] {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  const result: DayActivity[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = addDays(now, -offset);
    const key = dateKey(date);
    const row = byDate.get(key);
    result.push({
      date: key,
      answered: row?.answered ?? 0,
      correct: row?.correct ?? 0,
      xp: row?.xp ?? 0,
      label: date.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
      isToday: offset === 0,
    });
  }
  return result;
}

export function computeDailyStreak(previous: Progress, now: Date = new Date()): { dailyStreak: number; lastPlayedDate: string } {
  const today = dateKey(now);
  if (previous.lastPlayedDate === today) {
    return { dailyStreak: Math.max(1, previous.dailyStreak), lastPlayedDate: today };
  }
  const yesterday = dateKey(addDays(now, -1));
  if (previous.lastPlayedDate === yesterday) {
    return { dailyStreak: Math.max(1, previous.dailyStreak) + 1, lastPlayedDate: today };
  }
  return { dailyStreak: 1, lastPlayedDate: today };
}
