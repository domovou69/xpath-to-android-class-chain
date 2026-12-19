#!/usr/bin/env node
// The R list: every distinct Android XPath of the corpus with the best form a class chain has for it, decided from the
// reference rows and the S cases, NOT from what a converter converts. Frozen at the end of stage 2 (PLAN.md, Scoring).
//   exact | close | skip (reason)    `case`: the S case that proves the form on the device
//   node audit/spec/r-list.js            prints the counts and checks audit/corpus/r-list.json against this file
//   node audit/spec/r-list.js --freeze   writes it
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseXPath } = require('../../lib/xpath');
const { decodeEntry } = require('../corpus/decode');
const corpus = require('../corpus/android-locators.json');

const OUT = path.join(__dirname, '..', 'corpus', 'r-list.json');
// attributes the page source writes and a predicate reads (reference/attributes.md)
const BOOLS = ['checkable', 'checked', 'clickable', 'enabled', 'focusable', 'focused', 'long-clickable', 'password', 'scrollable', 'selected', 'displayed'];
const STRINGS = ['text', 'content-desc', 'resource-id', 'class', 'package', 'hint', 'bounds'];
const RANK = { exact: 0, close: 1, skip: 2 };

class Skip extends Error { constructor(why, at) { super(why); this.at = at; } }
const skip = (why, at) => { throw new Skip(why, at); };
// values of a test: 'test' (expressible), 'never', 'always'
const attrOf = e => (e.type === 'path' && e.root === null && e.steps.length === 1 && e.steps[0].axis === 'attribute' && !e.steps[0].preds.length
  ? (e.steps[0].test.kind === 'name' ? e.steps[0].test.name : '*') : null);
const isText = e => e.type === 'path' && e.steps.at(-1)?.test.kind === 'text';
const known = a => BOOLS.includes(a) || STRINGS.includes(a) || a === 'index';
const FOLD = ['lower-case', 'upper-case', 'translate', 'normalize-space'];

// the operand of a comparison or a string function: an attribute, maybe folded
function operand(e) {
  if (isText(e)) return { never: true };
  const a = attrOf(e);
  if (a) return known(a) ? { a } : { never: true };
  if (e.type === 'call' && FOLD.includes(e.name) && e.args.length) {
    const o = operand(e.args[0]);
    if (!o) return null;
    if (o.f) skip('two string functions on one attribute', 'H10');
    return o.never ? o : { ...o, f: e.name };
  }
  return null;
}
const literal = e => (e.type === 'str' ? e.value : e.type === 'call' && e.name === 'concat' && e.args.every(a => a.type === 'str') ? e.args.map(a => a.value).join('')
  : e.type === 'call' && FOLD.includes(e.name) && e.args[0]?.type === 'str' ? 'folded literal' : null);

function test(e, cases) {
  const use = id => cases.add(id);
  switch (e.type) {
    case 'and': { const v = e.items.map(i => test(i, cases)); return v.includes('never') ? 'never' : v.every(i => i === 'always') ? 'always' : 'test'; }
    case 'or': { const v = e.items.map(i => test(i, cases)); use('D03'); return v.includes('always') ? 'always' : v.every(i => i === 'never') ? 'never' : 'test'; }
    case 'cmp': {
      const o = operand(e.left) || operand(e.right), v = operand(e.left) ? e.right : e.left;
      if (e.left.type === 'call' && e.left.name === 'string-length' && e.right.type === 'num') { use('C13'); return 'test'; }
      if (e.left.type === 'call' && ['count', 'position', 'last', 'substring'].includes(e.left.name)) skip(`${e.left.name}() in a test`, 'F16');
      if (!o) skip('a comparison without an attribute', 'C17');
      if (operand(e.left) && operand(e.right)) skip('two attributes are compared', 'C17');
      if (o.never) return 'never';
      if (v.type === 'num') { if (o.a !== 'index') skip('an attribute is compared with a number', 'B11'); use('B08'); return 'test'; }
      if (v.type === 'seq') { use('X04'); return 'test'; }
      const s = v.type === 'call' && ['true', 'false'].includes(v.name) ? v.name : literal(v);
      if (s === null) skip('the value is not a literal', 'C17');
      if (!['=', 'eq', '!=', 'ne'].includes(e.op)) { if (o.a !== 'index') skip('an ordering of strings', 'B11'); use('B10'); return 'test'; }
      const eq = ['=', 'eq'].includes(e.op);
      if (BOOLS.includes(o.a) && !['true', 'false'].includes(s)) return eq ? 'never' : 'always';
      if (o.a === 'displayed') return (s === 'true') === eq ? 'always' : 'never';
      if (o.a === 'resource-id' && s === '' && eq) { use('A09'); return 'never'; }
      if (o.f === 'upper-case' && /S|I/i.test(s)) skip('upper-case maps several characters to S or I', 'H14');
      if (o.f === 'lower-case' && s !== s.toLowerCase()) return eq ? 'never' : 'always';
      use(o.f ? { 'lower-case': 'H10', 'upper-case': 'H13', translate: 'H15', 'normalize-space': 'C10' }[o.f]
        : { text: s ? 'A02' : 'A08', 'content-desc': s ? 'A04' : 'A10', 'resource-id': 'A05', class: 'A06', package: 'A07', index: 'B07', bounds: 'A11', hint: 'A16' }[o.a] || 'B01');
      return 'test';
    }
    case 'call': {
      if (e.name === 'true') return 'always';
      if (e.name === 'false') return 'never';
      if (e.name === 'not') {
        if (e.args[0].type === 'path' && !attrOf(e.args[0]) && !isText(e.args[0])) skip('"has no such element"', 'F15');
        const v = test(e.args[0], cases); use('D05');
        return v === 'never' ? 'always' : v === 'always' ? 'never' : 'test';
      }
      if (['contains', 'starts-with', 'ends-with', 'matches'].includes(e.name)) {
        const o = operand(e.args[0]);
        if (!o) skip(`${e.name}() on something else than an attribute`, 'C17');
        if (o.never) return 'never';
        if (o.a === 'bounds') skip('a part of bounds', 'A12');
        const s = literal(e.args[1]);
        if (s === null) skip('the value is not a literal', 'C17');
        if (e.name !== 'matches' && s === '') { use('C06'); return 'always'; }
        if (o.f === 'lower-case' && e.name !== 'matches' && s !== s.toLowerCase()) return 'never';
        if (o.f === 'upper-case' && /S|I/i.test(s)) skip('upper-case maps several characters to S or I', 'H14');
        use(o.f ? { 'lower-case': 'H12', 'upper-case': 'H13', translate: 'H15', 'normalize-space': 'C10' }[o.f] : { contains: 'C01', 'starts-with': 'C02', 'ends-with': 'C03', matches: 'H01' }[e.name]);
        return 'test';
      }
      return skip(`${e.name}() in a test`, 'F16');
    }
    case 'path': {
      const a = attrOf(e);
      if (a === '*') return 'always';
      if (a) { use('A30'); return !known(a) ? 'never' : ['text', 'index', ...BOOLS].includes(a) ? 'always' : 'test'; }
      if (isText(e)) return 'never';
      const st = e.steps.filter(s => !(s.axis === 'self' && s.test.kind === 'node'));
      if (e.steps.length === 1 && st.length === 1 && st[0].axis === 'self') { use('X05'); return 'test'; }
      if (e.root) skip('a test that starts from the root', 'N20');
      const preds = st.flatMap(s => s.preds).map(p => (p.type === 'num' ? skip('a position inside a test', 'F16') : test(p, cases)));
      if (st.some(s => s.test.kind === 'text')) return 'never';
      const deep = st.filter(s => s.sep === '//' || s.axis.startsWith('descendant')).length;
      if (!st.every(s => ['child', 'descendant'].includes(s.axis))) skip('a test on another axis', 'N20');
      if (deep && st.length > 1) skip('a path of several steps inside a descendant test', 'F17');
      use(deep ? 'F10' : 'F08');
      return preds.includes('never') ? 'never' : 'test';
    }
    case 'if': case 'quant': return skip('if / some / every', 'C17');
    default: return skip(`a test of kind ${e.type}`, 'C17');
  }
}

// a runtime value standing alone in a predicate (`[${i}]`, a private-use placeholder) is a position nobody knows yet
const isHole = p => p.type === 'path' && p.steps.length === 1 && /^[\uE000-\uF8FF]$/.test(p.steps[0].test.name || '');
const position = p => (isHole(p) ? 'hole' : p.type === 'num' ? p.value : p.type === 'call' && p.name === 'last' ? 'last'
  : p.type === 'cmp' && p.left.type === 'call' && p.left.name === 'position' ? (p.op === '=' && p.right.type === 'num' ? p.right.value
    : p.op === '=' && p.right.type === 'call' && p.right.name === 'last' ? 'last' : 'range') : null);

// state of the steps so far: one (a single element at most), ordered (the list is in document order)
function steps(list, abs, st, cases) {
  let out = st.out || 'exact';
  const worse = (v, id) => { if (RANK[v] > RANK[out]) out = v; cases.add(id); };
  let { one = false, ordered = true, level = abs } = st, climb = !!st.climb;
  list.forEach((s, i) => {
    const final = i === list.length - 1, first = i === 0 && !st.after;
    if (s.axis === 'attribute' || s.test.kind === 'text') skip('the result is not an element', 'C08');
    if (s.test.kind === 'name' && !s.test.name.includes('.')) {
      if (s.test.name === 'hierarchy' && abs && i === 0) { one = true; return; }
      skip('the name is not an Android class: nothing matches', 'P05');
    }
    if (s.test.name === 'android.widget.Toast') skip('a toast', 'P06');
    let pos = null;
    s.preds.forEach(p => {
      const n = position(p);
      if (n !== null) { if (pos !== null) skip('two positions', 'E24'); if (n === 'range') skip('a range of positions', 'E05'); if (!['last', 'hole'].includes(n) && !(Number.isInteger(n) && n > 0)) skip('a position that matches nothing', 'E05'); pos = n; return; }
      if (pos !== null) skip('a test after a position', 'E24');
      if (test(p, cases) === 'never') skip('the test is never true', 'A25');
    });
    if (pos === 'hole' && !one) skip('a position per parent known only at run time: 1 and n need different chains', 'E19');
    if (s.test.name === 'android.view.View') cases.add('A21');
    const deep = s.sep === '//' || (first && !abs);
    if (s.axis === 'child' && !deep) {
      if (one) { one = pos !== null; climb = false; cases.add('E09'); return; }
      if (pos === 1 || pos === 'last') { if (!final || pos === 'last') skip(`[${pos}] of every parent`, pos === 1 ? 'E23' : 'E22'); worse('close', 'E19'); return; }
      if (level) { cases.add(pos ? 'P03' : 'P01'); return; }
      if (pos) { if (!ordered && !climb) skip('a position under a list without order', 'E12'); climb = true; ordered = true; cases.add('E15'); return; }
      cases.add('F02'); climb = true; ordered = false; return;
    }
    level = false;
    if (s.axis === 'child' || s.axis.startsWith('descendant')) {
      if (s.axis === 'descendant-or-self') skip('descendant-or-self', 'P13');
      if (!ordered) worse('close', 'F02'); // the list can start with another element
      if (pos !== null && s.axis === 'descendant') { if (!one) skip('a position on descendant:: for every element', 'E05'); one = true; cases.add('E06'); return; }
      if (pos !== null && one) { cases.add('E13'); }
      if (pos === 1 || pos === 'last') { if (!final || pos === 'last') skip(`[${pos}] of every parent`, pos === 1 ? 'E23' : 'E22'); worse('close', 'E20'); return; }
      one = false; ordered = true; climb = false; cases.add(pos ? 'E13' : 'F01'); return;
    }
    if (['parent', 'ancestor'].includes(s.axis) && !(s.sep === '//')) {
      if (s.axis === 'ancestor' && pos !== null && !one) { if (pos === 'last') skip('[last] of every element', 'E22'); worse('close', 'N09'); ordered = false; climb = false; return; }
      if (s.axis === 'ancestor' && pos === null && !one && i > 1) { worse('close', 'N09'); ordered = false; return; }
      if (!ordered) worse('close', 'N05');
      cases.add(s.axis === 'parent' ? 'N01' : 'N08'); one = one && (s.axis === 'parent' || pos !== null); climb = false; return;
    }
    if (['following-sibling', 'preceding-sibling'].includes(s.axis) && s.sep !== '//') {
      const back = s.axis === 'preceding-sibling';
      if (one && (pos !== null || !back)) { cases.add('N10'); one = pos !== null; return; }
      if (!back && pos === 1 && i === 1) { cases.add('N12'); ordered = true; climb = false; return; }
      worse('close', pos === null ? (back ? 'N16' : 'N11') : back ? 'N17' : 'N14');
      if (back && pos === null && !final) skip('a step after all preceding siblings', 'N16');
      ordered = false; climb = false; return;
    }
    if (s.axis === 'self') { if (s.preds.length || s.test.kind !== 'node') cases.add('X05'); return; }
    skip(`the axis ${s.sep === '//' ? '//' : ''}${s.axis}`, 'N21');
  });
  if (!ordered) worse('close', 'F02');
  return { out, one, ordered, climb, after: true, last: list.at(-1) };
}

// (…)[n]/rest: lib/xpath.js could not read it when the list was frozen, so the filter and the rest are parsed apart
const READ_LATER = 'a path that continues after a filter expression';
const hasFrom = a => !!a && typeof a === 'object' && ((a.type === 'path' && !!a.from) || Object.values(a).some(hasFrom));
function split(src) {
  if (!src.startsWith('(')) return null;
  let depth = 0, quote = null, i = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c; else if (c === '(') depth++; else if (c === ')' && !--depth) break;
  }
  const m = /^\s*(\[[^\]]*\])?\s*(\/.*)$/s.exec(src.slice(i + 1));
  return m && { expr: parseXPath(src.slice(1, i)), pred: m[1] ? parseXPath(`(//*)${m[1]}`).preds[0] : null, rest: parseXPath(`//*${m[2]}`).steps.slice(1) };
}

function walk(ast, cases) {
  if (ast.type === 'path') {
    const abs = ast.root === '/' && ast.steps[0]?.sep !== '//';
    return steps(ast.steps, abs, {}, cases);
  }
  if (ast.type === 'filter') {
    const inner = walk(ast.expr, cases);
    let { out } = inner, one = inner.one, n = null;
    for (const p of ast.preds) {
      n = position(p);
      if (n === null) { if (test(p, cases) === 'never') skip('the test is never true', 'A25'); continue; }
      if (n === 'range' || !(n === 'last' || n === 'hole' || (Number.isInteger(n) && n > 0))) skip('a position that is not one number', 'E05');
      if (inner.last?.preds.some(q => position(q) !== null) && !inner.one) skip('a position after a position of every parent', 'N19');
      if (!inner.ordered && !(n === 1 && out === 'close' && ['child'].includes(inner.last?.axis))) skip('a position in a list without document order', 'E12');
      if (!inner.ordered) out = 'exact'; // the first element is right: E11
      one = true; cases.add(inner.ordered ? 'E01' : 'E11');
    }
    return { ...inner, out, one, ordered: one || inner.ordered, climb: false };
  }
  if (ast.type === 'union') {
    const parts = ast.items.map(it => { try { return walk(it, cases); } catch (e) { if (e.at === 'A25' || e.at === 'P05') return null; throw e; } });
    const live = ast.items.filter((it, i) => parts[i]);
    if (!live.length) skip('the test is never true', 'A25');
    if (live.length > 1 && !live.every(it => it.type === 'path' && it.steps.length === 1 && !it.steps[0].preds.some(p => position(p) !== null))) skip('branches of different shape', 'X06');
    cases.add('X02');
    return live.length > 1 ? { out: 'exact', ordered: true, one: false } : parts.find(Boolean);
  }
  return skip(`not a path: ${ast.type}`, 'C17');
}

function classify(xpath) {
  const cases = new Set();
  try {
    let ast;
    try {
      ast = parseXPath(xpath);
      if (hasFrom(ast)) throw Object.assign(new Error(READ_LATER), { kind: 'unsupported' });
    } catch (e) {
      if (e.kind === 'invalid') return { best: 'skip', why: 'not valid XPath' };
      let parts = null;
      try { parts = split(xpath); } catch { /* not valid either */ }
      if (!parts) return { best: 'skip', why: `not read: ${e.message}` };
      const inner = walk(parts.pred ? { type: 'filter', expr: parts.expr, preds: [parts.pred] } : parts.expr, cases);
      cases.add('E08');
      return { best: steps(parts.rest, false, inner, cases).out, cases: [...cases].sort() };
    }
    return { best: walk(ast, cases).out, cases: [...cases].sort() };
  } catch (e) {
    if (!(e instanceof Skip)) throw e;
    return { best: 'skip', why: e.message, cases: [e.at] };
  }
}

function build() {
  const list = new Map();
  for (const e of corpus) {
    if (!['xpath', 'xpath-dynamic'].includes(e.kind)) continue;
    const d = decodeEntry(e);
    if (!d) continue;
    if (list.has(d.value)) { list.get(d.value).literals++; continue; }
    list.set(d.value, { id: e.id, literals: 1, xpath: d.value, ...classify(d.value) });
  }
  return [...list.values()];
}

module.exports = { build, classify, OUT };
if (require.main === module) {
  const rows = build(), t = {}, why = {};
  for (const r of rows) { t[r.best] = (t[r.best] || 0) + 1; if (r.why) (why[r.why] ||= []).push(r); }
  // one locator per line; characters outside ASCII that print as nothing stay readable as escapes
  const text = `[\n${rows.map(r => JSON.stringify(r).replace(/[\uE000-\uF8FF]/g, c => `\\u${c.charCodeAt(0).toString(16).toUpperCase()}`)).join(',\n')}\n]\n`;
  console.log(rows.length, 'distinct', t);
  if (process.argv.includes('--why')) for (const [k, v] of Object.entries(why).sort((a, b) => b[1].length - a[1].length)) console.log(String(v.length).padStart(4), k, '|', v[0].xpath.slice(0, 110));
  if (process.argv.includes('--freeze')) fs.writeFileSync(OUT, text);
  else if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('audit/corpus/r-list.json differs from this file: the list is frozen, see PLAN.md'); process.exitCode = 1; }
}
