import { db, getProgress } from '../data/db';
import { DEFAULT_LLM_CONFIG, type LLMConfig } from './llm';

export interface AppSettings {
  sound: boolean;
  reduceMotion: boolean;
  dailyGoal: number;
  llm: LLMConfig;
}

export const DEFAULT_SETTINGS: AppSettings = {
  sound: true,
  reduceMotion: false,
  dailyGoal: 10,
  llm: { ...DEFAULT_LLM_CONFIG },
};

function normalizeLLM(value: unknown): LLMConfig {
  if (!value || typeof value !== 'object') return { ...DEFAULT_LLM_CONFIG };
  const raw = value as Partial<LLMConfig>;
  return {
    baseUrl: typeof raw.baseUrl === 'string' ? raw.baseUrl : DEFAULT_LLM_CONFIG.baseUrl,
    apiKey: typeof raw.apiKey === 'string' ? raw.apiKey : '',
    model: typeof raw.model === 'string' ? raw.model : DEFAULT_LLM_CONFIG.model,
    temperature:
      typeof raw.temperature === 'number' && Number.isFinite(raw.temperature)
        ? Math.max(0, Math.min(1.5, raw.temperature))
        : DEFAULT_LLM_CONFIG.temperature,
  };
}

export async function loadSettings(): Promise<AppSettings> {
  const rows = await db.settings.toArray();
  const map = new Map(rows.map((row) => [row.key, row.value]));
  const dailyGoalRaw = map.get('dailyGoal');
  const dailyGoal =
    typeof dailyGoalRaw === 'number' && Number.isFinite(dailyGoalRaw)
      ? Math.max(3, Math.min(100, Math.round(dailyGoalRaw)))
      : DEFAULT_SETTINGS.dailyGoal;
  return {
    sound: typeof map.get('sound') === 'boolean' ? (map.get('sound') as boolean) : DEFAULT_SETTINGS.sound,
    reduceMotion:
      typeof map.get('reduceMotion') === 'boolean'
        ? (map.get('reduceMotion') as boolean)
        : DEFAULT_SETTINGS.reduceMotion,
    dailyGoal,
    llm: normalizeLLM(map.get('llm')),
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const normalized: AppSettings = {
    ...settings,
    dailyGoal: Math.max(3, Math.min(100, Math.round(settings.dailyGoal))),
    llm: normalizeLLM(settings.llm),
  };
  await db.settings.bulkPut([
    { key: 'sound', value: normalized.sound },
    { key: 'reduceMotion', value: normalized.reduceMotion },
    { key: 'dailyGoal', value: normalized.dailyGoal },
    { key: 'llm', value: normalized.llm },
  ]);
  const progress = await getProgress();
  if (progress.dailyGoal !== normalized.dailyGoal) {
    await db.progress.put({ ...progress, dailyGoal: normalized.dailyGoal, updatedAt: Date.now() });
  }
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return (row?.value as T | undefined) ?? fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await db.settings.put({ key, value });
}
