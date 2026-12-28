'use strict';

// Parse-error handling in nextFunctionLengthReviewTask: an unparseable coverage or flags
// file must be logged (path + error message) and must not throw; the scan then proceeds.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

function freshPlugin(repoRoot) {
  process.env.AGENT_MANAGER_REPO_ROOT = repoRoot;
  process.env.AGENT_MANAGER_PIPELINE_DIR = repoRoot;
  const registry = require('agent-manager/src/task-source-registry.js');
  registry.clearRegistry();
  const { clearModelProfileRegistry } = require('agent-manager/src/model-profile-registry.js');
  clearModelProfileRegistry();
  delete require.cache[require.resolve('agent-manager/src/task-sources.js')];
  delete require.cache[require.resolve('./function-length-review.js')];
  const { getConfig } = require('agent-manager/src/config.js');
  const { nextCandidateFulfillmentTask, taskIdExistsInQueue, taskPriority } = require('agent-manager/src/task-sources.js');
  const deps = { getConfig, nextCandidateFulfillmentTask, taskIdExistsInQueue, taskPriority };
  const mod = require('./function-length-review.js');
  mod.register(deps);
  return { ...deps, nextFunctionLengthReviewTask: mod.nextFunctionLengthReviewTask };
}

function captureConsoleError(fn) {
  const original = console.error;
  const lines = [];
  console.error = (...args) => { lines.push(args.map(String).join(' ')); };
  try {
    return { result: fn(), lines };
  } finally {
    console.error = original;
  }
}

test('invalid coverage JSON is logged with its path and error, and the scan still runs', () => {
  delete process.env.AGENT_MANAGER_FUNCTION_LENGTH_COVERAGE_PATH;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'function-length-review-parse-'));
  const deps = freshPlugin(dir);
  const coveragePath = path.join(dir, 'function-length-coverage.json');
  fs.writeFileSync(coveragePath, '{not json');

  const { lines } = captureConsoleError(() => {
    assert.doesNotThrow(() => deps.nextFunctionLengthReviewTask({
      repoRoot: dir, pipelineDir: dir, defaultDomain: 'default', taskIdExistsInQueue: deps.taskIdExistsInQueue,
    }));
  });

  const joined = lines.join('\n');
  assert.ok(joined.includes(coveragePath), `log should name the coverage path: ${joined}`);
  assert.ok(joined.includes('ignoring unparseable coverage file'), `log should say what was ignored: ${joined}`);
  // Criterion 3: unknown lastScannedAt -> due -> scan ran and rewrote coverage.
  const rewritten = JSON.parse(fs.readFileSync(coveragePath, 'utf8'));
  assert.ok(rewritten.lastScannedAt, 'scan should have recorded lastScannedAt');
});

test('invalid flags JSON under queue/ is logged with its path and error, and the call does not throw', () => {
  delete process.env.AGENT_MANAGER_FUNCTION_LENGTH_COVERAGE_PATH;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'function-length-review-parse-'));
  const deps = freshPlugin(dir);
  fs.mkdirSync(path.join(dir, 'queue'), { recursive: true });
  const flagsPath = path.join(dir, 'queue', 'function-length-flags.json');
  fs.writeFileSync(flagsPath, '{not json');

  const { lines } = captureConsoleError(() => {
    assert.doesNotThrow(() => deps.nextFunctionLengthReviewTask({
      repoRoot: dir, pipelineDir: dir, defaultDomain: 'default', taskIdExistsInQueue: deps.taskIdExistsInQueue,
    }));
  });

  const joined = lines.join('\n');
  assert.ok(joined.includes(flagsPath), `log should name the flags path: ${joined}`);
  assert.ok(joined.includes('ignoring unparseable flags file'), `log should say what was ignored: ${joined}`);
});
