import { CATEGORIES, isCategoryId, type CategoryId } from '../data/categories';
import { DIFFICULTIES, type Difficulty } from '../data/bank/types';
import { hashString, mulberry32, shuffle, truncate } from './utils';

export interface LLMConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export const DEFAULT_LLM_CONFIG: LLMConfig = {
  baseUrl: import.meta.env.VITE_DEFAULT_LLM_BASE_URL || '',
  apiKey: '',
  model: import.meta.env.VITE_DEFAULT_LLM_MODEL || '',
  temperature: 0.2,
};

export interface GeneratedQuestion {
  prompt: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
  difficulty: Difficulty;
  category: CategoryId;
}

export type GenerationEngine = 'llm' | 'local';

export interface GenerationInput {
  text: string;
  fileName: string;
  count: number;
  difficulty: Difficulty | 'mixed';
  category: CategoryId | 'auto';
  config: LLMConfig;
  engine: GenerationEngine;
  signal?: AbortSignal;
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

export class LLMError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LLMError';
  }
}

/** Accept base URLs with or without a trailing slash or `/chat/completions`. */
export function normalizeBaseUrl(baseUrl: string): string {
  let value = (baseUrl || '').trim().replace(/\/+$/, '');
  if (value.endsWith('/chat/completions')) {
    value = value.slice(0, -'/chat/completions'.length);
  }
  return value;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function testLLMConnection(config: LLMConfig): Promise<ConnectionTestResult> {
  const root = normalizeBaseUrl(config.baseUrl);
  if (!root) return { ok: false, message: 'Enter an API base URL first.' };
  try {
    const response = await fetchWithTimeout(
      `${root}/models`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
        },
      },
      15_000,
    );
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 180);
      return {
        ok: false,
        message: `Endpoint answered ${response.status}${detail ? `: ${detail}` : ''}`,
      };
    }
    const payload = (await response.json()) as { data?: Array<{ id?: string }> };
    const models = Array.isArray(payload.data)
      ? payload.data.map((model) => model.id).filter((id): id is string => Boolean(id))
      : [];
    return {
      ok: true,
      message: models.length
        ? `Connected. ${models.length} model${models.length === 1 ? '' : 's'} available.`
        : 'Connected to an OpenAI-compatible endpoint.',
      models,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `Could not reach the endpoint (${message}). For Ollama, allow this origin with OLLAMA_ORIGINS.`,
    };
  }
}

const SYSTEM_PROMPT = `You are a senior software engineering instructor and assessment writer. Your job is to turn the user's own study notes into accurate, high-quality multiple-choice questions.

RULES
1. Use ONLY facts supported by the supplied notes. Never invent facts, APIs, numbers or claims that are not in the notes.
2. Write self-contained questions. Do not say "according to the passage" or refer to "the text".
3. Each question has exactly four options and exactly one correct answer.
4. Distractors must be plausible, similar in style/length and clearly wrong to an expert. No "all of the above", "none of the above" or joke options.
5. Avoid ambiguous, negatively phrased or trick questions. Test understanding, not trivia about wording.
6. Include a concise explanation (1-3 sentences) saying why the answer is correct and, when useful, why a tempting distractor is wrong.
7. If the notes contain code, preserve code identifiers and syntax in backticks.
8. Difficulty must be one of: beginner, intermediate, advanced, expert. Category must be one of the category ids provided.
9. Return ONLY valid JSON. No markdown fences, no commentary.

OUTPUT SHAPE
{"questions":[{"prompt":"...","options":["...","...","...","..."],"answer":0,"explanation":"...","difficulty":"intermediate","category":"networking"}]}
"answer" is the zero-based index of the correct option.`;

function buildUserPrompt(input: GenerationInput): string {
  const categoryList = CATEGORIES.map((category) => `${category.id} (${category.name})`).join(', ');
  const difficultyRule =
    input.difficulty === 'mixed'
      ? 'Use a balanced mix of beginner, intermediate, advanced and expert, appropriate to the depth of the notes.'
      : `Use difficulty "${input.difficulty}" for every question.`;
  const categoryRule =
    input.category === 'auto'
      ? 'Choose the single best-fitting category for each question from the list.'
      : `Use category "${input.category}" for every question.`;
  const excerpt = sampleExcerpt(input.text, 9000);
  return [
    `Source file: ${input.fileName}`,
    `Create exactly ${input.count} high-quality multiple-choice question${input.count === 1 ? '' : 's'} from the notes below.`,
    difficultyRule,
    categoryRule,
    `Allowed categories: ${categoryList}.`,
    'Return the JSON object described in the system message.',
    '',
    '--- NOTES START ---',
    excerpt,
    '--- NOTES END ---',
  ].join('\n');
}

/** Keep the most useful parts of a long document within a prompt budget. */
export function sampleExcerpt(text: string, maxChars: number): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= maxChars) return normalized;

  const paragraphs = normalized.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  if (paragraphs.length <= 3) {
    const head = Math.floor(maxChars * 0.6);
    const tail = maxChars - head - 40;
    return `${normalized.slice(0, head)}\n\n[...middle omitted...]\n\n${normalized.slice(-tail)}`;
  }

  const headBudget = Math.floor(maxChars * 0.42);
  const tailBudget = Math.floor(maxChars * 0.28);
  const middleBudget = maxChars - headBudget - tailBudget - 120;
  let head = '';
  let index = 0;
  while (index < paragraphs.length && head.length + paragraphs[index].length < headBudget) {
    head += `${head ? '\n\n' : ''}${paragraphs[index]}`;
    index += 1;
  }
  let tail = '';
  let tailIndex = paragraphs.length - 1;
  while (tailIndex > index && tail.length + paragraphs[tailIndex].length < tailBudget) {
    tail = `${paragraphs[tailIndex]}${tail ? '\n\n' : ''}${tail}`;
    tailIndex -= 1;
  }
  const middleCandidates = paragraphs.slice(index, tailIndex + 1);
  let middle = '';
  if (middleCandidates.length > 0) {
    const step = Math.max(1, Math.floor(middleCandidates.length / 4));
    for (let i = 0; i < middleCandidates.length; i += step) {
      const next = middleCandidates[i];
      if (middle.length + next.length > middleBudget) break;
      middle += `${middle ? '\n\n' : ''}${next}`;
    }
  }
  return [head, middle, tail].filter(Boolean).join('\n\n[...excerpt...]\n\n');
}

/** Extract a JSON object or array even when a model wraps it in fences or prose. */
export function parseJsonLoose(raw: string): unknown {
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // fall through to bracket extraction
  }

  const objectStart = cleaned.indexOf('{');
  const objectEnd = cleaned.lastIndexOf('}');
  if (objectStart !== -1 && objectEnd > objectStart) {
    try {
      return JSON.parse(cleaned.slice(objectStart, objectEnd + 1));
    } catch {
      // try array next
    }
  }
  const arrayStart = cleaned.indexOf('[');
  const arrayEnd = cleaned.lastIndexOf(']');
  if (arrayStart !== -1 && arrayEnd > arrayStart) {
    return JSON.parse(cleaned.slice(arrayStart, arrayEnd + 1));
  }
  throw new LLMError('The model response did not contain valid JSON.');
}

function coerceAnswer(raw: Record<string, unknown>, options: string[]): number | null {
  const value = raw.answer ?? raw.correctIndex ?? raw.correct ?? raw.correct_answer;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 3) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^[0-3]$/.test(trimmed)) return Number(trimmed);
    if (/^[A-Da-d]$/.test(trimmed)) return trimmed.toUpperCase().charCodeAt(0) - 65;
    const matchIndex = options.findIndex((option) => option.toLowerCase() === trimmed.toLowerCase());
    if (matchIndex >= 0) return matchIndex;
  }
  return null;
}

export function normalizeGeneratedQuestion(
  raw: unknown,
  fallbackDifficulty: Difficulty,
  fallbackCategory: CategoryId,
): GeneratedQuestion | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const prompt = typeof item.prompt === 'string' ? item.prompt.trim() : typeof item.question === 'string' ? item.question.trim() : '';
  if (prompt.length < 12) return null;

  if (!Array.isArray(item.options) || item.options.length !== 4) return null;
  const options = item.options.map((option) => String(option ?? '').trim());
  if (options.some((option) => option.length === 0 || option.length > 420)) return null;
  if (new Set(options.map((option) => option.toLowerCase())).size !== 4) return null;

  const answer = coerceAnswer(item, options);
  if (answer === null) return null;

  const explanation = typeof item.explanation === 'string' ? item.explanation.trim() : '';
  if (explanation.length < 12) return null;

  const rawDifficulty = typeof item.difficulty === 'string' ? item.difficulty.toLowerCase() : '';
  const difficulty = (DIFFICULTIES as string[]).includes(rawDifficulty)
    ? (rawDifficulty as Difficulty)
    : fallbackDifficulty;
  const rawCategory = typeof item.category === 'string' ? item.category.toLowerCase() : '';
  const category = isCategoryId(rawCategory) ? rawCategory : fallbackCategory;

  return {
    prompt,
    options: options as [string, string, string, string],
    answer: answer as 0 | 1 | 2 | 3,
    explanation,
    difficulty,
    category,
  };
}

export async function generateWithLLM(input: GenerationInput): Promise<GeneratedQuestion[]> {
  const root = normalizeBaseUrl(input.config.baseUrl);
  if (!root) throw new LLMError('No API base URL configured.');
  if (!input.config.model.trim()) throw new LLMError('No model name configured.');

  let response: Response;
  try {
    response = await fetchWithTimeout(
      `${root}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(input.config.apiKey ? { Authorization: `Bearer ${input.config.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: input.config.model,
          temperature: input.config.temperature,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: buildUserPrompt(input) },
          ],
        }),
      },
      120_000,
      input.signal,
    );
  } catch (error) {
    if (input.signal?.aborted) throw new LLMError('Generation was cancelled.');
    const message = error instanceof Error ? error.message : String(error);
    throw new LLMError(
      `Could not reach the LLM endpoint. Check the base URL, that the model is running, and CORS settings. If this app is served over HTTPS, a local http://localhost endpoint is blocked by the browser — switch to the Offline extractor or use an HTTPS endpoint. (${message})`,
    );
  }

  if (!response.ok) {
    const detail = (await response.text().catch(() => '')).slice(0, 400);
    throw new LLMError(`The LLM endpoint returned ${response.status}. ${detail}`.trim());
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  const rawText = Array.isArray(content)
    ? content.map((part) => part.text ?? '').join('')
    : content ?? '';
  if (!rawText.trim()) throw new LLMError('The LLM returned an empty response.');

  const parsed = parseJsonLoose(rawText);
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { questions?: unknown[] }).questions)
      ? ((parsed as { questions: unknown[] }).questions)
      : [];

  const fallbackDifficulty: Difficulty = input.difficulty === 'mixed' ? 'intermediate' : input.difficulty;
  const fallbackCategory: CategoryId = input.category === 'auto' ? 'software-engineering' : input.category;
  const seen = new Set<string>();
  const questions: GeneratedQuestion[] = [];

  for (const item of list) {
    const normalized = normalizeGeneratedQuestion(item, fallbackDifficulty, fallbackCategory);
    if (!normalized) continue;
    const key = normalized.prompt.toLowerCase().replace(/\s+/g, ' ').trim();
    if (seen.has(key)) continue;
    seen.add(key);
    questions.push(normalized);
  }

  if (questions.length === 0) {
    throw new LLMError('The model responded, but none of its questions passed validation. Try a larger model or fewer questions.');
  }
  return questions.slice(0, input.count);
}

// ── Offline extractor ─────────────────────────────────────────────────────

const STOP_WORDS = new Set(
  'a an the and or but if then else when while for to of in on at by with from into over under again further once here there all any both each few more most other some such no nor not only own same so than too very can will just should now this that these those it its is are was were be been being have has had do does did doing would could may might must shall about above after before between through during without within across per via use used using also which who whom whose what where why how because as until against among around'.split(
    ' ',
  ),
);

interface Fact {
  term: string;
  predicate: string;
  sentence: string;
}

function cleanForExtraction(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/[*_>~`]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.replace(/\s+/g, ' ').trim())
    .filter((sentence) => sentence.length >= 45 && sentence.length <= 320)
    .filter((sentence) => !/^https?:\/\//i.test(sentence))
    .filter((sentence) => !/^(function|const|let|var|class|import|export|SELECT|INSERT|UPDATE|CREATE|def|return)\b/i.test(sentence));
}

function stripEndPunctuation(value: string): string {
  return value.replace(/[.;:,]+$/, '').trim();
}

function extractFacts(sentences: string[]): Fact[] {
  const facts: Fact[] = [];
  const seenTerms = new Set<string>();
  const definitionPattern = /^(.{3,64}?)\s+(?:is|are|refers to|means|describes|represents|defines)\s+(.{24,220})$/i;
  const pronounStart = /^(this|that|it|there|these|those|which|who|what|he|she|they|we|you|i)\b/i;

  for (const sentence of sentences) {
    const body = stripEndPunctuation(sentence);
    const match = body.match(definitionPattern);
    if (!match) continue;
    const term = match[1].replace(/^[,;:(-]+|[,;:)-]+$/g, '').trim();
    const predicate = match[2].trim();
    if (term.length < 3 || pronounStart.test(term) || predicate.length < 20) continue;
    if (/\b(not|never|no)\b/i.test(predicate.slice(0, 8))) continue;
    const key = term.toLowerCase();
    if (seenTerms.has(key)) continue;
    seenTerms.add(key);
    facts.push({ term, predicate, sentence });
  }
  return facts;
}

function extractTerms(text: string): string[] {
  const counts = new Map<string, number>();
  const add = (raw: string) => {
    const term = raw.trim().replace(/^[-'"(]+|[-'".,;:)]+$/g, '');
    if (term.length < 3 || term.length > 34) return;
    if (STOP_WORDS.has(term.toLowerCase())) return;
    if (!/[A-Za-z]/.test(term)) return;
    counts.set(term, (counts.get(term) || 0) + 1);
  };

  for (const match of text.matchAll(/`([^`\n]{2,34})`/g)) add(match[1]);
  for (const match of text.matchAll(/\b([A-Z][A-Za-z0-9.+#-]{2,}(?:\s+[A-Z][A-Za-z0-9.+#-]{2,}){0,2})\b/g)) add(match[1]);
  for (const match of text.matchAll(/\b([A-Za-z][A-Za-z0-9.+#-]{3,24})\b/g)) add(match[1]);

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .map(([term]) => term)
    .slice(0, 24);
}

function makeClozeSentence(sentence: string, terms: string[]): { cloze: string; term: string } | null {
  const sorted = [...terms].sort((a, b) => b.length - a.length);
  for (const term of sorted) {
    const index = sentence.toLowerCase().indexOf(term.toLowerCase());
    if (index < 0) continue;
    const original = sentence.slice(index, index + term.length);
    if (original.length < 3) continue;
    const cloze = `${sentence.slice(0, index)}_____${sentence.slice(index + term.length)}`;
    return { cloze, term: original };
  }
  return null;
}

function shuffleGeneratedOptions(
  prompt: string,
  correct: string,
  distractors: string[],
  explanation: string,
  difficulty: Difficulty,
  category: CategoryId,
): GeneratedQuestion | null {
  const uniqueDistractors: string[] = [];
  const seen = new Set([correct.toLowerCase()]);
  for (const distractor of distractors) {
    const cleaned = truncate(distractor, 220).trim();
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
    seen.add(cleaned.toLowerCase());
    uniqueDistractors.push(cleaned);
    if (uniqueDistractors.length === 3) break;
  }
  if (uniqueDistractors.length < 3) return null;
  const options = shuffle(
    [truncate(correct, 220), ...uniqueDistractors],
    mulberry32(hashString(prompt)),
  );
  return {
    prompt,
    options: options as [string, string, string, string],
    answer: options.indexOf(truncate(correct, 220)) as 0 | 1 | 2 | 3,
    explanation,
    difficulty,
    category,
  };
}

/**
 * Fully offline fallback: extracts definition-like statements and cloze questions
 * from the notes without any network call. Quality is lower than a strong LLM,
 * so the UI labels these as “Offline extractor” and recommends an LLM for depth.
 */
export function generateLocally(input: GenerationInput): GeneratedQuestion[] {
  const clean = cleanForExtraction(input.text);
  const sentences = splitSentences(clean);
  if (sentences.length === 0) return [];

  const difficulty: Difficulty = input.difficulty === 'mixed' ? 'intermediate' : input.difficulty;
  const category: CategoryId = input.category === 'auto' ? 'software-engineering' : input.category;
  const facts = extractFacts(sentences);
  const results: GeneratedQuestion[] = [];
  const seenPrompts = new Set<string>();

  if (facts.length >= 4) {
    for (let i = 0; i < facts.length && results.length < input.count; i += 1) {
      const fact = facts[i];
      const distractors = facts
        .filter((_, index) => index !== i)
        .sort((a, b) => Math.abs(b.predicate.length - fact.predicate.length) - Math.abs(a.predicate.length - fact.predicate.length))
        .slice(0, 3)
        .map((other) => other.predicate);
      const prompt = `According to your notes, what is stated about “${truncate(fact.term, 60)}”?`;
      if (seenPrompts.has(prompt.toLowerCase())) continue;
      const question = shuffleGeneratedOptions(
        prompt,
        fact.predicate,
        distractors,
        `Your notes state: “${truncate(fact.sentence, 300)}”`,
        difficulty,
        category,
      );
      if (question) {
        results.push(question);
        seenPrompts.add(prompt.toLowerCase());
      }
    }
  }

  if (results.length < input.count) {
    const terms = extractTerms(input.text);
    if (terms.length >= 4) {
      for (const sentence of sentences) {
        if (results.length >= input.count) break;
        const cloze = makeClozeSentence(sentence, terms);
        if (!cloze) continue;
        const prompt = `Which term completes this statement from your notes?\n\n“${truncate(cloze.cloze, 280)}”`;
        if (seenPrompts.has(prompt.toLowerCase())) continue;
        const distractors = terms.filter((term) => term.toLowerCase() !== cloze.term.toLowerCase());
        const question = shuffleGeneratedOptions(
          prompt,
          cloze.term,
          distractors,
          `The original statement is: “${truncate(sentence, 300)}”`,
          difficulty,
          category,
        );
        if (question) {
          results.push(question);
          seenPrompts.add(prompt.toLowerCase());
        }
      }
    }
  }

  return results.slice(0, input.count);
}

export async function generateQuestionsFromDoc(input: GenerationInput): Promise<GeneratedQuestion[]> {
  if (input.engine === 'local') return generateLocally(input);
  return generateWithLLM(input);
}
