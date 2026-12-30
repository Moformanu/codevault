import { useLiveQuery } from 'dexie-react-hooks';
import { db, defaultProgress, type Progress } from '../data/db';
import { DEFAULT_SETTINGS, loadSettings, type AppSettings } from '../lib/settings';

export function useAppSettings(): AppSettings {
  return useLiveQuery(() => loadSettings(), [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS;
}

export function useProgress(): Progress {
  return useLiveQuery(() => db.progress.get('me'), [], undefined) ?? defaultProgress();
}
