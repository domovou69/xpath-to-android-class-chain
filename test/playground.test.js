// The playground page gives what the library gives on every S case (the check itself is site/check.js).
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { check } = require('../site/check');
const { MODULES } = require('../site/build');
const { convertLines } = require('../site/playground');
const { convert } = require('../lib/converter');

test('playground: the bundle and the page match the library on every S case', () => {
  assert.ok(check() > 0);
});

test('playground: the bundle holds every module that lib/converter.js requires', () => {
  const src = require('node:fs').readFileSync(require.resolve('../lib/converter'), 'utf8');
  for (const [, m] of src.matchAll(/require\('\.\/(\w+)'\)/g)) assert.ok(MODULES.includes(m), `${m} is missing from site/build.js MODULES`);
});

test('playground: a text that is not an Android XPath is shown as ignored, with the reason', () => {
  assert.deepStrictEqual(convertLines('id=foo', convert), [{ input: 'id=foo', kind: 'ignored', output: null, findElement: null, warnings: [], reason: 'not an XPath' }]);
});
