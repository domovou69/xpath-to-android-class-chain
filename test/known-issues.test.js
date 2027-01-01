'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

test('known-issues.md: every priority row stands in the table', () => {
    const lines = fs.readFileSync(path.join(__dirname, '..', 'docs', 'known-issues.md'), 'utf8').split('\n');
    const first = lines.findIndex(l => /^\|\s*Priority\s*\|/.test(l)) + 2;
    const table = lines.slice(first, lines.findIndex((l, i) => i >= first && !l.startsWith('|')));
    const rows = lines.filter(l => /^\s*\|?\s*P[123]\s*\|/.test(l));
    assert.ok(first > 1 && rows.length > 0);
    assert.deepStrictEqual(rows.filter(l => !table.includes(l)), []);
    for (const l of table) assert.strictEqual(l.split(/(?<!\\)\|/).length, 7, l);
});
