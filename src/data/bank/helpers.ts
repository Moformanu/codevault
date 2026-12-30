import type { Difficulty, SeedQuestion } from './types';

/**
 * Tiny authoring helper. Keeps the question files readable while preserving
 * tuple typing for the four options and the literal answer index.
 */
export function q(
  difficulty: Difficulty,
  prompt: string,
  options: [string, string, string, string],
  answer: 0 | 1 | 2 | 3,
  explanation: string,
): SeedQuestion {
  return { difficulty, prompt, options, answer, explanation };
}
