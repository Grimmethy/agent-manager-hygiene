'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { logSwallowed } = require('./log-swallowed');

// Stub process.stderr.write so nothing reaches real stderr.
function capture(fn) {
  const original = process.stderr.write;
  const chunks = [];
  process.stderr.write = (chunk) => { chunks.push(String(chunk)); return true; };
  try {
    const ret = fn();
    return { ret, chunks };
  } finally {
    process.stderr.write = original;
  }
}

test('writes exactly one prefixed line with context, path and message', () => {
  const err = new Error('ENOENT: no such file');
  const { ret, chunks } = capture(() => logSwallowed('read-config', 'src/a.js', err));
  assert.strictEqual(ret, undefined);
  assert.strictEqual(chunks.length, 1);
  const line = chunks[0];
  assert.ok(line.endsWith('\n'));
  assert.strictEqual(line.split('\n').length, 2);
  assert.ok(line.startsWith('[silent-catch] '));
  assert.ok(line.includes('read-config'));
  assert.ok(line.includes('src/a.js'));
  assert.ok(line.includes('ENOENT: no such file'));
  assert.strictEqual(line, '[silent-catch] read-config: src/a.js: ENOENT: no such file\n');
});

test('never writes file body text, only the error message', () => {
  const body = 'TOP_SECRET_FILE_BODY_XYZ';
  const err = new Error('parse failed at line 3');
  const { chunks } = capture(() => logSwallowed('parse', 'src/b.js', err));
  assert.ok(!chunks.join('').includes(body));
  assert.ok(!chunks.join('').includes('TOP_SECRET'));
});

test('falls back to String(error) when there is no message', () => {
  const { chunks } = capture(() => logSwallowed('ctx', 'src/c.js', 'plain string failure'));
  assert.strictEqual(chunks[0], '[silent-catch] ctx: src/c.js: plain string failure\n');
});

test('returns undefined and does not throw when stderr write throws', () => {
  const original = process.stderr.write;
  process.stderr.write = () => { throw new Error('EPIPE'); };
  try {
    let ret;
    assert.doesNotThrow(() => { ret = logSwallowed('ctx', 'src/d.js', new Error('x')); });
    assert.strictEqual(ret, undefined);
  } finally {
    process.stderr.write = original;
  }
});
