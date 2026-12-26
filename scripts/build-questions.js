#!/usr/bin/env node
/**
 * Question SEO Engine — Validator & Plan Builder
 * Usage: node scripts/build-questions.js
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = process.cwd();
const SEO_DIR = path.join(ROOT, 'seo');
const FACTS_PATH = path.join(SEO_DIR, 'facts.json');
const QUESTIONS_PATH = path.join(SEO_DIR, 'questions.json');
const PLAN_PATH = path.join(SEO_DIR, 'question-plan.json');

function getPath(obj, dotPath) {
  return dotPath.split('.').reduce((acc, key) => (acc && acc[key] !== undefined ? acc[key] : undefined), obj);
}

function hashFile(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p, 'utf8')).digest('hex').slice(0, 16);
}

const facts = JSON.parse(fs.readFileSync(FACTS_PATH, 'utf8'));
const bank = JSON.parse(fs.readFileSync(QUESTIONS_PATH, 'utf8'));

let readyCount = 0;
let needsFactCount = 0;
let errors = 0;
const byType = {};

for (const q of bank.questions) {
  byType[q.type] = (byType[q.type] || 0) + 1;
  if (q.status === 'ready') {
    const val = getPath(facts, q.answerSource);
    if (val === undefined || val === null || val === '') {
      console.error(`[FAIL] Question ${q.id} is marked ready but fact "${q.answerSource}" is missing!`);
      errors++;
    } else {
      readyCount++;
    }
  } else {
    needsFactCount++;
  }
}

if (errors > 0) {
  process.exit(1);
}

const plan = {
  generatedAt: new Date().toISOString(),
  factsHash: hashFile(FACTS_PATH),
  questionsHash: hashFile(QUESTIONS_PATH),
  totalQuestions: bank.questions.length,
  readyCount,
  needsFactCount,
  byType,
};

fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2), 'utf8');
console.log(`Question SEO plan built: total=${plan.totalQuestions}, ready=${readyCount}, needs-fact=${needsFactCount}`);
console.log('By type:', byType);
