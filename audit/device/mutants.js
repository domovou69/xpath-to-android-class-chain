// Mutants of the S cases: each converted case's class chain with one mistake in it, the kind a converter or a person
// makes. A mutant that no S screen tells apart from the XPath shows a hole in the screens, not in the converter.
//   position    another [n], a lost [n], a [1] added to the last step
//   axis        `<` for `>`, any ancestor or the grandparent for `..`, the parent for `^`
//   descendant  **/ for a direct child and back
//   class       another class, any class
//   operator    ==, !=, CONTAINS, ==[c] …, AND for OR, a lost NOT
//   value       a near value, true for false, nil for '', one value of an IN list lost, one part of a regex lost
//   predicate   a lost predicate, a lost part of AND / OR, [`…`] for [$…$]
// This file has no device code: the generator, the verdict on one screen, the totals. The run is run.js --mutants.
'use strict';

const { createHash } = require('node:crypto');
const { judge } = require('../model');

// ---- class chain as data: [{ deep, axis: '' | '<' | '>' | '^' | '..', name, preds: [{ mark, text }], pos }]

function parseChain(chain) {
  const steps = [];
  let i = 0;
  const fail = () => { throw new Error(`cannot read the chain at ${i}: ${chain}`); };
  for (;;) {
    const step = { deep: false, axis: '', name: '', preds: [], pos: null };
    if (chain.startsWith('**/', i)) { step.deep = true; i += 3; }
    if (chain.startsWith('..', i)) { step.axis = '..'; i += 2; } else {
      if ('<>^'.includes(chain[i])) step.axis = chain[i++];
      const name = /^(?:\*|[\w.$]+)/.exec(chain.slice(i));
      if (!name) fail();
      step.name = name[0]; i += name[0].length;
    }
    while (chain[i] === '[') {
      const mark = chain[i + 1];
      if (mark === '`' || mark === '$') {
        const from = i += 2;
        while (i < chain.length && (chain[i] !== mark || chain[i + 1] === mark)) i += chain[i] === mark ? 2 : 1;
        step.preds.push({ mark, text: chain.slice(from, i) });
        if (chain[i + 1] !== ']') fail();
        i += 2;
      } else {
        const pos = /^\[(-?\d+)\]/.exec(chain.slice(i));
        if (!pos) fail();
        step.pos = Number(pos[1]); i += pos[0].length;
      }
    }
    steps.push(step);
    if (i === chain.length) return steps;
    if (chain[i++] !== '/') fail();
  }
}

const writeStep = s => (s.deep ? '**/' : '') + s.axis + s.name + s.preds.map(p => `[${p.mark}${p.text}${p.mark}]`).join('') + (s.pos === null ? '' : `[${s.pos}]`);
const writeChain = steps => steps.map(writeStep).join('/');

// ---- predicate: where its comparisons, AND / OR and NOT are in the text

const TOKEN = /\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[(){},]|(?:==|!=|>=|<=|>|<|[\w.-]+)(?:\[c\])?)/y;

function parsePredicate(text) {
  const tokens = [];
  TOKEN.lastIndex = 0;
  while (text.slice(TOKEN.lastIndex).trim()) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) throw new Error(`cannot read the predicate at ${at}: ${text}`);
    tokens.push({ s: m[1], start: TOKEN.lastIndex - m[1].length, end: TOKEN.lastIndex });
  }
  const out = { comparisons: [], groups: [], nots: [] };
  let i = 0;
  const is = s => tokens[i]?.s === s;
  const take = s => { if (!tokens[i] || (s && !is(s))) throw new Error(`expected ${s || 'more'}: ${text}`); return tokens[i++]; };
  const group = (word, part) => () => {
    const parts = [part()], words = [];
    while (is(word)) { words.push(take()); parts.push(part()); }
    if (words.length) out.groups.push({ word, words, parts });
    return { start: parts[0].start, end: parts.at(-1).end };
  };
  const unary = () => {
    if (is('NOT')) { const not = take(), e = unary(); out.nots.push({ start: not.start, end: e.start }); return { start: not.start, end: e.end }; }
    if (is('(')) { const a = take(); or(); return { start: a.start, end: take(')').end }; }
    const key = take(), op = take(), values = [];
    let end;
    if (is('{')) { take(); do values.push(take()); while (is(',') && take()); end = take('}').end; } else { values.push(take()); end = values[0].end; }
    out.comparisons.push({ key: key.s, op, values });
    return { start: key.start, end };
  };
  const and = group('AND', unary), or = group('OR', and);
  or();
  if (i !== tokens.length) throw new Error(`more than one expression: ${text}`);
  return out;
}

// ---- the mistakes

const AW = 'android.widget.';
const NEAR = {
  [`${AW}Button`]: `${AW}ImageButton`, [`${AW}ImageButton`]: `${AW}Button`, [`${AW}TextView`]: `${AW}CheckedTextView`, [`${AW}EditText`]: `${AW}TextView`,
  [`${AW}LinearLayout`]: `${AW}FrameLayout`, [`${AW}FrameLayout`]: `${AW}LinearLayout`, 'android.view.ViewGroup': `${AW}LinearLayout`,
};
const nearClass = c => NEAR[c] || `${AW}TextView`;

const OPERATORS = {
  '==': ['!=', 'CONTAINS', '==[c]'], '!=': ['=='], '==[c]': ['==', 'CONTAINS[c]'], CONTAINS: ['BEGINSWITH', 'ENDSWITH', 'CONTAINS[c]'], 'CONTAINS[c]': ['CONTAINS', '==[c]'],
  BEGINSWITH: ['CONTAINS', 'BEGINSWITH[c]'], ENDSWITH: ['CONTAINS', 'ENDSWITH[c]'], MATCHES: ['CONTAINS'], '>': ['>=', '<'],
};
const TEXT_ONLY = /^(?:CONTAINS|==\[c\])/;

// One part of a regex lost or changed. A truncated regex would not compile, and the server's refusal proves nothing.
function regexes(v) {
  const out = [
    v.replace('(?d)', ''), v.replace(/^((?:\(\?d\))?)\(\?s:\.\*\)/, '$1'), v.replace(/\(\?s:\.\*\)$/, ''), // the wrapping of matches()
    v.replace('(?i:', '(?:'), v.replace(/\(\?s:(?!\.\*\))/, '(?:'), v.replace('(?:^', '(?:'), v.replace(/\$\)(\(\?s:\.\*\))$/, ')$1'), // flags and anchors
    v.replace(/^\[ [^\]]*\]\*/, ''), v.replace(/\[ [^\]]*\]\*$/, ''), // the spaces of normalize-space()
    v.replace(/\{(\d+)\}/, (_, n) => `{${Number(n) + 1}}`), v.replace(/\[(\w)\w\]/, '$1'),
  ];
  return out.filter(x => x !== v);
}

function values(cmp, token) {
  const s = token.s;
  if (s === 'true') return ['false'];
  if (s === 'false') return ['true'];
  if (s === 'nil') return ["''"];
  if (/^-?\d+$/.test(s)) return [String(Number(s) + 1)];
  if (!/^['"]/.test(s)) return [];
  const body = s.slice(1, -1), quoted = v => s[0] + v + s[0];
  if (!body) return ['nil'];
  if (cmp.op.s === 'MATCHES') return regexes(body).map(quoted);
  if (cmp.key === 'class' && /^[\w$]+(?:\.[\w$-]+)+$/.test(body)) return [quoted(nearClass(body))];
  return [quoted(body.replace(/(?:\\u[0-9a-fA-F]{4}|\\.|``|\$\$|[\s\S])$/u, ''))]; // without the last character
}

function predicateMutants(text) {
  const p = parsePredicate(text), out = [];
  const put = (kind, start, end, s) => out.push({ kind, text: text.slice(0, start) + s + text.slice(end) });
  for (const c of p.comparisons) {
    const isText = /^['"]/.test(c.values[0].s);
    for (const op of OPERATORS[c.op.s] || []) if (isText || !TEXT_ONLY.test(op)) put('operator', c.op.start, c.op.end, op);
    for (const [i, v] of c.values.entries()) {
      if (c.values.length === 1) for (const x of values(c, v)) put('value', v.start, v.end, x);
      else if (i) put('value', c.values[i - 1].end, v.end, '');
      else put('value', v.start, c.values[1].start, '');
    }
  }
  for (const g of p.groups) {
    for (const w of g.words) put('operator', w.start, w.end, g.word === 'AND' ? 'OR' : 'AND');
    for (const i of g.parts.keys()) {
      if (i) put('predicate', g.parts[i - 1].end, g.parts[i].end, '');
      else put('predicate', g.parts[0].start, g.parts[1].start, '');
    }
  }
  for (const n of p.nots) put('operator', n.start, n.end, '');
  return out;
}

function stepMutants(step, last) {
  const out = [], put = (kind, ...steps) => out.push({ kind, steps: steps.map(s => ({ ...step, ...s })) });
  const { pos, axis, name, preds } = step;
  if (pos !== null) {
    const next = pos > 0 ? [pos + 1, pos > 1 ? pos - 1 : -1] : [pos - 1, pos < -1 ? pos + 1 : 1];
    for (const n of [...next, null]) put('position', { pos: n });
  } else if (last && axis !== '..') put('position', { pos: 1 });

  if (axis === '<' || axis === '>') put('axis', { axis: axis === '<' ? '>' : '<' });
  if (axis === '^') put('axis', { axis: '..', name: '', pos: null, preds: name === '*' ? preds : [{ mark: '`', text: `class == '${name}'` }, ...preds] });
  if (axis === '..') { put('axis', { axis: '^', name: '*' }); put('axis', { preds: [] }, {}); }
  if (!axis) put('descendant', { deep: !step.deep });

  if (name) for (const c of name === '*' ? [`${AW}TextView`] : ['*', nearClass(name)]) put('class', { name: c });

  for (const [i, p] of preds.entries()) {
    const swap = q => preds.flatMap((x, j) => (j === i ? q : [x]));
    put('predicate', { preds: swap([]) });
    if (p.mark === '$') put('predicate', { preds: swap([{ mark: '`', text: p.text.replaceAll('$$', '$').replaceAll('`', '``') }]) });
    for (const m of predicateMutants(p.text)) put(m.kind, { preds: swap([{ mark: p.mark, text: m.text }]) });
  }
  return out;
}

// → [{ kind, step, as, chain }], no chain twice, never the chain itself; `as` is what the step with that number became
function mutate(chain) {
  const steps = parseChain(chain), seen = new Set([chain]), out = [];
  for (const [i, step] of steps.entries()) for (const m of stepMutants(step, i === steps.length - 1)) {
    const text = writeChain([...steps.slice(0, i), ...m.steps, ...steps.slice(i + 1)]);
    if (!seen.has(text)) { seen.add(text); out.push({ kind: m.kind, step: i + 1, as: writeChain(m.steps), chain: text }); }
  }
  return out;
}

// ---- the plan: every mutant on every screen of its case

// the short name of a mutant in survivors.js: case, step number, what the step became
const nameOf = m => `${m.id} ${m.step} ${m.as.replace(/android\.(?:widget|view)\./g, '')}`;

const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);

// screens: [{ screen, cases }]. A stored run counts while the case, the mutant and the screen are the same.
function planMutants(screens) {
  const mutants = new Map(), on = [];
  for (const { screen, cases } of screens) {
    const text = JSON.stringify(screen), rows = [];
    for (const c of cases.filter(x => x.chain)) {
      const of = mutate(c.chain).map(m => ({ key: `${c.id} ⇒ ${m.chain}`, id: c.id, ...m }));
      for (const m of of) {
        if (!mutants.has(m.key)) mutants.set(m.key, { ...m, screens: {} });
        mutants.get(m.key).screens[screen.name] = hash([c.xpath, c.from || '', c.chain, c.expect, c.first, c.warning, m.chain, text].join(' ⇒ '));
      }
      rows.push({ c, keys: of.map(m => m.key) });
    }
    on.push({ screen, rows });
  }
  return { mutants, screens: on, pairs: [...mutants.values()].reduce((a, m) => a + Object.keys(m.screens).length, 0) };
}

// ---- the verdict

const claim = c => ({ outcome: c.expect, findElement: c.first, warnings: c.warning ? [c.warning] : [] });

// Only the server's own answer about the locator is a refusal; a lost session, a timeout or a proxy error is not.
const refused = error => /^invalid selector\b/i.test(error);

// The lengths alone can be enough: the elements need not be read. True: the mutant is killed.
const killedByCount = (c, want, got) => got > want || (got < want && !/returns one element/.test(c.warning || ''));

// One mutant on one screen: { killed: reason or null, n }, or null when it did not run.
// want, got: lists of fingerprints or { error }; got may also be { length } when killedByCount() decides
function judgeMutant(c, want, got) {
  if (want.error) return null;
  if (got.error) return refused(got.error) ? { killed: `refused: ${got.error}`.slice(0, 160), n: `${want.length}/-` } : null;
  const n = `${want.length}/${got.length}`;
  if (killedByCount(c, want.length, got.length)) return { killed: 'another number of elements', n };
  return { killed: judge(claim(c), want, got), n };
}

// runs: { screen: { killed, n, ran } } of one mutant. One kill is enough; to survive it has to run on every screen.
function verdictOf(mutant, runs = {}) {
  const names = Object.keys(mutant.screens), current = names.filter(s => runs[s]?.ran === mutant.screens[s]);
  const by = current.find(s => runs[s].killed);
  if (by) return { verdict: 'killed', by, why: runs[by].killed };
  const missing = names.filter(s => !current.includes(s));
  return missing.length ? { verdict: 'not run', missing } : { verdict: 'survived' };
}

module.exports = { parseChain, writeChain, parsePredicate, mutate, planMutants, nameOf, killedByCount, judgeMutant, verdictOf, claim };
