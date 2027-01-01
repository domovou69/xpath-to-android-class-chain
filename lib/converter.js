// XPath → Android class chain (`-android class chain`).
//
//   convert(xpath, opts) →
//     { status: 'exact', strategy, locator, warnings: [], findElement: true }   the same elements in the same order
//     { status: 'close', strategy, locator, warnings, findElement }            `findElement`: the first element is still right
//     { status: 'unsupported', reason: { code, message } }                     no class chain finds the same
// The shape is $defs/convertResult of contract/report.schema.json. `code` is `invalid-xpath` or `no-equivalent`.
//   opts.placeholders  characters in the XPath that stand for runtime values (Set, or the Map of lib/literal.js)
//   opts.start         the search starts from an element: its class name, or true when it is not known
//
// The whitelist of forms is audit/spec/cases.js and audit/spec/forms.js; ids like CC-11 are rows of reference/.
//
// Why the chains go up before they go down: a class chain does not sort its results (CC-16), so a step after nested
// elements can start with the wrong one. A run of steps is therefore listed from its LAST element, which `**/` gives in
// document order, up to the start of the run, and from there down again as the XPath says:
//   //A/B → **/B/..[A]/B          //A/B//C → **/C/^B/..[A]/B/**/C
// The first element found this way is the first of the XPath. It is the whole list in order when every step of the run
// leads to one element at most.
'use strict';

const { parseXPath, XPathError } = require('./xpath');
const { STRATEGY } = require('./strategy');
const { Skip, skip, never, TRUE, FALSE, and, or, render, test, classTest } = require('./predicate');

const ORDER = 'findElements may return the elements in another order when the parents are nested in each other';
const ONE = 'findElements returns one element; the XPath returns the first one of every parent';
const START = 'when several elements match the step before the axis, the order can differ, the first element too';
const UNSORTED = 'the elements can come in another order when containers are nested in each other, the first element too';
const FROM = 'the search starts from an element: the XPath can return that element too, the class chain never does';

const FIRST_OF_EVERY = 'the first child of every parent has no class chain when a step follows it';
const LAST_OF_EVERY = 'the last child of every parent has no class chain';

// --- steps ---
// step: { cls, tests, has, inner, pos, above }
//   cls    class test or null; tests  predicates on the element; has  [$…$] tests on a descendant
//   inner  chain texts that go to a child and come back: `/B/..`; above  an ancestor it must have
//   pos    null | n ≥ 1 | -1 = last() | -n | placeholder character

function position(p, ctx) {
  if (p.type === 'num') return p.value;
  if (p.type === 'last') return Number.isInteger(p.minus) ? -1 - p.minus : 0;
  if (p.type === 'call' && p.name === 'last' && !p.args.length) return -1;
  if (p.type === 'path' && p.steps.length === 1 && ctx.holes.has(p.steps[0].test.name) && p.steps[0].axis === 'child') return p.steps[0].test.name;
  if (p.type === 'cmp' && p.left.type === 'call' && p.left.name === 'position') {
    const n = ['=', 'eq'].includes(p.op) ? position(p.right, ctx) : null;
    return n === null ? skip('a range of positions: a class chain position is one number') : n;
  }
  return null;
}

function step(s, ctx) {
  const out = { cls: classTest(s.test, ctx), tests: [], has: [], inner: [], pos: null, above: null };
  for (const p of s.preds) {
    const n = position(p, ctx);
    if (n !== null) {
      if (out.pos !== null) skip('two positions on one step');
      if (typeof n === 'number' && (!Number.isInteger(n) || n === 0)) never('a position that is not a whole number from 1 matches nothing');
      out.pos = n;
      continue;
    }
    if (out.pos !== null) skip('a class chain tests the element before it counts: a test after a position'); // CC-06
    const plain = [];
    for (const e of p.type === 'and' ? p.items : [p]) if (!elsewhere(e, out, ctx)) plain.push(test(e, ctx));
    const t = and(plain);
    if (t === FALSE) never('the test is never true: the page source has no such attribute or value');
    if (t !== TRUE) out.tests.push(t);
  }
  return out;
}

const isSelf = s => s.axis === 'self' && s.test.kind === 'node' && !s.preds.length;
const plain = s => !s.has.length && !s.inner.length && s.pos === null && !s.above;
const own = s => and([s.cls || TRUE, ...s.tests]);

// A test on a child, a descendant or an ancestor: added to the step, true. Anything else: false.
function elsewhere(e, out, ctx) {
  if (e.type !== 'path' || e.steps.at(-1)?.axis === 'attribute' && e.steps.length === 1) return false;
  if (e.root || e.from) skip('a test that starts from the root');
  const steps = e.steps.filter(s => !isSelf(s));
  if (!steps.length || steps.at(-1).test.kind === 'text' || (steps.length === 1 && steps[0].axis === 'self')) return false;
  const [first, ...rest] = steps;
  const s = step({ ...first }, ctx);
  if (s.pos !== null) skip('a position inside a test');
  if (first.axis === 'ancestor' && first.sep !== '//' && !rest.length && plain(s) && !out.above) { out.above = s; return true; }
  if (first.axis === 'descendant' || (first.axis === 'child' && first.sep === '//')) {
    if (rest.length || !plain(s)) skip('a path of several steps inside a test on a descendant: [$…$] reads one element'); // CC-05
    if (own(s) === TRUE) out.inner.push('/*/..'); else out.has.push(own(s));
    return true;
  }
  if (first.axis !== 'child') skip(`a test on the ${first.axis} axis`); // CC-07
  if (rest.length && !elsewhere({ type: 'path', root: null, steps: rest }, s, ctx)) skip('a test on an attribute of another element');
  if (s.above) skip('a test on the ancestor axis inside a test');
  out.inner.push(`/${write(s)}/..`);
  return true;
}

// --- text ---
const CLASS_NAME = /^'([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)'$/; // CC-03

// mark: what stands before the type (`>`, `<`, `^`), or `..`, which takes no type
function write(s, mark = '', pos = null) {
  if (pos !== null && s.inner.length) skip('a position on a step with a test on its child');
  const name = mark !== '..' && s.cls && !s.cls.nil && s.cls.vals.length === 1 ? CLASS_NAME.exec(s.cls.vals[0])?.[1] : null;
  const tests = !s.cls || name ? s.tests : [and([s.cls, ...s.tests.slice(0, 1)]), ...s.tests.slice(1)];
  return mark + (name || (mark === '..' ? '' : '*'))
    + tests.map(t => `[\`${render(t).replaceAll('`', '``')}\`]`).join('')
    + s.has.map(t => `[$${render(t).replaceAll('$', '$$$$')}$]`).join('')
    + s.inner.join('') + (pos === null ? '' : `[${pos}]`);
}

// --- paths ---
// item: { to, step, per }   to: child | deep | parent | ancestor | next | prev
//   per: 'parent' where a position counts among siblings, 'step' on descendant::
const AXIS = { child: 'child', descendant: 'deep', parent: 'parent', ancestor: 'ancestor', 'following-sibling': 'next', 'preceding-sibling': 'prev' };

function items(steps, ctx) {
  const out = [];
  let deep = false;
  for (const s of steps) {
    if (s.sep === '//') deep = true;
    if (isSelf(s)) { if (deep) skip('//. is not converted'); continue; }
    if (s.axis === 'attribute' || s.test.kind === 'text') skip('the result is not an element'); // XP-12
    if (s.axis === 'self' && !deep && out.length) {
      const prev = out.at(-1).step, t = step(s, ctx);
      if (prev.pos !== null || t.pos !== null) skip('a test after a position');
      prev.tests.push(...[t.cls, ...t.tests].filter(Boolean)); prev.has.push(...t.has); prev.inner.push(...t.inner);
      continue;
    }
    const to = AXIS[s.axis];
    if (!to) skip(`the ${s.axis} axis has no class chain`); // CC-13
    if (deep && to !== 'child' && to !== 'deep') skip(`the ${s.axis} axis after //`);
    const item = { to: deep ? 'deep' : to, per: to === 'deep' ? 'step' : 'parent', step: step(s, ctx) };
    if (item.step.above) {
      if (out.length || item.to !== 'deep') skip('a test on the ancestor axis of a later step');
      out.push({ to: 'deep', per: 'parent', step: item.step.above });
      item.step.above = null;
    }
    out.push(item);
    deep = false;
  }
  if (deep) skip('a path that ends with //');
  return out;
}

// `*`, `..` and ancestor::* can be <hierarchy> in an XPath, above the window root: it is never returned (XP-12), but
// steps go on from it and positions count it. A class chain never goes there (CC-14). `lowest` is the smallest depth an
// element of the step can have: 0 = <hierarchy>, 1 = the window root, a FrameLayout. An element with a test on its own
// attributes is taken to be far from the root.
const ROOT = "'android.widget.FrameLayout'";
const FAR = 99;
const ABOVE = 'a step can be <hierarchy>, which a class chain does not reach';
const maybeRoot = s => !s.tests.length && (!s.cls || s.cls.vals.includes(ROOT));

function lowest({ to, step: s }, from) {
  const least = !s.cls ? 0 : maybeRoot(s) ? 1 : 2;
  if (s.tests.length) return FAR;
  if (to === 'ancestor' && (s.pos === null || s.pos < 0)) return least;
  if (from >= FAR) return FAR;
  const depth = { child: from + 1, deep: from + 1, parent: from - 1, ancestor: 0 }[to] ?? 2;
  return Math.max(depth, least, isNth(s.pos) && to !== 'ancestor' ? 2 : 0);
}

// //*/A and //*//A are //A: every element has a parent
const fromTop = list => (list.length > 1 && list[0].to === 'deep' && !list[0].step.cls && !list[0].step.tests.length && plain(list[0].step)
  && ['child', 'deep'].includes(list[1].to) && list[1].per === 'parent' ? [{ ...list[1], to: 'deep' }, ...list.slice(2)] : list);

const join = (a, b) => (a ? `${a}/${b}` : b);
const isNth = p => typeof p === 'number' && p >= 2;

// The n-th B of a parent, from any B of it (CC-11, CC-15). `atLeast`: first only those with n-1 before them
const atLeast = s => (s.pos >= 3 ? `/${write(s, '<', s.pos - 1)}/${write(s, '>', s.pos - 1)}` : '');
const exactly = s => `/${write(s, '<', -1)}/${write(s, '>', s.pos - 1)}`;
const here = s => atLeast(s) + (isNth(s.pos) ? exactly(s) : '');

// Every step after the first leads to one element at most
const single = run => run.slice(1).every(i => i.to === 'parent' || isNth(i.step.pos) || (i.to === 'next' && i.step.pos === 1));

// A run of steps after `prefix` (a chain in document order) → { chain, first }
function climb(prefix, run) {
  const start = run[0].step, last = run.length - 1;
  if (!last) return { chain: join(prefix, `**/${write(start)}${here(start)}`), first: true };

  // level of every step, counted from the first one
  const height = [0];
  run.slice(1).forEach(i => height.push(height.at(-1) + { child: 1, parent: -1, next: 0, prev: 0, deep: 1 }[i.to]));
  let chain = prefix;
  let first = !misled(run);
  if (prefix) {
    // going up must not leave the elements of `prefix`: steps under them one by one, then the last one
    if (run.slice(1).some(i => i.to === 'deep') || Math.min(...height) < -1 || height[last] < 0
      || run.some((i, k) => height[k] < 0 && i.to !== 'parent')) return straight(prefix, run);
    for (let h = 0; h < height[last]; h++) chain = join(chain, `**/${write(run[height.lastIndexOf(h)].step)}`);
  }
  chain = join(chain, `**/${write(run[last].step)}`);

  // up to the start of the run
  for (let i = last; i > 0; i--) {
    const { to, step: s } = run[i], from = run[i - 1].step;
    // one sibling stands for all only when being a sibling is all it needs
    const any = i > 1 && !['child', 'deep'].includes(run[i - 1].to);
    chain += to === 'next' && s.pos === 1 ? '' : atLeast(s);
    if (to === 'child') chain += (isNth(s.pos) ? `/${write(s, '<', -1)}` : '') + `/${write(from, '..')}`;
    else if (to === 'deep') chain += (isNth(s.pos) ? exactly(s) : '') + `/${write(from, '^')}`;
    else if (to === 'parent') chain += `/${write(from)}`;
    else if (to === 'next') chain += `/${write(from, '<', any ? null : s.pos === 1 || from.pos !== null ? 1 : -1)}`;
    else chain += `/${write(from, '>', any ? null : -1)}`;
  }
  chain += here(start);

  // and down again
  for (let i = 1; i <= last; i++) {
    const { to, step: s } = run[i];
    if (to === 'deep') {
      const rest = climb(chain, run.slice(i));
      chain = rest.chain;
      first &&= rest.first;
      break;
    }
    // straight up from the start is the parent already checked; after any other step it can be another one
    const checked = start.pos === null && run.slice(1, i).every(r => r.to === 'parent');
    chain += to === 'parent' && !checked ? `/${write(s, '..')}` : down(to, s);
  }
  return { chain, first };
}

// The way up cannot tell a start whose n-th child leads nowhere; with several elements before that child such a start can
// come too early
const misled = run => run.some((i, k) => k > 0 && k < run.length - 1 && i.step.pos !== null && !single(run.slice(0, k)) && run.slice(k + 1).some(r => r.to !== 'parent'));

const down = (to, s) => (to === 'parent' ? '/..' : to === 'child' ? `/${write(s)}${isNth(s.pos) ? exactly(s) : ''}`
  : to === 'next' ? `/${write(s, '>', s.pos)}` : `/${write(s, '<', -1)}`);

// The steps as they are: the right elements, in any order
function straight(prefix, run) {
  let chain = join(prefix, `**/${write(run[0].step)}${here(run[0].step)}`);
  for (const { to, step: s } of run.slice(1)) chain += to === 'deep' ? `/**/${write(s)}${here(s)}` : to === 'parent' ? `/${write(s, '..')}` : down(to, s);
  return { chain, first: false };
}

// The state after some steps:
//   chain   text so far
//   level   the elements are equally deep, so child steps keep the order; `one`: one element at most (CC-10)
//   low     see `lowest`
//   run     steps not written yet; they start at `chain`
//   first   findElement is right; warnings
//   ended   no step can follow: why
//   tail    the last step, when [n] after it counts over the whole list
class Path {
  constructor(ctx) { Object.assign(this, { ctx, chain: '', level: false, one: false, depth: null, low: -1, run: null, first: true, sorted: true, warnings: new Set(), ended: null, tail: null }); }

  warn(text, first) { this.warnings.add(text); if (!first) this.first = false; }

  // writes the pending run
  flush() {
    const { run } = this;
    if (!run) return;
    this.run = null;
    const last = run.at(-1), one = last.step.pos === 1 && last.to !== 'next';
    if (one) last.step.pos = null;
    const { chain, first } = climb(this.chain, run);
    this.sorted = first && single(run);
    this.chain = chain;
    if (!first) this.warn(UNSORTED, false);
    else if (!this.sorted && !one && last.to !== 'prev') this.warn(ORDER, true);
    if (last.to === 'prev') this.warn(ONE, true);
    if (one) { this.chain = this.global(last.step, 1); this.warn(ONE, true); this.ended = FIRST_OF_EVERY; }
    else if (last.to === 'prev') this.ended = 'a step after all preceding siblings';
    this.tail = ['child', 'deep'].includes(last.to) && last.step.pos === null && !one ? last.step : null;
  }

  // [n] on the last step of the chain
  global(s, n) {
    if (s.inner.length) skip('a position on a step with a test on its child');
    return `${this.chain}[${n}]`;
  }

  add(item) {
    const { to, step: s } = item, { pos } = s;
    if (this.ended) skip(this.ended);
    if (this.run?.at(-1).step.pos === 1 && this.run.at(-1).to !== 'next') skip(FIRST_OF_EVERY);
    if (this.run?.at(-1).to === 'prev') skip('a step after all preceding siblings');
    if (to === 'parent' && pos !== null && pos !== 1 && pos !== -1) never('an element has one parent');
    if (to === 'parent') s.pos = null;
    if (to === 'ancestor' && !s.cls && pos === -1) never('the last ancestor is <hierarchy>, which is never returned');
    if (this.low === 0 && this.chain + (this.run || '') && (to === 'deep' || (to === 'child' && maybeRoot(s)))) skip(ABOVE);
    this.low = lowest(item, this.low);
    if (to === 'deep' && item.per === 'step' && pos !== null && !this.one) skip('a position on descendant:: counts for every element');
    const perParent = to === 'child' || (to === 'deep' && item.per === 'parent');
    if (perParent && pos !== null && !(this.one && to === 'child')) {
      if (typeof pos === 'string') skip('a position per parent known only at run time: 1 and n need different chains');
      if (pos < 0) skip(LAST_OF_EVERY);
    }
    if (this.level) return this.addLevel(item);
    if (to === 'deep') return this.addDeep(item);
    if (!this.run) return this.addLoose(item);
    const [x] = this.run;
    if (to === 'ancestor' && pos === null && this.run.length === 1 && !this.chain && plain(x.step)) { // CC-17
      if (own(x.step) === TRUE) s.inner.push('/*/..'); else s.has.push(own(x.step));
      this.run = [{ to: 'deep', per: 'parent', step: s }];
      return undefined;
    }
    if (to === 'ancestor' || (to === 'next' && pos !== null && pos !== 1) || (to === 'prev' && pos !== null)) { this.flush(); return this.addLoose(item); }
    this.run.push(item);
    return undefined;
  }

  addDeep(item) {
    if (this.run && !this.chain && !single(this.run)) { this.run.push(item); return; }
    this.flush();
    if (this.ended) skip(this.ended);
    if (this.sorted) { this.run = [item]; return; }
    this.addLoose(item);
  }

  // after elements in no known order: the right elements, the order only by chance
  addLoose({ to, step: s }) {
    const { pos } = s;
    this.sorted = false;
    this.one = false;
    this.tail = null;
    if (to === 'deep' || to === 'child') {
      this.chain += `/${to === 'deep' ? '**/' : ''}${write(s)}${pos === 1 ? '' : here(s)}`;
      this.warn(UNSORTED, false);
      if (pos === 1) { this.chain = this.global(s, 1); this.warn(ONE, false); this.ended = FIRST_OF_EVERY; }
      return;
    }
    this.chain += `/${write(s, { parent: '..', next: '>', prev: '<', ancestor: '^' }[to], pos)}`;
    this.warn(START, false);
  }

  addLevel(item) {
    const { to, step: s, per } = item, { pos } = s;
    const top = this.depth === 1;
    if (this.depth !== null) this.depth += { child: 1, parent: -1 }[to] || 0;
    this.tail = null;
    if (to === 'deep') {
      if (pos !== null && per === 'step') { this.chain = join(this.chain, `**/${write(s, '', pos)}`); this.depth = null; return; }
      this.level = this.one = false;
      this.run = [item];
      return;
    }
    if (to === 'child') {
      if (this.one || pos === null) { this.chain = join(this.chain, write(s, '', pos)); this.one &&= pos !== null; if (!this.one) this.tail = s; return; }
      this.chain = join(this.chain, write(s)) + (isNth(pos) ? exactly(s) : '');
      if (pos === 1) { this.chain = this.global(s, 1); this.warn(ONE, true); this.ended = FIRST_OF_EVERY; }
      return;
    }
    if (top) never('nothing stands above or next to the root of the screen'); // CC-14
    if (to === 'parent') { this.chain += `/${write(s, '..')}`; return; }
    if (!this.one) { this.level = false; this.addLoose(item); return; }
    if (pos !== null) { this.chain += `/${write(s, { next: '>', prev: '<', ancestor: '^' }[to], pos)}`; if (to === 'ancestor') this.depth = null; return; }
    this.one = false;
    if (to === 'next') { this.chain += `/${write(s, '>')}`; return; }
    // nearest first on these axes: the first of the XPath is the farthest
    this.chain += `/${write(s, to === 'prev' ? '<' : '^', -1)}`;
    this.warn('findElements returns one element; the XPath returns all of them', true);
    this.ended = `a step after all ${to === 'prev' ? 'preceding siblings' : 'ancestors'}`;
  }

  // (…)[n]: CC-08, CC-09
  nth(n) {
    this.flush();
    if (this.one) { if (n !== 1 && n !== -1) skip('a position after a position'); return; }
    if (this.low === 0 && !(n < 0)) skip(ABOVE);
    if (!this.tail) skip('a position over a list that ends with an axis or a position of every parent');
    if (!(this.sorted || this.level) && !(n === 1 && this.first)) skip('the n-th element of a list that has no document order');
    this.chain = this.global(this.tail, n);
    Object.assign(this, { level: true, one: true, depth: null, sorted: true, first: true, tail: null, warnings: new Set(), ended: null });
  }
}

function walk(ast, ctx) {
  if (ast.type === 'path') {
    const path = ast.from ? walk(ast.from, ctx) : new Path(ctx);
    let { steps } = ast;
    if (!ast.from) {
      if (ast.root === '//') steps = [{ ...steps[0], sep: '//' }, ...steps.slice(1)];
      else if (ast.root === '/' && steps[0]?.axis === 'child') { // CC-02
        const [s] = steps;
        if (s.test.name !== 'hierarchy' && s.test.kind !== 'any') never('the root of the page source is <hierarchy>, so the XPath matches nothing');
        if (s.preds.length) skip('a test on <hierarchy>');
        steps = steps.slice(1);
        Object.assign(path, { level: true, one: true, depth: 0, low: 0 });
        if (!steps.some(t => !isSelf(t))) never('<hierarchy> is never returned'); // XP-12
      }
    }
    const all = items(steps, ctx), list = ast.from || path.level ? all : fromTop(all);
    if (!list.length) skip('not a path to an element');
    if (!ast.from && !path.level && list[0].to !== 'deep') skip('a path that does not start with / or //');
    for (const i of list) path.add(i);
    ctx.deep.push(...(list.every(i => i.to === 'deep' && i.step.pos === null) ? list : [null]));
    return path;
  }
  if (ast.type === 'filter') {
    const at = ast.preds.findIndex(p => position(p, ctx) !== null);
    const tests = at < 0 ? ast.preds : ast.preds.slice(0, at);
    const path = walk(tests.length ? narrow(ast.expr, tests) : ast.expr, ctx);
    if (at < 0) return path;
    if (at < ast.preds.length - 1) skip('a class chain tests the element before it counts: a test after a position');
    const n = position(ast.preds[at], ctx);
    if (typeof n === 'number' && (!Number.isInteger(n) || n === 0)) never('a position that is not a whole number from 1 matches nothing');
    ctx.deep.push(null);
    path.nth(n);
    return path;
  }
  if (ast.type === 'union') return union(ast.items, ctx);
  return skip('not a path to an element');
}

// (path)[test] is path[test]
function narrow(e, tests) {
  if (e.type === 'union') return { ...e, items: e.items.map(i => narrow(i, tests)) };
  if (e.type !== 'path' || !e.steps.length) return skip('a test on a parenthesized expression');
  return { ...e, steps: [...e.steps.slice(0, -1), { ...e.steps.at(-1), preds: [...e.steps.at(-1).preds, ...tests] }] };
}

// Branches of one step each become one predicate (XP-11)
function union(branches, ctx) {
  const live = [];
  let dead = null;
  for (const b of branches) {
    try { walk(b, { ...ctx, deep: [] }).flush(); live.push(b); } catch (e) { if (!e.never) throw e; dead = e; }
  }
  if (!live.length) throw dead;
  if (live.length === 1) return walk(live[0], ctx);
  const steps = live.map(b => {
    const list = b.type === 'path' && b.root === '//' && b.steps.length === 1 ? items([{ ...b.steps[0], sep: '//' }], ctx) : [];
    return list.length === 1 && plain(list[0].step) ? list[0].step : skip('a union whose branches are more than one step with tests on the element');
  });
  const same = steps.every(s => JSON.stringify(s.cls) === JSON.stringify(steps[0].cls));
  const t = or(steps.map(s => (same ? and(s.tests) : own(s))));
  const item = { to: 'deep', per: 'parent', step: { cls: same ? steps[0].cls : null, tests: t === TRUE ? [] : [t], has: [], inner: [], pos: null, above: null } };
  const path = new Path(ctx);
  path.add(item);
  ctx.deep.push(item);
  return path;
}

// CC-22: from an element the XPath can return that element, the class chain cannot
function fromElement(path, start, deep) {
  if (deep.includes(null)) skip('a search from an element with more than descendant steps');
  if (start === true) path.warn(FROM, false);
  else if (deep.some(i => !i.step.cls || i.step.cls.nil || i.step.cls.vals.includes(`'${start}'`))) skip(FROM);
}

// An XPath → exact, close or unsupported. The scanner calls this one: it knows from the code around that the string is a
// locator, and a broken one has to be counted
function convertXPath(xpath, opts = {}) {
  const warnings = new Map();
  const ctx = { holes: new Set(opts.placeholders?.keys?.() || []), deep: [], warn: (text, first) => warnings.set(text, first) };
  try {
    const path = walk(parseXPath(xpath), ctx);
    path.flush();
    for (const [text, first] of warnings) path.warn(text, first);
    if (opts.start) fromElement(path, opts.start, ctx.deep);
    return { status: path.warnings.size ? 'close' : 'exact', strategy: STRATEGY, locator: path.chain, warnings: [...path.warnings], findElement: path.first };
  } catch (e) {
    if (e instanceof Skip || e instanceof XPathError) return { status: 'unsupported', reason: { code: e.kind === 'invalid' ? 'invalid-xpath' : 'no-equivalent', message: e.message } };
    throw e;
  }
}

const IOS = { code: 'other-platform', message: 'an iOS locator' };
const IOS_PREDICATE = /^(?:type|name|label|value|enabled|visible)\s*(?:[=!]=|(?:CONTAINS|BEGINSWITH|ENDSWITH|LIKE|MATCHES)\b)/i;
// Relative XPaths: a path or a test, `.`, `..`, an axis, an attribute, `*`, a function call
const RELATIVE = /[/[]|^(?:\.\.?$|[@*]|[\w-]+::|(?!Ui(?:Selector|Scrollable|Collection)\b)[\w:-]+\()/;

// What a text is when it is not an Android XPath → { code, message } of the contract, or null. The start decides: what
// begins with a slash is an XPath, and an iOS one only when it names no Android class. Values in quotes do not count.
function notAndroidXPath(text) {
  const bare = text.replace(/"[^"]*(?:"|$)|'[^']*(?:'|$)/g, '').trim();
  if (/^[(\s]*\.{0,2}\//.test(bare)) return bare.includes('XCUIElementType') && !/\w\.\w/.test(bare) ? IOS : null;
  if (text.includes('XCUIElementType') || bare.startsWith('-ios ') || IOS_PREDICATE.test(bare)) return IOS;
  if (bare.startsWith(`${STRATEGY}:`) || bare.startsWith('**/') || bare.includes('`')) return { code: 'already-converted', message: 'already a class chain' };
  const other = bare.startsWith('~') || /^(?:id=)?[\w.]+:id\/[\w.-]+$/.test(bare) || !RELATIVE.test(bare);
  return other ? { code: 'not-xpath', message: 'not an XPath' } : null;
}

// Any text. It is classified only when it does not convert, so a conversion never depends on this
function convert(text, opts) {
  const result = convertXPath(text, opts);
  const reason = result.status === 'unsupported' && notAndroidXPath(text);
  return reason ? { status: 'ignored', reason } : result;
}

module.exports = { convert, convertXPath };
