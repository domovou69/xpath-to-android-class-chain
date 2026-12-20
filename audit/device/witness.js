// Screens for the converted XPaths that fuzz-screens.js leaves out: positions inside a path, parent / sibling / ancestor
// axes, child tests, paths from the window root, paths too long for a cell.
//
// A witness is a small subtree built step by step from the AST, so that the XPath finds something in it: a step with
// [n] gets n-1 earlier siblings that pass the same tests, a parent step reuses or creates the parent, and so on. Each
// XPath gets plain witnesses, one nested in another, and copies with one random change (class, value, a node removed,
// doubled, moved or with no size). Not every witness works (a `not()` is ignored); the runner reports an XPath that
// finds nothing on every screen. Nothing here reads lib/converter.js.
//
//   rebase(xpath)             a path from the window root, its first layouts replaced by those of LocatorLab
//   witnessScreens(items)  →  [{ screen, items: [key] }], and `home`: the screens that hold the item's own witnesses
'use strict';

const { parseXPath } = require('../../lib/xpath');
const { rng, finalize, fitsScreen } = require('./fuzz-screens');

const LAYOUT = /^\/hierarchy((?:\/android\.widget\.(?:Frame|Linear)Layout(?![\w[])){1,3})(?=\/[^/])/;
// decor, LinearLayout, content, LabActivity's own FrameLayout; the screen's root node comes next
const WINDOW = '/hierarchy/android.widget.FrameLayout/android.widget.LinearLayout/android.widget.FrameLayout/android.widget.FrameLayout';
const rebase = x => x.replace(LAYOUT, WINDOW);

const CLASSES = ['android.widget.TextView', 'android.widget.ImageView', 'android.view.ViewGroup', 'android.widget.Button', 'android.view.View'];
const BOOLS = ['checkable', 'checked', 'clickable', 'enabled', 'focusable', 'focused', 'long-clickable', 'scrollable', 'selected', 'password'];
const KEY = { text: 't', 'content-desc': 'd', 'resource-id': 'id', hint: 'hint' };

class Cannot extends Error {}
const cannot = m => { throw new Cannot(m); };

class Builder {
  constructor(rnd) { this.rnd = rnd; }
  node(k = []) { const n = { c: undefined, b: {}, s: {}, k: [], p: null }; for (const c of k) this.put(n, c); return n; }
  put(p, c, at = p.k.length) { p.k.splice(at, 0, c); c.p = p; return c; }
  parent(n) {
    if (n.p) return n.p;
    const p = this.node([n]);
    if (this.rnd.chance(0.5)) this.put(p, this.node(), this.rnd.int(2));
    return p;
  }

  // one value the expression stands for
  value(e) {
    if (e.type === 'str' || e.type === 'num') return String(e.value);
    if (e.type === 'seq') return this.value(this.rnd.pick(e.items));
    if (e.type === 'call' && e.name === 'concat') return e.args.map(a => this.value(a)).join('');
    if (e.type === 'call' && ['true', 'false'].includes(e.name)) return e.name;
    if (e.type === 'call' && e.args.length === 1) return this.value(e.args[0]);
    return cannot(`value ${e.type}`);
  }
  attr(e) {
    if (e.type === 'path' && !e.root && e.steps.length === 1 && e.steps[0].axis === 'attribute') return e.steps[0].test.name;
    if (e.type === 'call' && e.args.length) return this.attr(e.args[0]);
    return null;
  }
  set(n, attr, op, v) {
    if (BOOLS.includes(attr)) n.b[attr] = v === 'true';
    else if (attr === 'index') n.index = Number(v);
    else if (attr === 'class') this.cls(n, v);
    else if (KEY[attr]) (n.s[KEY[attr]] ||= []).push([op, v]);
    else if (attr !== 'package') cannot(`attribute ${attr}`);
  }
  cls(n, name) { if (n.c !== undefined && n.c !== name) cannot('two classes'); n.c = name; }

  holds(n, e) {
    if (e.type === 'and') return e.items.forEach(i => this.holds(n, i));
    if (e.type === 'or') return this.holds(n, this.rnd.pick(e.items));
    if (e.type === 'cmp') {
      const left = this.attr(e.left), attr = left || this.attr(e.right);
      if (!attr) return cannot('comparison');
      const v = this.value(left ? e.right : e.left);
      return this.set(n, attr, '=', ['!=', 'ne'].includes(e.op) ? `${v}x` : v);
    }
    if (e.type === 'call') {
      if (e.name === 'not') return undefined;
      const op = { contains: 'contains', 'starts-with': 'starts', 'ends-with': 'ends', matches: 'matches' }[e.name], attr = op && this.attr(e.args[0]);
      if (!attr) return cannot(`call ${e.name}`);
      const v = this.value(e.args[1]);
      // the patterns of the corpus are plain text with \n, \d and anchors
      return op === 'matches' ? this.set(n, attr, 'contains', v.replace(/\\n/g, '\n').replace(/\\d[+*]?/g, '5').replace(/[\^$]/g, '')) : this.set(n, attr, op, v);
    }
    if (e.type === 'path') {
      const attr = this.attr(e);
      if (attr) return BOOLS.includes(attr) || attr === 'index' ? undefined : this.set(n, attr, 'contains', 'v');
      this.path(e, n);
      return undefined;
    }
    return cannot(`predicate ${e.type}`);
  }

  // tests and positions of a step on a new or found node; `sibling()` makes one more node for a position
  step(n, s, before, after) {
    const test = m => { if (s.test.kind === 'name') this.cls(m, s.test.name); };
    test(n);
    const done = [];
    for (const p of s.preds) {
      const at = p.type === 'num' ? p.value - 1 : p.type === 'last' ? 1 : p.type === 'call' && p.name === 'last' ? 1 : null;
      if (at === null) { this.holds(n, p); done.push(p); continue; }
      for (let i = 0; i < at; i++) { const m = before(); if (m) { test(m); done.forEach(d => this.holds(m, d)); } }
      if (p.type === 'last') for (let i = 0; i < p.minus; i++) { const m = after(); if (m) { test(m); done.forEach(d => this.holds(m, d)); } }
      if (p.type === 'num' && this.rnd.chance(0.5)) { const m = after(); if (m) { test(m); done.forEach(d => this.holds(m, d)); } }
    }
    return n;
  }

  // the node the path ends at, starting at `from` (null: anywhere)
  path(e, from) {
    let cur = e.from ? this.any(e.from) : from;
    e.steps.forEach((s, i) => {
      if (!cur) { // the first step of a path from the document
        if (s.axis === 'child' && s.test.name === 'hierarchy') { cur = this.node(); cur.hierarchy = true; return; }
        cur = this.node();
      }
      let start = cur;
      if (s.sep === '//' && s.axis !== 'descendant' && this.rnd.chance(0.5)) start = this.put(cur, this.node());
      const beside = (n, d) => () => { const p = this.parent(n); return this.put(p, this.node(), p.k.indexOf(n) + d); };
      if (s.axis === 'self' || s.axis === 'descendant-or-self') cur = this.step(cur, s, () => null, () => null);
      else if (s.axis === 'child' || s.axis === 'descendant') {
        if (s.axis === 'descendant' && this.rnd.chance(0.4)) start = this.put(start, this.node());
        const n = this.put(start, this.node());
        cur = this.step(n, s, beside(n, 0), beside(n, 1));
      } else if (s.axis === 'parent') cur = this.step(this.parent(cur), s, () => null, () => null);
      else if (s.axis === 'ancestor') {
        let a = this.parent(cur);
        while (a.p && (this.rnd.chance(0.3) || (a.c && s.test.kind === 'name' && a.c !== s.test.name))) a = a.p;
        cur = this.step(a, s, () => null, () => null);
      } else if (s.axis === 'following-sibling' || s.axis === 'preceding-sibling') {
        const fwd = s.axis === 'following-sibling', me = cur, n = beside(me, fwd ? 1 : 0)();
        // [n] counts away from the start element
        cur = this.step(n, s, beside(me, fwd ? 1 : 0), () => { const p = n.p; return this.put(p, this.node(), fwd ? p.k.length : 0); });
      } else cannot(`axis ${s.axis}`);
      if (i === 0 && cur.hierarchy) cannot('hierarchy');
    });
    return cur;
  }

  any(e) {
    if (e.type === 'filter') return this.any(e.expr);
    if (e.type === 'union') return this.any(this.rnd.pick(e.items));
    return e.type === 'path' ? this.path(e, null) : cannot(e.type);
  }
}

// how many matches the positions over a whole result need
const wanted = e => (e.type === 'filter' ? Math.max(wanted(e.expr), ...e.preds.map(p => (p.type === 'num' ? p.value : 2))) : e.type === 'path' && e.from ? wanted(e.from) : 1);

// the built tree as LocatorLab JSON; values the XPath does not test are random
function plain(n, rnd) {
  const out = { c: n.c ?? (rnd.chance(0.5) ? 'io.github.locatorlab.Box' : rnd.pick(CLASSES)) };
  for (const [key, parts] of Object.entries(n.s)) {
    const of = op => parts.filter(p => p[0] === op).map(p => p[1]), pad = () => rnd.pick(['', ' ', 'x']);
    out[key] = of('=')[0] ?? of('starts').join('') + [...of('contains')].join(pad()) + of('ends').join('');
  }
  if (!('t' in out) && rnd.chance(0.4)) out.t = `m${rnd.int(1000)}`;
  if (Object.keys(n.b).length) out.b = { ...n.b };
  let k = n.k;
  if (k.some(c => c.index !== undefined)) { // fillers put a node at its @index
    k = k.filter(c => c.index === undefined);
    for (const c of n.k.filter(x => x.index !== undefined).sort((a, b) => a.index - b.index)) {
      while (k.length < c.index) k.push({ b: {}, s: {}, k: [], c: 'io.github.locatorlab.Space' });
      k.splice(c.index, 0, c);
    }
  }
  if (k.length) out.k = k.map(c => plain(c, rnd));
  return out;
}

const all = n => [n, ...(n.k || []).flatMap(all)];

// one random change somewhere below the root
function change(root, rnd) {
  const parents = all(root).filter(n => n.k), p = rnd.pick(parents.length ? parents : [root]);
  if (!p.k) { p.c = rnd.pick(CLASSES); return root; }
  const at = rnd.int(p.k.length), n = p.k[at];
  const kind = rnd.int(7), key = rnd.pick(['t', 'd', 'id', 'hint'].filter(k => k in n).concat('c'));
  if (kind === 0) n.c = rnd.pick(CLASSES);
  else if (kind === 1 && key !== 'c') n[key] = rnd.pick([`${n[key]}x`, n[key].slice(1), n[key].toUpperCase(), '']);
  else if (kind === 1 || kind === 2) p.k.splice(at, 0, { c: rnd.pick([n.c, ...CLASSES]), t: 'extra' });
  else if (kind === 3 && p.k.length > 1) p.k.splice(at, 1);
  else if (kind === 4) p.k.push(structuredClone(n));
  else if (kind === 5) p.k[at] = { c: rnd.pick([p.c, 'io.github.locatorlab.Box']), k: [n] };
  else n.w = 0;
  return root;
}

const top = n => { while (n.p && !n.p.hierarchy) n = n.p; return n; };
// the app's own window: the four nodes of the path that stand for it (WINDOW) are not part of the screen
function content(n) { let r = top(n); if (r.p?.hierarchy) for (let i = 0; i < 4; i++) r = r.k[0]; return r; }

function witness(ast, rnd, absolute) {
  for (let i = 0; ; i++) {
    try { const n = new Builder(rnd).any(ast); return plain(absolute ? content(n) : top(n), rnd); } catch (e) { if (!(e instanceof Cannot) || i > 20) throw e; }
  }
}

const box = k => ({ c: 'io.github.locatorlab.Box', k });
const isAbsolute = x => x.startsWith(WINDOW);

function cell(it, rnd) {
  const ast = parseXPath(it.xpath), make = () => witness(ast, rnd, false);
  const kids = Array.from({ length: wanted(ast) + 1 }, make);
  const outer = make(); rnd.pick(all(outer)).k = [make(), make()]; kids.push(outer);
  for (let i = 0; i < 4; i++) kids.push(change(make(), rnd));
  const k = rnd.shuffle(kids), rows = [];
  for (let i = 0; i < k.length; i += 3) rows.push(box(k.slice(i, i + 3)));
  return box(rows);
}

// each item on `rounds` screens with other items, a path from the window root alone on its screens
function witnessScreens(items, { seed = 'witness-1', rounds = 3, per = 6, prefix = 'w' } = {}) {
  const out = [], failed = [], ok = [];
  for (const it of items) {
    try { witness(parseXPath(it.xpath), rng(seed, it.key), false); ok.push(it); } catch (e) { if (!(e instanceof Cannot)) throw e; failed.push({ key: it.key, reason: e.message }); }
  }
  const add = (list, root) => { const sc = { name: `${prefix}${out.length}`, root: finalize(root, true) }; if (!fitsScreen(sc)) return false; out.push({ screen: sc, items: list.map(i => i.key) }); return true; };
  // a screen of one item: other random choices until it fits
  const alone = (it, r, make) => {
    for (let i = 0; i < 60; i++) if (add([it], make(rng(seed, it.key, r, 'alone', i)))) return;
    failed.push({ key: it.key, reason: 'the screen does not fit' });
  };
  for (const it of ok.filter(i => isAbsolute(i.xpath))) {
    const ast = parseXPath(it.xpath);
    for (let r = 0; r < rounds + 1; r++) alone(it, r, rnd => { const w = witness(ast, rnd, true); return r ? change(w, rnd) : w; });
  }
  const cells = ok.filter(i => !isAbsolute(i.xpath));
  const place = (list, r) => {
    const rows = [], made = list.map(it => cell(it, rng(seed, it.key, r)));
    for (let i = 0; i < made.length; i += 2) rows.push(box(made.slice(i, i + 2)));
    if (add(list, rows.length === 1 ? rows[0] : box(rows))) return;
    if (list.length === 1) { // fewer copies
      const ast = parseXPath(list[0].xpath);
      alone(list[0], r, rnd => box([...Array.from({ length: wanted(ast) }, () => witness(ast, rnd, false)), change(witness(ast, rnd, false), rnd)]));
      return;
    }
    const half = list.length >> 1;
    place(list.slice(0, half), r); place(list.slice(half), r);
  };
  for (let r = 0; r < rounds; r++) {
    const order = rng(seed, 'order', r).shuffle(cells);
    for (let i = 0; i < order.length; i += per) place(order.slice(i, i + per), r);
  }
  return { screens: out, failed };
}

module.exports = { rebase, witnessScreens };
