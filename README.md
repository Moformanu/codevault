# CodeVault — Software Engineering Trivia Master

A premium, local-first trivia app for software engineers. **992 hand-authored questions**, **13 engineering domains**, four difficulty tiers, nine quiz modes, XP and levels, streaks, mistake review, statistics, achievements, and a Notes Studio that turns your own notes into quiz questions.

Built with React, TypeScript, Vite, Tailwind CSS, Framer Motion, Dexie (IndexedDB) and Zustand. No desktop runtime, no account, no backend, no telemetry.

---

## Why CodeVault

- **A real question bank, not filler.** 992 curated questions across 13 domains (468 core + 524 merged bonus), balanced across four difficulty tiers. Every question has four options, one verified answer and a concise explanation.
- **Built to be played.** Quick Play, Timed Rush, Endless Survival, Daily Challenge, Review Mistakes, From My Notes, category runs, difficulty tiers and a custom mix builder.
- **Progress that respects your time.** XP with combo bonuses, level titles, daily and answer streaks, a two-correct review queue, per-domain mastery and a local statistics dashboard.
- **Your notes become questions.** Scan a folder of Markdown, text, code notes, PDF, DOCX, Excel, PowerPoint or SQLite databases. Generate questions with any OpenAI-compatible LLM, or use the built-in offline extractor with zero setup.
- **Yours to edit.** Browse, search and filter the entire bank. Edit any question, add your own, delete custom questions and restore the built-in bank at any time.
- **Offline-first.** All data lives in IndexedDB on your device. The app works offline after the first load.
- **Glassmorphism, with restraint.** A dark, atmospheric interface with glass panels, subtle gradients, responsive layouts, keyboard shortcuts and reduced-motion support.

---

## Quick start

### Prerequisites

- **Node.js 18+** (Node 16.20 also builds this project; 18 or 20 LTS is recommended)
- npm 9+

### Run the web app

```bash
cd codevault
npm install
npm run dev
```

> **Lean install:** this is a browser-only build. There is no desktop runtime or native binary download — `npm install` only fetches the browser dependencies. If it stalls, try `npm install --verbose` or a registry mirror.

Open <http://127.0.0.1:5173>. On first launch CodeVault seeds the 992-question bank into IndexedDB automatically.

### Production build

```bash
npm run build
npm run preview
```

The production build is written to `dist/` and uses relative asset paths, so it works from any static host or sub-path.

### Validate the question bank

```bash
npm run validate:bank
```

Expected output: 992 questions across 13 categories (at least 36 per category and 117 per difficulty), and a structurally valid bank.

---

## Notes Studio in 60 seconds

1. Open **Notes Studio** in the sidebar.
2. Choose **Scan folder** (Chromium browsers) or **Pick files** (any browser).
3. Supported inputs: Markdown, plain text, reStructuredText, HTML, CSS, JS/TS, JSON, C/C++/C#/Java/Kotlin, Python, Go, Rust, SQL, shell, YAML/TOML/INI, CSV, Vue/Svelte and more — plus **PDF**, **DOCX**, **Excel** (`.xlsx`, `.xls`, `.xlsm`, `.xlsb`, `.ods`), **PowerPoint** (`.pptx`) and **SQLite databases** (`.sqlite`, `.sqlite3`, `.db`).
4. Pick a document, choose how many questions to generate, a difficulty and a category, then press **Generate**.
5. Generated questions join the bank under **From My Notes** and can be edited like any other question.

**Engine options**

| Engine | Setup | Best for |
| --- | --- | --- |
| **LLM (OpenAI-compatible)** | Base URL + model (+ optional key) in Settings | Nuanced, exam-style questions from real notes |
| **Offline extractor** | None | Instant, private, fully offline extraction of definitions and cloze questions |
| **Auto** | — | Uses the LLM when configured and reachable; automatically falls back to the offline extractor |

Step-by-step provider setup: [docs/LLM_SETUP.md](docs/LLM_SETUP.md).

**Scanning limits:** up to 300 supported files per scan, 5 MB per file, 400 PDF pages per document, 200,000 extracted characters per document, 100 rows per database table. Hidden files, symlinks and dependency/build folders (`node_modules`, `.git`, `dist`, `.venv`, etc.) are skipped.

**Privacy:** files are read and parsed on this device. Nothing leaves your machine unless you explicitly choose the LLM engine — then only a trimmed excerpt (up to ~9,000 characters) of the selected document is sent to the endpoint you configured.

---

## All quiz modes

| Mode | What it does |
| --- | --- |
| **Quick Play** | 10 random questions across the whole bank |
| **Timed Rush** | 10 questions in 90 seconds; auto-finishes when time expires |
| **Endless Survival** | 3 lives; run the full bank until three misses |
| **Daily Challenge** | 10 categories, one seeded question each, same set all day |
| **Review Mistakes** | Missed questions return until you answer each correctly twice |
| **From My Notes** | Questions generated from your scanned notes |
| **Category run** | 10 questions focused on one domain |
| **Difficulty tier** | 10 questions at beginner, intermediate, advanced or expert level |
| **Custom mix** | Pick domain + difficulty + length (5–50) |

Keyboard shortcuts during a quiz: **1–4** to answer, **Enter** to continue.

---

## Scoring, levels and review

- **Correct answer XP** = difficulty base + combo bonus.
  - Beginner 10 · Intermediate 15 · Advanced 20 · Expert 30
  - Combo bonus: +2 XP per consecutive correct answer, capped at +10
- **Levels** use a quadratic curve: level `n` starts at `50 × n × (n − 1)` XP.
  - Level 1 Initiate · Level 3 Builder · Level 5 Engineer · Level 9 Architect · Level 14 Principal · Level 20 Legend
- **Daily streak** increments once per local calendar day with at least one answer.
- **Answer streak** tracks consecutive correct answers; any miss resets it.
- **Review queue:** a miss adds a card with `streakSinceMiss = 0`. Two consecutive correct answers retire it.
- **Mastery** per domain = `min(100, round(correct / max(10, answered) × 100))` — volume plus accuracy, not one lucky answer.
- **12 achievements** cover volume, accuracy, streaks, breadth, mastery, notes, level and XP milestones.

---

## Question bank

```
13 domains · 992 built-in questions (468 core + 524 merged bonus)
300 beginner · 330 intermediate · 230 advanced · 132 expert
```

Domains: Computer Fundamentals, Computer Networking, Information Systems, C Programming, Web Programming, Databases & SQL, Software Engineering, System Design, DevOps & Cloud, Security, Testing & QA, Git & Tooling, Design Patterns.

Authoring files live in `src/data/bank/`. Options are written in a readable order and **deterministically shuffled** at load time, giving a balanced answer-position distribution in the shipped app. Each question is shaped like:

```ts
q(
  'intermediate',
  'Which HTTP status code indicates the client must authenticate?',
  ['200', '301', '401', '503'],
  2,
  '401 Unauthorized means the request lacks valid authentication credentials for the target resource.',
)
```

More detail, including validation rules and how to add questions: [docs/QUESTION_BANK.md](docs/QUESTION_BANK.md).

---

## Data & privacy

- **Storage:** IndexedDB database `codevault-trivia` via Dexie. No server, no account, no analytics.
- **Tables:** questions, attempts, review items, category stats, daily activity, progress, settings, note sources, note documents, achievements.
- **LLM key:** stored in local IndexedDB settings and sent only to the endpoint you configure. For public deployments, proxy through your own backend rather than shipping keys to browsers.
- **Backup:** Settings → **Export backup (JSON)** exports progress, attempts, stats, achievements, review cards, custom questions, note sources and note documents. **Import backup (JSON)** restores that snapshot on this or another device.
- **Reset controls:** reset progress, restore the built-in bank, or clear note data and custom questions independently.

---

## Project structure

```
codevault/
├── public/
│   └── favicon.svg
├── scripts/
│   └── validate-bank.mjs        # Structural validation of the 992-question bank
├── desktop/                     # Optional Electron shell (native folder access)
├── src/
│   ├── components/              # Layout, sidebar, modal, toasts, progress, icons
│   ├── data/
│   │   ├── bank/                # 13 category files + bonus merge + types + seed assembly
│   │   ├── categories.ts        # Domain metadata and accent colors
│   │   └── db.ts                # Dexie schema, seeding, restore/clear helpers
│   ├── hooks/                   # useAppSettings, useProgress, useLaunchQuiz
│   ├── lib/
│   │   ├── achievements.ts      # 12 achievement definitions
│   │   ├── fileScanner.ts       # Electron IPC / persisted FSA handles / file input
│   │   ├── llm.ts               # OpenAI-compatible client + offline extractor
│   │   ├── notes.ts             # Persist sources, docs, generated questions
│   │   ├── parsers.ts           # Text, HTML, PDF, DOCX, XLSX, PPTX, SQLite extraction
│   │   ├── progress.ts          # Atomic answer recording, backup export/import, reset
│   │   ├── quizBuilder.ts       # All session modes and option shuffling
│   │   ├── scoring.ts           # XP, levels, mastery, streaks, activity
│   │   ├── settings.ts          # Local settings persistence
│   │   ├── sound.ts             # Web Audio synthesized effects
│   │   └── utils.ts             # Formatting, hashing, seeded PRNG, helpers
│   ├── pages/                   # Dashboard, Play, Quiz, Results, Categories,
│   │                            # Category, Notes, Bank, Achievements, Stats, Settings
│   ├── store/                   # Zustand session + toast stores
│   ├── App.tsx                  # HashRouter routes, boot + splash
│   ├── main.tsx
│   └── index.css                # Tailwind layers + glassmorphism utilities
├── docs/
│   ├── ARCHITECTURE.md
│   ├── LLM_SETUP.md
│   ├── QUESTION_BANK.md
│   └── SECURE_SCANNING.md
├── index.html
├── package.json
├── tailwind.config.js
├── vite.config.ts
└── LICENSE
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite on `127.0.0.1:5173` |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Preview the production build on `127.0.0.1:4173` |
| `npm run validate:bank` | Validate counts, options, answers, explanations, answer spread |
| `npm run desktop:install` | Install Electron dependencies in `desktop/` |
| `npm run dev:desktop` | Run the Electron shell against the Vite dev server |
| `npm run build:desktop` | Build the web app and package the desktop installer |

### Optional desktop app

The `desktop/` folder contains an isolated Electron shell (`desktop/package.json`), so the regular web install stays lean. Native folder access via `dialog.showOpenDialog` and IPC lets Notes Studio read study folders without browser permission prompts.

```bash
npm install && npm run build
npm run desktop:install
npm run dev:desktop       # with `npm run dev` running in another terminal
npm run build:desktop     # produces desktop/release installer
```

In the browser, Chromium's File System Access API remembers granted folder handles in IndexedDB for one-click rescans; other browsers fall back to `<input webkitdirectory>`.

---

## Tech stack

React 18 · TypeScript 5.4 · Vite 4 · Tailwind CSS 3 · Framer Motion 10 · Dexie 4 · Zustand 4 · React Router 6 · lucide-react · pdfjs-dist · mammoth · xlsx · jszip · sql.js.

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — data model, session flow, scoring, notes pipeline
- [LLM setup](docs/LLM_SETUP.md) — Ollama, LM Studio, OpenAI, OpenRouter, troubleshooting
- [Secure folder scanning](docs/SECURE_SCANNING.md) — browser permissions, scanner limits and privacy model
- [Question bank](docs/QUESTION_BANK.md) — schema, counts, validation, sample questions

---

## License

MIT © CodeVault Contributors. See [LICENSE](LICENSE).
