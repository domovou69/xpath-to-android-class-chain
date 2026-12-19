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
