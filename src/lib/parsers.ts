export type ParsedKind = 'text';

export const MAX_DOC_CHARS = 200_000;

const TEXT_EXTENSIONS = new Set([
  'md', 'markdown', 'mdx', 'txt', 'text', 'rst', 'adoc',
  'html', 'htm', 'xml', 'css', 'scss', 'sass', 'less',
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'json', 'jsonc',
  'c', 'h', 'cc', 'cpp', 'cxx', 'hpp', 'hh', 'cs', 'java', 'kt', 'kts',
  'py', 'rb', 'php', 'go', 'rs', 'swift', 'scala', 'lua', 'r',
  'sql', 'graphql', 'gql', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat',
  'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'properties',
  'csv', 'tsv', 'log', 'dockerfile', 'makefile', 'gradle', 'vue', 'svelte',
]);

export const SUPPORTED_EXTENSIONS = new Set(TEXT_EXTENSIONS);

export function getExtension(name: string): string {
  const base = name.split(/[\\/]/).pop() || name;
  if (!base.includes('.')) {
    const lower = base.toLowerCase();
    if (lower === 'dockerfile' || lower === 'makefile') return lower;
    return '';
  }
  return base.split('.').pop()?.toLowerCase() ?? '';
}

export function kindForExtension(ext: string): ParsedKind | null {
  return TEXT_EXTENSIONS.has(ext.toLowerCase()) ? 'text' : null;
}

export function isSupportedFile(name: string): boolean {
  return kindForExtension(getExtension(name)) !== null;
}

export function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_DOC_CHARS);
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function decodeText(data: ArrayBuffer): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(data);
}

function stripHtml(html: string): string {
  try {
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    parsed.querySelectorAll('script, style, noscript, template, svg').forEach((element) => element.remove());
    const main = parsed.querySelector('main, article') ?? parsed.body;
    return main?.textContent ?? '';
  } catch {
    return html.replace(/<[^>]+>/g, ' ');
  }
}

/** Extract readable UTF-8 text from a supported text/code/note file payload. */
export async function extractTextFromFile(_name: string, ext: string, data: ArrayBuffer): Promise<string> {
  if (!kindForExtension(ext)) throw new Error(`Unsupported file type: .${ext || '?'}`);

  const decoded = decodeText(data);
  const raw = ext === 'html' || ext === 'htm' ? stripHtml(decoded) : decoded;
  return normalizeExtractedText(raw);
}
