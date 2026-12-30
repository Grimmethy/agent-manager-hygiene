'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { register, fix, fixText } = require('../src/magic-literal-fix.js');

// ---------------------------------------------------------------------------
// register() -- interface contract
// ---------------------------------------------------------------------------

test('register() returns {name, scan, fix, review}', () => {
  const fixer = register();
  assert.equal(fixer.name, 'magic_literal');
  assert.equal(typeof fixer.scan, 'function');
  assert.equal(typeof fixer.fix, 'function');
  assert.equal(typeof fixer.review, 'function');
});

// ---------------------------------------------------------------------------
// Criterion 1: reuse an existing top-level constant, no new declaration
// ---------------------------------------------------------------------------

test('reuses an existing top-level constant with the same value and adds no declaration', () => {
  const text = [
    "'use strict';",
    'const TIMEOUT_MS = 3000;',
    'function a() { return setTimeout(f, 3000); }',
    'function b() { return 3000 + 1; }',
    'function c() { return 3000; }',
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'numeric', value: '3000', count: 3 }]);
  assert.equal(r.changed, true);
  assert.equal(r.edits[0].action, 'reused');
  assert.equal(r.edits[0].name, 'TIMEOUT_MS');
  assert.equal(r.edits[0].count, 3);
  assert.ok(!r.text.includes('MAGIC_3000'), 'no new declaration expected');
  assert.equal(r.text.split('TIMEOUT_MS').length - 1, 4); // declaration + 3 uses
  assert.ok(r.text.includes('const TIMEOUT_MS = 3000;'));
});

// ---------------------------------------------------------------------------
// Criterion 2: one new constant at file top, every occurrence replaced
// ---------------------------------------------------------------------------

test('inserts one UPPER_SNAKE_CASE string constant after imports and replaces every occurrence', () => {
  const text = [
    "const fs = require('fs');",
    "const path = require('path');",
    '',
    "function a() { return 'hello world'; }",
    "function b() { return 'hello world'; }",
    'function c() { return "hello world"; }',
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'string', value: 'hello world', count: 3 }]);
  assert.equal(r.edits[0].action, 'declared');
  assert.equal(r.edits[0].name, 'MAGIC_HELLO_WORLD');
  const decl = "const MAGIC_HELLO_WORLD = 'hello world';";
  assert.equal(r.text.split(decl).length - 1, 1, 'exactly one declaration');
  assert.ok(r.text.indexOf(decl) > r.text.indexOf("const path = require('path');"), 'declared after imports');
  assert.ok(!r.text.includes("'hello world';") || r.text.includes(decl));
  assert.ok(!r.text.includes('"hello world"'), 'double-quoted use replaced too');
  assert.equal(r.text.split('MAGIC_HELLO_WORLD').length - 1, 4); // declaration + 3 uses
});

test('inserts one UPPER_CASE numeric constant at file top and replaces every occurrence', () => {
  const text = [
    'function a() { return 10000; }',
    'function b() { return 10000 + 1; }',
    'function c() { return 10000; }',
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'numeric', value: '10000', count: 3 }]);
  assert.equal(r.edits[0].name, 'MAGIC_10000');
  assert.ok(r.text.startsWith('const MAGIC_10000 = 10000;\n'), 'declaration at file top');
  assert.equal(r.text.split('MAGIC_10000').length - 1, 4); // declaration + 3 uses
  assert.ok(!/return 10000/.test(r.text));
});

// ---------------------------------------------------------------------------
// Criterion 3: comments, strings and exports left alone
// ---------------------------------------------------------------------------

test('leaves literals inside comments and strings alone and does not rename exports', () => {
  const text = [
    "'use strict';",
    '// retry 3000 times',
    "const note = 'value 3000 here';",
    'function a() { return 3000; }',
    'function b() { return 3000; }',
    'module.exports = { run: a, n: 3000 };',
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'numeric', value: '3000', count: 3 }]);
  assert.equal(r.edits[0].count, 2);
  assert.ok(r.text.includes('// retry 3000 times'), 'comment untouched');
  assert.ok(r.text.includes("'value 3000 here'"), 'string untouched');
  assert.ok(r.text.includes('module.exports = { run: a, n: 3000 };'), 'export line untouched');
  assert.ok(r.text.includes('run: a'), 'export name not renamed');
  assert.equal(r.text.split('MAGIC_3000').length - 1, 3); // declaration + 2 uses
});

// ---------------------------------------------------------------------------
// Criterion 4: persisted key / protocol values warn and are not replaced
// ---------------------------------------------------------------------------

test('warns on a persisted-key-like string and does not replace it', () => {
  const text = [
    "'use strict';",
    "function save(v) { localStorage.setItem('app-session-token', v); }",
    "function load() { return localStorage.getItem('app-session-token'); }",
    "function other() { return 'app-session-token'; }",
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'string', value: 'app-session-token', count: 3 }]);
  assert.equal(r.warnings.length, 1);
  assert.equal(r.warnings[0].value, 'app-session-token');
  assert.equal(r.text, text, 'nothing replaced');
  assert.equal(r.changed, false);
});

test('warns on a protocol-like numeric value (HTTP status) and does not replace it', () => {
  const text = [
    'function a() { return 404; }',
    'function b() { return 404; }',
    'function c() { return 404; }',
    '',
  ].join('\n');
  const r = fixText(text, [{ file: 'x.js', type: 'numeric', value: '404', count: 3 }]);
  assert.equal(r.warnings.length, 1);
  assert.equal(r.text, text, 'nothing replaced');
});

// ---------------------------------------------------------------------------
// fix() -- writes the edited file to disk
// ---------------------------------------------------------------------------

test('fix() writes the edited fixture file under the given root', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'magic-literal-fix-'));
  try {
    const file = 'm.js';
    fs.writeFileSync(
      path.join(dir, file),
      'function a() { return 10000; }\nfunction b() { return 10000; }\nfunction c() { return 10000; }\n',
      'utf8'
    );
    const results = fix([{ file, type: 'numeric', value: '10000', count: 3 }], { root: dir });
    assert.equal(results.length, 1);
    assert.equal(results[0].written, true);
    const after = fs.readFileSync(path.join(dir, file), 'utf8');
    assert.ok(after.startsWith('const MAGIC_10000 = 10000;'));
    assert.equal(after.split('MAGIC_10000').length - 1, 4);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
