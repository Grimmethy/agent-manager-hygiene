'use strict';

const { execFileSync } = require('node:child_process');

const GIT_TIMEOUT_MS = 15000;

// Runs `git -C <repoRoot> <args>`. Returns the stdout string on success, or null on ANY
// failure (non-zero exit, timeout, missing repo path). null is a sentinel, so a caller can
// tell "git failed" apart from "git succeeded with empty output".
function git(repoRoot, args) {
  try {
    return execFileSync('git', ['-C', repoRoot, ...args], {
      encoding: 'utf8',
      timeout: GIT_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
  } catch {
    return null;
  }
}

/**
 * One-shot, synchronous check of whether a local git branch is live (its ref exists).
 *
 * Return values:
 *   true  -- refs/heads/<branch> exists in the repo at repoRoot.
 *   false -- the repo is valid but the branch does not exist (dead or never created).
 *            A prefix match does not count: 'feat' is not live when only 'feat/x' exists.
 *   null  -- the check could not run: repoRoot is not a git directory, git failed, or
 *            git timed out. This function never throws.
 *
 * No timers, polling, or caching: each call runs git once and returns.
 *
 * @param {string} repoRoot absolute path of the repository (or a directory inside it)
 * @param {string} branch   local branch name, e.g. 'feature/x'
 * @returns {true | false | null}
 */
function isBranchLive(repoRoot, branch) {
  if (typeof branch !== 'string' || branch === '') return null;
  if (git(repoRoot, ['rev-parse', '--git-dir']) === null) return null;
  const ref = `refs/heads/${branch}`;
  const out = git(repoRoot, ['for-each-ref', '--format=%(refname)', ref]);
  if (out === null) return null;
  // for-each-ref also matches prefixes, so compare each whole line exactly.
  return out.split('\n').some((line) => line.trim() === ref);
}

module.exports = { isBranchLive };
