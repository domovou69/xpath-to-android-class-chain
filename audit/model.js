#!/usr/bin/env node
// A model of both engines for the structure of a locator (steps, axes, positions, simple tests), written apart from the
// converter, and a fuzz on random trees. It finds wrong forms in seconds, before the emulator; it proves nothing about
// Android: the device decides (audit/device/run.js).
//   XPath: XP-02, XP-03, XP-04, XP-12        class chain: CC-04, CC-05, CC-08, CC-13, CC-15, CC-16, CC-17
//   node audit/model.js [seed] [XPaths] [--root]     --root: the class of the window root also occurs below it
// Several seeds at once: run several processes.
'use strict';

const { parseXPath } = require('../lib/xpath');
const { convert } = require('../lib/converter');

const ROOT = 'android.widget.FrameLayout';

// mulberry32
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const desc = n => n.k.flatMap(k => [k, ...desc(k)]);
const anc = n => (n.p ? [n.p, ...anc(n.p)] : []);
const AXES = {
  child: n => n.k, descendant: desc, 'descendant-or-self': n => [n, ...desc(n)], self: n => [n], parent: n => (n.p ? [n.p] : []), ancestor: anc,
  'following-sibling': n => (n.p ? n.p.k.slice(n.p.k.indexOf(n) + 1) : []), 'preceding-sibling': n => (n.p ? n.p.k.slice(0, n.p.k.indexOf(n)).reverse() : []),
};

// <hierarchy> → the window root → …; a text only far from the root, as the converter assumes
function tree(rnd, classes) {
  const nodes = [], pick = a => a[Math.floor(rnd() * a.length)];
  const add = (p, depth) => {
    const n = { cls: depth === 1 ? ROOT : pick(classes), text: depth < 4 ? '' : pick(['x', 'y']), k: [], p, o: nodes.length };
    nodes.push(n); p.k.push(n);
    for (let i = Math.floor(rnd() * 4); depth < 8 && i > 0 && nodes.length < 32; i--) add(n, depth + 1);
  };
  const root = { cls: 'hierarchy', k: [], p: null, o: -1 };
  add(root, 1);
  return root;
}

const inOrder = a => [...new Set(a)].sort((x, y) => x.o - y.o);

function xpath(ast, root) {
  const position = (p, size) => (p.type === 'num' ? p.value : p.type === 'last' ? size - p.minus : p.type === 'call' && p.name === 'last' ? size : null);
  const holds = (e, n) => (e.type === 'cmp' ? n.text === e.right.value : walk(e, [n]).length > 0);
  const filter = (list, preds) => preds.reduce((l, p) => l.filter((n, i) => { const at = position(p, l.length); return at === null ? holds(p, n) : i + 1 === at; }), list);
  function walk(e, from) {
    if (e.type === 'filter') return filter(walk(e.expr, from), e.preds);
    let cur = e.from ? walk(e.from, from) : e.root ? [{ cls: '#doc', k: [root], p: null, o: -2 }] : from;
    e.steps.forEach((s, i) => {
      if (s.sep === '//' || (!i && e.root === '//')) cur = inOrder(cur.flatMap(AXES['descendant-or-self']));
      const ok = n => s.test.kind === 'node' || (s.test.kind === 'any' ? n.cls !== '#doc' : n.cls === s.test.name);
      cur = inOrder(cur.flatMap(n => filter(AXES[s.axis](n).filter(ok), s.preds)));
    });
    return cur;
  }
  return walk(ast, null).filter(n => n.o >= 0).map(n => n.o);
}

function classChain(chain, root) {
  const STEP = /(\*\*\/)?(\.\.|[\^><~]?(?:\*|[a-zA-Z.]+))((?:\[`[^`]*`\]|\[\$[^$]*\$\])*)(?:\[(-?\d+)\])?(\/|$)/y;
  const holds = (p, n) => p.split(' AND ').every(t => { const m = /^(class|text) == '(.*)'$/.exec(t); if (!m) throw new Error(`the model does not read ${p}`); return (m[1] === 'class' ? n.cls : n.text) === m[2]; });
  let cur = [root];
  for (let at = 0; at < chain.length;) {
    STEP.lastIndex = at;
    const m = STEP.exec(chain);
    if (!m) throw new Error(`the model does not read ${chain.slice(at)}`);
    at = STEP.lastIndex;
    const [, deep, type, preds, pos] = m, axis = type === '..' ? '..' : /^[\^><~]/.test(type) ? type[0] : '';
    const cls = axis === '..' ? '*' : type.slice(axis.length);
    const ok = n => n !== root && (cls === '*' || n.cls === cls) && [...preds.matchAll(/\[`([^`]*)`\]/g)].every(p => holds(p[1], n)) && [...preds.matchAll(/\[\$([^$]*)\$\]/g)].every(p => desc(n).some(d => holds(p[1], d)));
    const move = { '..': AXES.parent, '^': anc, '>': AXES['following-sibling'], '<': AXES['preceding-sibling'], '': deep ? desc : AXES.child }[axis];
    const nth = l => (pos ? [l.at(pos > 0 ? pos - 1 : +pos)].filter(Boolean) : l);
    cur = [...new Set(axis ? cur.flatMap(n => nth(move(n).filter(ok))) : nth([...new Set(cur.flatMap(move))].filter(ok)))];
  }
  return cur.map(n => n.o);
}

// What is wrong with a conversion on one tree, or null
function judge(r, want, got) {
  if (r.status === 'exact') return want.join() === got.join() ? null : 'exact, but the lists differ';
  if (r.findElement && want[0] !== got[0]) return 'the first element differs';
  if (got.some(o => !want.includes(o))) return 'finds an element the XPath does not';
  if (want.length !== got.length && !r.warnings.some(w => /returns one element/.test(w))) return 'loses an element without a warning';
  return want.length && !got.length ? 'finds nothing' : null;
}

function fuzz(seed, count, rootClass = false, trees = 100) {
  const rnd = rng(seed), pick = a => a[Math.floor(rnd() * a.length)];
  const classes = ['a.A', 'a.B', rootClass ? ROOT : 'a.C'];
  const T = () => (rnd() < 0.12 ? '*' : pick(classes));
  const tests = () => (rnd() < 0.2 ? pick(['[@text="x"]', `[${T()}]`, `[.//${T()}]`, `[.//${pick(classes)}[@text="y"]]`, `[${T()}/${T()}]`]) : '') + (rnd() < 0.22 ? pick(['[1]', '[2]', '[2]', '[3]', '[last()]']) : '');
  const generate = () => {
    let s = pick(['//', '//', '//', '//', '/hierarchy/', '/hierarchy//']) + T() + tests();
    for (let i = Math.floor(rnd() * 5); i > 0; i--) {
      const r = rnd();
      s += r < 0.42 ? `/${T()}${tests()}` : r < 0.62 ? `//${T()}${tests()}` : r < 0.74 ? '/..' : r < 0.8 ? `/parent::${T()}` : `/${r < 0.88 ? 'following-sibling' : r < 0.94 ? 'preceding-sibling' : 'ancestor'}::${T()}${tests()}`;
      if (rnd() < 0.07) s = `(${s})[${pick(['1', '1', '2', 'last()', 'last()-1'])}]`;
    }
    return s;
  };
  const screens = Array.from({ length: trees }, () => tree(rnd, classes));
  const seen = new Set(), outcomes = { exact: 0, close: 0, unsupported: 0 }, bad = [];
  for (let i = 0; i < count; i++) {
    const x = generate();
    if (seen.has(x)) continue;
    seen.add(x);
    const r = convert(x);
    outcomes[r.status]++;
    if (r.status === 'unsupported') continue;
    const ast = parseXPath(x);
    for (const root of screens) {
      const want = xpath(ast, root), got = classChain(r.locator, root), why = judge(r, want, got);
      if (why) { bad.push({ xpath: x, locator: r.locator, why, want, got }); break; }
    }
  }
  return { distinct: seen.size, outcomes, bad };
}

module.exports = { fuzz, judge };
if (require.main === module) {
  const n = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number);
  const { distinct, outcomes, bad } = fuzz(n[0] ?? 1, n[1] ?? 10000, process.argv.includes('--root'));
  console.log(`${distinct} distinct XPaths`, outcomes, `${bad.length} wrong`);
  for (const b of bad.sort((a, c) => a.xpath.length - c.xpath.length).slice(0, 20)) console.log(`${b.xpath}\n  ${b.locator}\n  ${b.why}: ${b.want} | ${b.got}`);
  process.exitCode = bad.length ? 1 : 0;
}
