import type { CategoryId } from '../categories';

export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export const DIFFICULTIES: Difficulty[] = ['beginner', 'intermediate', 'advanced', 'expert'];

export interface SeedQuestion {
  difficulty: Difficulty;
  prompt: string;
  options: [string, string, string, string];
  /** Index into `options` of the single correct answer. */
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

export type QuestionSource = 'seed' | 'notes' | 'manual';

export type GenerationEngine = 'llm' | 'local';

export interface Question extends SeedQuestion {
  id: string;
  category: CategoryId;
  source: QuestionSource;
  /** Human-readable origin, e.g. "notes/algorithms.pdf". */
  sourceNote?: string;
  /** Note source id for questions generated from a scanned folder. */
  sourceId?: string;
  createdAt: number;
  timesSeen: number;
  timesCorrect: number;
  engine?: GenerationEngine;
}

export const DIFFICULTY_META: Record<
  Difficulty,
  { label: string; short: string; xp: number; color: string }
> = {
  beginner: { label: 'Beginner', short: 'B', xp: 10, color: '#34d399' },
  intermediate: { label: 'Intermediate', short: 'I', xp: 15, color: '#38bdf8' },
  advanced: { label: 'Advanced', short: 'A', xp: 20, color: '#a78bfa' },
  expert: { label: 'Expert', short: 'E', xp: 30, color: '#fb7185' },
};
