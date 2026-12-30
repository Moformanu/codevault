export type ParsedKind = 'text' | 'pdf' | 'docx' | 'spreadsheet' | 'presentation' | 'database';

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

const SPREADSHEET_EXTENSIONS = new Set(['xlsx', 'xls', 'xlsm', 'xlsb', 'ods']);
const PRESENTATION_EXTENSIONS = new Set(['pptx']);
const DATABASE_EXTENSIONS = new Set(['sqlite', 'sqlite3', 'db', 'db3']);

export const SUPPORTED_EXTENSIONS = new Set([
  ...TEXT_EXTENSIONS,
  'pdf', 'docx',
  ...SPREADSHEET_EXTENSIONS,
  ...PRESENTATION_EXTENSIONS,
  ...DATABASE_EXTENSIONS,
]);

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
  if (SPREADSHEET_EXTENSIONS.has(lower)) return 'spreadsheet';
  if (PRESENTATION_EXTENSIONS.has(lower)) return 'presentation';
  if (DATABASE_EXTENSIONS.has(lower)) return 'database';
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

async function extractSpreadsheet(data: ArrayBuffer): Promise<string> {
  const xlsxModule = await import('xlsx');
  const XLSX = ((xlsxModule as unknown as { default?: typeof import('xlsx') }).default ??
    (xlsxModule as unknown as typeof import('xlsx')));
  const workbook = XLSX.read(new Uint8Array(data), { type: 'array', cellDates: true });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) parts.push(`## Sheet: ${sheetName}\n${csv}`);
    if (parts.join('\n\n').length > MAX_DOC_CHARS * 2) break;
  }
  return parts.join('\n\n');
}

function pptParagraphs(xml: string): string[] {
  try {
    const parsed = new DOMParser().parseFromString(xml, 'application/xml');
    if (parsed.getElementsByTagName('parsererror').length > 0) return [];
    return Array.from(parsed.getElementsByTagName('a:p'))
      .map((paragraph) =>
        Array.from(paragraph.getElementsByTagName('a:t'))
          .map((node) => node.textContent ?? '')
          .join('')
          .trim(),
      )
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function extractPresentation(data: ArrayBuffer): Promise<string> {
  const jszipModule = await import('jszip');
  const JSZip = ((jszipModule as unknown as { default?: typeof import('jszip') }).default ??
    (jszipModule as unknown as typeof import('jszip')));
  const zip = await JSZip.loadAsync(data);
  const slidePaths = Object.keys(zip.files)
    .filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)?.[1] ?? 0) - Number(b.match(/(\d+)\.xml$/)?.[1] ?? 0));
  const parts: string[] = [];
  for (const path of slidePaths) {
    const file = zip.file(path);
    if (!file) continue;
    const paragraphs = pptParagraphs(await file.async('string'));
    if (paragraphs.length > 0) {
      const number = path.match(/(\d+)\.xml$/)?.[1] ?? String(parts.length + 1);
      parts.push(`## Slide ${number}\n${paragraphs.join('\n')}`);
    }
    if (parts.join('\n\n').length > MAX_DOC_CHARS * 2) break;
  }
  return parts.join('\n\n');
}

interface SqlJsExecResult {
  columns: string[];
  values: Array<Array<unknown>>;
}
interface SqlJsDatabase {
  exec: (sql: string) => SqlJsExecResult[];
  close: () => void;
}
interface SqlJsStatic {
  Database: new (data?: Uint8Array) => SqlJsDatabase;
}
type SqlJsInit = (config?: { locateFile?: (file: string) => string }) => Promise<SqlJsStatic>;

async function extractDatabase(data: ArrayBuffer): Promise<string> {
  const sqlModule = await import('sql.js');
  const initSqlJs = ((sqlModule as unknown as { default?: SqlJsInit }).default ??
    (sqlModule as unknown as SqlJsInit));
  const wasmUrl = (await import('sql.js/dist/sql-wasm.wasm?url')).default;
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const db = new SQL.Database(new Uint8Array(data));
  try {
    const schema = db.exec(
      "SELECT type, name, sql FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    const parts: string[] = [];
    for (const row of schema[0]?.values ?? []) {
      const type = String(row[0] ?? 'table');
      const name = String(row[1] ?? '');
      const createSql = row[2] == null ? '' : String(row[2]);
      if (!name) continue;
      const header = `## ${type === 'view' ? 'View' : 'Table'}: ${name}`;
      const escaped = name.replace(/"/g, '""');
      let dataText = '';
      try {
        const result = db.exec(`SELECT * FROM "${escaped}" LIMIT 100`);
        const set = result[0];
        if (set && set.columns.length > 0) {
          const lines = [set.columns.join(' | ')];
          for (const values of set.values) {
            lines.push(
              values
                .map((value) => {
                  if (value == null) return '';
                  if (value instanceof Uint8Array) return `[binary ${value.byteLength} bytes]`;
                  return String(value).replace(/\s+/g, ' ');
                })
                .join(' | '),
            );
          }
          dataText = lines.join('\n');
        }
      } catch {
        dataText = '(could not read rows)';
      }
      parts.push([header, createSql.trim(), dataText].filter(Boolean).join('\n'));
      if (parts.join('\n\n').length > MAX_DOC_CHARS * 2) break;
    }
    return parts.join('\n\n');
  } finally {
    db.close();
  }
}

/** Extract readable UTF-8 text from a supported note, PDF, DOCX, spreadsheet, presentation or database payload. */
export async function extractTextFromFile(_name: string, ext: string, data: ArrayBuffer): Promise<string> {
  const kind = kindForExtension(ext);
  if (!kind) throw new Error(`Unsupported file type: .${ext || '?'}`);

  let raw = '';
  if (kind === 'pdf') {
    raw = await extractPdf(data);
  } else if (kind === 'docx') {
    raw = await extractDocx(data);
  } else if (kind === 'spreadsheet') {
    raw = await extractSpreadsheet(data);
  } else if (kind === 'presentation') {
    raw = await extractPresentation(data);
  } else if (kind === 'database') {
    raw = await extractDatabase(data);
  } else {
    const decoded = decodeText(data);
    raw = ext === 'html' || ext === 'htm' ? stripHtml(decoded) : decoded;
  }
  return normalizeExtractedText(raw);
}
