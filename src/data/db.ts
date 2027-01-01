import Dexie, { type Table } from 'dexie';
import { SEED_QUESTIONS, SEED_VERSION } from './bank';
import type { Question, Difficulty } from './bank/types';
import type { CategoryId } from './categories';

export interface Attempt {
  id?: number;
  questionId: string;
  category: CategoryId;
  difficulty: Difficulty;
  selectedIndex: number;
  correct: boolean;
  mode: string;
  timeMs: number;
  combo: number;
  xp: number;
  createdAt: number;
}

export interface ReviewItem {
  questionId: string;
  misses: number;
  lastMissedAt: number;
  /** Consecutive correct answers since the last miss; removed after two. */
  streakSinceMiss: number;
}

export interface CategoryStat {
  category: CategoryId;
  answered: number;
  correct: number;
}

export interface DailyActivity {
  /** Local date key, YYYY-MM-DD. */
  date: string;
  answered: number;
  correct: number;
  xp: number;
}

export interface Progress {
  id: 'me';
  xp: number;
  totalAnswered: number;
  totalCorrect: number;
  currentStreak: number;
  bestStreak: number;
  dailyStreak: number;
  lastPlayedDate: string;
  dailyGoal: number;
  createdAt: number;
  updatedAt: number;
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export interface NoteSource {
  id: string;
  name: string;
  path: string;
  kind: 'folder' | 'files';
  addedAt: number;
  lastScanAt: number;
  docCount: number;
  wordCount: number;
}

export interface NoteDoc {
  id: string;
  sourceId: string;
  name: string;
  path: string;
  ext: string;
  kind: 'text' | 'pdf' | 'docx' | 'spreadsheet' | 'presentation' | 'database';
  text: string;
  size: number;
  words: number;
  addedAt: number;
}

export interface AchievementRow {
  id: string;
  unlockedAt: number;
}

/** Persisted File System Access API directory handle for one-click rescans. */
export interface FolderHandleRow {
  id?: number;
  name: string;
  handle: FileSystemDirectoryHandle;
}

class CodeVaultDB extends Dexie {
  questions!: Table<Question, string>;
  attempts!: Table<Attempt, number>;
  reviewItems!: Table<ReviewItem, string>;
  categoryStats!: Table<CategoryStat, CategoryId>;
  dailyActivity!: Table<DailyActivity, string>;
  progress!: Table<Progress, 'me'>;
  settings!: Table<SettingRow, string>;
  noteSources!: Table<NoteSource, string>;
  noteDocs!: Table<NoteDoc, string>;
  achievements!: Table<AchievementRow, string>;
  handles!: Table<FolderHandleRow, number>;

  constructor() {
    super('codevault-trivia');
    this.version(1).stores({
      questions: 'id, category, difficulty, source, createdAt, [category+difficulty], [source+category]',
      attempts: '++id, questionId, category, difficulty, correct, createdAt, mode',
      reviewItems: 'questionId, lastMissedAt',
      categoryStats: 'category',
      dailyActivity: 'date',
      progress: 'id',
      settings: 'key',
      noteSources: 'id, lastScanAt',
      noteDocs: 'id, sourceId, name, ext',
      achievements: 'id, unlockedAt',
    });
    this.version(2).stores({
      handles: '++id, name',
    });
  }
}

export const db = new CodeVaultDB();

export function defaultProgress(): Progress {
  const now = Date.now();
  return {
    id: 'me',
    xp: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    currentStreak: 0,
    bestStreak: 0,
    dailyStreak: 0,
    lastPlayedDate: '',
    dailyGoal: 10,
    createdAt: now,
    updatedAt: now,
  };
}

export async function getProgress(): Promise<Progress> {
  const existing = await db.progress.get('me');
  if (existing) return existing;
  const fresh = defaultProgress();
  await db.progress.put(fresh);
  return fresh;
}

let seedInFlight: Promise<void> | null = null;

async function runSeed(): Promise<void> {
  // Single atomic readwrite transaction: IndexedDB serializes overlapping rw
  // transactions (even across tabs / StrictMode double-effects), so the second
  // caller re-reads after the first commits and finds nothing missing.
  await db.transaction('rw', [db.questions, db.settings, db.progress], async () => {
    const versionRow = await db.settings.get('seedVersion');
    const currentVersion = typeof versionRow?.value === 'number' ? versionRow.value : 0;

    const existing = await db.questions.bulkGet(SEED_QUESTIONS.map((question) => question.id));
    const missing = SEED_QUESTIONS.filter((_, index) => !existing[index]);
    if (missing.length > 0) {
      await db.questions.bulkAdd(missing);
    }

    if (currentVersion < SEED_VERSION) {
      await db.settings.put({ key: 'seedVersion', value: SEED_VERSION });
    }

    const progress = await db.progress.get('me');
    if (!progress) await db.progress.put(defaultProgress());
  });
}

/**
 * Idempotent seed: adds any built-in questions that are not already present.
 * Existing rows are left untouched so user edits to core questions survive.
 * Safe under React StrictMode double-effects and concurrent tabs.
 */
export function ensureSeeded(): Promise<void> {
  if (!seedInFlight) {
    seedInFlight = runSeed().catch((err) => {
      seedInFlight = null;
      throw err;
    });
  }
  return seedInFlight;
}

/** Restore the built-in bank to its authored state (used by Settings → Reset). */
export async function restoreSeedBank(): Promise<void> {
  await db.questions.bulkPut(SEED_QUESTIONS);
  await db.settings.put({ key: 'seedVersion', value: SEED_VERSION });
}

/** Remove generated + manual questions and all note documents, keeping progress. */
export async function clearGeneratedData(): Promise<void> {
  const customIds = await db.questions
    .filter((question) => question.source !== 'seed')
    .primaryKeys();
  await db.transaction('rw', [db.questions, db.reviewItems, db.noteSources, db.noteDocs], async () => {
    if (customIds.length > 0) {
      await db.questions.bulkDelete(customIds);
      await db.reviewItems.bulkDelete(customIds);
    }
    await db.noteSources.clear();
    await db.noteDocs.clear();
  });
}
