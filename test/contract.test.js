// The contract of the three converters (contract/README.md): the schema accepts the right examples and rejects the wrong
// ones. The converter itself does not follow the contract yet: that is version 2.0.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { checkReport, checkResult } = require('../contract/check');
const { valid, invalid } = require('../contract/examples.json');
const { cases } = require('../contract/cases.json');
const schema = require('../contract/report.schema.json');

const check = e => (e.report ? checkReport(e.report) : checkResult(e.result));

for (const e of valid) test(`accepts: ${e.name}`, () => assert.deepStrictEqual(check(e), []));
for (const e of invalid) test(`rejects: ${e.name}`, () => assert.notDeepStrictEqual(check(e), []));

test('the cases use the codes of the schema', () => {
  const codes = JSON.stringify(schema);
  for (const c of cases) for (const code of [c.status, c.reason, c.blocked]) if (code) assert.ok(codes.includes(`"${code}"`), `${c.name}: ${code}`);
});
