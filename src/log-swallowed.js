'use strict';
// Single stderr reporter for errors that a caller deliberately swallows.
//
// Contract:
// - No imports beyond the process global, no filesystem access, no module-level state
//   other than the PREFIX constant.
// - logSwallowed writes exactly one line: `[silent-catch] <context>: <filePath>: <message>\n`.
// - It never writes the error stack, file contents, or record contents.
// - It returns undefined in every case. Its own write is wrapped in try, so a failed
//   write (closed or broken stderr) cannot change any caller's return value.

const PREFIX = '[silent-catch]';

function logSwallowed(context, filePath, error) {
  try {
    const message = error?.message || String(error);
    process.stderr.write(`${PREFIX} ${context}: ${filePath}: ${message}\n`);
  } catch {
    // intentional: logging must never change caller behaviour
  }
}

module.exports = { logSwallowed };
