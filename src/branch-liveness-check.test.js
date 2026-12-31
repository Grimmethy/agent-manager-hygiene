'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { isBranchLive } = require('./branch-liveness-check.js');

const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0' };

function git(dir, args) {
  return execFileSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: GIT_ENV,
  });
}

// Creates a real temp repo with one commit, returns its path.
function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blc-'));
  git(dir, ['init', '-q']);
  fs.writeFileSync(path.join(dir, 'README.md'), 'x\n');
  git(dir, ['add', 'README.md']);
  git(dir, ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '-m', 'init']);
  return dir;
}

function withRepo(fn) {
  const dir = makeRepo();
  try {
    fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('live: an existing branch returns true', () => {
  withRepo((dir) => {
    git(dir, ['branch', 'feat-live']);
    assert.equal(isBranchLive(dir, 'feat-live'), true);
  });
});

test('dead: a branch that was never created returns false', () => {
  withRepo((dir) => {
    assert.equal(isBranchLive(dir, 'no-such-branch'), false);
  });
});

test('prefix of an existing branch is not live', () => {
  withRepo((dir) => {
    git(dir, ['branch', 'feat/x']);
    assert.equal(isBranchLive(dir, 'feat'), false);
    assert.equal(isBranchLive(dir, 'feat/x'), true);
  });
});

test('live and dead results differ', () => {
  withRepo((dir) => {
    git(dir, ['branch', 'feat-both']);
    assert.notStrictEqual(isBranchLive(dir, 'feat-both'), isBranchLive(dir, 'feat-missing'));
  });
});

test('non-git directory: returns null and does not throw', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blc-nogit-'));
  try {
    let result;
    assert.doesNotThrow(() => { result = isBranchLive(dir, 'main'); });
    assert.equal(result, null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('git failure: a missing repo path returns null and does not throw', () => {
  const missing = path.join(os.tmpdir(), 'blc-does-not-exist-' + process.pid);
  let result;
  assert.doesNotThrow(() => { result = isBranchLive(missing, 'main'); });
  assert.equal(result, null);
});
