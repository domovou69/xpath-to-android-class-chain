// Finds XPath locators in test sources and rewrites them: the strategy of the call and the string together.
//
//   scanText(content, ext, opts) → { records, output }   output: the new text (the same text when nothing changes)
//   scanPath(path, opts) → report                        the report of contract/report.schema.json
//   opts.write saves the files; opts.loose also changes `close`; opts.file is the name in the records of scanText
//
// record (contract/README.md): {
//   file, line, xpath      the string as written in the source
//   status                 'exact' | 'close' | 'unsupported' | 'ignored'
//   strategy, locator, warnings   exact and close; `locator` is the class chain
//   reason { code, message}       unsupported and ignored
//   edit { string, call? }        exact and close: what is written (in preview: what would be); no call for $('…')
//   blocked { code, message }     exact and close: why the file is left alone
//   call                   findElement or findElements, when the scanner knows it
//   hint                   toasts
// }
// `exact` is about the call: //A/B is exact in findElement and close in findElements or in a call the scanner does not
// know (PLAN.md, Decisions). `close` is written only with opts.loose.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { convertXPath } = require('./converter');
const { lex } = require('./lexer');
const { STRATEGY, findStrategy, rewriteStrategy } = require('./strategy');
const { LANGUAGE_BY_EXTENSION, literalKind, decodeLiteral, encodeLiteral } = require('./literal');
const { ONE, MANY, opening, enclosingCall, receiver, searchesFrom, annotatedField, namedToast } = require('./context');

const DATA = ['.json', '.yaml', '.yml', '.xml', '.feature', '.properties', '.txt'];
const EXTENSIONS = new Set([...Object.keys(LANGUAGE_BY_EXTENSION), ...DATA]);
// Why a language is not rewritten (docs/clients.md)
const ONLY_REPORTED = {
  csharp: 'no released .NET client has the class chain yet',
  php: 'PHP is only reported',
  groovy: 'Groovy is only reported',
};
const IGNORED = new Set(['node_modules', '.git', 'dist', 'build', 'target', '.next', 'coverage', '.cache', '.gradle', 'venv', '.venv', 'site-packages', 'Pods']);

const TOAST = 'the name says toast: a class chain does not search toasts; if this is one, keep the XPath';

// --- is it a locator ---

const CLASS_STEP = /(?:^|[/:])(?:[A-Za-z_$][\w$]*\.)+[A-Z][\w$]*(?=$|[/[)])/;
const withoutValues = x => x.replace(/"[^"]*"|'[^']*'/g, '""');

// A string with no XPath call around it: it starts like a path and has a test, a class name or /hierarchy. URLs, file
// names and comments do not.
function looksLikeXPath(text) {
  const t = text.trim().replace(/^\(+\s*/, '');
  if (/^\/hierarchy(?=$|[/[])/.test(t)) return true;
  if (!/^\.?\/\//.test(t)) return false;
  const bare = withoutValues(t);
  return /\[[^\]]*\]/.test(bare) || CLASS_STEP.test(bare) || /XCUIElementType\w/.test(bare);
}

// --- the string ---

const GROUP = String.raw`\((?:[^()"'\`]|\([^()"'\`]*\))*\)`;
const EXPR = String.raw`(?:[A-Za-z_$][\w$]*(?:\s*(?:\.\s*[A-Za-z_$][\w$]*|${GROUP}|\[[^\[\]"'\`]*\]))*|${GROUP})`;
const JOINED = new RegExp(String.raw`^\s*\+\s*(?:${EXPR}\s*\+\s*)+$`);

const FORMAT = { java: /^\s*\.\s*formatted\s*\(/, kotlin: /^\s*\.\s*format\s*\(/, python: /^\s*\.\s*format\s*\(/ };
const PERCENT = new Set(['python', 'ruby']);

// The strings that make one locator: "…" + name + "…", "…" + "…", and "…" "…" in Python and Ruby.
// → { parts, between, end } or { why }
function literalAt(file, index) {
  const { strings, code, content, lang } = file;
  const parts = [strings[index]], between = [];
  for (let i = index; i + 1 < strings.length; i++) {
    const a = strings[i], b = strings[i + 1], gap = code.slice(a.end, b.start);
    const adjacent = (lang === 'python' && /^\s*$/.test(gap) && (!gap.includes('\n') || /\\\r?\n/.test(gap) || inBrackets(code, a.start)))
      || (lang === 'ruby' && /^(?:[ \t]|\\\r?\n)*$/.test(gap));
    if (!adjacent && !/^\s*\+\s*$/.test(gap) && !JOINED.test(gap)) break;
    if (b.char || b.quote !== a.quote || b.prefix !== a.prefix || content.slice(a.end, b.start) !== gap) return { parts, why: 'built from strings of different kinds' };
    parts.push(b);
    between.push(adjacent || !/[^\s+]/.test(gap) ? null : gap);
  }
  const end = parts.at(-1).end;
  // after "a" + "b", a format call belongs to "b" only
  const plus = parts.slice(1).some((p, i) => /\+/.test(code.slice(parts[i].end, p.start)));
  if (plus && (FORMAT[lang]?.test(code.slice(end, end + 200)) || (PERCENT.has(lang) && /^\s*%/.test(code.slice(end, end + 200))))
    && (between.some(b => b !== null) || parts.slice(0, -1).some(p => /[%{}]/.test(p.raw)))) return { parts, why: 'joined strings with a format call on the last one' };
  return { parts, between, end };
}

function inBrackets(code, at) {
  for (let i = at - 1, stop = Math.max(0, at - 2000); i >= stop; i--) {
    if (')]}'.includes(code[i])) { i = opening(code, i); if (i < 0) return false; } else if ('([{'.includes(code[i])) return true;
  }
  return false;
}

// Is the string the whole argument? A format call may follow or wrap it; anything else changes the value at run time.
function whole(code, end, lang, wrapped) {
  const closeOf = open => {
    let depth = 0;
    for (let i = open; i < code.length; i++) {
      if ('([{'.includes(code[i])) depth++;
      else if (')]}'.includes(code[i]) && --depth === 0) return i + 1;
    }
    return code.length;
  };
  let i = end;
  const call = FORMAT[lang]?.exec(code.slice(i, i + 200));
  if (call) i = closeOf(i + call[0].length - 1);
  const percent = PERCENT.has(lang) && /^\s*%\s*(?:[([]|[\w.]+[([]?)/.exec(code.slice(i, i + 200));
  if (percent) {
    i += percent[0].length;
    if ('([{'.includes(code[i - 1])) i = closeOf(i - 1);
  }
  if (lang === 'ruby') i += /^(?:\.freeze)?/.exec(code.slice(i))[0].length;
  if (wrapped) {
    if (!/^\s*[,)]/.test(code.slice(i, i + 200))) return false;
    i = closeOf(wrapped);
  }
  const rest = code.slice(i, i + 400);
  if (/^\s*(?:[,)\]};]|$)/.test(rest)) return true;
  if (lang === 'ruby') return /^[ \t]*(?:\r?\n|(?:if|unless|rescue|do|and|or)\b)/.test(rest);
  // a new line ends the statement, unless it goes on with an operator
  return lang !== 'java' && /^[ \t]*\r?\n/.test(rest) && !/^\s*(?:[.+%?:&|*-]|if\b|else\b|or\b|and\b)/.test(rest);
}

const WRAPPER = { java: /\bString\s*\.\s*format\s*\(\s*$/, kotlin: /\bString\s*\.\s*format\s*\(\s*$/ };

// The value at run time, with a placeholder character for each part known only then
function decode(parts, between, kind) {
  const all = parts.map(p => p.raw).join('');
  const first = decodeLiteral(parts[0].raw, kind, parts[0].quote, all);
  if (!first) return null;
  const { placeholders, free } = first;
  let { value } = first;
  for (let i = 1; i < parts.length; i++) {
    const { raw, quote, prefix } = parts[i];
    const piece = decodeLiteral(raw, kind, quote);
    if (!piece) return null;
    if (between[i - 1] !== null) {
      const hole = free();
      placeholders.set(hole, `${quote}${between[i - 1]}${prefix}${quote}`);
      value += hole;
    }
    const names = new Map();
    for (const [ch, text] of piece.placeholders) { const fresh = free(); placeholders.set(fresh, text); names.set(ch, fresh); }
    value += [...piece.value].map(ch => names.get(ch) ?? ch).join('');
  }
  return { value, placeholders };
}

// %s and {} take the next argument each: a class chain that names a step twice would shift them
const NEXT_ARGUMENT = /^(?:%[^$]*|\{(?::[^}]*)?\})$/;
function sameArguments(value, locator, placeholders, lang) {
  // a Python template that is formatted elsewhere: every {} in order, and no new braces
  const fields = text => text.match(/\{[^{}]*\}/g) || [];
  if (lang === 'python' && fields(value).length) {
    const next = text => fields(text).filter(f => NEXT_ARGUMENT.test(f)).join();
    if (next(value) !== next(locator) || fields(locator).some(f => !fields(value).includes(f))) return false;
  }
  const order = text => [...text].filter(ch => NEXT_ARGUMENT.test(placeholders.get(ch) ?? '')).join('');
  return order(value) === order(locator);
}

// The new literal, or null when this kind of string cannot hold the class chain. A Python or JavaScript '…' becomes "…" when that
// saves the escapes: class chains quote their values with '.
function encode(locator, part, kind, placeholders, joined) {
  let { quote } = part;
  if ((kind.lang === 'python' || kind.lang === 'js') && quote === "'" && !joined && locator.includes("'") && !locator.includes('"') && ![...placeholders.values()].some(t => /["']/.test(t))) quote = '"';
  const text = encodeLiteral(locator, kind, quote, placeholders);
  return text === null ? null : { text: `${part.prefix}${quote}${text}${quote}`, quote, inner: text };
}

// --- one file ---

function locatorsOfCode(file) {
  const { strings, code, content, lang, ext } = file;
  const out = [];
  for (let i = 0; i < strings.length; i++) {
    const s = strings[i];
    if (s.char) continue;
    const wrapper = WRAPPER[lang]?.exec(code.slice(Math.max(0, s.start - 60), s.start));
    const at = wrapper ? s.start - wrapper[0].length : s.start;
    const strategy = findStrategy(file, at, strings[i - 1]);
    const literal = literalAt(file, i);
    const shown = literal.parts.map(p => p.raw).join('…');
    if ((!strategy || strategy.selector) && !looksLikeXPath(shown)) continue;
    i += literal.parts.length - 1;
    const last = literal.parts.at(-1);
    const xpath = literal.parts.length === 1 ? s.raw : content.slice(s.start, last.end);
    const kind = literalKind(ext, s.quote, s.prefix, code.slice(last.end, last.end + 40));
    out.push({ at: s.start, end: last.end, lookFrom: at, strategy, xpath, kind, literal, wrapped: wrapper ? code.lastIndexOf('(', s.start) : 0 });
  }
  return out;
}

// Data files have no call around the string: quoted strings, and in line formats the value after the key
function locatorsOfData(file) {
  const { content, ext } = file;
  const out = [];
  const add = (at, raw, quote) => out.push({ at, end: at + raw.length + 2 * quote.length, lookFrom: at, strategy: null, xpath: raw, kind: literalKind(ext, quote), literal: { parts: [{ raw, quote, prefix: '' }], between: [] }, wrapped: 0 });
  const quoted = /"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g;
  const value = /^[^\n:=#|]*[:=|][ \t]*((?:\(+\/|\.?\/\/|\/hierarchy)[^\n\r]*)/;
  let at = 0;
  for (const line of content.split('\n')) {
    const m = ext === '.json' || ext === '.xml' || ext === '.feature' ? null : value.exec(line);
    if (m) { if (looksLikeXPath(m[1])) add(at + line.indexOf(m[1]), m[1].trim(), ''); } else if (line.length < 20000) {
      for (const q of line.matchAll(quoted)) if (looksLikeXPath(q[1] ?? q[2])) add(at + q.index, q[1] ?? q[2], q[0][0]);
    }
    at += line.length + 1;
  }
  return out;
}

// The last platform key before a string: { ios: '…', android: '…' }
const platformKey = (content, at) => /(?<![\w$])["']?(android|ios)["']?\s*:[^,;{}]*$/i.exec(content.slice(Math.max(0, at - 200), at))?.[1].toLowerCase();

// How the result is used: { one, name, start, note }
function usage(file, found) {
  const { code, lang } = file;
  const { strategy } = found;
  if (!strategy || !code) return { one: false, name: null, start: undefined };
  if (strategy.annotation) {
    const field = annotatedField(code, strategy.start, lang);
    if (!field) return { one: false, name: null };
    return { one: !field.list && !field.chained, name: field.list || field.chained ? 'findElements' : 'findElement', start: field.inside || undefined, field };
  }
  const call = enclosingCall(code, strategy.start, lang);
  if (!call) return { one: false, name: null };
  const known = ONE.has(call.name) || MANY.has(call.name);
  const from = searchesFrom(code, call, lang);
  return {
    one: ONE.has(call.name), name: known ? call.name : null, start: from === 'element' || undefined,
    note: from === 'unknown' ? `if ${receiver(code, call)} is an element and not the driver: the XPath can return that element too, the class chain never does` : null,
  };
}

function scanText(content, ext, opts = {}) {
  const lang = LANGUAGE_BY_EXTENSION[ext];
  const code = lang && lang !== 'json';
  const file = { content, ext, lang, code: '', strings: [], ...(code ? lex(content, lang) : {}) };
  const found = code ? locatorsOfCode(file) : locatorsOfData(file);
  const records = [], edits = [];
  let line = 1, seen = 0;
  for (const f of found) {
    for (; seen < f.at; seen++) if (content[seen] === '\n') line++;
    records.push({ file: opts.file ?? `input${ext}`, line, xpath: f.xpath, ...judge(file, f, opts, edits) });
  }
  let output = content;
  for (const e of edits.sort((a, b) => b.start - a.start)) output = output.slice(0, e.start) + e.text + output.slice(e.end);
  return { records, output };
}

function judge(file, f, opts, edits) {
  const { content, code, ext, lang } = file;
  const { parts, between, why } = f.literal;
  const no = (status, code) => message => ({ status, reason: { code, message } });
  const ignored = no('ignored', 'other-platform'), unreadable = no('unsupported', 'unreadable-string');

  const bare = withoutValues(parts.map(p => p.raw.replace(/\\(["'])/g, '$1')).join(''));
  if (bare.includes('XCUIElementType') || /^iOS/.test(f.strategy?.annotation || '') || platformKey(content, f.at) === 'ios') return ignored('an iOS locator');
  if (why) return unreadable(why);
  if (lang === 'java' && parts[0].quote === '"""') return unreadable('a text block is not read');
  if (code && (/(?<!\+)\+\s*$/.test(code.slice(Math.max(0, f.at - 40), f.at)) || /^\s*\+(?![+=])/.test(code.slice(f.end, f.end + 40)))) {
    return unreadable('joined with a value outside the string');
  }
  const decoded = decode(parts, between, f.kind);
  if (!decoded) return unreadable('the string has an escape that is not read');
  const { value, placeholders } = decoded;

  const use = usage(file, f);
  // `.//` in a locator kept for later is written for a search from an element
  const start = use.start || (!use.name && /^\s*\(*\s*\./.test(value)) || undefined;
  const result = convertXPath(value, { placeholders, start });
  if (result.status === 'unsupported') return { status: 'unsupported', reason: result.reason };

  const warnings = use.one && result.findElement ? [] : [...result.warnings];
  if (use.note) warnings.push(use.note);
  const out = {
    status: warnings.length ? 'close' : 'exact',
    strategy: STRATEGY,
    locator: [...result.locator].map(ch => placeholders.get(ch) ?? ch).join(''),
    warnings,
  };
  if (use.name) out.call = use.name;
  if (/@text\b/.test(bare) && namedToast(file, f.at, use.field)) out.hint = TOAST;
  const blocked = (code, message) => ({ ...out, blocked: { code, message } });

  if (!sameArguments(value, result.locator, placeholders, lang)) return blocked('string-not-writable', 'the class chain needs the format arguments in another order or more than once');
  if (!code) return blocked('no-call', 'a data file: change the strategy where the string is used');
  if (ONLY_REPORTED[lang]) return blocked('client-not-supported', ONLY_REPORTED[lang]);
  if (!f.strategy) return blocked('no-call', 'no XPath call around the string: change the strategy where the string is used');
  const pair = lang !== 'js' && /(?:^|[^\w)\]\s])\s*[([]\s*$/.test(code.slice(Math.max(0, f.strategy.start - 200), f.strategy.start)); // ("xpath", "…")
  const strategy = rewriteStrategy(f.strategy, file, use.name !== null || pair);
  if (strategy.why) return blocked('call-not-supported', strategy.why);
  if (!whole(code, f.end, lang, f.wrapped)) return blocked('call-not-supported', 'the string is only a part of the argument');
  // WebdriverIO reads the selector with (.+) and would cut it at a line break. The converter writes one as an escape today
  if (strategy.prefix && /[\n\r\u2028\u2029]/.test(result.locator)) return blocked('string-not-writable', 'WebdriverIO cuts a class chain at a line break');
  const written = (strategy.prefix || '') + result.locator;
  const literal = encode(written, parts[0], f.kind, placeholders, parts.length > 1);
  if (!literal || !readsBack(literal, parts[0], f.kind, written, placeholders, ext)) return blocked('string-not-writable', 'the class chain cannot be written in this kind of string');
  const edit = { string: literal.text, ...(strategy.text && { call: { from: f.strategy.name, to: strategy.text } }) };
  // last, so that `needs-loose` is given only when nothing else blocks the record
  if (!opts.loose && warnings.length) return blocked('needs-loose', 'close: the class chain can differ from the XPath; add --loose to write it');

  if (strategy.text) edits.push({ start: f.strategy.start, end: f.strategy.end, text: strategy.text });
  edits.push({ start: f.at, end: f.end, text: literal.text });
  return { ...out, edit };
}

// The new literal is one string (or the same joined strings) and reads back as the class chain
function readsBack(literal, part, kind, locator, placeholders, ext) {
  const { strings } = lex(literal.text, LANGUAGE_BY_EXTENSION[ext]);
  if (!strings.length || strings[0].start !== 0 || strings.at(-1).end !== literal.text.length) return false;
  const back = decodeLiteral(literal.inner, kind, literal.quote);
  const plain = (text, holes) => [...text].map(ch => holes.get(ch) ?? ch).join('');
  return !!back && (strings.length > 1 || plain(back.value, back.placeholders) === plain(locator, placeholders));
}

// --- files ---

function* walk(dir, onError) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { onError(dir, e); return; }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const full = path.join(dir, e.name);
    // links are not followed: --write must not leave the folder
    if (e.isDirectory()) { if (!IGNORED.has(e.name)) yield* walk(full, onError); } else if (e.isFile() && EXTENSIONS.has(path.extname(e.name).toLowerCase())) yield full;
  }
}

// A temporary file renamed over the original: a crash leaves the original whole
function save(file, text) {
  const tmp = `${file}.class-chain.tmp`;
  try {
    fs.writeFileSync(tmp, text, { flag: 'wx' });
    fs.chmodSync(tmp, fs.statSync(file).mode & 0o7777);
    fs.renameSync(tmp, file);
  } catch (e) {
    if (e.code !== 'EEXIST') fs.rmSync(tmp, { force: true });
    throw e;
  }
}

function scanPath(target, opts = {}) {
  const errors = [], records = [];
  const onError = (file, e) => errors.push({ file, error: e.code || e.message });
  const isDir = fs.statSync(target).isDirectory();
  const root = isDir ? target : path.dirname(fs.realpathSync(target));
  let files = 0;
  // a link named by the user: the file behind it is saved, the link stays
  for (const full of isDir ? walk(target, onError) : [fs.realpathSync(target)]) {
    const file = path.relative(root, full).split(path.sep).join('/');
    try {
      const bytes = fs.readFileSync(full);
      const content = bytes.toString('utf8');
      if (!Buffer.from(content, 'utf8').equals(bytes)) throw new Error('not valid UTF-8');
      files++;
      const { records: found, output } = scanText(content, path.extname(full).toLowerCase(), { ...opts, file });
      if (opts.write && output !== content) save(full, output);
      records.push(...found);
    } catch (e) { onError(file, e); }
  }
  return report({ files, records, errors }, opts);
}

// The report of contract/report.schema.json
function report({ files, records, errors }, opts) {
  const n = of => records.filter(of).length;
  const summary = {
    ...Object.fromEntries(['exact', 'close', 'unsupported', 'ignored'].map(status => [status, n(r => r.status === status)])),
    edits: n(r => r.edit), blocked: n(r => r.blocked),
  };
  return {
    format: 1, tool: 'xpath-to-android-class-chain', version: require('../package.json').version,
    mode: opts.write ? 'write' : 'preview', options: { loose: !!opts.loose }, files, summary, records, errors,
  };
}

module.exports = { EXTENSIONS, scanText, scanPath };
