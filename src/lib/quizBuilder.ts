import { db } from '../data/db';
import type { Question } from '../data/bank/types';
import { CATEGORIES, type CategoryId } from '../data/categories';
import type { Difficulty } from '../data/bank/types';
import { dateKey, hashString, mulberry32, shuffle } from './utils';

export type SessionMode =
  | 'quick'
  | 'category'
  | 'difficulty'
  | 'notes'
  | 'timed'
  | 'survival'
  | 'review'
  | 'daily';

export interface SessionConfig {
  mode: SessionMode;
  title: string;
  subtitle?: string;
  category?: CategoryId;
  difficulty?: Difficulty;
  count?: number;
  timeLimitSec?: number;
  lives?: number;
}

/** Shuffle options for one quiz run and remap the correct answer index. */
export function prepareQuestion(question: Question, random: () => number = Math.random): Question {
  const correct = question.options[question.answer];
  const options = shuffle(question.options, random);
  return {
    ...question,
    options: options as [string, string, string, string],
    answer: options.indexOf(correct) as 0 | 1 | 2 | 3,
  };
}

export function quickPlayConfig(): SessionConfig {
  return {
    mode: 'quick',
    title: 'Quick Play',
    subtitle: 'Ten random questions from across the entire engineering universe.',
    count: 10,
  };
}

export function timedRushConfig(): SessionConfig {
  return {
    mode: 'timed',
    title: 'Timed Rush',
    subtitle: 'Ten questions. Ninety seconds. No overthinking.',
    count: 10,
    timeLimitSec: 90,
  };
}

export function survivalConfig(): SessionConfig {
  return {
    mode: 'survival',
    title: 'Endless Survival',
    subtitle: 'Three lives. Answer until the streak breaks — or the bank runs dry.',
    lives: 3,
  };
}

export function notesModeConfig(): SessionConfig {
  return {
    mode: 'notes',
    title: 'From My Notes',
    subtitle: 'Questions distilled from the documents you scanned.',
    count: 10,
  };
}

export function reviewConfig(): SessionConfig {
  return {
    mode: 'review',
    title: 'Review Mistakes',
    subtitle: 'Turn every miss into a memory. Two correct answers retire a card.',
    count: 20,
  };
}

export function dailyConfig(): SessionConfig {
  const label = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return {
    mode: 'daily',
    title: `Daily Challenge · ${label}`,
    subtitle: 'Ten categories. One question each. A fresh set every day.',
    count: 10,
  };
}

export function categoryConfig(category: CategoryId, categoryName: string): SessionConfig {
  return {
    mode: 'category',
    title: categoryName,
    subtitle: 'Ten questions focused on this domain.',
    category,
    count: 10,
  };
}

export function difficultyConfig(difficulty: Difficulty, label: string): SessionConfig {
  return {
    mode: 'difficulty',
    title: `${label} Tier`,
    subtitle: `Ten ${label.toLowerCase()}-level questions from every category.`,
    difficulty,
    count: 10,
  };
}

async function buildDailyChallenge(all: Question[]): Promise<Question[]> {
  const day = dateKey();
  const random = mulberry32(hashString(`daily-${day}`));
  const seedQuestions = all.filter((question) => question.source === 'seed');
  const categoryOrder = shuffle(
    CATEGORIES.map((category) => category.id),
    random,
  ).slice(0, 10);
  const picked: Question[] = [];
  for (const category of categoryOrder) {
    const pool = seedQuestions.filter((question) => question.category === category);
    if (pool.length === 0) continue;
    picked.push(pool[Math.floor(random() * pool.length)]);
  }
  return picked;
}

export async function buildQuiz(config: SessionConfig): Promise<Question[]> {
  const all = await db.questions.toArray();
  const random = Math.random;

  if (config.mode === 'daily') {
    return (await buildDailyChallenge(all)).map((question) => prepareQuestion(question, random));
  }

  if (config.mode === 'review') {
    const reviewItems = await db.reviewItems.toArray();
    reviewItems.sort((a, b) => b.lastMissedAt - a.lastMissedAt);
    const byId = new Map(all.map((question) => [question.id, question]));
    const questions = reviewItems
      .map((item) => byId.get(item.questionId))
      .filter((question): question is Question => Boolean(question))
      .slice(0, config.count ?? 20);
    return questions.map((question) => prepareQuestion(question, random));
  }

  let pool = all;
  if (config.mode === 'notes') {
    pool = pool.filter((question) => question.source === 'notes');
  }
  if (config.category) {
    pool = pool.filter((question) => question.category === config.category);
  }
  if (config.difficulty) {
    pool = pool.filter((question) => question.difficulty === config.difficulty);
  }

  const shuffled = shuffle(pool, random);
  const limit = config.mode === 'survival' ? shuffled.length : config.count ?? 10;
  return shuffled.slice(0, limit).map((question) => prepareQuestion(question, random));
}
