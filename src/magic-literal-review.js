'use strict';

// magic_literal review stage -- a local-model judge for the magic-literal scanner's findings.
// Mirrors the shape of function-length-review.js: register() returns {name, scan, fix, review}.
// scan and fix delegate to magic-literal-scan.js; review is the model judge defined here.
//
// Dismissal rules (the protected case is a genuine magic value whose first occurrence sits
// outside the snippet window):
//   - the key is per SITE (file + literal + line). A dismissal never covers another line of
//     the same literal in the same file, or the same literal in another file.
//   - only an explicit `false_positive` verdict dismisses. `magic`, `unsure`, a model error,
//     a missing model, or an unreadable file all keep the finding.
//   - a site already suppressed is dismissed without a model call.
//   - every dismissal is recorded through suppression-store.recordSuppression, so it can be
//     found and reversed later.

const fs = require('fs');
const path = require('path');
const scanner = require('./magic-literal-scan.js');
const suppressionStore = require('./suppression-store.js');
const { windowFromContent } = require('./scan-utils.js');

const RULE = 'magic-literal';
const NAME = 'magic_literal';
const SNIPPET_BEFORE = 2;
const SNIPPET_AFTER = 30;
const VERDICT_RE = /^\s*(magic|false_positive|unsure)\s*$/i;

function readIfExists(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

// Per-site key: the same literal on another line or in another file is a different site.
function siteKey(finding) {
  return `site ${finding.file}:${finding.line} literal=${JSON.stringify(String(finding.value))}`;
}

function buildPrompt(finding, snippet) {
  return [
    'A deterministic scanner flagged a literal that repeats in a project. Decide whether it is a real magic value (it should be a named constant) or a false positive.',
    '',
    'Answer with exactly one word:',
    '- magic -- a real magic value that should be named',
    '- false_positive -- clearly not a magic value (for example a conventional 0 or 1, or an obvious format string)',
    '- unsure -- the snippet does not show enough context to decide',
    '',
    `File: ${finding.file}:${finding.line}`,
    `Literal: ${JSON.stringify(String(finding.value))} (type: ${finding.type}, occurrences: ${finding.count})`,
    '',
    'Snippet (a window around the first occurrence; it may not show the whole enclosing function):',
    snippet,
  ].join('\n');
}

// Anything other than a single clear verdict word is treated as unsure, which keeps the finding.
function parseVerdict(reply) {
  if (typeof reply !== 'string') return 'unsure';
  const m = VERDICT_RE.exec(reply);
  return m ? m[1].toLowerCase() : 'unsure';
}

// findings: magic-literal findings from magic-literal-scan.js.
// opts: { repoRoot, pipelineDir, call, store, now }
//   call(prompt) -> Promise<string> is the local-model call. When absent, nothing is judged
//   and every finding is kept (no local model means no dismissals).
// Returns { kept: [...], dismissed: [...] }.
async function review(findings, opts = {}) {
  const { repoRoot, pipelineDir, call, store = suppressionStore } = opts;
  const now = opts.now || (() => new Date().toISOString());
  const kept = [];
  const dismissed = [];

  for (const finding of findings || []) {
    const key = siteKey(finding);

    let alreadySuppressed = false;
    try {
      alreadySuppressed = store.isSuppressed(pipelineDir, RULE, key);
    } catch (err) {
      console.error(`magic-literal-review: suppression lookup failed for ${key}: ${err && err.message}`);
    }
    if (alreadySuppressed) {
      dismissed.push(finding);
      continue;
    }

    if (typeof call !== 'function') {
      kept.push(finding);
      continue;
    }

    let verdict;
    try {
      const content = readIfExists(path.join(repoRoot, finding.file));
      if (!content) {
        kept.push(finding);
        continue;
      }
      const snippet = windowFromContent(content, finding.line, SNIPPET_BEFORE, SNIPPET_AFTER);
      verdict = parseVerdict(await call(buildPrompt(finding, snippet)));
    } catch (err) {
      console.error(`magic-literal-review: model call failed for ${key}: ${err && err.message}`);
      kept.push(finding);
      continue;
    }

    if (verdict !== 'false_positive') {
      kept.push(finding);
      continue;
    }

    // Record first. If the write fails, the finding stays in the review queue.
    try {
      store.recordSuppression(pipelineDir, {
        rule: RULE,
        file: finding.file,
        snippet: key,
        at: now(),
        cause: `magic-literal-review verdict=${verdict} value=${JSON.stringify(String(finding.value))} line=${finding.line} count=${finding.count}`,
      });
    } catch (err) {
      console.error(`magic-literal-review: recording dismissal failed for ${key}: ${err && err.message}`);
      kept.push(finding);
      continue;
    }
    dismissed.push(finding);
  }

  return { kept, dismissed };
}

// deps: { repoRoot, pipelineDir, call, store, now }, bound into review.
function register(deps = {}) {
  return {
    name: NAME,
    scan: scanner.scan,
    fix: scanner.fix,
    review: (findings, opts = {}) => review(findings, { ...deps, ...opts }),
  };
}

module.exports = { register, review, buildPrompt, parseVerdict, siteKey };
