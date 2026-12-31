# Question bank

CodeVault ships with **992 hand-authored questions** covering **13 domains** (468 core + 524 merged bonus questions).

## Counts

| Dimension | Distribution |
| --- | --- |
| Domains | 13 × 36 core questions + 524 merged bonus questions |
| Difficulty | 300 beginner · 330 intermediate · 230 advanced · 132 expert |
| Answer positions (shipped) | Deterministically balanced across A–D; `npm run validate:bank` prints the current spread |

### Domains

1. Computer Fundamentals — hardware, OS, architecture, algorithms, data structures, complexity
2. Computer Networking — OSI, TCP/IP, routing, application protocols, wireless, cloud networking
3. Information Systems — enterprise systems, SDLC, ERP/CRM, data flows, IT governance
4. C Programming — pointers, memory, structs, bitwise operations, low-level systems
5. Web Programming — HTML, CSS, JS, browser internals, frameworks, APIs, performance, web security
6. Databases & SQL — relational modelling, SQL, normalisation, indexes, transactions, tuning, NoSQL
7. Software Engineering — process, requirements, Agile, architecture, quality, estimation, teamwork
8. System Design — scalability, reliability, caching, queues, consistency, trade-offs, real architectures
9. DevOps & Cloud — Linux, containers, CI/CD, orchestration, observability, IaC, cloud platforms
10. Security — AppSec, cryptography, authentication, network defence, OWASP, threat modelling
11. Testing & QA — unit/integration/E2E, TDD, mocking, coverage, performance engineering
12. Git & Tooling — internals, branching, merging, rebasing, workflows, developer tooling
13. Design Patterns — creational/structural/behavioural patterns, SOLID, architectural style

## Schema

```ts
export type Difficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export interface SeedQuestion {
  difficulty: Difficulty;
  prompt: string;
  options: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explanation: string;
}

export interface Question extends SeedQuestion {
  id: string;
  category: CategoryId;
  source: 'seed' | 'notes' | 'manual';
  sourceNote?: string;
  sourceId?: string;
  createdAt: number;
  timesSeen: number;
  timesCorrect: number;
  engine?: 'llm' | 'local';
}
```

### Difficulty metadata

| Tier | Label | Base XP | Colour |
| --- | --- | --- | --- |
| `beginner` | Beginner | 10 | `#34d399` |
| `intermediate` | Intermediate | 15 | `#38bdf8` |
| `advanced` | Advanced | 20 | `#a78bfa` |
| `expert` | Expert | 30 | `#fb7185` |

## Authoring format

Each domain lives in `src/data/bank/<domain>.ts` and exports an array of `q(...)` calls:

```ts
import { q } from './helpers';
import type { SeedQuestion } from './types';

export const networkingQuestions: SeedQuestion[] = [
  q(
    'beginner',
    'Which OSI layer is responsible for logical addressing and routing between networks?',
    ['Data link layer', 'Network layer', 'Transport layer', 'Session layer'],
    1,
    'Layer 3, the network layer, handles logical addressing (for example IP) and path selection between networks. Layer 2 handles local frame delivery.',
  ),
  // …35 more
];
```

The answer index in the authoring file is readable (often `1` or `2`). At load time `src/data/bank/index.ts` deterministically shuffles each question's options using a hash of the prompt and a mulberry32 PRNG, then remaps `answer`. This gives a balanced answer-position spread in the shipped app without making authoring painful.

### Sample questions (authored form)

**Computer Networking · Beginner**
> Which OSI layer is responsible for logical addressing and routing between networks?
> Data link layer · Network layer · Transport layer · Session layer
> **Answer:** Network layer. Layer 3 handles logical addressing (for example IP) and path selection between networks. Layer 2 handles local frame delivery.

**Computer Networking · Beginner**
> Which TCP port is used by HTTPS by default?
> 21 · 80 · 443 · 8080
> **Answer:** 443. HTTPS uses TCP port 443 by default; plain HTTP uses port 80. Port 8080 is a common alternative HTTP port.

**Computer Networking · Beginner**
> What does an HTTP `404` status code mean?
> The request succeeded · The client is not authenticated · The requested resource was not found · The server encountered an internal error
> **Answer:** The requested resource was not found. 404 Not Found means the origin server did not find a current representation for the target resource. 401 is unauthenticated and 500 is a server error.

> In the running app, option order is shuffled deterministically, so the correct option may appear under any letter. The explanation and content are unchanged.

## Validation rules

`npm run validate:bank` (`scripts/validate-bank.mjs`) checks:

- Exactly 13 categories, at least 36 questions per category (992 total).
- At least 117 questions per difficulty tier.
- 468 core questions with stable `seed-<category>-NNN` ids, plus 524 bonus questions with prompt-hash ids (`seed-bonus-<category>-<hash>`).
- Each question has exactly 4 options.
- No empty option text.
- Options are distinct (case-insensitive).
- `answer` is an integer in `0..3`.
- Prompt is non-trivial (length check).
- Explanation is present and non-trivial.
- Prints answer-position spread `[A, B, C, D]` so authors can spot skew.

It exits non-zero on failure, which makes it suitable for CI.

## Editing in the app

- **Question Bank** lists all questions with search, category, difficulty and source filters.
- **Edit** works on every question, including built-in ones. Built-in edits survive normal seeding because `ensureSeeded()` only adds missing ids.
- **Delete** is available for custom and note-generated questions. Built-in questions are protected; edit them instead, or use **Settings → Restore built-in bank** to return all 992 to their authored state.
- **Add question** creates a `manual` question with a generated id. It is immediately eligible for Quick Play, Custom Mix, category runs, difficulty tiers, Survival and Daily Challenge? Daily Challenge uses seed questions only, by design, so the daily set stays stable across custom additions.
- **Settings → Clear note data & custom questions** removes all `notes` and `manual` questions plus scanned notes.

## Adding or changing questions

1. Add `q(...)` calls to the relevant `src/data/bank/<domain>.ts` file, or create a new file and register it in `RAW_BY_CATEGORY` in `src/data/bank/index.ts`.
2. Add core questions in groups that keep the 36-per-domain baseline, or append deduplicated questions to `src/data/bank/forgeBonus.ts` using prompt-hash ids.
3. Run `npm run validate:bank`.
4. Bump `SEED_VERSION` in `src/data/bank/index.ts` when the shipped bank changes.
5. Run `npm run build`.

> Existing users keep their local edits to built-in questions (seeding is idempotent by id). Use **Restore built-in bank** in Settings to pull authored changes into an existing profile.

## Quality guidelines

- One unambiguous correct answer; distractors plausible and similar in length.
- Avoid “all of the above”, “none of the above” and joke options.
- Test understanding, not trivia about wording.
- Keep prompts self-contained; include code in backticks where relevant.
- Explanations should say why the answer is correct and, when useful, why a tempting distractor is wrong.
- Match the difficulty tier to the reasoning required, not just the obscurity of the fact.
- Re-run `npm run validate:bank` and spot-check answer spread after large edits.
