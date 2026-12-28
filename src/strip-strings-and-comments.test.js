'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { stripStringsAndComments } = require('./strip-strings-and-comments.js');

test('removes line and block comments and blanks single-quoted strings', () => {
  const src = "const a = 1; // line comment\n/* block note */ const b = 'hello world';\n";
  const out = stripStringsAndComments(src);
  assert.ok(!out.includes('line comment'), 'line comment removed');
  assert.ok(!out.includes('block note'), 'block comment removed');
  assert.ok(!out.includes('hello'), 'string contents blanked');
  assert.ok(out.includes('const a = 1'), 'code kept');
});

test('keeps identifiers inside template-literal interpolations', () => {
  const out = stripStringsAndComments('const s = `value: ${dep(x)} text`;');
  assert.ok(/\bdep\b/.test(out), 'dep still present: ' + out);
});

test('decompose-node-module still exports the same public names as functions', () => {
  const mod = require('./decompose-node-module.js');
  for (const name of ['buildNodeModuleExtraction', 'buildNodeModuleOnePassChanges', 'planIsFullyMechanicalNodeModule']) {
    assert.strictEqual(typeof mod[name], 'function', name + ' exported');
  }
});
