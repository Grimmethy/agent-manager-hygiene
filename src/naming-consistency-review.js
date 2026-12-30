'use strict';

// naming_consistency_review -- judges naming-consistency findings (one identifier spelled
// more than one way across the project, or a single spelling used once) and dismisses
// false positives. Mirrors function-length-review.js: register() hooks a task source into
// the shared registry at priority 0; review() decides each finding.
//
// A finding has the shape:
//   { identifier, spellings: [{ name, occurrences, locations: [relPath, ...] }] }
//
// Decision order for each finding (first match wins):
//   1. Cross-spelling family (more than one spelling): keep flagged. Nothing below runs.
//   2. Every location vendored or a test file: dismiss. Uses every(), so one src location
//      keeps the finding (mixed finding is kept).
//   3. Single spelling occurring once: dismiss.
//   4. Identifier matches an exception pattern from config: dismiss.
//   5. Injected judge returns a false-positive verdict: dismiss. Any judge error or other
//      verdict keeps the finding flagged.
//
// Every dismissal appends one history event with its reason before it is applied. If the
// append fails, the finding stays flagged.

const { isVendoredPath, isTestFile } = require('./scan-utils.js');

function isPathNonSrc(relPath) {
  return isVendoredPath(relPath) || isTestFile(relPath);
}

function matchesException(identifier, exceptionPatterns) {
  for (const p of exceptionPatterns || []) {
    const re = p instanceof RegExp ? p : new RegExp(String(p));
    if (re.test(identifier)) return true;
  }
  return false;
}

function allLocations(finding) {
  const out = [];
  for (const s of finding.spellings || []) {
    for (const loc of s.locations || []) out.push(loc);
  }
  return out;
}

// Returns { dismissed: boolean, reason?: string }. Pure decision, no side effects.
async function decide(finding, ctx) {
  const spellings = finding.spellings || [];

  // 1. Cross-spelling family -- a real inconsistency, never dismissed by the rules below.
  if (spellings.length > 1) return { dismissed: false };

  const only = spellings[0];
  const locations = only ? (only.locations || []) : [];

  // 2. Every location must be vendored or a test file. One src location keeps the finding.
  if (locations.length > 0 && locations.every(isPathNonSrc)) {
    return { dismissed: true, reason: 'vendored-or-test-location' };
  }

  // 3. Single occurrence of a single spelling.
  if (only && only.occurrences === 1) {
    return { dismissed: true, reason: 'single-occurrence' };
  }

  // 4. Configured exception patterns.
  if (matchesException(finding.identifier, ctx.exceptionPatterns)) {
    return { dismissed: true, reason: 'exception-pattern' };
  }

  // 5. Judge, if one is wired in. Errors keep the finding flagged.
  if (typeof ctx.judgeFlag === 'function') {
    try {
      const verdict = await ctx.judgeFlag(finding);
      if (verdict && verdict.verdict === 'false positive') {
        return { dismissed: true, reason: 'judge-false-positive' };
      }
    } catch {
      return { dismissed: false };
    }
  }

  return { dismissed: false };
}

// review(ctx, flag): ctx = { findings, history: { append(event) }, exceptionPatterns, judgeFlag }
// flag(finding) is called for every finding that stays flagged. Returns counts per reason.
async function review(ctx, flag) {
  const counts = {};
  for (const finding of ctx.findings || []) {
    const decision = await decide(finding, ctx);
    if (!decision.dismissed) {
      flag(finding);
      continue;
    }
    try {
      ctx.history.append({
        type: 'dismissed',
        reason: decision.reason,
        identifier: finding.identifier,
        paths: allLocations(finding),
      });
    } catch {
      // Could not record the dismissal -- keep the finding flagged.
      flag(finding);
      continue;
    }
    counts[decision.reason] = (counts[decision.reason] || 0) + 1;
  }
  return counts;
}

// Registers the source against the shared registry. The registry is injectable so tests
// need no agent-manager install; the default is the agent-manager registry, as in
// function-length-review.js.
function register({ registerTaskSource } = {}) {
  const reg = registerTaskSource || require('agent-manager/src/task-source-registry.js').registerTaskSource;
  reg('naming-consistency-review', {
    priority: 0,
    review,
  });
}

module.exports = { register, review };
