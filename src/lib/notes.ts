import { db, type NoteDoc, type NoteSource } from '../data/db';
import type { Question } from '../data/bank/types';
import type { GeneratedQuestion, GenerationEngine } from './llm';
import type { ScanGroup } from './fileScanner';
import { checkAchievements } from './progress';
import { hashString, uid } from './utils';

export interface AddSourcesResult {
  sources: NoteSource[];
  docsAdded: number;
  skipped: number;
  errors: string[];
}

function normalizePrompt(prompt: string): string {
  return prompt.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Persist scanned files into sources + documents. Re-scanning the same folder updates docs. */
export async function addScanGroups(groups: ScanGroup[]): Promise<AddSourcesResult> {
  const now = Date.now();
  const sources: NoteSource[] = [];
  let docsAdded = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const group of groups) {
    skipped += group.skipped;
    errors.push(...group.errors);
    if (group.files.length === 0) continue;

    const sourceId = `src-${hashString(`${group.kind}:${group.path}`)}`;
    const existing = await db.noteSources.get(sourceId);
    const source: NoteSource = {
      id: sourceId,
      name: group.name,
      path: group.path,
      kind: group.kind,
      addedAt: existing?.addedAt ?? now,
      lastScanAt: now,
      docCount: 0,
      wordCount: 0,
    };

    const docs: NoteDoc[] = group.files.map((file) => ({
      id: `doc-${hashString(`${sourceId}:${file.path}:${file.size}`)}`,
      sourceId,
      name: file.name,
      path: file.path,
      ext: file.ext,
      kind: file.kind,
      text: file.text,
      size: file.size,
      words: file.words,
      addedAt: now,
    }));

    await db.transaction('rw', [db.noteSources, db.noteDocs], async () => {
      await db.noteDocs.bulkPut(docs);
      const storedDocs = await db.noteDocs.where('sourceId').equals(sourceId).toArray();
      source.docCount = storedDocs.length;
      source.wordCount = storedDocs.reduce((total, doc) => total + doc.words, 0);
      await db.noteSources.put(source);
    });

    docsAdded += docs.length;
    sources.push(source);
  }

  if (sources.length > 0) await checkAchievements();
  return { sources, docsAdded, skipped, errors };
}

export async function deleteNoteSource(sourceId: string): Promise<void> {
  const customIds = await db.questions
    .filter((question) => question.source === 'notes' && question.sourceId === sourceId)
    .primaryKeys();
  await db.transaction(
    'rw',
    [db.noteSources, db.noteDocs, db.questions, db.reviewItems],
    async () => {
      if (customIds.length > 0) {
        await db.questions.bulkDelete(customIds);
        await db.reviewItems.bulkDelete(customIds);
      }
      await db.noteDocs.where('sourceId').equals(sourceId).delete();
      await db.noteSources.delete(sourceId);
    },
  );
}

/** Store generated questions, skipping prompts that already exist in the note bank. */
export async function addGeneratedQuestions(
  doc: NoteDoc,
  generated: GeneratedQuestion[],
  engine: GenerationEngine,
): Promise<Question[]> {
  if (generated.length === 0) return [];
  const existing = await db.questions.where('source').equals('notes').toArray();
  const seen = new Set(existing.map((question) => normalizePrompt(question.prompt)));
  const now = Date.now();
  const rows: Question[] = [];

  for (const item of generated) {
    const key = normalizePrompt(item.prompt);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      ...item,
      id: `notes-${uid('q')}`,
      source: 'notes',
      sourceId: doc.sourceId,
      sourceNote: doc.path,
      engine,
      createdAt: now,
      timesSeen: 0,
      timesCorrect: 0,
    });
  }

  if (rows.length > 0) {
    await db.questions.bulkAdd(rows);
    await checkAchievements();
  }
  return rows;
}

export async function deleteQuestion(questionId: string): Promise<void> {
  await db.transaction('rw', [db.questions, db.reviewItems], async () => {
    await db.questions.delete(questionId);
    await db.reviewItems.delete(questionId);
  });
}

export async function updateQuestion(question: Question): Promise<void> {
  await db.questions.put(question);
}
