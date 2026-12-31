'use strict';

// comment-drift-review.js -- review stage for comment-drift flags (HUB0002 sub-task 2).
// Like function-length-review.js this module calls NO model: core drafts the answer and
// hands it to apply() as implementResponse. reviewFlag() is the pure verdict function.
// The scanner (comment-drift-scan.js) only detects; this stage rules dismiss or confirm.
// Core requires are read inside register() so reviewFlag and the scan can be tested alone.

const fs = require('fs');
const path = require('path');
const { hygieneFamily } = require('./hygiene-family.js');
const { scanCommentDrift } = require('./comment-drift-scan.js');
const { recordSuppression, isSuppressed } = require('./suppression-store.js');

const SOURCE_NAME = 'comment_drift_review';
const RULE = 'comment_drift';
const DISMISSAL_REASONS = ['vendor_skip', 'historical_ref', 'dedup_suppressed', 'review_false_positive'];
const RESCAN_INTERVAL_MS = 24 * 60 * 60 * 1000;

function flagsCachePath(pipelineDir) {
  return path.join(pipelineDir, 'queue', 'comment-drift-flags.json');
}

// The suppression key: the (path, line, token) triple is part of it, so the same token on
// another line is a different construct and is not suppressed by a dismissal elsewhere.
function flagSnippet(flag) {
  return `${flag.path}:${flag.line} ${flag.token} ${flag.sentence}`;
}

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

function taskIdFor(flag) {
  return `comment-drift-${slugify(flag.path)}-${flag.line}-${slugify(flag.token)}`;
}

// Pure verdict. A core_claim_wrong flag is always kept, whatever the answer says. Otherwise
// a first non-empty line starting with FALSE POSITIVE dismisses; anything else keeps the flag.
function reviewFlag(flag, ctx = {}) {
  const f = flag || {};
  if (f.claimType === 'core_claim_wrong') return { verdict: 'confirm' };
  const firstLine = String((ctx && ctx.response) || '')
    .split('\n').map((l) => l.trim()).find((l) => l.length > 0) || '';
  if (firstLine.startsWith('FALSE POSITIVE')) {
    return {
      verdict: 'dismiss',
      reason: 'review_false_positive',
      record: {
        path: f.path,
        line: f.line,
        token: f.token,
        reason: 'review_false_positive',
        timestamp: (ctx && ctx.timestamp) || new Date().toISOString(),
      },
    };
  }
  return { verdict: 'confirm' };
}

// Reads the flags cache; rescans only when it is missing or its scannedAt is over 24h old.
// Bad JSON throws here and is caught by the caller.
function loadOrScan({ repoRoot, pipelineDir }) {
  const cachePath = flagsCachePath(pipelineDir);
  if (fs.existsSync(cachePath)) {
    const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const t = Date.parse(cached && cached.scannedAt);
    if (!Number.isNaN(t) && Date.now() - t < RESCAN_INTERVAL_MS && Array.isArray(cached.flags)) return cached;
  }
  const scan = scanCommentDrift(repoRoot, path.basename(repoRoot));
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify(scan, null, 2));
  return scan;
}

// Returns the first flag that is neither suppressed nor already queued, or null.
// Any failure (unreadable cache, scan throws) is logged and yields null.
function nextCommentDriftReviewTask({ repoRoot, pipelineDir, defaultDomain, taskIdExistsInQueue }) {
  let scan;
  try {
    scan = loadOrScan({ repoRoot, pipelineDir });
  } catch (e) {
    console.error(`comment_drift_review: cannot read or scan "${repoRoot}": ${e.message}`);
    return null;
  }
  for (const flag of scan.flags || []) {
    const id = taskIdFor(flag);
    if (taskIdExistsInQueue(id)) continue;
    if (isSuppressed(pipelineDir, RULE, flagSnippet(flag))) continue;
    return {
      id,
      domain: defaultDomain,
      source: SOURCE_NAME,
      title: `Comment drift: ${flag.path}:${flag.line} (${flag.token})`,
      promptContext: {
        path: flag.path,
        line: flag.line,
        token: flag.token,
        claimType: flag.claimType,
        sentence: flag.sentence,
        sourceId: flag.sourceId,
        projectSlug: scan.projectSlug,
      },
    };
  }
  return null;
}

function applyCommentDriftReview({ implementResponse, task, pipelineDir }) {
  const pc = (task && task.promptContext) || {};
  const flag = { path: pc.path, line: pc.line, token: pc.token, claimType: pc.claimType, sentence: pc.sentence };
  const verdict = reviewFlag(flag, { response: implementResponse });
  if (verdict.verdict === 'dismiss') {
    recordSuppression(pipelineDir, {
      rule: RULE,
      file: flag.path,
      snippet: flagSnippet(flag),
      taskId: task.id,
      cause: 'false-positive',
    });
    console.log(`comment_drift_review: dismissed ${JSON.stringify(verdict.record)} (task ${task.id})`);
  }
  return { skipped: true, reason: verdict.verdict };
}

function planPrompt(task) {
  const c = task.promptContext || {};
  return [
    'You are judging one comment-drift flag in OUR OWN project.',
    '',
    `File: ${c.path}, line ${c.line}`,
    `Token named by the comment: ${c.token}`,
    `Claim type: ${c.claimType}`,
    `Comment sentence: ${c.sentence}`,
    '',
    'Decide whether the comment is really wrong (GENUINE) or the flag is a false positive',
    '(for example the token is a placeholder, an example, or text that is not a real path or symbol).',
    'Write a short plan for how you will check it, then your verdict.',
  ].join('\n');
}

function implementPrompt(task, planText) {
  return [
    'Your plan above is the final verdict for this comment-drift flag.',
    '',
    planText,
    '',
    'The FIRST non-empty line of your reply must be exactly GENUINE or FALSE POSITIVE.',
    'Then one short paragraph (2-4 sentences) giving the reason. No code, no candidate block, no JSON.',
  ].join('\n');
}

function register({ getConfig, taskIdExistsInQueue, taskPriority }) {
  const { registerTaskSource, updateTaskSource } = require('agent-manager/src/task-source-registry.js');
  registerTaskSource(SOURCE_NAME, {
    hygieneFamily: hygieneFamily('comment_drift'),
    priority: taskPriority(SOURCE_NAME, 80),
    next: () => {
      const { repoRoot, pipelineDir, defaultDomain } = getConfig();
      return nextCommentDriftReviewTask({ repoRoot, pipelineDir, defaultDomain, taskIdExistsInQueue });
    },
    apply: ({ implementResponse, task }) => {
      const { pipelineDir } = getConfig();
      return applyCommentDriftReview({ implementResponse, task, pipelineDir });
    },
    advisoryProse: true,
    reviewGuidance: 'This is a comment-drift verdict for a comment in OUR OWN project, NOT a code change. A valid draft is a verdict: its FIRST line is GENUINE or FALSE POSITIVE, followed by a short paragraph of reason. There is deliberately NO diff and no code here, so do NOT reject for lacking them. REJECT only if the draft refuses to reach a verdict.',
  });
  updateTaskSource(SOURCE_NAME, { buildPlanPrompt: planPrompt, buildImplementPrompt: implementPrompt });
}

module.exports = {
  SOURCE_NAME,
  DISMISSAL_REASONS,
  reviewFlag,
  flagSnippet,
  taskIdFor,
  nextCommentDriftReviewTask,
  applyCommentDriftReview,
  register,
};
