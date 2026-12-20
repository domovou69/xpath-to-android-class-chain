// The mutants of the S cases: the generator, and the verdict with a device that answers from a table.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { parseChain, writeChain, mutate, planMutants, nameOf, judgeMutant, verdictOf } = require('../audit/device/mutants');
const { REASONS, GROUPS } = require('../audit/device/survivors');
const { SCREENS, K_SCREENS } = require('../audit/device/screens');
const { mutantsOfCase, summarizeMutants } = require('../audit/device/run');
const { CASES, K_CASES } = require('../audit/spec/cases');

const converted = [...CASES, ...K_CASES].filter(c => c.chain);
const of = (chain, kind) => mutate(chain).filter(m => !kind || m.kind === kind).map(m => m.chain);

test('every converted S case reads back as written and has mutants, none twice, none equal to the case', () => {
  for (const c of converted) {
    assert.strictEqual(writeChain(parseChain(c.chain)), c.chain);
    const all = of(c.chain);
    assert.ok(all.length >= 3, c.id);
    assert.strictEqual(new Set([c.chain, ...all]).size, all.length + 1, c.id);
    for (const m of all) assert.strictEqual(writeChain(parseChain(m)), m);
  }
});

test('no mutant has a form the server always refuses', () => {
  for (const c of converted) for (const m of of(c.chain)) {
    for (const s of parseChain(m)) {
      assert.ok(s.pos !== 0 && !(s.axis === '..' && s.pos !== null) && !(s.deep && s.axis), m);
      for (const p of s.preds) assert.ok(p.text.trim() && !/\{\s*\}|(?:CONTAINS|==\[c\]) (?:nil|true|false|-?\d)/.test(p.text), m);
    }
  }
});

test('each kind of mistake', () => {
  assert.deepStrictEqual(of('**/A.B[2]', 'position'), ['**/A.B[3]', '**/A.B[1]', '**/A.B']);
  assert.deepStrictEqual(of('**/A.B[-1]', 'position'), ['**/A.B[-2]', '**/A.B[1]', '**/A.B']);
  assert.deepStrictEqual(of('**/A.B', 'position'), ['**/A.B[1]']);
  assert.deepStrictEqual(of('**/A.B/C.D', 'descendant'), ['A.B/C.D', '**/A.B/**/C.D']);
  assert.deepStrictEqual(of('**/A.B/<C.D[1]', 'axis'), ['**/A.B/>C.D[1]']);
  assert.deepStrictEqual(of('**/A.B/^C.D[1]', 'axis'), ["**/A.B/..[`class == 'C.D'`]"]);
  assert.deepStrictEqual(of('**/A.B/..', 'axis'), ['**/A.B/^*', '**/A.B/../..']);
  assert.deepStrictEqual(of('**/android.widget.Button', 'class'), ['**/*', '**/android.widget.ImageButton']);
  assert.deepStrictEqual(of("**/*[`NOT text CONTAINS 'a'`]", 'operator'), ["**/*[`NOT text BEGINSWITH 'a'`]", "**/*[`NOT text ENDSWITH 'a'`]", "**/*[`NOT text CONTAINS[c] 'a'`]", "**/*[`text CONTAINS 'a'`]"]);
  assert.deepStrictEqual(of("**/*[`text IN {'a', 'b', 'c'}`]", 'value'), ["**/*[`text IN {'b', 'c'}`]", "**/*[`text IN {'a', 'c'}`]", "**/*[`text IN {'a', 'b'}`]"]);
  assert.deepStrictEqual(of('**/*[`checked == true`]', 'value'), ['**/*[`checked == false`]']);
  assert.deepStrictEqual(of("**/*[`text == 'a' OR index == 1`]", 'predicate'), ['**/*', '**/*[`index == 1`]', "**/*[`text == 'a'`]"]);
  assert.deepStrictEqual(of("**/*[$text == '$$5'$]", 'predicate'), ['**/*', "**/*[`text == '$5'`]"]);
  assert.deepStrictEqual(of("**/*[`text == 'C:\\\\'`]", 'value'), ["**/*[`text == 'C:'`]"]); // an escape goes as a whole
});

const exact = { id: 'T1', expect: 'exact', xpath: '//x', chain: '**/*' };
const order = { id: 'T2', expect: 'close', first: true, warning: 'findElements may return the elements in another order when …', xpath: '//x', chain: '**/*' };
const one = { ...order, id: 'T3', warning: 'findElements returns one element; the XPath returns the first one of every parent' };
const anyFirst = { ...order, id: 'T4', first: false };
const killed = (c, want, got) => !!judgeMutant(c, want, got).killed;

test('verdict on one screen: an exact case takes the same list only, a close one what its warning covers', () => {
  assert.strictEqual(killed(exact, ['a', 'b'], ['a', 'b']), false);
  assert.strictEqual(killed(exact, ['a', 'b'], ['b', 'a']), true);
  assert.strictEqual(killed(exact, ['a', 'b'], ['a', 'c']), true);
  assert.strictEqual(killed(exact, [], []), false);
  assert.strictEqual(killed(exact, [], { length: 1 }), true);
  assert.strictEqual(killed(order, ['a', 'b', 'c'], ['a', 'c', 'b']), false);
  assert.strictEqual(killed(order, ['a', 'b', 'c'], ['b', 'a', 'c']), true);
  assert.strictEqual(killed(order, ['a', 'b', 'c'], { length: 2 }), true);
  assert.strictEqual(killed(anyFirst, ['a', 'b'], ['b', 'a']), false);
  assert.strictEqual(killed(anyFirst, ['a', 'b'], ['a', 'c']), true);
  assert.strictEqual(killed(one, ['a', 'b'], ['a']), false);
  assert.strictEqual(killed(one, ['a', 'b'], ['b']), true);
  assert.strictEqual(killed(one, ['a', 'b'], []), true);
});

test('verdict on one screen: a refused locator is killed, a lost session is not', () => {
  assert.strictEqual(killed(exact, ['a'], { error: 'invalid selector: Cannot parse class chain query' }), true);
  for (const error of ['invalid session id: A session is either terminated or not started', 'fetch failed', 'unknown error: socket hang up', 'timeout: class chain', 'not read: stale element reference']) {
    assert.strictEqual(judgeMutant(exact, ['a'], { error }), null, error);
  }
  assert.strictEqual(judgeMutant(exact, { error: 'invalid selector: xpath' }, ['a']), null);
});

test('verdict over the screens: one kill is enough, to survive it runs everywhere, an outdated run does not count', () => {
  const m = { screens: { s1: 'h1', s2: 'h2' } };
  const run = (ran, why = null) => ({ killed: why, n: '1/1', ran });
  assert.strictEqual(verdictOf(m, { s1: run('h1', 'differs') }).verdict, 'killed');
  assert.strictEqual(verdictOf(m, { s1: run('h1'), s2: run('h2') }).verdict, 'survived');
  assert.deepStrictEqual(verdictOf(m, { s1: run('h1') }), { verdict: 'not run', missing: ['s2'] });
  assert.strictEqual(verdictOf(m, { s1: run('old', 'differs'), s2: run('h2') }).verdict, 'not run');
  assert.strictEqual(verdictOf(m).verdict, 'not run');
});

test('plan: a case or screen that changes gets another hash', () => {
  const plan = (c, root) => [...planMutants([{ screen: { name: 's', root }, cases: [c] }]).mutants.values()][0].screens.s;
  assert.strictEqual(plan(exact, 1), plan({ ...exact }, 1));
  assert.notStrictEqual(plan(exact, 1), plan(exact, 2));
  assert.notStrictEqual(plan(exact, 1), plan({ ...exact, xpath: '//y' }, 1));
});

// a device that answers from a table: value → ids or an error
const device = table => ({
  ids: async (_, value) => table[value] ?? { error: `invalid selector: ${value}` },
  list: async ids => ids,
});

test('a case on a screen: kills count only while the right chain still agrees with the XPath', async () => {
  const keys = ['same', 'other', 'bad', 'lost'], table = { '//x': ['a'], '**/*': ['a'], same: ['a'], other: ['b'], lost: { error: 'fetch failed' } };
  const r = await mutantsOfCase(device(table), exact, keys, k => k);
  assert.deepStrictEqual(keys.map(k => r[k] && !!r[k].killed), [false, true, true, null]);
  const log = console.log; console.log = () => {};
  try { assert.deepStrictEqual(await mutantsOfCase(device({ ...table, '**/*': ['z'] }), exact, keys, k => k), {}); } finally { console.log = log; }
  assert.deepStrictEqual(await mutantsOfCase(device({ ...table, '//x': { error: 'fetch failed' } }), exact, keys, k => k), {});
});

test('the stored run is up to date: every mutant is killed or has a reason, and no reason is for a killed one', () => {
  const plan = planMutants([...SCREENS.map(screen => ({ screen, cases: CASES })), ...K_SCREENS.map(screen => ({ screen, cases: K_CASES }))]);
  const names = [...plan.mutants.values()].map(nameOf);
  assert.strictEqual(new Set(names).size, names.length, 'two mutants with one name');
  assert.strictEqual(REASONS.size, Object.values(GROUPS).join('\n').split('\n').filter(Boolean).length, 'a survivor is listed twice');
  assert.deepStrictEqual([...REASONS.keys()].filter(n => !names.includes(n)), [], 'a reason for a mutant that does not exist');
  const { runs } = require('../audit/device/results/mutants.json');
  assert.deepStrictEqual(summarizeMutants({ runs }, plan), []);
});

test('a survivor without a reason and a reason for a killed mutant are reported', () => {
  const m = (id, step, as) => ({ id, step, as, kind: 'class', key: `${id} ⇒ ${as}`, screens: { s: 'h' } });
  const a = m('A13', 1, '**/android.widget.Button'), b = m('T1', 1, '**/*'), plan = { mutants: new Map([a, b].map(x => [x.key, x])) };
  const run = killed => ({ s: { killed, n: '1/1', ran: 'h' } });
  const doc = { runs: { [a.key]: run(null), [b.key]: run(null) } };
  assert.deepStrictEqual(summarizeMutants(doc, plan), ['survived: T1 1 **/*']);
  assert.deepStrictEqual(doc.totals, { explained: 1, survived: 1 });
  assert.deepStrictEqual(summarizeMutants({ runs: { [a.key]: run('another number of elements'), [b.key]: run('x') } }, plan), ['has a reason in survivors.js but s kills it: A13 1 **/Button']);
  assert.deepStrictEqual(summarizeMutants({ runs: {} }, plan), ['not run: A13 1 **/Button', 'not run: T1 1 **/*']);
});
