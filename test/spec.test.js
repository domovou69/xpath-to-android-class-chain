// The S cases cite every reference row, the stored device run covers every case, and the R list is the frozen one.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { check } = require('../audit/spec/check');
const { CASES, K_CASES, REJECTED, FACTS } = require('../audit/spec/cases');
const { build, OUT } = require('../audit/spec/r-list');

test('spec:check: cases are well formed and every reference row has a case', () => {
  assert.deepStrictEqual(check().errors, []);
});

test('every S case is confirmed on the device, with the XPath and the class chain it has now', () => {
  const run = JSON.parse(readFileSync(require.resolve('../audit/device/results/s.json'), 'utf8'));
  const ran = new Map(Object.entries(run.runs).map(([k, r]) => [k.split('|')[0], r.ran]));
  for (const c of [...CASES, ...K_CASES]) {
    assert.ok(run.verdicts[c.id]?.ok, `${c.id}: ${run.verdicts[c.id]?.why}`);
    assert.strictEqual(ran.get(c.id), [c.xpath, c.chain || c.tried || '', c.from || ''].join(' ⇒ '), `${c.id} changed after its run`);
  }
  for (const c of [...REJECTED, ...FACTS]) assert.ok(run.facts[c.id]?.ok, c.id);
});

test('the R list is frozen: the labels still follow from r-list.js', () => {
  const frozen = JSON.parse(readFileSync(OUT, 'utf8'));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(build())), frozen);
});

test('the score counts a difference that a close warning does not cover as wrong', () => {
  const { isWrong } = require('../audit/score');
  const close = { status: 'close', findElement: false, warnings: ['findElements may return the elements in another order'] };
  assert.strictEqual(isWrong(close, { outcome: 'ORDER', xpath: ['a', 'b'], chain: ['b', 'a'] }), false);
  assert.strictEqual(isWrong(close, { outcome: 'SET', xpath: ['a'], chain: ['a', 'c'] }), true);
  assert.strictEqual(isWrong(close, { outcome: 'SET', xpath: [], chain: ['c'] }), true);
  assert.strictEqual(isWrong(close, { outcome: 'SET', xpath: ['a', 'b'], chain: ['a'] }), true);
});

test('the R score takes wrong from the device; a missing or outdated verdict is not a pass', () => {
  const { onFuzz } = require('../audit/score');
  const exact = { status: 'exact', locator: '**/a.A', findElement: true }, close = { status: 'close', locator: '**/a.A', findElement: true };
  const item = (verdict, x = {}) => ({ outcome: 'exact', locator: '**/a.A', verdict, ...x });
  assert.strictEqual(onFuzz(item('confirmed'), exact), 'exact');
  assert.strictEqual(onFuzz(item('wrong'), exact), 'wrong');
  assert.strictEqual(onFuzz(undefined, { status: 'unsupported' }), 'unsupported');
  for (const [i, r] of [[undefined, exact], [item('confirmed', { locator: '**/a.B' }), exact], [item('confirmed'), close],
    [item('confirmed', { outcome: 'close', findElement: false }), close], [item('not run'), exact], [item('vacuous'), exact]]) assert.ok(onFuzz(i, r).not);
});
