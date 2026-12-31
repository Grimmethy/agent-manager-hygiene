'use strict';

// Per-logic-path tests for classifyCatchConfidence in src/observability-scan.js. Each case
// is string-in, tier-out and exercises one branch of the rule chain, so a refactor that
// reorders or drops a rule changes a tier here and fails the suite.
//
// Run: node --test src/observability-scan-confidence.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyCatchConfidence } = require('./observability-scan.js');

function jsCase(stripped, over = {}) {
  const text = over.text !== undefined ? over.text : `try { a() } catch (e) {\n  ${stripped}\n}\n`;
  return {
    stripped,
    text,
    headerIndex: over.headerIndex !== undefined ? over.headerIndex : text.indexOf('catch'),
    closeIndex: over.closeIndex !== undefined ? over.closeIndex : 999,
    isPython: false,
  };
}

function pyCase(stripped) {
  const text = `try:\n    a()\nexcept Exception:\n    ${stripped}\n`;
  return { stripped, text, headerIndex: text.indexOf('except'), closeIndex: 999, isPython: true };
}

const finallyText = 'try {\n  a();\n} catch (e) {\n  state = null;\n} finally {\n  cleanup();\n}\n';
const finallyOpen = finallyText.indexOf('{', finallyText.indexOf('catch'));
const finallyClose = finallyOpen + 1 + '\n  state = null;\n'.length;

const commentText = '// best-effort cache warm\ntry { warm() } catch {\n  y = 2;\n}\n';
const nameText = 'function safeParse(s) {\n  try { return JSON.parse(s) } catch {\n    x = 1;\n  }\n}\n';

const CASES = [
  ['HIGH: empty body', jsCase(''), 'high'],
  ['HIGH: python pass', pyCase('pass'), 'high'],
  ['HIGH: bare state mutation falls through', jsCase('this.missed = this.missed + 1'), 'high'],
  ['HIGH: lone call with no control flow or signal', jsCase('doNothing()'), 'high'],
  ['HIGH: python body with no signal', pyCase('x = 1'), 'high'],
  ['LOW: deliberate return of a non-literal', jsCase('return this.cache'), 'low'],
  ['LOW: python return', pyCase('return partial'), 'low'],
  ['LOW: lone continue', jsCase('continue'), 'low'],
  ['LOW: lone break', jsCase('break;'), 'low'],
  ['LOW: JS try/catch/finally with non-empty finally', jsCase('state = null;', { text: finallyText, closeIndex: finallyClose }), 'low'],
  ['LOW: best-effort comment above the header', jsCase('y = 2;', { text: commentText }), 'low'],
  ['LOW: safe* enclosing function name', jsCase('x = 1;', { text: nameText }), 'low'],
];

for (const [name, args, want] of CASES) {
  test(name, () => {
    assert.equal(classifyCatchConfidence(args), want);
  });
}

test('kill switch AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER=false forces every input to high', () => {
  const prev = process.env.AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER;
  process.env.AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER = 'false';
  try {
    delete require.cache[require.resolve('./observability-scan.js')];
    const scan = require('./observability-scan.js');
    for (const [, args] of CASES) {
      assert.equal(scan.classifyCatchConfidence(args), 'high');
    }
  } finally {
    if (prev === undefined) delete process.env.AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER;
    else process.env.AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER = prev;
    delete require.cache[require.resolve('./observability-scan.js')];
  }
});
