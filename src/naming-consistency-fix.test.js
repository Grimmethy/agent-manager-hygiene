'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { register, fix, snakeToCamel } = require('./naming-consistency-fix.js');
const { recordSuppression } = require('./suppression-store.js');

const FIXTURE = path.join(__dirname, '..', 'tests', 'fixtures', 'naming-mix.js');

function tempRepo(files) {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'naming-fix-'));
  const pipelineDir = path.join(repoRoot, 'pipeline');
  fs.mkdirSync(pipelineDir, { recursive: true });
  for (const [rel, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repoRoot, rel)), { recursive: true });
    fs.writeFileSync(path.join(repoRoot, rel), content);
  }
  return { repoRoot, pipelineDir };
}

test('register registers naming-consistency-fix at priority 0 with a fix function', () => {
  const calls = [];
  register({ registerTaskSource: (id, opts) => calls.push({ id, opts }) });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].id, 'naming-consistency-fix');
  assert.equal(calls[0].opts.priority, 0);
  assert.equal(typeof calls[0].opts.fix, 'function');
});

test('snakeToCamel converts snake_case and leaves camelCase alone', () => {
  assert.equal(snakeToCamel('load_config'), 'loadConfig');
  assert.equal(snakeToCamel('retry_count'), 'retryCount');
});

test('fix renames every snake_case local and function in a temp copy of the fixture', () => {
  const src = fs.readFileSync(FIXTURE, 'utf8');
  const { repoRoot, pipelineDir } = tempRepo({ 'lib/naming-mix.js': src });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  const names = ['load_config', 'user_id', 'retry_count'];
  names.forEach((identifier, i) => {
    const r = fix(ctx, { rule: 'naming_consistency', file: 'lib/naming-mix.js', line: i + 1, identifier });
    assert.equal(r.status, 'renamed', identifier);
  });
  const out = fs.readFileSync(path.join(repoRoot, 'lib/naming-mix.js'), 'utf8');
  assert.ok(out.includes('function loadConfig('));
  assert.ok(out.includes('const userId = 1;'));
  assert.ok(out.includes('let retryCount = 0;'));
  assert.ok(!/\bload_config\b|\buser_id\b|\bretry_count\b/.test(out));
  assert.equal(ctx.history.filter((e) => e.status === 'renamed').length, 3);
});

test('a flag the user suppressed through suppression-store.js is not renamed, and the skip is recorded', () => {
  const src = 'let retry_count = 0;\nmodule.exports = { retry_count };\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'src/a.js': src });
  recordSuppression(pipelineDir, { rule: 'naming_consistency', file: 'src/a.js', snippet: 'retry_count', taskId: 't1' });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  const r = fix(ctx, { rule: 'naming_consistency', file: 'src/a.js', line: 1, identifier: 'retry_count' });
  assert.deepEqual(r, { status: 'skipped', reason: 'suppressed' });
  assert.equal(fs.readFileSync(path.join(repoRoot, 'src/a.js'), 'utf8'), src);
  assert.equal(ctx.history[0].reason, 'suppressed');
});

test('a rename whose camelCase target already exists in the file is skipped, not applied', () => {
  const src = 'const user_id = 1;\nconst userId = 2;\nmodule.exports = { user_id, userId };\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'src/c.js': src });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  const r = fix(ctx, { rule: 'naming_consistency', file: 'src/c.js', line: 1, identifier: 'user_id' });
  assert.equal(r.status, 'skipped');
  assert.equal(r.reason, 'collision');
  assert.equal(fs.readFileSync(path.join(repoRoot, 'src/c.js'), 'utf8'), src);
});

test('a duplicate flag already queued for the same rule::file::line is skipped', () => {
  const src = 'let retry_count = 0;\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'src/d.js': src });
  const queued = { rule: 'naming_consistency', file: 'src/d.js', line: 1, identifier: 'retry_count', projectSlug: 'p' };
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [queued], history: [] };
  const r = fix(ctx, { rule: 'naming_consistency', file: 'src/d.js', line: 1, identifier: 'retry_count' });
  assert.equal(r.reason, 'duplicate-flag');
});

test('a file under a vendor path is skipped and left byte-identical', () => {
  const src = 'let retry_count = 0;\nmodule.exports = { retry_count };\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'vendor/lib/v.js': src });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  const r = fix(ctx, { rule: 'naming_consistency', file: 'vendor/lib/v.js', line: 1, identifier: 'retry_count' });
  assert.deepEqual(r, { status: 'skipped', reason: 'vendored-path' });
  assert.equal(fs.readFileSync(path.join(repoRoot, 'vendor/lib/v.js'), 'utf8'), src);
});

test('an exported snake_case name is never renamed, and the skip is recorded', () => {
  const src = 'let user_id = 1;\nmodule.exports = { user_id };\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'src/f.js': src });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  const r = fix(ctx, { rule: 'naming_consistency', file: 'src/f.js', line: 1, identifier: 'user_id' });
  assert.deepEqual(r, { status: 'skipped', reason: 'exported' });
  assert.equal(fs.readFileSync(path.join(repoRoot, 'src/f.js'), 'utf8'), src);
});

test('a second genuine pair in the same src file is not deduplicated away and both are renamed', () => {
  const src = 'let first_pair = 1;\nlet second_pair = 2;\nconsole.log(first_pair, second_pair);\n';
  const { repoRoot, pipelineDir } = tempRepo({ 'src/e.js': src });
  const ctx = { repoRoot, pipelineDir, projectTag: 'p', flags: [], history: [] };
  assert.equal(fix(ctx, { rule: 'naming_consistency', file: 'src/e.js', line: 1, identifier: 'first_pair' }).status, 'renamed');
  assert.equal(fix(ctx, { rule: 'naming_consistency', file: 'src/e.js', line: 2, identifier: 'second_pair' }).status, 'renamed');
  const out = fs.readFileSync(path.join(repoRoot, 'src/e.js'), 'utf8');
  assert.ok(out.includes('let firstPair = 1;') && out.includes('let secondPair = 2;'));
});
