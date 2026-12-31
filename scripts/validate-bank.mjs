#!/usr/bin/env node
/**
 * Validates the built-in question bank before release.
 * Bundles the TypeScript bank with esbuild, loads it in Node and checks
 * structural invariants that would otherwise only surface at runtime.
 */
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'temp', 'bank-validate.cjs');
mkdirSync(path.dirname(outfile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/data/bank/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile,
  logLevel: 'silent',
});

const require = createRequire(import.meta.url);
const { SEED_QUESTIONS } = require(outfile);

const errors = [];
const categoryCounts = {};
const difficultyCounts = {};
const seenIds = new Set();
const seenPrompts = new Map();
const answerCounts = [0, 0, 0, 0];
const difficulties = ['beginner', 'intermediate', 'advanced', 'expert'];

for (const question of SEED_QUESTIONS) {
  const label = question.id || '(missing id)';
  categoryCounts[question.category] = (categoryCounts[question.category] || 0) + 1;
  difficultyCounts[question.difficulty] = (difficultyCounts[question.difficulty] || 0) + 1;

  if (!question.id) errors.push(`${label}: missing id`);
  if (seenIds.has(question.id)) errors.push(`${label}: duplicate id`);
  seenIds.add(question.id);

  const normalizedPrompt = String(question.prompt || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (normalizedPrompt.length < 12) errors.push(`${label}: prompt is too short`);
  if (seenPrompts.has(normalizedPrompt)) {
    errors.push(`${label}: duplicate prompt (also ${seenPrompts.get(normalizedPrompt)})`);
  }
  seenPrompts.set(normalizedPrompt, label);

  if (!difficulties.includes(question.difficulty)) errors.push(`${label}: invalid difficulty`);
  if (!Array.isArray(question.options) || question.options.length !== 4) {
    errors.push(`${label}: must have exactly 4 options`);
  } else {
    const cleaned = question.options.map((option) => String(option).trim().toLowerCase());
    if (cleaned.some((option) => option.length === 0)) errors.push(`${label}: empty option`);
    if (new Set(cleaned).size !== 4) errors.push(`${label}: duplicate options`);
  }
  if (![0, 1, 2, 3].includes(question.answer)) errors.push(`${label}: answer must be 0-3`);
  else answerCounts[question.answer] += 1;
  if (String(question.explanation || '').trim().length < 20) {
    errors.push(`${label}: explanation is too short`);
  }
}

const expectedCategories = 13;
const minPerCategory = 36;
const minPerDifficulty = 117;
if (Object.keys(categoryCounts).length !== expectedCategories) {
  errors.push(`expected ${expectedCategories} categories, found ${Object.keys(categoryCounts).length}`);
}
for (const [category, count] of Object.entries(categoryCounts)) {
  if (count < minPerCategory) {
    errors.push(`category ${category}: expected at least ${minPerCategory} questions, found ${count}`);
  }
}
for (const difficulty of difficulties) {
  if ((difficultyCounts[difficulty] || 0) < minPerDifficulty) {
    errors.push(`difficulty ${difficulty}: expected at least ${minPerDifficulty} questions, found ${difficultyCounts[difficulty] || 0}`);
  }
}
const coreCount = SEED_QUESTIONS.filter((q) => !q.id.startsWith('seed-bonus-') && !q.id.startsWith('seed-hnd-')).length;
const bonusCount = SEED_QUESTIONS.filter((q) => q.id.startsWith('seed-bonus-')).length;
const hndCount = SEED_QUESTIONS.filter((q) => q.id.startsWith('seed-hnd-')).length;
if (coreCount !== 468) errors.push(`expected 468 core questions, found ${coreCount}`);
if (bonusCount < 500) errors.push(`expected at least 500 merged bonus questions, found ${bonusCount}`);
if (hndCount < 20) errors.push(`expected at least 20 verified HND past questions, found ${hndCount}`);

console.log('CodeVault question bank validation');
console.log('──────────────────────────────────');
console.log(`Total questions : ${SEED_QUESTIONS.length} (${coreCount} core + ${bonusCount} merged + ${hndCount} HND past)`);
console.log(`Categories      : ${Object.keys(categoryCounts).length}`);
console.log('Per category    :', categoryCounts);
console.log('Per difficulty  :', difficultyCounts);
console.log('Answer spread   :', answerCounts);

if (errors.length > 0) {
  console.error(`\n✗ ${errors.length} validation error(s):`);
  for (const error of errors.slice(0, 80)) console.error('  -', error);
  if (errors.length > 80) console.error(`  ... and ${errors.length - 80} more`);
  process.exit(1);
}

console.log('\n✓ Question bank is structurally valid.');
