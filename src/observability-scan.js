'use strict';

// Deterministic, dependency-free observability-hygiene scanner. Same split as
// unused-export-scan.js: this script only DETECTS and flags candidates (queue/
// observability-flags.json); a downstream Ornith triage task judges genuine issue vs.
// false positive and proposes a fix. That split matters here more than usual -- every
// rule below is a heuristic (brace-matching, keyword windows), not a real parser, so
// false positives are expected and are Ornith's job to filter, not this script's.
//
// Rules encoded here come from two cloned reference repos (see project idea
// "OpenTelemetry-Observability-Idea", 2026-07-26):
//   - specification/error-handling.md (opentelemetry-specification): background/async
//     errors must not vanish silently; long-running processes should expose a health
//     signal.
//   - docs/general/naming.md (semantic-conventions): span/metric/attribute names must be
//     lowercase, dot-namespaced, snake_case per segment; counters must not use a
//     `_total` suffix; UpDownCounter names must not be pluralized.
// The naming/reserved-attribute rules only fire on a project that actually depends on
// an OpenTelemetry SDK -- agent-manager itself doesn't, so those two rules are expected
// to stay dormant against this repo and only activate against a scanned community
// project that has adopted OTel.

const fs = require('fs');
const path = require('path');
const { listSourceFiles, isLikelyMinified, lineOfIndex, extractBraceBody, extractIndentedBlock, stripNonCode, isTestFile } = require('./scan-utils.js');

const SCAN_EXTENSIONS = ['.js', '.jsx', '.ts', '.tsx', '.py', '.go'];

// A `silent-catch-block` finding whose body is *genuinely* silent (empty / `pass` / a bare
// state mutation that just falls through) is HIGH confidence -- worth a full triage task.
// One whose body does deliberate control flow (returns a fallback, `continue`s a loop) or
// sits in a `try/…/finally` or a `safe*/try_*/best-effort` context is LOW confidence: it is
// almost always an intentional graceful-recovery pattern, not a vanished error. PR #12
// (commit f7c101a) already drops literal-only-return bodies entirely; this tiers what's
// left. LOW findings are batched into one digest task instead of one task each -- see
// observability-review.js. Kill switch: AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER=false
// forces every finding HIGH (identical to pre-tier behaviour).
const CONFIDENCE_TIER_ON = (() => process.env.AGENT_MANAGER_OBSERVABILITY_CONFIDENCE_TIER !== 'false')();

const CTRL_FLOW_RE = /(^|[\s;{(])(return|continue|break|yield|raise|throw)\b/;
const RETURN_RE = /(^|[\s;{(])return\b/;
const LOOP_CTRL_RE = /^(?:[^;\n]*;\s*)?(continue|break)\s*;?$/;
const BEST_EFFORT_COMMENT_RE = /\bbest[\s_-]?effort\b|\bgracefully?\b|\bignore(?:d|s)?\b|\bswallow\b/i;
const BEST_EFFORT_NAME_RE = /\b[A-Za-z0-9_$]*(?:safe|try_|maybe|best_?effort|probe|peek|attempt|opt(?:ional)?)[A-Za-z0-9_$]*\s*[(=:]/i;

// stripped: stripComments(body).trim(). text: whole file. headerIndex: m.index of the
// catch/except header. closeIndex: index of the closing `}` (JS) / last char of the block
// (Python). Returns 'high' | 'low'. Pure string work, no AST.
// Each rule takes the same argument object as classifyCatchConfidence and returns 'high' or
// 'low' to decide the tier, or null to fall through to the next rule. Order in
// CONFIDENCE_RULES is significant: the first non-null verdict wins.

// Genuinely silent -> HIGH.
function ruleGenuinelySilent({ stripped, isPython }) {
  if (stripped.length === 0) return 'high';
  if (isPython && PY_EMPTY_EXCEPT_RE.test(stripped)) return 'high';
  return null;
}

// Deliberate control flow in the body -> LOW.
function ruleDeliberateControlFlow({ stripped }) {
  if (RETURN_RE.test(stripped)) return 'low';
  if (LOOP_CTRL_RE.test(stripped)) return 'low';
  return null;
}

// Terminal clause of a try/…/finally whose finally is non-empty -> LOW (JS best-effort;
// a Python miss just stays HIGH).
function ruleJsFinallyNonEmpty({ text, closeIndex, isPython }) {
  if (isPython || typeof closeIndex !== 'number') return null;
  const after = text.slice(closeIndex + 1, closeIndex + 400);
  const fin = after.match(/^\s*finally\s*\{/);
  if (!fin) return null;
  const finBody = extractBraceBody(text, closeIndex + 1 + fin[0].length - 1);
  if (finBody !== null && stripComments(finBody).trim().length > 0) return 'low';
  return null;
}

// Best-effort signal in the 12 lines above the header (a comment, or a `safe*`/`try_*`
// enclosing name). Loose on purpose -- a wrong LOW only reroutes to the digest, never
// drops the finding.
function ruleBestEffortSignal({ text, headerIndex }) {
  const upTo = text.slice(0, headerIndex);
  const preWindow = upTo.split('\n').slice(-13).join('\n');
  if (BEST_EFFORT_COMMENT_RE.test(preWindow) || BEST_EFFORT_NAME_RE.test(preWindow)) return 'low';
  return null;
}

const CONFIDENCE_RULES = [
  ruleGenuinelySilent,
  ruleDeliberateControlFlow,
  ruleJsFinallyNonEmpty,
  ruleBestEffortSignal,
];

// stripped / text / headerIndex / closeIndex / isPython: see the comment above. Returns 'high' | 'low'.
function classifyCatchConfidence({ stripped, text, headerIndex, closeIndex, isPython }) {
  if (!CONFIDENCE_TIER_ON) return 'high';
  const args = { stripped, text, headerIndex, closeIndex, isPython };
  for (const rule of CONFIDENCE_RULES) {
    const verdict = rule(args);
    if (verdict !== null) return verdict;
  }
  // No rule fired: no deliberate control flow and no best-effort signal, so this is a bare
  // assignment or lone call that falls through -> genuinely silent, HIGH.
  return 'high';
}
const LOOP_CONTEXT_WINDOW_LINES = 40;
const HEALTH_SIGNAL_RE = /heartbeat|health.?check|liveness|readiness/i;

// Strips comments AND string/docstring literals from a body so a body that's "empty
// except for a comment (or a lone docstring) explaining why it's intentionally empty"
// doesn't read as suspicious content. Covers both languages: // and /* */ (JS), # (Python/
// shell-ish), and triple-quoted Python strings.
function stripComments(body) {
  return body
    .replace(/'''[\s\S]*?'''|"""[\s\S]*?"""/g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/#.*$/gm, '')
    .trim();
}

// error-handling.md's Guidance #2/#3/self-diagnostics: a caught error that is neither
// rethrown nor surfaced (logged, recorded as a metric, etc.) has silently vanished.
// Skips a body containing any of these tokens -- presence of ANY of them is read as
// "this error was surfaced somehow," even if imperfectly. Covers JS and Python idioms.
const SURFACES_ERROR_RE = /throw|console\.|log(ger|ging)?\.|\.error\(|Error\(|raise\b|panic\(|record|notify|alert|metric|traceback|warn|capture_exception|sys\.exc_info|reject\(|Promise\.reject|next\(err|captureException|Sentry|reportError|toast\(|showError\(|\.exception\(|\.critical\(|\.fatal\(|print\(|(?:cb|callback|done)\(\s*err/i;


// React/Vue-style client code surfaces a caught error by writing it to component state that the UI renders --
// `catch (e) { setErrorMsg(e.message); setStatus('error'); }` -- not by logging. SURFACES_ERROR_RE cannot see that, so every such
// handler was flagged (PF-Client-Portal 2026-09-19: Landing.tsx:209 and two of the six digest findings were exactly this, all
// dismissed as false positives after a paid review call each). A state setter counts as surfacing when, and only when:
//   - its name says it holds an error/message (setErr, setErrorMsg, setBulkMsg, setFailure, setToast, ...), or
//   - it is handed the caught error itself (setX(e.message), setX(String(err))), or
//   - it is handed an error-status string (setStatus('error'), setPhase("failed")),
// and it is not just CLEARING state (setErr(null), setErrors({}), setMsg('')) -- clearing an error in a catch is a reset, not a report.
// Deliberately NOT accepted: setData(null) / setResult(null) / setMe(null) -- state reset on failure with no message; those stay
// flagged (LOW confidence, digest-batched) because the user is told nothing.
const SETTER_CALL_RE = /\bset[A-Za-z0-9_$]*\s*\(/g;
const ERRORISH_SETTER_NAME_RE = /^set\w*?(?:[Ee]rr|[Mm]sg|[Mm]essage|[Ff]ail|[Nn]otice|[Ww]arn|[Tt]oast|[Aa]lert|[Bb]anner)/;
const ERROR_STATUS_LITERAL_RE = /['"`](?:error|errored|failed|failure|fail)['"`]/i;
const CLEARING_ARGS_RE = /^\s*(?:null|undefined|''|""|``|false|0|\[\s*\]|\{\s*\})?\s*$/;

// Text between the parens of a call whose "(" is at openIdx, or null when unbalanced.
function callArgs(text, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return text.slice(openIdx + 1, i);
  }
  return null;
}

// stripped: the comment-stripped catch body. caught: the caught identifier ('e', 'err', ...) or null for `catch {`. JS/TS only.
function surfacesViaStateSetter(stripped, caught) {
  const identRe = caught ? new RegExp(`(?<![\\w$.])${caught.replace(/\$/g, '\\$')}(?![\\w$])`) : null;
  SETTER_CALL_RE.lastIndex = 0;
  let m;
  while ((m = SETTER_CALL_RE.exec(stripped))) {
    const name = m[0].replace(/\s*\($/, '');
    const args = callArgs(stripped, m.index + m[0].length - 1);
    if (args === null) continue;
    if (CLEARING_ARGS_RE.test(args)) continue;
    if (ERRORISH_SETTER_NAME_RE.test(name)) return true;
    if (ERROR_STATUS_LITERAL_RE.test(args)) return true;
    if (identRe && identRe.test(args)) return true;
  }
  return false;
}

// A catch body that hands the caught error to a helper defined in the SAME file, where that helper's own body surfaces it, is a
// report, not a swallow: `const fail = e => { say(''); alert(e.message); }` ... `catch (e) { fail(e); }`. VideoForge 2026-10-14: ten such
// blocks were flagged and each dismissed as a false positive after a paid review call. Deliberately narrow:
//   - the call must be handed the caught identifier itself (fail(e)), not merely exist,
//   - the helper must be found in this file (an import or a method like this.fail(e) cannot be verified, so it stays flagged),
//   - its body must pass SURFACES_ERROR_RE or write the error into the DOM -- ONE level only, no chasing helper-of-helper.
const DOM_SURFACE_RE = /\.(?:textContent|innerText|innerHTML)\s*(?:\+)?=|setCustomValidity\s*\(/;
const NOT_A_HELPER = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'new', 'await', 'async']);

// Body text of the function named `name` declared in `text` (declaration, `const f = (..) =>`, or `f = function(..)`), or null.
function localFunctionBody(text, name) {
  const n = name.replace(/\$/g, '\\$');
  const declRe = new RegExp(`(?<![\\w$.])function\\s*\\*?\\s*${n}\\s*\\(`);
  const assignRe = new RegExp(`(?<![\\w$.])(?:const|let|var)\\s+${n}\\s*=\\s*(?:async\\s*)?(?:function\\s*[\\w$]*\\s*\\(|(\\([^)]*\\)|[\\w$]+)\\s*=>)`);
  let m = declRe.exec(text);
  if (m) return bodyAfterParams(text, m.index + m[0].length - 1);
  m = assignRe.exec(text);
  if (!m) return null;
  if (m[1] !== undefined) {                                   // arrow: braced body, or an expression running to the end of the line
    let i = m.index + m[0].length;
    while (/\s/.test(text[i] || '')) i++;
    if (text[i] === '{') return extractBraceBody(text, i);
    const eol = text.indexOf('\n', i);
    return text.slice(i, eol === -1 ? text.length : eol);
  }
  return bodyAfterParams(text, m.index + m[0].length - 1);   // `function (` expression: m ends at its "("
}
function bodyAfterParams(text, openParenIdx) {
  const args = callArgs(text, openParenIdx);
  if (args === null) return null;
  let i = openParenIdx + args.length + 2;
  while (/\s/.test(text[i] || '')) i++;
  return text[i] === '{' ? extractBraceBody(text, i) : null;
}

function surfacesViaLocalHelper(stripped, caught, fileText) {
  if (!caught) return false;
  const identRe = new RegExp(`(?<![\\w$.])${caught.replace(/\$/g, '\\$')}(?![\\w$])`);
  const callRe = /(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = callRe.exec(stripped))) {
    if (NOT_A_HELPER.has(m[1])) continue;
    const args = callArgs(stripped, m.index + m[0].length - 1);
    if (args === null || !identRe.test(args)) continue;
    const body = localFunctionBody(fileText, m[1]);
    if (body === null) continue;
    const helper = stripComments(body);
    if (SURFACES_ERROR_RE.test(helper) || DOM_SURFACE_RE.test(helper)) return true;
  }
  return false;
}

// A catch body that pushes the caught error (or its message) into an accumulating collector is
// surfacing it for later reporting, not swallowing it: `catch (e) { result.errors.push(`...${e.message}`); }`
// -- the caller prints the collector (a CLI that dumps the result as JSON) or asserts on it
// downstream. The third recognised form, alongside surfacesViaStateSetter and
// surfacesViaLocalHelper; like those two it removes the finding entirely (2026-10-23: the
// catch in rejected-hub-disposition-backfill.js did exactly this and was flagged, and a
// local model then spent a whole task adding a redundant console.error line). Deliberately
// narrow: the `.push(` call's argument must actually reference the caught identifier as a
// whole word -- `list.push(1)` / `list.push(unrelated)` stays flagged.
function surfacesViaErrorPush(stripped, caught) {
  if (!caught) return false;
  const identRe = new RegExp(`(?<![\\w$.])${caught.replace(/\$/g, '\\$')}(?![\\w$])`);
  const pushRe = /\.push\s*\(/g;
  let m;
  while ((m = pushRe.exec(stripped))) {
    const args = callArgs(stripped, m.index + m[0].length - 1);
    if (args !== null && identRe.test(args)) return true;
  }
  return false;
}

// The identifier a `catch (e)` / `catch (err: unknown)` header binds, or null (`catch {`).
function caughtIdentifier(headerParens) {
  const m = /^\(\s*([A-Za-z_$][\w$]*)/.exec(headerParens || '');
  return m ? m[1] : null;
}

// A Python `except` body that is ONLY `pass` or `...` is the silent-swallow equivalent of
// an empty JS catch block.
const PY_EMPTY_EXCEPT_RE = /^(?:pass|\.\.\.)$/;


// The RAW body (before stripComments) is non-empty but strips to nothing -> it is
// exclusively comment(s): a documented, deliberate no-op, not a silent swallow. (JS only;
// a Python `except:` body cannot be comment-only without a SyntaxError.)
function isCommentOnlyBody(rawBody, strippedBody) {
  return rawBody.trim().length > 0 && strippedBody.length === 0;
}

// A whitespace-collapsed fingerprint of the caught-error handler body -- stable across
// reindentation and line drift, so observability-review.js can re-locate a persisted flag
// against a re-scan of the current file even after commits moved its line number. Empty
// bodies fingerprint as '' (matched by exact-line fallback instead).
function bodyFingerprint(strippedBody) {
  return String(strippedBody || '').replace(/\s+/g, ' ').trim();
}

// Silent-catch dismissal (HUB0023 2/3). The pure rules module (HUB0023 1/3) is not in this checkout, so the stand-in
// classifier below returns 'keep' for every site: nothing is dismissed until a real rule exists. A 'benign' verdict
// removes the finding and is recorded (history event + per-reason counter); 'keep' leaves the finding untouched.
const silentCatchDismissalCounts = {};
const silentCatchDismissalEvents = [];
function classifySilentCatch({ relPath, siteKey, confidence, isPython }) {
  return { tier: 'keep', reason: null };
}
function recordSilentCatchDismissal(siteKey, reason) {
  silentCatchDismissalEvents.push({ kind: 'silent-catch-dismissed', siteKey, reason });
  silentCatchDismissalCounts[reason] = (silentCatchDismissalCounts[reason] || 0) + 1;
}

function findSilentCatchBlocks(text, relPath) {
  // Test / fixture / mock files deliberately swallow errors to exercise failure paths;
  // flagging them is noise. Matches performance-scan.js's use of the same helper.
  if (isTestFile(relPath)) return [];
  if (relPath.endsWith('.py')) return findSilentExceptBlocks(text, relPath);
  const findings = [];
  const catchRe = /\bcatch\s*(\([^)]*\))?\s*\{/g;
  let m;
  while ((m = catchRe.exec(text))) {
    const openIndex = m.index + m[0].length - 1;
    const body = extractBraceBody(text, openIndex);
    if (body === null) continue;
    const stripped = stripComments(body);
    // A body that is exclusively comment(s) is a documented, deliberate no-op.
    if (isCommentOnlyBody(body, stripped)) continue;
    // `catch { return <literal>; }` / bare `return;` etc. used to be skipped entirely
    // here as "a deliberate on-failure-default convention, not a vanished error" -- but
    // that convention is exactly the shape of a real, repeatedly-confirmed bug class
    // (2026-09-15: countRecentCompletions's `catch { return 0; }` masked a genuine
    // unreadable-directory error as "0 completions," identical to the healthy-quiet-
    // pipeline case; its sibling countPending had the same shape before AC-57 fixed it).
    // classifyCatchConfidence's own RETURN_RE branch already exists to route ANY
    // return-shaped body (this literal case included) to LOW confidence -- the same
    // digest-batched triage low-confidence-digest.js already runs for `return
    // someFallbackVar` -- so no new noise-control mechanism is needed; this was just
    // unreachable dead code sitting in front of it. Falls through to that classification.
    if (stripped.length === 0 || (!SURFACES_ERROR_RE.test(stripped) && !surfacesViaStateSetter(stripped, caughtIdentifier(m[1]))
        && !surfacesViaLocalHelper(stripped, caughtIdentifier(m[1]), text) && !surfacesViaErrorPush(stripped, caughtIdentifier(m[1])))) {
      const startLine = lineOfIndex(text, m.index);
      const confidence = classifyCatchConfidence({
        stripped, text, headerIndex: m.index, closeIndex: openIndex + 1 + body.length, isPython: false,
      });
      const siteKey = `${relPath}:${m.index}`;
      const verdict = classifySilentCatch({ relPath, siteKey, confidence, isPython: false });
      if (verdict.tier === 'benign') { recordSilentCatchDismissal(siteKey, verdict.reason); continue; }
      const baseDetail = stripped.length === 0
        ? 'catch block is empty -- the error is silently discarded with no log/rethrow/metric'
        : 'catch block does not appear to log, rethrow, or otherwise surface the error';
      findings.push({
        rule: 'silent-catch-block',
        file: relPath,
        line: startLine,
        blockStartLine: startLine,
        blockEndLine: lineOfIndex(text, openIndex + 1 + body.length),
        bodyFingerprint: bodyFingerprint(stripped),
        confidence,
        detail: confidence === 'low'
          ? `${baseDetail} (low confidence: appears to be deliberate recovery/fallback -- verify)`
          : baseDetail,
      });
    }
  }
  return findings;
}

// Python counterpart of findSilentCatchBlocks: `except [Type [as e]]:` whose indented
// body neither re-raises nor surfaces the error. Same rule name / finding shape so the
// downstream review + deterministic-recheck paths treat it identically.
function findSilentExceptBlocks(text, relPath) {
  const findings = [];
  const exceptRe = /^([ \t]*)except\b[^\n:]*:/gm;
  let m;
  while ((m = exceptRe.exec(text))) {
    const block = extractIndentedBlock(text, m.index);
    if (!block) continue;
    // body's first line is the `except ...:` header itself -- judge only the block body.
    const bodyOnly = block.body.split('\n').slice(1).join('\n');
    const stripped = stripComments(bodyOnly);
    // `except X: return None` / bare `return` -- same reasoning as the JS side above:
    // this used to skip the finding outright, but that convention is exactly the shape
    // of a real, confirmed bug class. Falls through to classifyCatchConfidence's
    // RETURN_RE branch, which already routes any return-shaped body to LOW confidence.
    const isEmpty = stripped.length === 0 || PY_EMPTY_EXCEPT_RE.test(stripped);
    if (isEmpty || !SURFACES_ERROR_RE.test(stripped)) {
      const startLine = lineOfIndex(text, m.index);
      const confidence = classifyCatchConfidence({
        stripped, text, headerIndex: m.index, closeIndex: block.endIndex, isPython: true,
      });
      const siteKey = `${relPath}:${m.index}`;
      const verdict = classifySilentCatch({ relPath, siteKey, confidence, isPython: true });
      if (verdict.tier === 'benign') { recordSilentCatchDismissal(siteKey, verdict.reason); continue; }
      const baseDetail = isEmpty
        ? 'except block is empty (only pass/.../a comment) -- the exception is silently discarded with no log/re-raise/metric'
        : 'except block does not appear to log, re-raise, or otherwise surface the exception';
      findings.push({
        rule: 'silent-catch-block',
        file: relPath,
        line: startLine,
        blockStartLine: startLine,
        blockEndLine: startLine + Math.max(0, (block.lineCount || 1) - 1),
        bodyFingerprint: bodyFingerprint(stripped),
        confidence,
        detail: confidence === 'low'
          ? `${baseDetail} (low confidence: appears to be deliberate recovery/fallback -- verify)`
          : baseDetail,
      });
    }
  }
  return findings;
}

// self-observability.md: a long-running process should expose a health signal an
// operator can monitor. Heuristic: a while(true)/for(;;)/setInterval (JS) or `while True:`
// (Python) construct with no heartbeat/health-check/liveness keyword within the following
// N lines.
const LOOP_START_RE = /\bwhile\s*\(\s*true\s*\)|\bfor\s*\(\s*;\s*;\s*\)|\bsetInterval\s*\(|\bwhile\s+True\s*:/g;

function findUnguardedLoops(text, relPath) {
  const findings = [];
  let m;
  // Match loop headers against a string/comment-blanked view so a `while (true)` that is
  // only string-literal fixture data is never flagged. The health-signal window below is
  // checked against the REAL text -- a "heartbeat handled elsewhere" note in a comment is
  // a legitimate all-clear, not something to blank away.
  const scan = stripNonCode(text);
  LOOP_START_RE.lastIndex = 0;
  while ((m = LOOP_START_RE.exec(scan))) {
    const startLine = lineOfIndex(text, m.index);
    const lines = text.split('\n');
    const windowText = lines.slice(startLine - 1, startLine - 1 + LOOP_CONTEXT_WINDOW_LINES).join('\n');
    if (!HEALTH_SIGNAL_RE.test(windowText)) {
      findings.push({
        rule: 'unguarded-long-running-loop',
        file: relPath,
        line: startLine,
        detail: `long-running loop with no heartbeat/health-check signal within ${LOOP_CONTEXT_WINDOW_LINES} lines`,
      });
    }
  }
  return findings;
}

// Only the naming/reserved-attribute rules are conditional on the project actually
// depending on an OpenTelemetry SDK -- everything else applies to any codebase.
function hasOtelDependency(repoRoot) {
  const checks = [
    { file: 'package.json', re: /"@opentelemetry\// },
    { file: 'requirements.txt', re: /\bopentelemetry-/ },
    { file: 'pyproject.toml', re: /opentelemetry-/ },
    { file: 'go.mod', re: /go\.opentelemetry\.io/ },
  ];
  for (const { file, re } of checks) {
    try {
      const text = fs.readFileSync(path.join(repoRoot, file), 'utf8');
      if (re.test(text)) return true;
    } catch (e) {
      console.error(`observability-scan: failed to read ${file} for OTel dependency check: ${e.message}`);
    }
  }
  return false;
}

// naming.md: lowercase, dot-namespaced, snake_case per segment.
function isValidOtelName(name) {
  if (name !== name.toLowerCase()) return 'name is not lowercase';
  if (!/^[a-z][a-z0-9_.]*[a-z0-9]$/.test(name)) {
    return 'name must be lowercase letters/digits/underscore/dot, starting with a letter and ending alphanumeric';
  }
  if (name.includes('..') || name.includes('__')) return 'name must not contain consecutive delimiters';
  return null;
}

// camelCase (JS SDK) and snake_case (Python SDK) method names both -- start_as_current_span
// is Python-only, the rest have a form in each.
const OTEL_CALL_RE = /\.(set_?[Aa]ttribute|create_?[Cc]ounter|create_?[Uu]p_?[Dd]own_?[Cc]ounter|create_?[Hh]istogram|create_?[Gg]auge|start_?[Ss]pan|start_as_current_span)\(\s*['"]([^'"]+)['"]/g;

function findOtelNamingViolations(text, relPath) {
  const findings = [];
  let m;
  OTEL_CALL_RE.lastIndex = 0;
  while ((m = OTEL_CALL_RE.exec(text))) {
    const [, method, name] = m;
    const line = lineOfIndex(text, m.index);
    const canonical = method.replace(/_/g, '').toLowerCase(); // createcounter / createupdowncounter / ...
    const nameError = isValidOtelName(name);
    if (nameError) {
      findings.push({ rule: 'otel-naming-convention', file: relPath, line, detail: `${method}('${name}'): ${nameError}` });
      continue;
    }
    if ((canonical === 'createcounter' || canonical === 'createupdowncounter') && name.endsWith('_total')) {
      findings.push({ rule: 'otel-naming-convention', file: relPath, line, detail: `${method}('${name}'): counter/UpDownCounter names should not use a '_total' suffix (naming.md)` });
    }
    if (canonical === 'createupdowncounter' && /s$/.test(name) && !/ss$/.test(name)) {
      findings.push({ rule: 'otel-naming-convention', file: relPath, line, detail: `${method}('${name}'): UpDownCounter names should not be pluralized (naming.md) -- verify this isn't a false positive on a naturally-plural word` });
    }
  }
  return findings;
}

// Reserved attributes (semantic-conventions.md): service.name/error.type/etc. must
// appear SOMEWHERE in an OTel-instrumented project. Repo-wide, not per-file -- these
// are meant to exist once (e.g. at Resource construction), not on every call site.
const RESERVED_ATTRIBUTES = ['service.name', 'error.type'];

// A source file that exists but cannot be read is a scan gap, not a clean file: report it
// instead of silently excluding it from every rule.
function unreadableFinding(repoRoot, file, err) {
  const relPath = path.relative(repoRoot, file).split(path.sep).join('/');
  const code = (err && (err.code || err.message)) || 'unknown error';
  return {
    rule: 'unreadable-source-file',
    file: relPath,
    line: null,
    detail: `source file could not be read (${code}) and was excluded from the scan -- findings for it are unknown, not clean`,
  };
}

function findMissingReservedAttributes(repoRoot, files) {
  const found = new Set();
  const unreadable = [];
  for (const file of files) {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (err) { unreadable.push(unreadableFinding(repoRoot, file, err)); continue; }
    for (const attr of RESERVED_ATTRIBUTES) {
      if (found.has(attr)) continue;
      if (text.includes(attr)) found.add(attr);
    }
    if (found.size === RESERVED_ATTRIBUTES.length) break;
  }
  const missing = RESERVED_ATTRIBUTES.filter((attr) => !found.has(attr)).map((attr) => ({
    rule: 'missing-reserved-attribute',
    file: null,
    line: null,
    detail: `project depends on an OpenTelemetry SDK but '${attr}' was not found anywhere in scanned source -- required by semantic-conventions.md`,
  }));
  return [...unreadable, ...missing];
}

// Scans one project (a clonePath, already onboarded elsewhere -- this script never
// clones anything itself). Returns findings with projectSlug/scannedAt attached, ready
// to append to queue/observability-flags.json.
async function scanProject(clonePath, projectSlug) {
  const allFiles = listSourceFiles(clonePath, SCAN_EXTENSIONS);
  // One read+check per file, up front, so every rule below (silent-catch-block,
  // unguarded-loop, OTel naming, reserved-attribute) skips minified/bundled files the
  // same way instead of each needing its own guard -- see isLikelyMinified's own comment.
  const unreadableFindings = [];
  const files = allFiles.filter((file) => {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (err) { unreadableFindings.push(unreadableFinding(clonePath, file, err)); return false; }
    return !isLikelyMinified(text);
  });
  const scannedAt = new Date().toISOString();
  const findings = [...unreadableFindings];

  // Parallel read all files to avoid blocking I/O
  const fileContents = await Promise.all(files.map(async (file) => {
    try {
      const text = await fs.promises.readFile(file, 'utf8');
      return { file, text };
    } catch (err) {
      return { file, text: null, error: err };
    }
  }));

  for (const { file, text, error } of fileContents) {
    if (!text && error) findings.push(unreadableFinding(clonePath, file, error));
    if (!text) continue;
    const relPath = path.relative(clonePath, file).replace(/\\/g, '/');
    findings.push(...findSilentCatchBlocks(text, relPath));
    findings.push(...findUnguardedLoops(text, relPath));
  }

  if (hasOtelDependency(clonePath)) {
    for (const { file, text } of fileContents) {
      if (!text) continue;
      const relPath = path.relative(clonePath, file).replace(/\\/g, '/');
      findings.push(...findOtelNamingViolations(text, relPath));
    }
    findings.push(...findMissingReservedAttributes(clonePath, files));
  }

  // Combine findings: deduplicate by rule + file + line (multiple detectors can flag the same site)
  const combined = combineFindings(findings);
  return combined.map((f) => ({ ...f, projectSlug, scannedAt }));
}

// Combine findings from multiple detectors: same rule + file + line = one finding
function combineFindings(findings) {
  const seen = new Map();
  for (const f of findings) {
    const key = `${f.rule}:${f.file}:${f.line}`;
    if (!seen.has(key)) {
      seen.set(key, f);
    }
  }
  return Array.from(seen.values());
}

module.exports = {
  scanProject,
  bodyFingerprint,
  classifyCatchConfidence,
  findSilentCatchBlocks,
  findSilentExceptBlocks,
  findUnguardedLoops,
  findOtelNamingViolations,
  findMissingReservedAttributes,
  hasOtelDependency,
  isValidOtelName,
};
