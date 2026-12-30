export type ParsedKind = 'text' | 'pdf' | 'docx';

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

export const SUPPORTED_EXTENSIONS = new Set([...TEXT_EXTENSIONS, 'pdf', 'docx']);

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
  const lower = ext.toLowerCase();
  if (lower === 'pdf') return 'pdf';
  if (lower === 'docx') return 'docx';
  if (TEXT_EXTENSIONS.has(lower)) return 'text';
  return null;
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

async function extractPdf(data: ArrayBuffer): Promise<string> {
  // Dynamic import keeps the PDF engine out of the initial bundle.
  const pdfjsModule = await import('pdfjs-dist/legacy/build/pdf.js');
  const pdfjs = (pdfjsModule as unknown as { default?: typeof pdfjsModule }).default ?? pdfjsModule;
  const workerUrl = (await import('pdfjs-dist/legacy/build/pdf.worker.min.js?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
  const pdf = await loadingTask.promise;
  try {
    const pages: string[] = [];
    const maxPages = Math.min(pdf.numPages, 400);
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text) pages.push(text);
      if (pages.join('\n').length > MAX_DOC_CHARS) break;
    }
    return pages.join('\n\n');
  } finally {
    await pdf.destroy().catch(() => undefined);
  }
}

async function extractDocx(data: ArrayBuffer): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  const result = await mammoth.extractRawText({ arrayBuffer: data });
  return result.value;
}

/** Extract readable UTF-8 text from a supported note, PDF or DOCX payload. */
export async function extractTextFromFile(_name: string, ext: string, data: ArrayBuffer): Promise<string> {
  const kind = kindForExtension(ext);
  if (!kind) throw new Error(`Unsupported file type: .${ext || '?'}`);

  let raw = '';
  if (kind === 'pdf') {
    raw = await extractPdf(data);
  } else if (kind === 'docx') {
    raw = await extractDocx(data);
  } else {
    const decoded = decodeText(data);
    raw = ext === 'html' || ext === 'htm' ? stripHtml(decoded) : decoded;
  }
  return normalizeExtractedText(raw);
}
