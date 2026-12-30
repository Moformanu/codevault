# Secure folder scanning

Notes Studio can read local notes, but it is designed so that reading is **explicit, scoped, read-only and local by default**. CodeVault runs entirely in the browser — there is no desktop runtime, native shell or background file access.

## 1. Principles

1. **Explicit consent per selection.** Nothing is read until the user picks a folder or files in the browser's own picker.
2. **Least privilege.** The app receives only the file or directory handles the user granted in that picker. It has no access to arbitrary paths.
3. **Read-only.** CodeVault never writes, renames, deletes or uploads scanned files. Directory pickers request `mode: 'read'` only.
4. **Allow-list, not deny-list.** Only known text/code extensions, `.pdf`, `.docx`, spreadsheets, `.pptx` and SQLite databases are parsed. Everything else is skipped.
5. **Bounded work.** File count, file size, PDF page count, database row count, extracted text length and recursion depth are capped.
6. **Local parsing.** PDF, DOCX, spreadsheet, PowerPoint, SQLite, text and HTML extraction happen in the browser on-device. Network is used only if the user explicitly chooses the LLM engine for a specific document.
7. **Transparent egress.** The only outbound request is a trimmed excerpt (≤ ~9,000 chars) to the OpenAI-compatible endpoint configured in Settings.

## 2. Browser security model

### Folder picking (Chromium)

`showDirectoryPicker({ mode: 'read' })` asks for **read** permission only. CodeVault iterates the granted directory with `values()` and only reads supported files inside it. It never requests `readwrite` and never opens a path the user did not select. The picker requires a secure context (`https://` or `localhost`/`127.0.0.1`).

### File picking (any browser)

- **Pick files** uses `<input type="file" multiple>` without an `accept` filter, so the OS dialog is not reduced to one extension set. CodeVault receives only the files the user selected, then skips unsupported types after selection.
- **Fallback folder picker** uses `<input type="file" webkitdirectory>` where the native directory picker is unavailable. The user still chooses the folder in the OS dialog; unsupported files inside it are skipped.
- `File.arrayBuffer()` is read locally; supported files go through the same `parsers.ts` pipeline.
- Unsupported files are skipped and counted; nothing is uploaded.

### Scanner limits

| Control | Value |
| --- | --- |
| Max supported files per scan | 300 |
| Max file size | 5 MB |
| Max recursion depth | Browser picker traversal follows the granted directory; dependency folders are skipped |
| Hidden entries | Skipped (names starting with `.`) |
| Skipped directories | `node_modules`, `.git`, `.hg`, `.svn`, `dist`, `build`, `out`, `coverage`, `.next`, `.nuxt`, `.cache`, `.turbo`, `.venv`, `venv`, `env`, `__pycache__`, `vendor`, `target`, `.idea`, `.vscode`, `release`, `tmp`, `temp` |
| Text extensions | Markdown, text, HTML, CSS, JS/TS, JSON, C/C++/C#/Java/Kotlin, Python, Ruby, PHP, Go, Rust, Swift, Scala, Lua, R, SQL, GraphQL, shell, YAML/TOML/INI, CSV/TSV, logs, Gradle, Vue, Svelte, `Dockerfile`, `Makefile`, `.env`, and more — see `SUPPORTED_EXTENSIONS` in `src/lib/parsers.ts` |
| Binary extensions | `pdf`, `docx`, `xlsx`, `xls`, `xlsm`, `xlsb`, `ods`, `pptx`, `sqlite`, `sqlite3`, `db`, `db3` |
| Other files | Counted as skipped, never read |
| Errors | Collected per file/folder; one unreadable file does not abort the scan |

Supported files are parsed in the browser through `src/lib/parsers.ts`:

- PDF: `pdfjs-dist`, up to 400 pages, text layer only, capped at 200,000 characters.
- DOCX: `mammoth.extractRawText`.
- Excel/spreadsheets: SheetJS `read` + `sheet_to_csv`, one text section per sheet.
- PowerPoint: JSZip reads `ppt/slides/slideN.xml`; `a:t` text runs are extracted per slide.
- SQLite: sql.js loads the database in browser memory, lists tables/views and exports up to 100 rows per table.
- HTML: parsed with `DOMParser`; `script`, `style`, `noscript`, `template`, `svg` are removed before reading text.
- Text/code: UTF-8 decode, NUL strip, newline normalisation, 200,000-character cap.

### What CodeVault does NOT do

- No shell commands, no `fs`, no arbitrary file writes.
- No auto-scan on startup or background watching.
- No recursion into dependency/build folders or hidden directories.
- No reading files above 5 MB or outside the granted picker selection.
- No remote scripts, remote fonts or remote images loaded at runtime.
- No account, telemetry or analytics.

## 3. Browser limitations

- Browsers cannot provide a main-process allow-list; consent is enforced by the browser picker/file input itself. CodeVault only receives the handles/files the user grants.
- Safari and Firefox do not support `showDirectoryPicker`; they fall back to file/folder input.
- A malicious browser extension with host permissions is outside CodeVault's control.

## 4. Data at rest

- Scanned source metadata and extracted text are stored in IndexedDB (`noteSources`, `noteDocs`) so the library survives reloads and works offline.
- Generated questions store `source: 'notes'`, `sourceId`, `sourceNote` (display path) and `engine`.
- Removing a source deletes its documents and its generated questions in one transaction; review cards for those questions are deleted too.
- **Clear note data** in Settings removes all sources, documents, generated questions and manual questions.
- IndexedDB is origin-scoped. Anyone with access to the browser profile can read it; use OS disk encryption if that matters for your threat model.

## 5. Data in transit

| Action | Network traffic |
| --- | --- |
| App load | Static assets only |
| Scan / parse notes | None |
| Offline extractor | None |
| LLM generation | `POST {baseUrl}/chat/completions` with system prompt + trimmed excerpt (≤ ~9,000 chars) of the selected document; optional `Authorization: Bearer <key>` |
| Test connection | `GET {baseUrl}/models` |

## 6. Threat model and mitigations

| Threat | Mitigation |
| --- | --- |
| Page tries to read arbitrary files | Browser sandbox; only user-granted handles/files are available to the app |
| Malicious note content injects scripts | Response parsed as JSON and rendered as plain text through React escaping; never inserted as HTML |
| Huge file or folder causes memory/CPU exhaustion | 300-file cap, 5 MB/file cap, 400 PDF page cap, 100 rows/table, 200k character cap, timeouts on LLM calls |
| Picked folder contains secrets in `.env` or hidden files | Hidden entries skipped; `.env` extension is in the allow-list, so **do not pick a folder containing secrets you do not want parsed into local IndexedDB**. Use “Pick files” to select only intended notes |
| Prompt injection inside notes tells the LLM to ignore rules | System prompt constrains output; every response is structurally validated; generated questions are drafts and editable. Notes are untrusted data, not instructions |
| API key leaks to another site | Key is stored locally and sent only to the configured base URL. Verify the base URL before saving. Use a scoped key and proxy through your backend for public deployments |
| Stale generated questions from a removed source | `deleteNoteSource` transactionally deletes its questions and review cards |

### `.env` note

`.env` is supported as a text extension because developers often keep notes in env-style files. That also means scanning a project root can index environment values into local storage. If that is not desired, remove `env` from `TEXT_EXTENSIONS` in `src/lib/parsers.ts`, or use **Pick files** to choose specific notes.

## 7. Verification checklist

- [x] Folder picker requests read-only access (`mode: 'read'`).
- [x] Only user-selected handles/files are read.
- [x] Hidden entries and dependency/build folders skipped.
- [x] 300 files / 5 MB limits; 400 PDF page, 100 rows/table and 200k character caps.
- [x] Parsing is local; PDF, spreadsheet, PowerPoint and SQLite engines are loaded lazily.
- [x] No telemetry, remote fonts, remote images or remote scripts.
- [x] LLM calls only on explicit user action with a configured endpoint.
- [x] Source removal and “Clear note data” delete documents and generated questions transactionally.

## 8. Recommended practice

- Scan a dedicated notes folder rather than an entire home directory or a secrets-bearing project root.
- Prefer local models (Ollama, LM Studio) for confidential notes.
- Review generated questions before relying on them; edit them in the Question Bank.
- For public web deployments, proxy LLM calls through your backend and do not ship provider keys to visitors.
