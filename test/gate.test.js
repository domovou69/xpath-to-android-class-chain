// The rules of audit/gate.js that need no repository.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { checkTask, scores, tests, SWITCH } = require('../audit/gate');

const C = id => ({ id, text: 'holds', command: 'npm test' });
const pass = { result: 'pass', output: '107 pass' };
const task = more => ({ problem: 'p', outOfScope: [], criteria: [C('1'), C('2')], evidence: { 1: pass, 2: pass }, status: 'done', ...more });
const open = { 1: pass, 2: { result: 'not checked', output: 'needs the emulator' } };

test('task: each status holds only with the criteria it stands for', () => {
  assert.deepStrictEqual(checkTask(task(), task()), []);
  assert.deepStrictEqual(checkTask(task({ status: 'partial', evidence: open })), []);
  assert.deepStrictEqual(checkTask(task({ status: 'blocked', criteria: [], evidence: {}, tried: 'the input', missing: 'a case' })), []);
  for (const t of [task({ evidence: open }), task({ status: 'partial' }), task({ status: 'blocked', evidence: open }), task({ status: 'in progress' }),
    task({ evidence: { 1: pass } }), task({ evidence: { 1: pass, 2: { result: 'pass', output: ' ' } } }), task({ criteria: [], evidence: {} })]) assert.notDeepStrictEqual(checkTask(t), []);
});

test('task: the promise does not change after its first commit', () => {
  assert.match(checkTask(task({ criteria: [C('1')], evidence: { 1: pass } }), task())[0], /differ from the first commit/);
  assert.match(checkTask(task({ outOfScope: ['the hard part'] }), task())[0], /differ from the first commit/);
});

test('score: another wrong locator is red also when the number stays', () => {
  const s = { S: 90, R: 90, C: 80, wrongS: ['A'], missedS: [], notRunS: [], wrongR: [], missedR: [], notRunR: [] };
  assert.deepStrictEqual(scores(s, s).red, []);
  assert.match(scores(s, { ...s, wrongS: ['B'] }).red[0], /wrongS: 1 new \(B\)/);
  assert.match(scores(s, { ...s, R: null }, () => ({ ...s, R: null })).red[0], /no score/);
  assert.deepStrictEqual(scores(s, { ...s, S: 89 }, () => s).red, []); // only a new case lowered it
});

test('tests: fewer, skipped or uncounted is red', () => {
  const t = { tests: 3, skipped: 0, todo: 0, fail: 0, names: ['a'] };
  assert.deepStrictEqual(tests(t, t).red, []);
  for (const [k, n] of [['tests', 2], ['skipped', 1], ['todo', 1], ['fail', 1], ['tests', NaN]]) assert.notDeepStrictEqual(tests(t, { ...t, [k]: n }).red, []);
  // put together here, so that the gate does not find them in this file
  for (const w of ['skip', 'only', 'todo']) for (const s of [`test.${w}(`, `t.${w}()`, `{ ${w}: true }`, `{ timeout: 1, ${w} }`]) assert.match(s, SWITCH);
  for (const s of ["assert.ok(only)", "{ status: 'skip' }", 'skipped: 1', 'a, todo: 0 }']) assert.doesNotMatch(s, SWITCH);
});
