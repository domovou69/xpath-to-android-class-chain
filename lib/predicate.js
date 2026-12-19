// Tests on one element: an XPath predicate → a class chain predicate.
//
// A test becomes a small boolean tree first, so that tests that are always or never true disappear and equalities on
// one attribute join into IN:
//   TRUE | FALSE
//   { t: 'eq', a, vals: [text], nil }   a is one of vals; `nil`: or missing
//   { t: 'raw', s }                     any other single comparison
//   { t: 'and' | 'or', items }  { t: 'not', x }
// Ids in comments are rows of reference/.
'use strict';

const BOOLS = new Set(['checkable', 'checked', 'clickable', 'enabled', 'focusable', 'focused', 'long-clickable', 'password', 'scrollable', 'selected', 'displayed']);
// text is never missing (AT-04), the others may be (AT-06, AT-07)
const STRINGS = new Set(['text', 'content-desc', 'resource-id', 'class', 'package', 'hint']);
// in the page source too, but with no rule proven on the device yet (AT-17)
const UNPROVEN = new Set(['selection-start', 'selection-end', 'a11y-important', 'screen-reader-focusable', 'input-type', 'drawing-order', 'showing-hint', 'text-entry-key',
  'multiline', 'dismissable', 'a11y-focused', 'heading', 'live-region', 'context-clickable', 'max-text-length', 'content-invalid', 'error', 'pane-title', 'tooltip-text',
  'text-has-clickable-span', 'window-id', 'is-collection', 'is-collection-item']);
const known = a => BOOLS.has(a) || STRINGS.has(a) || a === 'index' || a === 'bounds';
const VIEW = 'android.view.View';
const TOAST = 'android.widget.Toast';

// `never`: the XPath is valid and matches nothing, so a union can drop the branch
class Skip extends Error { constructor(reason, never = false) { super(reason); this.never = never; } }
const skip = reason => { throw new Skip(reason); };
const never = reason => { throw new Skip(reason, true); };

// --- the boolean tree ---
const TRUE = { t: 'true' }, FALSE = { t: 'false' };
const eq = (a, vals, nil = false) => ({ t: 'eq', a, vals, nil });
const raw = s => ({ t: 'raw', s });
const not = x => (x === TRUE ? FALSE : x === FALSE ? TRUE : x.t === 'not' ? x.x
  : x.t === 'eq' && BOOLS.has(x.a) && !x.hole ? eq(x.a, [x.vals[0] === 'true' ? 'false' : 'true']) : { t: 'not', x });
const flat = (t, items) => items.flatMap(i => (i.t === t ? i.items : [i]));

function and(items) {
  const out = flat('and', items).filter(i => i !== TRUE);
  if (out.includes(FALSE)) return FALSE;
  const eqs = out.filter(i => i.t === 'eq');
  for (const x of eqs) for (const y of eqs) if (x.a === y.a && !(x.nil && y.nil) && !x.vals.some(v => y.vals.includes(v)) && !runtime(x, y)) return FALSE;
  return out.length > 1 ? { t: 'and', items: out } : out[0] || TRUE;
}
// two values written differently can still be equal when one is known only at run time
const runtime = (...xs) => xs.some(x => x.hole);

function or(items) {
  const out = [];
  for (const i of flat('or', items)) {
    if (i === TRUE) return TRUE;
    if (i === FALSE) continue;
    const at = i.t === 'eq' ? out.findIndex(o => o.t === 'eq' && o.a === i.a) : -1;
    if (at < 0) { out.push(i); continue; }
    const o = out[at];
    if (BOOLS.has(i.a) && !o.hole && !i.hole && o.vals[0] !== i.vals[0]) return TRUE; // true or false
    out[at] = { ...eq(o.a, [...new Set([...o.vals, ...i.vals])], o.nil || i.nil), hole: o.hole || i.hole };
  }
  return out.length > 1 ? { t: 'or', items: out } : out[0] || FALSE;
}

// level: 0 inside OR, 1 inside AND, 2 after NOT (PR-01)
function render(x, level = 0) {
  const wrap = (s, own) => (own < level ? `(${s})` : s);
  switch (x.t) {
    case 'raw': return x.s;
    case 'eq': {
      const parts = [...(x.vals.length > 1 ? [`${x.a} IN {${x.vals.join(', ')}}`] : x.vals.map(v => `${x.a} == ${v}`)), ...(x.nil ? [`${x.a} == nil`] : [])];
      return wrap(parts.join(' OR '), parts.length > 1 ? 0 : 2);
    }
    case 'not':
      if (x.x.t === 'eq' && x.x.vals.length + x.x.nil === 1) return `${x.x.a} != ${x.x.nil ? 'nil' : x.x.vals[0]}`;
      return `NOT ${render(x.x, 2)}`;
    case 'and': return wrap(x.items.map(i => render(i, 1)).join(' AND '), 1);
    case 'or': return wrap(x.items.map(i => render(i, 1)).join(' OR '), 0);
    default: return never('the test is never true');
  }
}

// --- literals ---
const hex = ch => `\\u${ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const hasHole = (s, ctx) => [...s].some(ch => ctx.holes.has(ch));
const INVISIBLE = /[\uE000-\uF8FF\u200B-\u200F\u2028-\u202E\u2060-\u2064\uFEFF]/;

// A value as a class chain string (PR-03). With a runtime value inside, the quote of the XPath stays: that is the one
// the value is known not to contain.
function text(s, ctx, quote = "'") {
  const q = hasHole(s, ctx) ? quote : s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = '';
  for (const ch of s) {
    if (ctx.holes.has(ch)) out += ch;
    else if (ch === '\\' || ch === q) out += `\\${ch}`;
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else out += INVISIBLE.test(ch) ? hex(ch) : ch;
  }
  return q + out + q;
}

const lower = s => s.toLowerCase(), upper = s => s.toUpperCase();
const normalize = s => s.replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');

// A constant string expression → { s, quote, lowered }, or null
function constant(e, ctx) {
  if (e.type === 'str') return { s: e.value, quote: e.quote };
  if (e.type !== 'call') return null;
  if (e.name === 'concat') {
    const parts = e.args.map(a => constant(a, ctx));
    return parts.length > 1 && parts.every(Boolean) ? { s: parts.map(p => p.s).join(''), quote: parts[0].quote } : null;
  }
  const v = e.args.length === 1 && ['lower-case', 'upper-case', 'normalize-space'].includes(e.name) ? constant(e.args[0], ctx) : null;
  if (!v) return null;
  if (e.name === 'lower-case') return { ...v, s: lower(v.s), lowered: true };
  if (hasHole(v.s, ctx)) return skip(`a runtime value inside ${e.name}()`);
  return { ...v, s: e.name === 'upper-case' ? upper(v.s) : normalize(v.s) };
}

// --- operands ---
function attribute(e) {
  if (e.type !== 'path' || e.root || e.from || e.steps.length !== 1) return null;
  const [s] = e.steps;
  if (s.axis !== 'attribute' || s.preds.length) return null;
  if (s.spelled) skip('the server writes only attributes spelled @name in the XPath'); // AT-16
  if (UNPROVEN.has(s.test.name)) skip(`@${s.test.name} is not supported yet`);
  return s.test.kind === 'name' ? s.test.name : '*';
}
const isTextNode = e => e.type === 'path' && e.steps.at(-1)?.test.kind === 'text';

// An attribute, maybe inside one string function → { a, fn, from, to }; a is null when the page source never has it
function operand(e, ctx) {
  const a = attribute(e);
  if (a === '*') skip('a comparison with any attribute');
  if (a && ctx.holes.has(a)) skip('the attribute name is known only at run time');
  if (a) return { a: known(a) ? a : null };
  if (e.type !== 'call' || !['lower-case', 'upper-case', 'normalize-space', 'translate'].includes(e.name) || !e.args.length) return null;
  const o = operand(e.args[0], ctx);
  if (!o) return null;
  if (o.fn) skip('two string functions on one attribute');
  if (o.a && !STRINGS.has(o.a)) skip(`${e.name}() on @${o.a}`);
  if (e.name !== 'translate') return { ...o, fn: e.name };
  const [from, to] = e.args.slice(1).map(x => constant(x, ctx)?.s);
  if (from === undefined || to === undefined || hasHole(from + to, ctx)) skip('translate() with a value known only at run time');
  return { ...o, fn: e.name, from: [...from], to: [...to] };
}

const orMissing = (a, x) => (a === 'text' ? x : or([x, eq(a, [], true)]));
const matches = (a, re, ctx) => raw(`${a} MATCHES ${text(re, ctx)}`);
const WS = '[ \t\r\n]';
const esc = ch => (/[\\^$.|?*+()[\]{}]/.test(ch) ? `\\${ch}` : ch);
const oneOf = chars => (chars.length === 1 ? esc(chars[0]) : `[${chars.map(c => (/[\\\][^&-]/.test(c) ? `\\${c}` : c)).join('')}]`);

// op: '==' | 'CONTAINS' | 'BEGINSWITH' | 'ENDSWITH', v a constant
function compare(op, o, v, ctx) {
  const { a, fn } = o, { s } = v, whole = op === '==';
  if (!a) return s === '' && (fn || !whole) ? TRUE : FALSE; // a missing attribute is "" in a function (XP-05)
  if (!whole && s === '') return TRUE; // XP-05
  if (a === 'class' && /toast/i.test(s) && lower(TOAST).includes(lower(s))) skip('a class chain does not search toasts'); // CC-21
  const regex = body => matches(a, whole ? body : (op === 'BEGINSWITH' ? '' : '(?s:.*)') + body + (op === 'ENDSWITH' ? '' : '(?s:.*)'), ctx);
  if (fn && fn !== 'lower-case' && hasHole(s, ctx)) skip(`a runtime value compared with ${fn}()`);
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(s)) return FALSE; // AT-15
  switch (fn) {
    case undefined: return whole ? equals(a, v, ctx) : STRINGS.has(a) ? raw(`${a} ${op} ${text(s, ctx, v.quote)}`) : skip(`a part of @${a} cannot be tested`);
    case 'lower-case': // PR-09
      if (s !== lower(s)) return FALSE;
      if (hasHole(s, ctx) && !v.lowered) ctx.warn('the runtime value must be in lower case: otherwise the XPath matches nothing and the class chain may match', false);
      return s === '' ? orMissing(a, eq(a, ["''"])) : raw(`${a} ${op}[c] ${text(s, ctx, v.quote)}`);
    case 'upper-case':
      if (s !== upper(s)) return FALSE;
      if (s === '') return orMissing(a, eq(a, ["''"]));
      if (/[SI]/.test(s) || [...s].some(c => c > '\x7F' && lower(c) !== c)) skip('several characters have the same upper case as a letter of the value');
      return regex([...s].map(c => oneOf([...new Set([lower(c), c])])).join(''));
    case 'normalize-space': { // XP-10
      if (s === '') return orMissing(a, matches(a, `${WS}*`, ctx));
      if (s !== normalize(s)) return whole ? FALSE : skip('a value with spaces that normalize-space() removes');
      const body = s.split(' ').map(w => [...w].map(esc).join('')).join(`${WS}+`);
      return regex((op === '==' || op === 'BEGINSWITH' ? `${WS}*` : '') + body + (op === '==' || op === 'ENDSWITH' ? `${WS}*` : ''));
    }
    default: { // translate, XP-08
      const { from, to } = o;
      const gone = [...new Set(from.filter((c, i) => i >= to.length && from.indexOf(c) === i))];
      const drop = gone.length ? `${oneOf(gone)}*` : '';
      const sets = [...s].map(c => [...new Set([...(from.includes(c) && to[from.indexOf(c)] !== c ? [] : [c]), ...from.filter((f, i) => to[i] === c && from.indexOf(f) === i)])]);
      if (sets.some(x => !x.length)) return FALSE;
      const out = regex(drop + sets.map(x => oneOf(x) + drop).join(''));
      return s === '' ? orMissing(a, out) : out;
    }
  }
}

function equals(a, v, ctx) {
  const { s } = v, hole = hasHole(s, ctx);
  if (BOOLS.has(a)) {
    if (a === 'displayed' && s === 'false') return FALSE; // AT-12
    return ['true', 'false'].includes(s) || (hole && s.length === 1) ? { ...eq(a, [s]), hole } : hole ? skip(`a runtime value as a part of @${a}`) : FALSE;
  }
  if (a === 'index') return /^(0|[1-9]\d*)$/.test(s) || (hole && [...s].every(c => /\d/.test(c) || ctx.holes.has(c))) ? { ...eq(a, [s]), hole } : hole ? skip('a runtime value as a part of @index') : FALSE;
  if (a === 'bounds') { // AT-11
    if (hole) skip('a runtime value in @bounds');
    const m = /^\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]$/.exec(s);
    return m ? { t: 'and', items: ['left', 'top', 'right', 'bottom'].map((side, i) => raw(`bounds.${side} == ${m[i + 1]}`)) } : FALSE;
  }
  if (a === 'resource-id' && s === '') return FALSE; // AT-06
  if (a === 'class' && s === TOAST) skip('a class chain does not search toasts');
  return { ...eq(a, [text(s, ctx, v.quote)]), hole };
}

// string-length(@a) op n (XP-10): [\s\S] is one code point
function length(o, op, n, ctx) {
  if (!Number.isInteger(n) || n < 0) skip('string-length() compared with something else than a whole number');
  if (o.fn) skip('string-length() of a string function');
  const empty = !o.a ? TRUE : STRINGS.has(o.a) ? orMissing(o.a, eq(o.a, ["''"])) : skip(`string-length() of @${o.a}`);
  const atLeast = k => (k === 0 ? TRUE : k === 1 || !o.a ? not(empty) : matches(o.a, `[\\s\\S]{${k},}`, ctx));
  const is = () => (n === 0 ? empty : !o.a ? FALSE : matches(o.a, `[\\s\\S]{${n}}`, ctx));
  return { '=': is, '!=': () => not(is()), '>': () => atLeast(n + 1), '>=': () => atLeast(n), '<': () => not(atLeast(n)), '<=': () => not(atLeast(n + 1)) }[op]();
}

const WORDS = { eq: '=', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=' };
const MIRROR = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' };

function comparison(e, ctx) {
  let { left, right } = e, op = WORDS[e.op] || e.op;
  const reads = x => operand(x, ctx) || isTextNode(x) || (x.type === 'call' && ['string-length', 'substring', 'count', 'position', 'last'].includes(x.name));
  if (!reads(left)) { if (!reads(right)) skip('a comparison without an attribute'); [left, right] = [right, left]; op = MIRROR[op] || op; } else if (reads(right)) skip('a class chain cannot compare two attributes'); // PR-02
  if (isTextNode(left)) return FALSE; // XP-13
  if (left.type === 'call' && left.name === 'string-length') {
    const o = left.args.length === 1 && operand(left.args[0], ctx);
    return o && right.type === 'num' ? length(o, op, right.value, ctx) : skip('string-length() of something else than an attribute');
  }
  if (left.type === 'call' && left.name === 'substring') return substring(left, op, right, ctx);
  const o = operand(left, ctx);
  if (!o) skip(`${left.name}() in a test: a class chain cannot count elements`);
  if (right.type === 'num') {
    if (!o.a) return FALSE;
    if (o.a !== 'index' || o.fn) skip('the server fails when the attribute is not a number'); // XP-09
    if (WORDS[e.op]) skip('a value comparison of @index with a number');
    if (!Number.isInteger(right.value)) return skip('@index is compared with a fraction');
    const is = eq('index', [String(right.value)]);
    return op === '=' ? is : op === '!=' ? not(is) : raw(`index ${op} ${right.value}`);
  }
  if (right.type === 'seq' && op === '=') return or(right.items.map(i => comparison({ op: '=', left, right: i }, ctx)));
  if (!['=', '!='].includes(op)) skip('an ordering of strings');
  const flag = right.type === 'call' && !right.args.length && ['true', 'false'].includes(right.name);
  if (flag && !BOOLS.has(o.a)) skip('an attribute compared with true() or false()');
  const v = flag ? { s: right.name } : constant(right, ctx);
  if (!v) skip('the value is not a literal');
  const is = compare('==', o, v, ctx);
  if (op === '=') return is;
  if (o.fn) return not(is);
  return !o.a ? FALSE : o.a === 'text' || !STRINGS.has(o.a) ? not(is) : and([not(is), not(eq(o.a, [], true))]); // PR-05
}

// substring(@a, 1, n) = "…": a prefix test when the literal fills it (case C16)
function substring(e, op, right, ctx) {
  const o = operand(e.args[0], ctx), v = constant(right, ctx), n = e.args[2]?.value;
  if (!o || o.fn || !STRINGS.has(o.a) || op !== '=' || !v || !v.s || hasHole(v.s, ctx) || e.args[1]?.value !== 1 || !Number.isInteger(n)) skip('substring() other than the start of an attribute');
  const size = [...v.s].length;
  return size > n ? FALSE : compare(size === n ? 'BEGINSWITH' : '==', o, v, ctx);
}

const STRING_TESTS = { contains: 'CONTAINS', 'starts-with': 'BEGINSWITH', 'ends-with': 'ENDSWITH' };

function call(e, ctx) {
  const { name, args } = e;
  if (name === 'true' && !args.length) return TRUE;
  if (name === 'false' && !args.length) return FALSE;
  if (name === 'not' && args.length === 1) return not(test(args[0], ctx));
  if (!STRING_TESTS[name] && name !== 'matches') skip(`${name}() in a test`);
  if (args.length < 2) skip(`${name}() needs two arguments`);
  if (isTextNode(args[0])) skip(`the page source has no text nodes and ${name}() fails on nothing: use @text`); // XP-13
  const o = operand(args[0], ctx);
  if (!o) skip(`${name}() on something else than an attribute`);
  const v = constant(args[1], ctx);
  if (!v) skip('the value is not a literal');
  if (name !== 'matches') return args.length === 2 ? compare(STRING_TESTS[name], o, v, ctx) : skip(`${name}() with a collation`);
  return regexTest(o, v.s, args[2] ? constant(args[2], ctx)?.s : '', ctx);
}

// matches(@a, p, flags): XP-06, PR-10, PR-11
function regexTest(o, p, flags, ctx) {
  if (o.fn) skip('matches() on a string function');
  if (hasHole(p, ctx)) skip('a runtime value inside a regular expression');
  if (flags === undefined || !'smix'.includes(flags)) skip(`the server rejects the flags of matches()`);
  if (flags.includes('x') && p.includes('#')) skip('a comment inside a regular expression');
  let empty = null;
  try { empty = new RegExp(p, 'i').test(''); } catch { /* Java syntax */ }
  if (o.a !== 'text' && empty === null) skip('a regular expression this tool cannot read, on an attribute that may be missing');
  if (!o.a) return empty ? TRUE : FALSE;
  if (!STRINGS.has(o.a)) skip(`a part of @${o.a} cannot be tested`);
  const f = /\\[pP]\{/.test(p) ? flags.replace('i', '') : flags;
  const x = matches(o.a, `(?d)(?s:.*)(?${f}:${p.replaceAll('-[', '&&[^')})(?s:.*)`, ctx);
  return empty ? orMissing(o.a, x) : x;
}

// A class name as the page source writes it (AT-03). null: any element
function classTest(t, ctx) {
  if (t.kind !== 'name') return t.kind === 'text' ? never('the page source has no text nodes: use @text') : null;
  if (ctx.holes.has(t.name)) skip('the class is known only at run time');
  if (!t.name.includes('.') || t.name.includes(':')) never('the name is not an Android class, so the XPath matches nothing');
  if (t.name === TOAST) skip('a class chain does not search toasts'); // CC-21
  // the tag has a dot where the class has $: every dot after a capitalized part can be one
  let names = [''];
  t.name.split('.').forEach((part, i, all) => {
    const seps = !i ? [''] : /^[A-Z]/.test(all[i - 1]) ? ['.', '$'] : ['.'];
    names = names.flatMap(n => seps.map(s => n + s + part));
  });
  return eq('class', names.map(n => text(n, ctx)), t.name === VIEW);
}

// A test that reads the element itself only
function test(e, ctx) {
  switch (e.type) {
    case 'and': return and(e.items.map(i => test(i, ctx)));
    case 'or': return or(e.items.map(i => test(i, ctx)));
    case 'cmp': return comparison(e, ctx);
    case 'call': return call(e, ctx);
    case 'path': {
      const a = attribute(e);
      if (a === '*') return TRUE;
      if (a) return !known(a) ? (ctx.holes.has(a) ? skip('the attribute name is known only at run time') : FALSE) : a === 'text' || !STRINGS.has(a) ? TRUE : not(eq(a, [], true));
      if (isTextNode(e)) return FALSE;
      const [s] = e.steps;
      if (!e.root && !e.from && e.steps.length === 1 && s.axis === 'self') return and([classTest(s.test, ctx) || TRUE, ...s.preds.map(p => test(p, ctx))]);
      return skip('a test on another element inside not() or `or`'); // CC-07
    }
    default: return skip({ if: 'an if expression', quant: 'some / every' }[e.type] || 'a test that is not a condition');
  }
}

module.exports = { Skip, skip, never, TRUE, FALSE, and, or, render, test, classTest };
