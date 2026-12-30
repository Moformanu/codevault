# LLM setup for Notes Studio

Notes Studio can generate multiple-choice questions with any **OpenAI-compatible** `/chat/completions` endpoint. You do not need an LLM to use the app: the built-in **Offline extractor** works with zero setup. Use an LLM when you want deeper, better-distracted questions from real study notes.

## Where to configure

Open **Settings → Notes Studio · LLM** and fill in:

| Field | Meaning | Example |
| --- | --- | --- |
| API base URL | Root of the OpenAI-compatible API, usually ending in `/v1` | `http://localhost:11434/v1` |
| Model | Exact model id or tag | `llama3.1:8b` |
| API key | Optional for local models; required for most cloud APIs | `sk-…` |
| Temperature | Lower is more consistent; 0.1–0.3 is ideal for quiz writing | `0.2` |

Press **Test connection** (calls `GET {baseUrl}/models`), then **Save changes**. The connection badge should read **Configured**.

> A trailing `/chat/completions` is stripped automatically, so pasting the full endpoint URL also works.

---

## Option A — Ollama (local, free)

1. Install Ollama from <https://ollama.com>.
2. Pull a model with reliable instruction-following and JSON output:

   ```bash
   ollama pull llama3.1:8b
   ```

   Good alternatives: `qwen2.5:7b`, `mistral-nemo`, `gemma2:9b`, `llama3.1:70b` (if you have the memory).

3. Make sure Ollama is running (`ollama list` should answer).
4. Ollama rejects browser requests from unknown origins by default. Allow the CodeVault origin:

   ```bash
   # macOS / Linux
   OLLAMA_ORIGINS="*" ollama serve

   # Windows PowerShell
   $env:OLLAMA_ORIGINS="*"; ollama serve
   ```

   For a tighter setup, allow only the exact origins you use, e.g. `OLLAMA_ORIGINS=http://127.0.0.1:5173,http://localhost:4173`.

5. In CodeVault Settings choose the **Ollama** preset (or enter manually):
   - Base URL: `http://localhost:11434/v1`
   - Model: the exact tag from `ollama list`, e.g. `llama3.1:8b`
   - API key: leave empty
6. **Test connection** → **Save changes**.

---

## Option B — LM Studio (local, free)

1. Install LM Studio and download a model.
2. Open the **Local Server** tab, load the model and start the server (default port `1234`).
3. Enable **CORS** in the server settings.
4. In CodeVault Settings choose the **LM Studio** preset, or enter:
   - Base URL: `http://localhost:1234/v1`
   - Model: the model id shown in LM Studio (the preset uses `local-model` as a placeholder — replace it with the exact id from `GET /models` or the Test connection result)
   - API key: leave empty
5. **Test connection** → **Save changes**.

---

## Option C — OpenAI

1. Create an API key at <https://platform.openai.com/api-keys>.
2. In CodeVault Settings choose the **OpenAI** preset, or enter:
   - Base URL: `https://api.openai.com/v1`
   - Model: `gpt-4o-mini` (cost-effective) or a stronger model for difficult source material
   - API key: your `sk-…` key
3. **Test connection** → **Save changes**.

**Cost note:** each generated batch sends up to ~9,000 characters of note excerpt plus the system prompt. Start with 3 questions per document and a small model.

---

## Option D — OpenRouter

1. Create a key at <https://openrouter.ai/keys>.
2. Choose the **OpenRouter** preset, or enter:
   - Base URL: `https://openrouter.ai/api/v1`
   - Model: any supported id, e.g. `openai/gpt-4o-mini`, `anthropic/claude-3.5-haiku`, `meta-llama/llama-3.1-8b-instruct`
   - API key: your OpenRouter key
3. **Test connection** → **Save changes**.

---

## Option E — Any other OpenAI-compatible server

CodeVault only needs:

- `GET {baseUrl}/models` for the connection test (optional but recommended)
- `POST {baseUrl}/chat/completions` with `model`, `temperature`, `messages` and optional `Authorization: Bearer <key>`
- A response shaped like `{ "choices": [{ "message": { "content": "..." } }] }` where `content` is JSON text (or an array of text parts)

This covers vLLM, llama.cpp server, LocalAI, LiteLLM, Azure OpenAI-compatible gateways (use the full deployment base URL), Groq, Together and similar providers.

---

## What the prompt asks the model to do

The system prompt instructs the model to:

1. Use **only facts supported by the supplied notes** — never invent APIs, numbers or claims.
2. Write self-contained questions (no “according to the passage”).
3. Return exactly four options and one correct answer.
4. Make distractors plausible, similar in length and clearly wrong to an expert.
5. Avoid “all/none of the above”, jokes, ambiguity and trick wording.
6. Give a 1–3 sentence explanation.
7. Preserve code identifiers in backticks.
8. Return only JSON:

   ```json
   {
     "questions": [
       {
         "prompt": "...",
         "options": ["...", "...", "...", "..."],
         "answer": 0,
         "explanation": "...",
         "difficulty": "intermediate",
         "category": "networking"
       }
     ]
   }
   ```

CodeVault then validates every item: prompt length, four non-empty distinct options, answer coercible to 0–3 (number, `A–D`, or exact option text), explanation length, and category/difficulty fallback. Invalid items are dropped. If nothing survives validation, the UI reports an error instead of adding junk to your bank.

---

## Excerpt selection for long notes

`sampleExcerpt()` keeps up to ~9,000 characters:

- Short notes are sent whole.
- Very long single-block text keeps the head and tail.
- Multi-paragraph notes keep a head budget, a tail budget and evenly sampled middle paragraphs, separated by `[...excerpt...]` markers.

This keeps prompts bounded while preserving definitions from different parts of a document. For best results, split very large notes into focused files before scanning.

---

## Offline extractor vs LLM

| | Offline extractor | LLM |
| --- | --- | --- |
| Setup | None | Endpoint + model |
| Network | Never | Calls your endpoint |
| Privacy | Notes never leave the device | Trimmed excerpt sent to endpoint |
| Style | Definition matching + cloze | Nuanced, exam-style questions |
| Best for | Quick reps, definitions, glossaries | Dense notes, trade-offs, code explanations |

The engine selector in Notes Studio supports **Auto** (LLM if configured, otherwise offline), **LLM**, and **Offline extractor**.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Test connection fails with `Failed to fetch` | Server not running, wrong port, CORS blocked, or the app is on HTTPS and the endpoint is `http://localhost` (mixed content) | Start the server; allow the CodeVault origin (`OLLAMA_ORIGINS`, LM Studio CORS). From an HTTPS deployment, use an HTTPS endpoint or the offline extractor |
| Test passes but generation returns 404 | Base URL missing `/v1`, or wrong path | Use the API root ending in `/v1`; CodeVault appends `/chat/completions` |
| `The LLM endpoint returned 401/403` | Missing or invalid API key | Paste the key in Settings and save |
| `The LLM endpoint returned 404` mentioning model | Model id/tag does not exist | Copy the exact id from the Test connection model list or `ollama list` |
| `The model responded, but none of its questions passed validation` | Small model produced malformed JSON or too few options | Try a larger/instruction-tuned model, lower temperature, or generate fewer questions per document |
| Generation is slow or times out | Local model too large, long notes | Use a smaller model, split notes, generate 2–3 questions per document. The request timeout is 120 s |
| “No LLM endpoint is configured” | Engine is set to LLM with empty base URL/model | Add settings or switch engine to Auto/Offline |
| “The offline extractor could not find enough…” | Notes have too few definition-like sentences | Use an LLM, or add prose definitions to the notes |

---

## Security notes

- The API key is stored in local IndexedDB (`settings` table) and sent only in the `Authorization` header to the base URL you configure.
- Requests are made directly from the browser. No remote scripts are loaded; only the endpoint you configure is called.
- For a public web deployment, do **not** ask visitors to paste provider keys into a shared build. Proxy LLM calls through your own backend and keep keys server-side.
- Treat generated questions as drafts: they are validated structurally, but you should still review factual accuracy, especially for niche or fast-moving topics. You can edit every generated question in **Question Bank**.
