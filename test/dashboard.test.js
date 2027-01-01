'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { backlog, scores, checks, stages, model, render } = require('../audit/dashboard.js');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('dashboard: every priority row of known-issues.md is read', () => {
    const source = read('docs/known-issues.md');
    assert.strictEqual(backlog(source).length, source.split('\n').filter(l => /^\| P[123] \|/.test(l)).length);
    const [row] = backlog('| P3 | T | `a \\| b` | no | Later |');
    assert.deepStrictEqual([row.title, row.item, row.when], ['T', '`a | b`', 'Later']);
});

test('known-issues.md: every priority row stands in the table', () => {
    const lines = read('docs/known-issues.md').split('\n');
    const first = lines.findIndex(l => /^\|\s*Priority\s*\|/.test(l)) + 2;
    const table = lines.slice(first, lines.findIndex((l, i) => i >= first && !l.startsWith('|')));
    const rows = lines.filter(l => /^\s*\|?\s*P[123]\s*\|/.test(l));
    assert.ok(first > 1 && rows.length > 0);
    assert.deepStrictEqual(rows.filter(l => !table.includes(l)), []);
    for (const l of table) assert.strictEqual(l.split(/(?<!\\)\|/).length, 7, l);
});

test('dashboard: the numbers of docs/results.md, and null when they cannot be read', () => {
    const real = scores(read('docs/results.md'));
    assert.ok(Number.isInteger(real.wrong) && Number(real.converted) > 0);
    assert.deepStrictEqual(scores('no table'), { wrong: null, converted: null });
});

test('dashboard: a pull request says merge only when every check passed', () => {
    const ok = { name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' };
    assert.strictEqual(checks([ok]).text, 'merge');
    assert.strictEqual(checks([ok, { name: 'gate', status: 'COMPLETED', conclusion: 'FAILURE' }]).text, 'gate red');
    assert.strictEqual(checks([ok, { name: 'parse', status: 'IN_PROGRESS', conclusion: '' }]).text, 'checks running');
    assert.strictEqual(checks([]).ok, false);
});

test('dashboard: the stages of a task in progress', () => {
    const marks = (task, changed) => stages(task, changed, false).map(s => s.state).join(' ');
    assert.strictEqual(marks({}, ['tasks/a.json']), 'done done now todo todo');
    assert.strictEqual(marks({}, ['tasks/a.json', 'lib/x.js']), 'done done done now todo');
    assert.strictEqual(marks({ verifier: 'none' }, ['tasks/a.json', 'lib/x.js']), 'done done done done now');
});

test('dashboard: open pull requests and branch tasks', () => {
    const task = { file: 'tasks/a.json', title: '</script><b>', status: 'partial', criteria: [] };
    const pull = { number: 2, title: 'P', state: 'OPEN', url: 'u', headRefName: 'fix/a' };
    const data = model({
        repo: { url: 'r', nameWithOwner: 'o/r' }, pulls: [pull], tasks: [], backlog: '', results: '',
        open: [{ number: 2, statusCheckRollup: [{ name: 'test', conclusion: 'SUCCESS' }] }],
        branches: [
            { branch: 'fix/a', pr: pull, changed: [], task },
            { branch: 'fix/b', changed: ['tasks/b.json'], task: { ...task, status: 'in progress' } },
        ],
    }, new Date(0));
    assert.deepStrictEqual(data.needs.map(n => [n.action, n.state]), [['partial, merge', 'bad']]);
    assert.strictEqual(data.inProgress.length, 1);
    assert.ok(!render(data).includes('</script><b>'));
});
