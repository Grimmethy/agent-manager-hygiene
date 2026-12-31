'use strict';

// naming_consistency_fix -- renames a snake_case local or function to camelCase.
// Mirrors function-length-review.js: register() hooks the task source into the shared
// registry at priority 0; fix(ctx, flag) applies one claimed flag.
//
// Decision order for each flag (first match wins; every skip is recorded in ctx.history):
//   1. Flag is not a snake_case identifier: skip.
//   2. Dedup: the same rule::file::line is already queued in ctx.flags: skip. Uses
//      flag-store.js reconcileFlags.
//   3. User suppression: suppression-store.js reports the snippet suppressed: skip.
//   4. Collision: the camelCase target is already declared in the file: skip.
//   5. Otherwise rename every whole-word occurrence in the file and record the rename.

const fs = require('fs');
const path = require('path');
const { reconcileFlags, flagKey } = require('./flag-store.js');
const { isSuppressed } = require('./suppression-store.js');
const { isVendoredPath } = require('./scan-utils.js');

const SNAKE_RE = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/;

function isSnakeCase(name) {
  return typeof name === 'string' && SNAKE_RE.test(name);
}

function snakeToCamel(name) {
  return name.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function declaredInFile(text, name) {
  return new RegExp(`\\b${escapeRe(name)}\\b`).test(text);
}

function recordEvent(ctx, event) {
  if (Array.isArray(ctx.history)) ctx.history.push(event);
}

// ctx: { repoRoot, pipelineDir, projectTag, flags?, history? }
// flag: { rule, file, line, identifier, snippet?, kind? }
// Returns { status: 'renamed' | 'skipped', reason?, to? }.
function fix(ctx, flag) {
  const name = flag && flag.identifier;
  const base = { rule: flag && flag.rule, file: flag && flag.file, identifier: name };

  if (!isSnakeCase(name)) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'not-snake-case' });
    return { status: 'skipped', reason: 'not-snake-case' };
  }

  // Vendored third-party code is never project-owned, so it is never renamed.
  if (isVendoredPath(flag.file)) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'vendored-path' });
    return { status: 'skipped', reason: 'vendored-path' };
  }

  // 2. Dedup against the queued flags for this project.
  const projectTag = ctx.projectTag;
  const tagged = { ...flag, projectSlug: projectTag };
  const queued = Array.isArray(ctx.flags) ? ctx.flags : [];
  const before = new Set(queued.map(flagKey));
  if (before.has(flagKey(tagged))) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'duplicate-flag' });
    return { status: 'skipped', reason: 'duplicate-flag' };
  }

  // 3. User suppression through suppression-store.js.
  const snippet = flag.snippet || name;
  if (isSuppressed(ctx.pipelineDir, flag.rule, snippet)) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'suppressed' });
    return { status: 'skipped', reason: 'suppressed' };
  }

  const abs = path.join(ctx.repoRoot, flag.file);
  const text = fs.readFileSync(abs, 'utf8');

  // 4. Collision with an existing camelCase name in the file.
  const target = snakeToCamel(name);
  if (declaredInFile(text, target)) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'collision', to: target });
    return { status: 'skipped', reason: 'collision', to: target };
  }

  // 5. Exported names are a public contract: never renamed, only locals are.
  const exportedHere = new RegExp(
    `module\\.exports\\s*=[^;]*\\b${escapeRe(name)}\\b|\\bexport\\s*\\{[^}]*\\b${escapeRe(name)}\\b|\\bexport\\s+(?:async\\s+)?(?:const|let|var|function|class)\\s+${escapeRe(name)}\\b`
  ).test(text);
  if (exportedHere) {
    recordEvent(ctx, { ...base, status: 'skipped', reason: 'exported' });
    return { status: 'skipped', reason: 'exported' };
  }
  // 6. Rename every whole-word occurrence and record the rename.
  const out = text.replace(new RegExp(`\\b${escapeRe(name)}\\b`, 'g'), target);
  fs.writeFileSync(abs, out);
  recordEvent(ctx, { ...base, status: 'renamed', to: target });

  if (Array.isArray(ctx.flags)) {
    ctx.flags = reconcileFlags({
      flags: [...queued, tagged],
      freshFindings: [...queued, tagged],
      scanOk: true,
      projectTag,
    }).flags;
  }
  return { status: 'renamed', to: target };
}

// Registers the task source. registerTaskSource is injectable for tests; the default
// comes from the agent-manager package, loaded lazily so this module loads without it.
function register(deps = {}) {
  const registerTaskSource = deps.registerTaskSource
    || require('agent-manager/src/task-source-registry.js').registerTaskSource;
  registerTaskSource('naming-consistency-fix', {
    priority: 0,
    fix,
  });
}

module.exports = { register, fix, snakeToCamel, isSnakeCase };
