import {
  countWords,
  extractTextFromFile,
  getExtension,
  isSupportedFile,
  kindForExtension,
  type ParsedKind,
} from './parsers';

export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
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

interface PickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<PickerDirectoryHandle>;
}

export function canUseNativeDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function';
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

/**
 * Browser fallback: File System Access API directory picker (Chromium browsers).
 * Permission is granted by the user through the picker; we never read outside the
 * selected directory and never follow symlinks outside it.
 */
export async function scanBrowserDirectory(onProgress?: (progress: ScanProgress) => void): Promise<ScanGroup[]> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) {
    throw new Error('This browser does not support folder picking. Use “Pick files” instead.');
  }
  const root = await picker({ mode: 'read' });
  const pending: Array<{ handle: PickerFileHandle; relativePath: string }> = [];
  let skipped = 0;
  let truncated = false;

  const walk = async (directory: PickerDirectoryHandle, relative: string): Promise<void> => {
    for await (const entry of directory.values()) {
      if (pending.length >= MAX_FILES_PER_SCAN) {
        truncated = true;
        return;
      }
      if (entry.kind === 'directory') {
        if (entry.name.startsWith('.') || SKIP_DIRECTORIES.has(entry.name)) continue;
        await walk(entry, relative ? `${relative}/${entry.name}` : entry.name);
      } else {
        if (entry.name.startsWith('.') || !isSupportedFile(entry.name)) {
          skipped += 1;
          continue;
        }
        pending.push({ handle: entry, relativePath: relative ? `${relative}/${entry.name}` : entry.name });
      }
    }
  };

  await walk(root, '');
  const files: ParsedFile[] = [];
  const errors: string[] = [];
  let index = 0;
  for (const item of pending) {
    index += 1;
    onProgress?.({ phase: 'Reading notes', current: index, total: pending.length });
    try {
      const file = await item.handle.getFile();
      if (file.size > MAX_FILE_BYTES) {
        skipped += 1;
        continue;
      }
      const ext = getExtension(file.name);
      const data = await file.arrayBuffer();
      const parsed = await parseBuffer(file.name, `${root.name}/${item.relativePath}`, ext, file.size, data);
      if (parsed) files.push(parsed);
      else skipped += 1;
    } catch (error) {
      skipped += 1;
      errors.push(`${item.handle.name}: ${error instanceof Error ? error.message : 'could not parse'}`);
    }
  }

  return [
    {
      name: root.name,
      path: root.name,
      kind: 'folder',
      files,
      skipped,
      errors: truncated ? [...errors, `Stopped after ${MAX_FILES_PER_SCAN} supported files.`] : errors,
    },
  ];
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
