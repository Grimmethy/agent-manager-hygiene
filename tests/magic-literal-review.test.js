'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { register, review, parseVerdict } = require('../src/magic-literal-review.js');

// a.js: the literal 5000 on lines 5, 9 and 20. b.js: the same literal on line 1.
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mlr-'));
  const lines = [];
  for (let i = 1; i <= 40; i++) {
    lines.push(i === 5 || i === 9 || i === 20 ? 'const timeout = 5000;' : `const x${i} = ${i};`);
  }
  fs.writeFileSync(path.join(dir, 'a.js'), lines.join('\n'));
  fs.writeFileSync(path.join(dir, 'b.js'), 'const t = 5000;\n');
  return dir;
}

// Stub of suppression-store: an in-memory set keyed by rule + snippet, plus a record log.
function stubStore() {
  const suppressed = new Set();
  const records = [];
  return {
    records,
    isSuppressed: (_p, rule, key) => suppressed.has(`${rule}|${key}`),
    recordSuppression: (_p, row) => {
      records.push(row);
      suppressed.add(`${row.rule}|${row.snippet}`);
    },
  };
}

const finding = (file, line) => ({
  rule: 'magic-literal', file, line, value: '5000', count: 3, type: 'numeric', detail: '',
});

test('register returns name magic_literal and the four functions', () => {
  const m = register({});
  assert.equal(m.name, 'magic_literal');
  assert.equal(typeof m.scan, 'function');
  assert.equal(typeof m.fix, 'function');
  assert.equal(typeof m.review, 'function');
});

test('parseVerdict accepts only a single clear verdict word', () => {
  assert.equal(parseVerdict('false_positive\n'), 'false_positive');
  assert.equal(parseVerdict(' MAGIC '), 'magic');
  assert.equal(parseVerdict('false_positive because it is a format string'), 'unsure');
  assert.equal(parseVerdict(undefined), 'unsure');
});

test('a throwing model, or any non-false_positive verdict, keeps every finding', async () => {
  const repoRoot = makeRepo();
  const cases = {
    throws: async () => { throw new Error('timeout'); },
    magic: async () => 'magic',
    unsure: async () => 'unsure',
    garbage: async () => 'I cannot determine this',
    noModel: undefined,
  };
  for (const [label, call] of Object.entries(cases)) {
    const store = stubStore();
    const out = await review([finding('a.js', 5)], { repoRoot, pipelineDir: 'p', call, store });
    assert.equal(out.kept.length, 1, `${label}: finding kept`);
    assert.equal(out.dismissed.length, 0, `${label}: nothing dismissed`);
    assert.equal(store.records.length, 0, `${label}: nothing recorded`);
  }
});

test('false_positive dismisses only the one site; same literal elsewhere still reaches the model', async () => {
  const repoRoot = makeRepo();
  const store = stubStore();
  const prompts = [];
  const call = async (prompt) => {
    prompts.push(prompt);
    return prompt.includes('File: a.js:5\n') ? 'false_positive' : 'magic';
  };
  const findings = [finding('a.js', 5), finding('a.js', 9), finding('b.js', 1)];
  const out = await review(findings, { repoRoot, pipelineDir: 'p', call, store });

  assert.deepEqual(out.dismissed.map((f) => `${f.file}:${f.line}`), ['a.js:5']);
  assert.deepEqual(out.kept.map((f) => `${f.file}:${f.line}`), ['a.js:9', 'b.js:1']);
  assert.equal(prompts.length, 3, 'all three sites reached the model on the first pass');
  assert.ok(prompts.some((p) => p.includes('File: a.js:9\n')), 'a.js:9 reached the model');
  assert.ok(prompts.some((p) => p.includes('File: b.js:1\n')), 'b.js:1 reached the model');

  // One history event per dismissal, carrying file, value, line and verdict.
  assert.equal(store.records.length, 1);
  const rec = store.records[0];
  assert.equal(rec.rule, 'magic-literal');
  assert.equal(rec.file, 'a.js');
  assert.match(rec.cause, /verdict=false_positive/);
  assert.match(rec.cause, /value="5000"/);
  assert.match(rec.cause, /line=5 /);

  // A second pass: the dismissed site is skipped with no model call; the others are still judged.
  const before = prompts.length;
  const again = await review(findings, { repoRoot, pipelineDir: 'p', call, store });
  assert.deepEqual(again.dismissed.map((f) => `${f.file}:${f.line}`), ['a.js:5']);
  assert.equal(prompts.length - before, 2, 'only the two undismissed sites called the model');
});

test('a failed dismissal write keeps the finding', async () => {
  const repoRoot = makeRepo();
  const store = stubStore();
  store.recordSuppression = () => { throw new Error('disk full'); };
  const out = await review([finding('a.js', 5)], {
    repoRoot, pipelineDir: 'p', call: async () => 'false_positive', store,
  });
  assert.equal(out.kept.length, 1);
  assert.equal(out.dismissed.length, 0);
});
