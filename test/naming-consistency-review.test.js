'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const { register, review } = require('../src/naming-consistency-review.js');

function historyRecorder() {
  const events = [];
  return { events, append: (e) => events.push(e) };
}

function runReview(findings, extra = {}) {
  const history = historyRecorder();
  const flagged = [];
  const ctx = { findings, history, exceptionPatterns: [], ...extra };
  return review(ctx, (f) => flagged.push(f)).then((counts) => ({ counts, history, flagged }));
}

test('register registers source id naming-consistency-review at priority 0', () => {
  const calls = [];
  register({ registerTaskSource: (id, def) => calls.push({ id, def }) });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].id, 'naming-consistency-review');
  assert.strictEqual(calls[0].def.priority, 0);
});

test('cross-spelling conflict (userId and user_id, each once in src) is kept, not single-occurrence dismissed', async () => {
  const finding = {
    identifier: 'userId',
    spellings: [
      { name: 'userId', occurrences: 1, locations: ['src/a.js'] },
      { name: 'user_id', occurrences: 1, locations: ['src/b.js'] },
    ],
  };
  const { flagged, history } = await runReview([finding]);
  assert.strictEqual(flagged.length, 1);
  assert.strictEqual(history.events.length, 0);
});

test('finding with every location vendored or test is dismissed and recorded with its reason', async () => {
  const finding = {
    identifier: 'fooBar',
    spellings: [{ name: 'fooBar', occurrences: 2, locations: ['vendor/x/index.js', 'test/fooBar.test.js'] }],
  };
  const { counts, flagged, history } = await runReview([finding]);
  assert.strictEqual(flagged.length, 0);
  assert.strictEqual(counts['vendored-or-test-location'], 1);
  assert.strictEqual(history.events.length, 1);
  assert.strictEqual(history.events[0].reason, 'vendored-or-test-location');
  assert.strictEqual(history.events[0].identifier, 'fooBar');
});

test('mixed finding with one src location is kept, not dismissed', async () => {
  const finding = {
    identifier: 'barBaz',
    spellings: [{ name: 'barBaz', occurrences: 2, locations: ['vendor/x/index.js', 'src/real.js'] }],
  };
  const { flagged, history } = await runReview([finding]);
  assert.strictEqual(flagged.length, 1);
  assert.strictEqual(history.events.length, 0);
});

test('rejecting judge call keeps the finding flagged', async () => {
  const finding = {
    identifier: 'quxQuux',
    spellings: [{ name: 'quxQuux', occurrences: 3, locations: ['src/q.js'] }],
  };
  const judgeFlag = async () => { throw new Error('judge unavailable'); };
  const { flagged, history } = await runReview([finding], { judgeFlag });
  assert.strictEqual(flagged.length, 1);
  assert.strictEqual(history.events.length, 0);
});
