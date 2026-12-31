import { CATEGORIES, type CategoryId } from '../categories';
import type { Question, SeedQuestion } from './types';
import { computerFundamentalsQuestions } from './computerFundamentals';
import { networkingQuestions } from './networking';
import { informationSystemsQuestions } from './informationSystems';
import { cProgrammingQuestions } from './cProgramming';
import { webProgrammingQuestions } from './webProgramming';
import { databasesQuestions } from './databases';
import { softwareEngineeringQuestions } from './softwareEngineering';
import { systemDesignQuestions } from './systemDesign';
import { devopsCloudQuestions } from './devopsCloud';
import { securityQuestions } from './security';
import { testingQuestions } from './testing';
import { gitToolingQuestions } from './gitTooling';
import { designPatternsQuestions } from './designPatterns';
import { FORGE_BONUS_BY_CATEGORY } from './forgeBonus';
import { HND_PAST_QUESTIONS_BY_CATEGORY } from './hndPastQuestions';

const RAW_BY_CATEGORY: Record<CategoryId, SeedQuestion[]> = {
  'computer-fundamentals': computerFundamentalsQuestions,
  networking: networkingQuestions,
  'information-systems': informationSystemsQuestions,
  'c-programming': cProgrammingQuestions,
  'web-programming': webProgrammingQuestions,
  databases: databasesQuestions,
  'software-engineering': softwareEngineeringQuestions,
  'system-design': systemDesignQuestions,
  'devops-cloud': devopsCloudQuestions,
  security: securityQuestions,
  testing: testingQuestions,
  'git-tooling': gitToolingQuestions,
  'design-patterns': designPatternsQuestions,
};

/** Bump when seed content changes so the database can re-sync the built-in bank. */
export const SEED_VERSION = 3;

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Small deterministic PRNG so option order is stable across builds. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Authoring files keep the correct answer near the top for readability. At build
 * time we deterministically shuffle each question's options so the shipped bank
 * has a balanced answer-position distribution.
 */
function shuffleSeed(question: SeedQuestion, seed: number): SeedQuestion {
  const options = [...question.options];
  const random = mulberry32(seed);
  for (let i = options.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  const correct = question.options[question.answer];
  return {
    ...question,
    options: options as [string, string, string, string],
    answer: options.indexOf(correct) as 0 | 1 | 2 | 3,
  };
}

export const CORE_SEED_QUESTIONS: Question[] = CATEGORIES.flatMap((category) =>
  RAW_BY_CATEGORY[category.id].map((raw, index) => {
    const id = `seed-${category.id}-${String(index + 1).padStart(3, '0')}`;
    const question = shuffleSeed(raw, hashString(id));
    return {
      ...question,
      id,
      category: category.id,
      source: 'seed' as const,
      createdAt: 0,
      timesSeen: 0,
      timesCorrect: 0,
    };
  }),
);

/**
 * Additional curated questions are keyed by a hash of category + prompt, so
 * appending questions never renumbers existing IDs or invalidates saved attempts.
 */
export const BONUS_QUESTIONS: Question[] = CATEGORIES.flatMap((category) =>
  (FORGE_BONUS_BY_CATEGORY[category.id] ?? []).map((raw) => {
    const id = `seed-bonus-${category.id}-${hashString(raw.prompt.trim().toLowerCase()).toString(36)}`;
    const question = shuffleSeed(raw, hashString(id));
    return {
      ...question,
      id,
      category: category.id,
      source: 'seed' as const,
      createdAt: 0,
      timesSeen: 0,
      timesCorrect: 0,
    };
  }),
);

/** Curated MCQs transcribed and answer-verified from HND past-question papers. */
export const HND_QUESTIONS: Question[] = CATEGORIES.flatMap((category) =>
  (HND_PAST_QUESTIONS_BY_CATEGORY[category.id] ?? []).map((raw) => {
    const id = `seed-hnd-${category.id}-${hashString(raw.prompt.trim().toLowerCase()).toString(36)}`;
    const question = shuffleSeed(raw, hashString(id));
    return {
      ...question,
      id,
      category: category.id,
      source: 'seed' as const,
      createdAt: 0,
      timesSeen: 0,
      timesCorrect: 0,
    };
  }),
);

/** Full built-in bank: 468 core + 524 merged bonus + verified HND past questions. */
export const SEED_QUESTIONS: Question[] = [...CORE_SEED_QUESTIONS, ...BONUS_QUESTIONS, ...HND_QUESTIONS];

export const SEED_BY_ID: Record<string, Question> = Object.fromEntries(
  SEED_QUESTIONS.map((question) => [question.id, question]),
);

export function countByCategory(): Record<CategoryId, number> {
  return Object.fromEntries(
    CATEGORIES.map((category) => [
      category.id,
      SEED_QUESTIONS.filter((question) => question.category === category.id).length,
    ]),
  ) as Record<CategoryId, number>;
}

export function countByDifficulty(): Record<string, number> {
  return SEED_QUESTIONS.reduce<Record<string, number>>((acc, question) => {
    acc[question.difficulty] = (acc[question.difficulty] ?? 0) + 1;
    return acc;
  }, {});
}
