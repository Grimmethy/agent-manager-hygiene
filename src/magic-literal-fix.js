'use strict';

// Magic literal fixer -- replaces repeated unnamed numbers and strings with named constants.
// Behaviour-preserving only:
// - an existing top-level `const` with the same value is reused (no new declaration);
// - otherwise one UPPER_CASE / MAGIC_ constant is inserted after the file's imports;
// - only literal tokens in code are replaced: comments, template strings, literals inside
//   other strings, import/require lines, top-level declarations and object keys are left alone;
// - exported names are never renamed or removed;
// - literals that look like persisted keys or protocol values are reported as warnings and
//   are not replaced.
// Detection and review are reused from magic-literal-scan.js; this module only edits.

const fs = require('fs');
const path = require('path');
const scanner = require('./magic-literal-scan.js');

// Context that suggests a literal is a persisted key (storage, cookies, env) or a protocol
// value (events, headers, HTTP methods/status). Such literals are warned about, not replaced.
const PERSISTED_CONTEXT = /localStorage|sessionStorage|getItem|setItem|removeItem|cookie|headers|fetch\(|\.on\(|\.emit\(|addEventListener|process\.env|\bstatus\b|\bmethod\b|\bkey\b/i;
const PROTOCOL_VALUE = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$|^(Content-|Authorization|Accept|X-)|^[1-5]\d\d$/;

// Lines whose literals must never be touched
const IMPORT_LINE = /^\s*import\s|\brequire\s*\(|module\.exports|^export\s/;
const DECL_LINE = /^(export\s+)?(const|let|var)\s+/;

function tokenize(text) {
  const tokens = [];
  const n = text.length;
  let i = 0;
  while (i < n) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      let end = text.indexOf('\n', i);
      if (end < 0) end = n;
      tokens.push({ kind: 'comment', start: i, end });
      i = end;
      continue;
    }
    if (c === '/' && next === '*') {
      let end = text.indexOf('*/', i + 2);
      end = end < 0 ? n : end + 2;
      tokens.push({ kind: 'comment', start: i, end });
      i = end;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      const closed = j < n && text[j] === c;
      const end = closed ? j + 1 : Math.min(j, n);
      tokens.push({ kind: 'string', start: i, end, closed, content: closed ? text.slice(i + 1, j) : null });
      i = end;
      continue;
    }
    if (c === '`') {
      let j = i + 1;
      while (j < n && text[j] !== '`') j += text[j] === '\\' ? 2 : 1;
      const end = Math.min(j + 1, n);
      tokens.push({ kind: 'template', start: i, end });
      i = end;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(text[j])) j++;
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      const re = /[0-9]+(?:\.[0-9]+)?/y;
      re.lastIndex = i;
      const m = re.exec(text);
      const end = i + m[0].length;
      const bad = end < n && /[A-Za-z0-9_$.]/.test(text[end]);
      tokens.push({ kind: 'number', start: i, end, value: m[0], bad });
      i = end;
      continue;
    }
    i++;
  }
  return tokens;
}

function lineBounds(text, idx) {
  const start = idx === 0 ? 0 : text.lastIndexOf('\n', idx - 1) + 1;
  let end = text.indexOf('\n', idx);
  if (end < 0) end = text.length;
  return [start, end];
}

function lineText(text, idx) {
  const [s, e] = lineBounds(text, idx);
  return text.slice(s, e);
}

function lineNumber(text, idx) {
  return text.slice(0, idx).split('\n').length;
}

function tokenMatches(t, value, type) {
  if (type === 'numeric') return t.kind === 'number' && t.value === value && !t.bad;
  return t.kind === 'string' && t.closed && t.content === value && !t.content.includes('\\');
}

function isReplaceableToken(text, t) {
  const line = lineText(text, t.start);
  if (IMPORT_LINE.test(line) || DECL_LINE.test(line)) return false;
  // object key: 'name': value
  if (t.kind === 'string' && /^\s*:/.test(text.slice(t.end, t.end + 40))) return false;
  return true;
}

// Looks for a top-level, non-exported `const` already holding this exact value
function findExisting(text, value, type) {
  const re = /^const[ \t]+([A-Za-z_$][\w$]*)[ \t]*=[ \t]*(.+?);[ \t]*$/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    const rhs = m[2].trim();
    if (type === 'numeric' && rhs === value) return m[1];
    if (type === 'string' && (rhs === `'${value}'` || rhs === `"${value}"`)) return m[1];
  }
  return null;
}

function generateName(value, type, declared) {
  let base;
  if (type === 'numeric') {
    base = value.replace('.', '_');
  } else {
    base = value.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'TEXT';
  }
  let name = `MAGIC_${base}`;
  let n = 2;
  while (declared.has(name)) name = `MAGIC_${base}_${n++}`;
  return name;
}

function declarationLine(name, value, type) {
  if (type === 'numeric') return `const ${name} = ${value};`;
  const literal = value.includes("'") ? `"${value}"` : `'${value}'`;
  return `const ${name} = ${literal};`;
}

// Inserts declaration lines after the file's header (use strict, imports, requires)
function insertDeclarations(text, decls) {
  const lines = text.split('\n');
  let lastHeader = -1;
  let inImport = false;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (inImport) {
      lastHeader = i;
      if (/from\s+['"]/.test(t) || /;\s*$/.test(t)) inImport = false;
      continue;
    }
    if (t === '' || t.startsWith('//')) continue;
    if (/^(['"])use strict\1;?$/.test(t)) {
      lastHeader = i;
      continue;
    }
    if (/^import\s/.test(t)) {
      lastHeader = i;
      if (!(/from\s+['"]/.test(t) || /;\s*$/.test(t))) inImport = true;
      continue;
    }
    if (/^(const|let|var)\s+.*=\s*require\s*\(/.test(t)) {
      lastHeader = i;
      continue;
    }
    break;
  }
  const insertAt = lastHeader + 1;
  const block = decls.slice();
  if (lines[insertAt] !== undefined && lines[insertAt].trim() !== '') block.push('');
  lines.splice(insertAt, 0, ...block);
  return lines.join('\n');
}

// Pure transform: returns the new text plus a report. Does not touch the disk.
function fixText(text, findings) {
  const tokens = tokenize(text);
  const declared = new Set();
  for (const m of text.matchAll(/\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);

  const unique = [];
  const seen = new Set();
  for (const f of findings) {
    const value = String(f.value);
    const type = f.type === 'numeric' ? 'numeric' : 'string';
    const key = `${type}:${value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ value, type });
  }

  const edits = [];
  const newDecls = [];
  const report = [];
  const warnings = [];

  for (const { value, type } of unique) {
    const candidates = tokens.filter((t) => tokenMatches(t, value, type) && isReplaceableToken(text, t));
    if (candidates.length === 0) {
      report.push({ value, action: 'skipped', count: 0 });
      continue;
    }

    const warnAt = candidates.find((t) => PERSISTED_CONTEXT.test(lineText(text, t.start)));
    if (warnAt || PROTOCOL_VALUE.test(value)) {
      const at = warnAt || candidates[0];
      const reason = warnAt ? 'persisted key or protocol context' : 'protocol-like value';
      warnings.push({ value, line: lineNumber(text, at.start), reason });
      report.push({ value, action: 'warned', count: candidates.length });
      continue;
    }

    const existing = findExisting(text, value, type);
    let name;
    let action;
    if (existing) {
      name = existing;
      action = 'reused';
    } else {
      name = generateName(value, type, declared);
      declared.add(name);
      newDecls.push(declarationLine(name, value, type));
      action = 'declared';
    }
    for (const t of candidates) edits.push({ start: t.start, end: t.end, name });
    report.push({ value, name, count: candidates.length, action });
  }

  if (edits.length === 0 && newDecls.length === 0) {
    return { text, changed: false, edits: report, warnings };
  }

  edits.sort((a, b) => b.start - a.start);
  let out = text;
  for (const e of edits) out = out.slice(0, e.start) + e.name + out.slice(e.end);
  if (newDecls.length > 0) out = insertDeclarations(out, newDecls);

  return { text: out, changed: out !== text, edits: report, warnings };
}

// Fixes the files named by the findings. Findings' file paths are resolved against options.root
// (default: the current working directory, matching the scanner's relative paths).
// options.dryRun=true computes the result without writing.
function fix(findings, options = {}) {
  const root = options.root || process.cwd();
  const byFile = new Map();
  for (const f of findings || []) {
    const abs = path.resolve(root, f.file);
    if (!byFile.has(abs)) byFile.set(abs, []);
    byFile.get(abs).push(f);
  }

  const results = [];
  for (const [abs, fileFindings] of byFile) {
    let text;
    try {
      text = fs.readFileSync(abs, 'utf8');
    } catch (err) {
      results.push({ file: abs, changed: false, written: false, error: err.message, edits: [], warnings: [] });
      continue;
    }
    const r = fixText(text, fileFindings);
    let written = false;
    if (r.changed && options.dryRun !== true) {
      fs.writeFileSync(abs, r.text, 'utf8');
      written = true;
    }
    results.push({ file: abs, changed: r.changed, written, edits: r.edits, warnings: r.warnings });
  }
  return results;
}

// Scanner detection and review are reused as-is; only fix differs from the scanner.
function register() {
  return {
    name: 'magic_literal',
    scan: scanner.scan,
    fix,
    review: scanner.review
  };
}

module.exports = { register, fix, fixText };
