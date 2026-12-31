# Architecture

CodeVault is a browser-only single-page React application. It has no backend: every feature runs in the browser and persists to IndexedDB through Dexie.

## 1. Runtime shape

```
┌──────────────────────────────────────────────────────────────┐
│ Browser (HashRouter)                                         │
│  Layout → pages (Dashboard, Play, Quiz, Results, Notes, …)   │
│  Zustand: sessionStore (persisted), uiStore (toasts)         │
│  Hooks: useAppSettings, useProgress, useLaunchQuiz           │
└───────────────┬──────────────────────────────┬───────────────┘
                │                              │
        Dexie / IndexedDB              fetch() to LLM endpoint
        codevault-trivia               (only when LLM engine chosen)
                │
        File System Access API / file input
        (local notes, read-only, parsed in-browser)
```

- **HashRouter** keeps deep links working from any static host or sub-path.
- **Vite** builds with `base: './'` and manual chunks for React, Motion and data libraries. PDF.js, SheetJS, JSZip and sql.js are loaded lazily only when that file type is parsed.
- **No desktop runtime.** Notes are picked through the browser's File System Access API or a file input; all parsing stays on the device.

## 2. Data model (`src/data/db.ts`)

| Table | Key | Purpose |
| --- | --- | --- |
| `questions` | `id` | Seed, note-generated and manual questions. Indexes on category, difficulty, source, createdAt, `[category+difficulty]`, `[source+category]` |
| `attempts` | auto-increment | Every answer: question, category, difficulty, selected index, correctness, mode, time, combo, XP, timestamp |
| `reviewItems` | `questionId` | Misses with `misses`, `lastMissedAt`, `streakSinceMiss` |
| `categoryStats` | `category` | Answered / correct per domain |
| `dailyActivity` | `date` | Local `YYYY-MM-DD` answered / correct / XP |
| `progress` | `'me'` | XP, totals, current/best streak, daily streak, last played date, daily goal |
| `settings` | `key` | Sound, reduced motion, daily goal, LLM config, seed version |
| `noteSources` | `id` | Scanned folder or file group: name, path, kind, timestamps, doc/word totals |
| `noteDocs` | `id` | Extracted document text, extension, kind, size, words, source id |
| `achievements` | `id` | Unlock timestamp per achievement |

### Seeding

`ensureSeeded()` runs once at app boot. It checks which built-in ids are missing, bulk-adds only those rows (so edits survive), writes `seedVersion` and ensures the singleton progress row exists. `restoreSeedBank()` bulk-puts all authored questions back. `clearGeneratedData()` deletes non-seed questions, their review cards, and all note sources/documents.

## 3. Question bank

- `src/data/bank/types.ts` defines `SeedQuestion`, `Question`, `Difficulty`, `DIFFICULTY_META`.
- Thirteen category files each export 36 core `SeedQuestion` values through the tiny `q()` authoring helper; `forgeBonus.ts` adds 524 deduplicated bonus questions mapped onto those domains.
- `src/data/bank/index.ts` concatenates them, assigns stable ids (`seed-<category>-NNN` for core, `seed-bonus-<category>-<prompt-hash>` for bonus), adds `source: 'seed'`, `createdAt`, `timesSeen` and `timesCorrect`, and deterministically shuffles options per question using a hash of the id and a mulberry32 PRNG. Appending bonus questions never renumbers existing ids or invalidates saved progress.
- `scripts/validate-bank.mjs` enforces 13 categories with at least 36 questions each, 468 core + 524 bonus, at least 117 per difficulty, four non-empty distinct options, an in-range answer, a non-trivial explanation, and prints answer-position spread.

## 4. Quiz lifecycle

1. A page calls `useLaunchQuiz().launch(config)`.
2. `sessionStore.start(config)` calls `buildQuiz(config)` in `src/lib/quizBuilder.ts`.
3. `buildQuiz` reads the bank, applies the mode filters, shuffles the pool and returns `prepareQuestion()` copies whose options are freshly shuffled. Daily Challenge uses a date-seeded PRNG and one question from each of 10 categories.
4. `QuizPage` renders the current question. On answer, `sessionStore.submit()` computes correctness, combo, XP, lives and time; then `recordAnswer()` writes everything atomically.
5. `recordAnswer()` runs one Dexie transaction over attempts, progress, category stats, daily activity, review items and the question counters, then evaluates achievements.
6. `sessionStore.next()` advances or finishes (last question or zero lives). Timed Rush calls `finish()` when the countdown reaches zero. `ResultsPage` reads the finished session.
7. The active/finished session is persisted by Zustand `persist` to `localStorage` (`codevault-session-v1`), so a reload does not lose an in-progress run or a results screen.

### Mode filters

| Mode | Pool | Limit |
| --- | --- | --- |
| `quick` | All questions (optional category/difficulty) | `count` (default 10) |
| `category` | Category filter | 10 |
| `difficulty` | Difficulty filter | 10 |
| `notes` | `source === 'notes'` | 10 |
| `timed` | All | 10 + 90 s timer |
| `survival` | All | Entire shuffled pool, 3 lives |
| `review` | Current review queue, newest misses first | 20 |
| `daily` | One seeded question from 10 date-shuffled categories | 10 |

Custom Mix uses `mode: 'quick'` with optional category, difficulty and count (5–50).

## 5. Scoring and progression (`src/lib/scoring.ts`)

- `xpForCorrectAnswer(difficulty, combo)` = base XP + `min(10, (combo − 1) × 2)`.
- `xpThresholdForLevel(n) = 50 × n × (n − 1)`. `levelFromXp` walks levels; `getLevelInfo` returns progress to the next level.
- Titles: Initiate (1), Builder (3), Engineer (5), Architect (9), Principal (14), Legend (20).
- Daily streak: same local date keeps the streak; yesterday increments; anything older resets to 1.
- Mastery: `min(100, round(correct / max(10, answered) × 100))`. Labels: Not started, Warming up, Developing, Strong, Mastered.
- Activity chart data: `getRecentActivity(rows, days)` returns the last N local days, filling gaps.

### Review queue

A wrong answer upserts `{ misses + 1, lastMissedAt: now, streakSinceMiss: 0 }`. A correct answer increments `streakSinceMiss`; at 2 the row is deleted. The queue therefore retires a card only after two consecutive correct answers.

### Achievements (`src/lib/achievements.ts`)

Twelve declarative definitions, each with `progress(context) => [current, target]`. `checkAchievements()` computes context from progress, category stats, note source count and generated-note question count, unlocks newly completed rows and pushes a toast. `sharpshooter` additionally requires at least 50 answers before checking 90% accuracy.

## 6. Notes pipeline

```
Picker (File System Access API | <input type=file>)
        │
        ▼
fileScanner.ts ── limits: 300 files, 5 MB/file, skip hidden/symlink/deps
        │
        ▼
parsers.ts ── text/UTF-8, HTML → DOMParser text, PDF → pdfjs-dist, DOCX → mammoth, XLSX/XLS → SheetJS, PPTX → JSZip + XML, SQLite → sql.js
        │        normalize: NUL strip, newline normalise, 200k char cap
        ▼
notes.ts addScanGroups() ── source id = hash(kind:path), doc id = hash(source:path:size)
        │                    bulkPut docs, recompute source docCount/wordCount, achievements
        ▼
llm.ts generateQuestionsFromDoc()
   ├─ engine 'local' → generateLocally(): definition matching + cloze extraction
   └─ engine 'llm'   → POST {baseUrl}/chat/completions, strict prompt, JSON repair
        │
        ▼
notes.ts addGeneratedQuestions() ── dedupe prompt text, assign ids, source='notes',
        │                           sourceId, sourceNote, engine, createdAt
        ▼
IndexedDB questions ── visible in Bank, playable in “From My Notes”
```

### LLM output validation

`normalizeGeneratedQuestion()` rejects items that lack a prompt (≥12 chars), exactly four non-empty distinct options, a coercible answer index (0–3, `A–D`, or matching option text) or an explanation (≥12 chars). `parseJsonLoose()` strips code fences and extracts the outermost JSON object or array. Invalid items are dropped; if none survive, the call throws a clear error.

### Offline extractor

`generateLocally()` strips code fences, scripts and markup; splits sentences; finds definition-like statements (`X is/are/refers to/means …`) and builds “what is stated about X?” questions with other predicates as distractors. It also builds cloze questions for frequent/backticked/capitalised terms. Quality is intentionally labelled lower than an LLM in the UI.

## 7. UI and state

- **Layout** (`src/components/Layout.tsx`): fixed glass sidebar on desktop, animated drawer on mobile, live level card, review badge, note-question badge, toasts.
- **AmbientBackground**: fixed grid, gradient blobs and noise; sits behind all pages.
- **sessionStore** (Zustand + persist): config, prepared questions, index, answers, status, timers, lives, combo, XP. Persisted fields exclude transient loading/error flags.
- **uiStore**: toast queue, capped at the latest four, auto-dismissed.
- **useAppSettings** / **useProgress**: `useLiveQuery` wrappers so UI reacts to IndexedDB changes.
- **Settings**: form state syncs from live settings; save writes all keys and syncs `dailyGoal` to progress. LLM testing calls `GET {baseUrl}/models` with a 15 s timeout.
- **Reduced motion**: toggles a root `reduce-motion` class (CSS) and Framer Motion `MotionConfig reducedMotion="always"`.

## 8. Offline behaviour

- All data and logic are local. The app is a static bundle and has no network dependency after load.
- Fonts are bundled via `@fontsource-variable`, so typography works offline.
- Sounds are synthesized with the Web Audio API; there are no audio assets to fetch.
- LLM generation is the only outbound request and is opt-in.

## 9. Extension points

- **Add a domain:** extend `CATEGORY_IDS` / `CATEGORIES` in `src/data/categories.ts`, add an authoring file and register it in `src/data/bank/index.ts`, add an icon mapping in `CategoryIcon.tsx`, and update `validate-bank.mjs` expectations.
- **Add a mode:** extend `SessionMode`, build the pool in `buildQuiz`, add a config helper, and add a card in `PlayHub`.
- **Add an achievement:** append to `ACHIEVEMENTS` and add an icon mapping in `AchievementIcon.tsx`.
- **Add a parser:** extend `SUPPORTED_EXTENSIONS` / `kindForExtension` and `extractTextFromFile` in `parsers.ts`; and add it to the accept list in `NotesPage.tsx`.
