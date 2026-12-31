import { db } from '../data/db';
import {
  countWords,
  extractTextFromFile,
  getExtension,
  isSupportedFile,
  kindForExtension,
  type ParsedKind,
} from './parsers';

export const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
export const MAX_FILES_PER_SCAN = 300;

const SKIP_DIRECTORIES = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'coverage', '.next', '.nuxt',
  '.cache', '.turbo', '.venv', 'venv', 'env', '__pycache__', 'vendor', 'target', '.idea', '.vscode',
  'release', '.DS_Store', 'tmp', 'temp',
]);

export interface ParsedFile {
  name: string;
  /** Path relative to the scanned folder, e.g. `algorithms/notes.md`. */
  path: string;
  ext: string;
  kind: ParsedKind;
  text: string;
  size: number;
  words: number;
}

export interface ScanGroup {
  name: string;
  path: string;
  kind: 'folder' | 'files';
  files: ParsedFile[];
  skipped: number;
  errors: string[];
}

export interface ScanProgress {
  phase: string;
  current: number;
  total: number;
}

export interface PickerFileHandle {
  kind: 'file';
  name: string;
  getFile: () => Promise<File>;
}

export interface PickerDirectoryHandle {
  kind: 'directory';
  name: string;
  values: () => AsyncIterable<PickerFileHandle | PickerDirectoryHandle>;
}

/** File System Access directory handle with optional permission methods. */
export interface PersistedDirectoryHandle extends PickerDirectoryHandle {
  queryPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface PickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PersistedDirectoryHandle>;
}

export type AccessMode = 'electron' | 'fsapi' | 'input';

/**
 * Local folder access uses the best available layer:
 *  1. Electron native dialog + IPC (full filesystem, no browser permission prompts)
 *  2. File System Access API with persisted handles (one-click rescans)
 *  3. <input webkitdirectory> fallback for browsers without directory picking
 */
export function getAccessMode(): AccessMode {
  if (typeof window !== 'undefined' && window.codevaultDesktop) return 'electron';
  if (typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function') {
    return 'fsapi';
  }
  return 'input';
}

export function accessModeLabel(mode: AccessMode): string {
  switch (mode) {
    case 'electron':
      return 'Desktop app · native folder access';
    case 'fsapi':
      return 'Browser · persistent folder handles';
    case 'input':
      return 'Browser · folder upload fallback';
  }
}

export function canUseNativeDirectoryPicker(): boolean {
  return getAccessMode() !== 'input';
}

export function savedFolderCount(): Promise<number> {
  return db.handles.count();
}

export async function forgetPersistedHandles(): Promise<void> {
  await db.handles.clear();
}

async function parseBuffer(
  name: string,
  path: string,
  ext: string,
  size: number,
  data: ArrayBuffer,
): Promise<ParsedFile | null> {
  const kind = kindForExtension(ext);
  if (!kind) return null;
  const text = await extractTextFromFile(name, ext, data);
  if (!text || text.trim().length < 20) return null;
  return { name, path, ext, kind, text, size, words: countWords(text) };
}

function decodeBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** Electron native folder picker and IPC reader. */
export async function scanElectronFolders(
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup[]> {
  const bridge = window.codevaultDesktop;
  if (!bridge) throw new Error('Desktop bridge is unavailable.');
  const folders = await bridge.selectFolders();
  const groups: ScanGroup[] = [];

  for (const folder of folders) {
    const entries = await bridge.readFolder(folder.path);
    const supported = entries.filter(
      (entry) => isSupportedFile(entry.name) && entry.size <= MAX_FILE_BYTES && !entry.name.startsWith('.'),
    ).slice(0, MAX_FILES_PER_SCAN);
    const files: ParsedFile[] = [];
    const errors: string[] = [];
    let skipped = entries.length - supported.length;

    let index = 0;
    for (const entry of supported) {
      index += 1;
      onProgress?.({ phase: `Reading ${folder.name}`, current: index, total: supported.length });
      try {
        const { base64 } = await bridge.readFile(entry.fullPath);
        const parsed = await parseBuffer(
          entry.name,
          `${folder.name}/${entry.relativePath.split(/[\\/]/).join('/')}`,
          getExtension(entry.name),
          entry.size,
          decodeBase64(base64),
        );
        if (parsed) files.push(parsed);
        else skipped += 1;
      } catch (error) {
        skipped += 1;
        errors.push(`${entry.name}: ${error instanceof Error ? error.message : 'could not parse'}`);
      }
    }
    groups.push({ name: folder.name, path: folder.path, kind: 'folder', files, skipped, errors });
  }
  return groups;
}

async function ensurePermission(handle: PersistedDirectoryHandle): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  const query = await handle.queryPermission({ mode: 'read' });
  if (query === 'granted') return true;
  return (await handle.requestPermission({ mode: 'read' })) === 'granted';
}

async function rememberHandle(handle: PersistedDirectoryHandle): Promise<void> {
  const existing = await db.handles.where('name').equals(handle.name).first();
  if (!existing) await db.handles.add({ name: handle.name, handle: handle as unknown as FileSystemDirectoryHandle });
}

async function walkDirectory(
  directory: PersistedDirectoryHandle,
  relative: string,
  rootName: string,
  pending: Array<{ handle: PickerFileHandle; relativePath: string }>,
  counters: { skipped: number; truncated: boolean },
): Promise<void> {
  if (!directory.values) return;
  for await (const entry of directory.values()) {
    if (pending.length >= MAX_FILES_PER_SCAN) {
      counters.truncated = true;
      return;
    }
    if (entry.kind === 'directory') {
      if (entry.name.startsWith('.') || SKIP_DIRECTORIES.has(entry.name)) continue;
      await walkDirectory(
        entry as PersistedDirectoryHandle,
        relative ? `${relative}/${entry.name}` : entry.name,
        rootName,
        pending,
        counters,
      );
    } else {
      if (entry.name.startsWith('.') || !isSupportedFile(entry.name)) {
        counters.skipped += 1;
        continue;
      }
      pending.push({ handle: entry as PickerFileHandle, relativePath: relative ? `${relative}/${entry.name}` : entry.name });
    }
  }
}

async function scanHandle(
  root: PersistedDirectoryHandle,
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup> {
  const pending: Array<{ handle: PickerFileHandle; relativePath: string }> = [];
  const counters = { skipped: 0, truncated: false };
  await walkDirectory(root, '', root.name, pending, counters);

  const files: ParsedFile[] = [];
  const errors: string[] = [];
  let index = 0;
  for (const item of pending) {
    index += 1;
    onProgress?.({ phase: `Reading ${root.name}`, current: index, total: pending.length });
    try {
      const file = await item.handle.getFile();
      if (file.size > MAX_FILE_BYTES) {
        counters.skipped += 1;
        continue;
      }
      const parsed = await parseBuffer(
        file.name,
        `${root.name}/${item.relativePath}`,
        getExtension(file.name),
        file.size,
        await file.arrayBuffer(),
      );
      if (parsed) files.push(parsed);
      else counters.skipped += 1;
    } catch (error) {
      counters.skipped += 1;
      errors.push(`${item.handle.name}: ${error instanceof Error ? error.message : 'could not parse'}`);
    }
  }
  if (counters.truncated) errors.push(`Stopped after ${MAX_FILES_PER_SCAN} supported files.`);
  return { name: root.name, path: root.name, kind: 'folder', files, skipped: counters.skipped, errors };
}

/**
 * Browser folder picker (Chromium File System Access API).
 * The chosen directory handle is persisted in IndexedDB so later scans do not
 * need to re-prompt. Permission is always requested through the browser UI.
 */
export async function scanBrowserDirectory(
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup[]> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) {
    throw new Error('This browser does not support folder picking. Use “Pick files” instead.');
  }
  const root = await picker({ mode: 'read' });
  if (!(await ensurePermission(root))) {
    throw new Error('Folder read permission was denied.');
  }
  await rememberHandle(root);
  return [await scanHandle(root, onProgress)];
}

/** Rescan all previously granted folder handles without re-picking. */
export async function rescanPersistedHandles(
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup[]> {
  const rows = await db.handles.toArray();
  const groups: ScanGroup[] = [];
  for (const row of rows) {
    const handle = row.handle as unknown as PersistedDirectoryHandle;
    if (!handle || !(await ensurePermission(handle))) continue;
    groups.push(await scanHandle(handle, onProgress));
  }
  return groups;
}

/** Unified folder scan across Electron, File System Access API and input fallback. */
export async function scanFolders(
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup[]> {
  const mode = getAccessMode();
  if (mode === 'electron') return scanElectronFolders(onProgress);
  if (mode === 'fsapi') {
    try {
      return await scanBrowserDirectory(onProgress);
    } catch (error) {
      if ((error as Error).name === 'AbortError') throw error;
      // Permission or handle errors fall back to the universal picker.
      return new Promise<ScanGroup[]>((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        (input as HTMLInputElement & { webkitdirectory?: boolean }).webkitdirectory = true;
        input.style.display = 'none';
        document.body.appendChild(input);
        const cleanup = () => input.remove();
        input.onchange = () => {
          cleanup();
          void scanFileList(input.files ?? [], onProgress).then(resolve, reject);
        };
        input.onerror = () => {
          cleanup();
          reject(new Error('Could not open the folder picker.'));
        };
        input.click();
      });
    }
  }
  return new Promise<ScanGroup[]>((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    (input as HTMLInputElement & { webkitdirectory?: boolean }).webkitdirectory = true;
    input.style.display = 'none';
    document.body.appendChild(input);
    const cleanup = () => input.remove();
    input.onchange = () => {
      cleanup();
      void scanFileList(input.files ?? [], onProgress).then(resolve, reject);
    };
    input.onerror = () => {
      cleanup();
      reject(new Error('Could not open the folder picker.'));
    };
    input.click();
  });
}

/** Parse files from an <input type="file"> or a webkitdirectory selection. */
export async function scanFileList(
  fileList: FileList | File[],
  onProgress?: (progress: ScanProgress) => void,
): Promise<ScanGroup[]> {
  const all = Array.from(fileList);
  const supported = all.filter((file) => isSupportedFile(file.name));
  const skipped = all.length - supported.length;
  const limited = supported.slice(0, MAX_FILES_PER_SCAN);
  const errors: string[] = [];
  const files: ParsedFile[] = [];
  let index = 0;
  let tooLarge = 0;

  for (const file of limited) {
    index += 1;
    onProgress?.({ phase: 'Reading files', current: index, total: limited.length });
    if (file.size > MAX_FILE_BYTES) {
      tooLarge += 1;
      continue;
    }
    try {
      const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const ext = getExtension(file.name);
      const data = await file.arrayBuffer();
      const parsed = await parseBuffer(file.name, relative, ext, file.size, data);
      if (parsed) files.push(parsed);
      else tooLarge += 1;
    } catch (error) {
      errors.push(`${file.name}: ${error instanceof Error ? error.message : 'could not parse'}`);
    }
  }

  const firstPath = (limited[0] as (File & { webkitRelativePath?: string }) | undefined)?.webkitRelativePath || '';
  const rootName = firstPath.includes('/') ? firstPath.split('/')[0] : 'Picked files';
  const isFolder = firstPath.includes('/');

  if (supported.length > MAX_FILES_PER_SCAN) {
    errors.push(`Only the first ${MAX_FILES_PER_SCAN} supported files were scanned.`);
  }
  if (tooLarge > 0) {
    errors.push(`${tooLarge} file${tooLarge === 1 ? '' : 's'} were empty, too large, or could not be parsed.`);
  }

  if (files.length === 0) return [];
  return [
    {
      name: rootName,
      path: isFolder ? rootName : 'picked-files',
      kind: isFolder ? 'folder' : 'files',
      files,
      skipped: skipped + tooLarge,
      errors,
    },
  ];
}
