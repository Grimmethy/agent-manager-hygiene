'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  reviewFlag, DISMISSAL_REASONS, register, nextCommentDriftReviewTask, applyCommentDriftReview,
} = require('./comment-drift-review.js');
const { hygieneFamily, FAMILIES } = require('./hygiene-family.js');

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

// Two comments naming the same missing path on different lines: two separate flags.
function makeRepo() {
  const repo = tmp('cdr-repo-');
  fs.writeFileSync(path.join(repo, 'app.js'),
    'const x = 1;\n// uses src/gone.js for parsing\nconst y = 2;\n// uses src/gone.js for parsing\n');
  return repo;
}

const pathFlag = { path: 'src/a.js', line: 3, token: 'src/gone.js', claimType: 'path_missing', sentence: 'uses src/gone.js' };
const coreFlag = { path: 'src/a.js', line: 3, token: 'src/gone.js', claimType: 'core_claim_wrong', sentence: 'src/gone.js stays in core' };

test('reviewFlag: core_claim_wrong is confirmed even when the answer starts with FALSE POSITIVE', () => {
  assert.deepEqual(reviewFlag(coreFlag, { response: 'FALSE POSITIVE\nreason' }), { verdict: 'confirm' });
});

test('reviewFlag: FALSE POSITIVE first line dismisses with an exact five-field record', () => {
  const v = reviewFlag(pathFlag, { response: '\n  FALSE POSITIVE\nexample path', timestamp: 'T' });
  assert.equal(v.verdict, 'dismiss');
  assert.equal(v.reason, 'review_false_positive');
  assert.deepEqual(v.record, { path: 'src/a.js', line: 3, token: 'src/gone.js', reason: 'review_false_positive', timestamp: 'T' });
  assert.deepEqual(Object.keys(v.record).sort(), ['line', 'path', 'reason', 'timestamp', 'token']);
});

test('reviewFlag: GENUINE, empty, missing and hedged answers all confirm', () => {
  for (const response of ['GENUINE\nreal', '', undefined, 'Uncertain, a human should look', 'The FALSE POSITIVE is not first']) {
    assert.equal(reviewFlag(pathFlag, { response }).verdict, 'confirm');
  }
});

test('DISMISSAL_REASONS lists the four reasons', () => {
  assert.deepEqual(DISMISSAL_REASONS, ['vendor_skip', 'historical_ref', 'dedup_suppressed', 'review_false_positive']);
});

test('next(): after a dismissal the flag is gone but the same token on another line still returns', () => {
  const repo = makeRepo();
  const pipe = tmp('cdr-pipe-');
  const cfg = { repoRoot: repo, pipelineDir: pipe, defaultDomain: 'd', taskIdExistsInQueue: () => false };
  const first = nextCommentDriftReviewTask(cfg);
  assert.ok(first);
  assert.equal(first.promptContext.token, 'src/gone.js');
  applyCommentDriftReview({ implementResponse: 'FALSE POSITIVE\nexample', task: first, pipelineDir: pipe });
  const second = nextCommentDriftReviewTask(cfg);
  assert.ok(second, 'the other line is still a live flag');
  assert.equal(second.promptContext.token, 'src/gone.js');
  assert.notEqual(second.promptContext.line, first.promptContext.line);
});

test('next(): bad flags cache returns null and logs once, without throwing', () => {
  const pipe = tmp('cdr-pipe-');
  fs.mkdirSync(path.join(pipe, 'queue'));
  fs.writeFileSync(path.join(pipe, 'queue', 'comment-drift-flags.json'), '{not json');
  const orig = console.error;
  const logged = [];
  console.error = (m) => logged.push(String(m));
  let result;
  try {
    result = nextCommentDriftReviewTask({ repoRoot: makeRepo(), pipelineDir: pipe, defaultDomain: 'd', taskIdExistsInQueue: () => false });
  } finally {
    console.error = orig;
  }
  assert.equal(result, null);
  assert.equal(logged.length, 1);
});

test('next(): a cache older than 24 hours is rescanned', () => {
  const repo = makeRepo();
  const pipe = tmp('cdr-pipe-');
  fs.mkdirSync(path.join(pipe, 'queue'));
  const old = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  fs.writeFileSync(path.join(pipe, 'queue', 'comment-drift-flags.json'),
    JSON.stringify({ scannedAt: old, flags: [], dismissalLog: [], projectSlug: 'x' }));
  const task = nextCommentDriftReviewTask({ repoRoot: repo, pipelineDir: pipe, defaultDomain: 'd', taskIdExistsInQueue: () => false });
  assert.ok(task, 'the stale empty cache was replaced by a fresh scan');
});

test('register(): registers comment_drift_review with the comment_drift family and advisoryProse', (t) => {
  let registry;
  try {
    registry = require('agent-manager/src/task-source-registry.js');
  } catch {
    t.skip('agent-manager core is not resolvable in this checkout');
    return;
  }
  registry.clearRegistry();
  const pipe = tmp('cdr-pipe-');
  register({
    getConfig: () => ({ repoRoot: makeRepo(), pipelineDir: pipe, defaultDomain: 'd' }),
    taskIdExistsInQueue: () => false,
    taskPriority: (_name, dflt) => dflt,
  });
  const s = registry.getRegisteredSource('comment_drift_review');
  assert.ok(s);
  assert.equal(s.advisoryProse, true);
  assert.equal(s.hygieneFamily.key, 'comment_drift');
  assert.equal(s.priority, 80);
});

test('hygiene-family: comment_drift family is declared', () => {
  assert.equal(FAMILIES.comment_drift.order, 70);
  assert.deepEqual(FAMILIES.comment_drift.idPrefixes, ['comment-drift-']);
  assert.equal(hygieneFamily('comment_drift').key, 'comment_drift');
});
