'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const CHECKER = path.join(__dirname, '..', 'scripts', 'check-python-undefined-names.py');

function runChecker(source) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'py-undef-test-'));
  try {
    const fp = path.join(dir, 'mod.py');
    fs.writeFileSync(fp, source);
    const r = spawnSync('python3', ['-I', CHECKER, fp], { encoding: 'utf8', timeout: 20_000 });
    return { status: r.status, stdout: (r.stdout || '').split(dir + path.sep).join('') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('A: undefined read_env_file is reported with file:line and exit 1', () => {
  const r = runChecker('def f():\n    return read_env_file()\n');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /mod\.py:2 read_env_file/);
});

test('B: the same module with a lazy import of read_env_file exits 0', () => {
  const r = runChecker('def f():\n    from source import read_env_file\n    return read_env_file()\n');
  assert.equal(r.status, 0, r.stdout);
});

test('C: builtins, aliased import, comprehension, walrus and except-as produce no findings', () => {
  const src = [
    'import os.path as osp',
    'def f(xs):',
    '    if (n := len(xs)) > 0:',
    '        try:',
    '            return [x for x in xs if x], n, osp, print',
    '        except ValueError as err:',
    '            raise err',
    '',
  ].join('\n');
  const r = runChecker(src);
  assert.equal(r.status, 0, r.stdout);
});

test('D: a star import produces a * finding and exit 1', () => {
  const r = runChecker('from os import *\nx = path\n');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /mod\.py:1 \*/);
});

test('E: a syntax error exits 2, not 0', () => {
  const r = runChecker('def f(:\n');
  assert.equal(r.status, 2);
});
