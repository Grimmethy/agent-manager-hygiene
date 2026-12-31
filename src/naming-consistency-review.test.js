'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { review, register } = require('./naming-consistency-review.js');

function run(findings, extra = {}) {
  const history = [];
  const flagged = [];
  const ctx = {
    findings,
    history: { append: (e) => history.push(e) },
    exceptionPatterns: extra.exceptionPatterns || [],
  };
  return review(ctx, (f) => flagged.push(f)).then((counts) => ({ counts, history, flagged }));
}

test('register registers naming-consistency-review at priority 0', () => {
  const calls = [];
  register({ registerTaskSource: (id, opts) => calls.push({ id, opts }) });
  assert.equal(calls[0].id, 'naming-consistency-review');
  assert.equal(calls[0].opts.priority, 0);
});

test('register.js wires naming-consistency-review after function-length-review, as the last ladder entry', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'register.js'), 'utf8');
  const order = [...src.matchAll(/^require\('\.\/src\/([\w-]+)\.js'\)\.register\(deps\);/gm)].map((m) => m[1]);
  assert.ok(order.includes('function-length-review'));
  assert.equal(order[order.length - 1], 'naming-consistency-review');
  assert.ok(order.indexOf('function-length-review') < order.indexOf('naming-consistency-review'));
});

test('vendored, test-fixture, single-occurrence and exception-pattern flags are dismissed and each dismissal is written to history', async () => {
  const findings = [
    { identifier: 'vend_name', spellings: [{ name: 'vend_name', occurrences: 2, locations: ['vendor/tokenfold/a.js'] }] },
    { identifier: 'fixture_name', spellings: [{ name: 'fixture_name', occurrences: 2, locations: ['tests/fixtures/naming-mix.js'] }] },
    { identifier: 'once_name', spellings: [{ name: 'once_name', occurrences: 1, locations: ['src/a.js'] }] },
    { identifier: 'legacy_thing', spellings: [{ name: 'legacy_thing', occurrences: 3, locations: ['src/b.js'] }] },
  ];
  const { counts, history, flagged } = await run(findings, { exceptionPatterns: [/^legacy_/] });
  assert.equal(flagged.length, 0);
  assert.equal(history.length, 4);
  assert.deepEqual(history.map((e) => e.reason).sort(), ['exception-pattern', 'single-occurrence', 'vendored-or-test-location', 'vendored-or-test-location'].sort());
  assert.equal(counts['single-occurrence'], 1);
  assert.equal(counts['exception-pattern'], 1);
});

test('the real inconsistency (two spellings of one identifier in src) is still flagged', async () => {
  const real = { identifier: 'user', spellings: [
    { name: 'user_id', occurrences: 2, locations: ['src/a.js'] },
    { name: 'userId', occurrences: 3, locations: ['src/b.js'] },
  ] };
  const { history, flagged } = await run([real]);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0], real);
  assert.equal(history.length, 0);
});
