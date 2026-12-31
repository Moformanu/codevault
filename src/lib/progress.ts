import {
  db, defaultProgress, getProgress,
  type AchievementRow, type Attempt, type CategoryStat, type DailyActivity,
  type NoteDoc, type NoteSource, type Progress, type ReviewItem,
} from '../data/db';
import type { Question } from '../data/bank/types';
import {
  ACHIEVEMENTS,
  isAchievementComplete,
  type AchievementContext,
  type AchievementDef,
} from './achievements';
import { computeDailyStreak, xpForCorrectAnswer } from './scoring';
import { dateKey } from './utils';
import { useUIStore } from '../store/uiStore';

export interface RecordAnswerInput {
  question: Question;
  selectedIndex: number;
  correct: boolean;
  mode: string;
  timeMs: number;
  /** Correct-answer streak including this answer. */
  combo: number;
  xp: number;
}

export interface RecordAnswerResult {
  progress: Progress;
  newAchievements: AchievementDef[];
}

export async function getAchievementContext(): Promise<AchievementContext> {
  const [progress, categoryStats, noteSourceCount, noteQuestionCount] = await Promise.all([
    getProgress(),
    db.categoryStats.toArray(),
    db.noteSources.count(),
    db.questions.where('source').equals('notes').count(),
  ]);
  return { progress, categoryStats, noteSourceCount, noteQuestionCount };
}

/** Evaluates all achievements and persists newly unlocked ones. */
export async function checkAchievements(): Promise<AchievementDef[]> {
  const context = await getAchievementContext();
  const existing = await db.achievements.toArray();
  const unlockedIds = new Set(existing.map((row) => row.id));
  const newlyUnlocked: AchievementDef[] = [];
  const rows: Array<{ id: string; unlockedAt: number }> = [];

  for (const achievement of ACHIEVEMENTS) {
    if (unlockedIds.has(achievement.id)) continue;
    if (!isAchievementComplete(achievement, context)) continue;
    rows.push({ id: achievement.id, unlockedAt: Date.now() });
    newlyUnlocked.push(achievement);
  }

  if (rows.length > 0) {
    await db.achievements.bulkPut(rows);
    const pushToast = useUIStore.getState().pushToast;
    for (const achievement of newlyUnlocked) {
      pushToast(
        {
          title: 'Achievement unlocked',
          message: `${achievement.name} — ${achievement.description}`,
          variant: 'achievement',
        },
        5200,
      );
    }
  }
  return newlyUnlocked;
}

/**
 * Persists one answer and updates every derived counter atomically.
 * The review queue removes an item after two consecutive correct answers.
 */
export async function recordAnswer(input: RecordAnswerInput): Promise<RecordAnswerResult> {
  const { question, selectedIndex, correct, mode, timeMs, combo, xp } = input;
  const now = Date.now();
  let updatedProgress: Progress = defaultProgress();

  await db.transaction(
    'rw',
    [db.attempts, db.progress, db.categoryStats, db.dailyActivity, db.reviewItems, db.questions],
    async () => {
      const attempt: Attempt = {
        questionId: question.id,
        category: question.category,
        difficulty: question.difficulty,
        selectedIndex,
        correct,
        mode,
        timeMs: Math.max(0, Math.round(timeMs)),
        combo,
        xp,
        createdAt: now,
      };
      await db.attempts.add(attempt);

      const previous = await getProgress();
      const daily = computeDailyStreak(previous, new Date(now));
      const currentStreak = correct ? previous.currentStreak + 1 : 0;
      updatedProgress = {
        ...previous,
        xp: previous.xp + xp,
        totalAnswered: previous.totalAnswered + 1,
        totalCorrect: previous.totalCorrect + (correct ? 1 : 0),
        currentStreak,
        bestStreak: Math.max(previous.bestStreak, currentStreak),
        dailyStreak: daily.dailyStreak,
        lastPlayedDate: daily.lastPlayedDate,
        updatedAt: now,
      };
      await db.progress.put(updatedProgress);

      const categoryStat: CategoryStat = (await db.categoryStats.get(question.category)) ?? {
        category: question.category,
        answered: 0,
        correct: 0,
      };
      await db.categoryStats.put({
        ...categoryStat,
        answered: categoryStat.answered + 1,
        correct: categoryStat.correct + (correct ? 1 : 0),
      });

      const day = dateKey(new Date(now));
      const dailyRow = (await db.dailyActivity.get(day)) ?? { date: day, answered: 0, correct: 0, xp: 0 };
      await db.dailyActivity.put({
        ...dailyRow,
        answered: dailyRow.answered + 1,
        correct: dailyRow.correct + (correct ? 1 : 0),
        xp: dailyRow.xp + xp,
      });

      const storedQuestion = await db.questions.get(question.id);
      if (storedQuestion) {
        await db.questions.update(question.id, {
          timesSeen: (storedQuestion.timesSeen ?? 0) + 1,
          timesCorrect: (storedQuestion.timesCorrect ?? 0) + (correct ? 1 : 0),
        });
      }

      const reviewItem = await db.reviewItems.get(question.id);
      if (correct) {
        if (reviewItem) {
          const streak = (reviewItem.streakSinceMiss ?? 0) + 1;
          if (streak >= 2) {
            await db.reviewItems.delete(question.id);
          } else {
            await db.reviewItems.put({ ...reviewItem, streakSinceMiss: streak });
          }
        }
      } else {
        await db.reviewItems.put({
          questionId: question.id,
          misses: (reviewItem?.misses ?? 0) + 1,
          lastMissedAt: now,
          streakSinceMiss: 0,
        });
      }
    },
  );

  const newAchievements = await checkAchievements();
  return { progress: updatedProgress, newAchievements };
}

export async function resetProgress(): Promise<void> {
  await db.transaction(
    'rw',
    [db.attempts, db.progress, db.categoryStats, db.dailyActivity, db.reviewItems, db.achievements, db.questions],
    async () => {
      await db.attempts.clear();
      await db.categoryStats.clear();
      await db.dailyActivity.clear();
      await db.reviewItems.clear();
      await db.achievements.clear();
      await db.progress.clear();
      await db.progress.put(defaultProgress());
      await db.questions.toCollection().modify({ timesSeen: 0, timesCorrect: 0 });
    },
  );
}

export interface BackupSnapshot {
  app: string;
  version: number;
  exportedAt?: string;
  progress?: Progress;
  categoryStats?: CategoryStat[];
  dailyActivity?: DailyActivity[];
  achievements?: AchievementRow[];
  customQuestions?: Question[];
  noteSources?: NoteSource[];
  noteDocs?: NoteDoc[];
  attempts?: Attempt[];
  reviewItems?: ReviewItem[];
}

export async function exportBackup(): Promise<string> {
  const [
    progress,
    categoryStats,
    dailyActivity,
    achievements,
    customQuestions,
    noteSources,
    noteDocs,
    attempts,
    reviewItems,
  ] = await Promise.all([
    getProgress(),
    db.categoryStats.toArray(),
    db.dailyActivity.toArray(),
    db.achievements.toArray(),
    db.questions.filter((question) => question.source !== 'seed').toArray(),
    db.noteSources.toArray(),
    db.noteDocs.toArray(),
    db.attempts.toArray(),
    db.reviewItems.toArray(),
  ]);
  return JSON.stringify(
    {
      app: 'CodeVault',
      version: 2,
      exportedAt: new Date().toISOString(),
      progress,
      categoryStats,
      dailyActivity,
      achievements,
      customQuestions,
      noteSources,
      noteDocs,
      attempts,
      reviewItems,
    },
    null,
    2,
  );
}

/** Restore a JSON snapshot produced by exportBackup(). Built-in seed questions are left intact. */
export async function importBackup(raw: string): Promise<void> {
  let data: BackupSnapshot;
  try {
    data = JSON.parse(raw) as BackupSnapshot;
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!data || data.app !== 'CodeVault' || typeof data !== 'object') {
    throw new Error('That file is not a CodeVault backup.');
  }
  const arrayFields = ['categoryStats', 'dailyActivity', 'achievements', 'customQuestions', 'noteSources', 'noteDocs', 'attempts', 'reviewItems'] as const;
  for (const field of arrayFields) {
    if (data[field] !== undefined && !Array.isArray(data[field])) {
      throw new Error(`Backup field "${field}" is invalid.`);
    }
  }

  await db.transaction(
    'rw',
    [db.progress, db.categoryStats, db.dailyActivity, db.achievements, db.questions, db.reviewItems, db.noteSources, db.noteDocs, db.attempts],
    async () => {
      await db.attempts.clear();
      await db.reviewItems.clear();
      await db.categoryStats.clear();
      await db.dailyActivity.clear();
      await db.achievements.clear();
      await db.noteSources.clear();
      await db.noteDocs.clear();
      await db.questions.filter((question) => question.source !== 'seed').delete();

      if (data.progress) await db.progress.put({ ...defaultProgress(), ...data.progress, id: 'me' });
      else await db.progress.put(defaultProgress());
      if (data.categoryStats?.length) await db.categoryStats.bulkPut(data.categoryStats);
      if (data.dailyActivity?.length) await db.dailyActivity.bulkPut(data.dailyActivity);
      if (data.achievements?.length) await db.achievements.bulkPut(data.achievements);
      if (data.customQuestions?.length) await db.questions.bulkPut(data.customQuestions);
      if (data.noteSources?.length) await db.noteSources.bulkPut(data.noteSources);
      if (data.noteDocs?.length) await db.noteDocs.bulkPut(data.noteDocs);
      if (data.attempts?.length) await db.attempts.bulkPut(data.attempts);
      if (data.reviewItems?.length) await db.reviewItems.bulkPut(data.reviewItems);
    },
  );
}

/** XP that a correct answer will award, exported for UI previews and tests. */
export function previewXp(question: Question, comboAfter: number): number {
  return xpForCorrectAnswer(question.difficulty, comboAfter);
}
