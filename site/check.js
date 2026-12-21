// The playground must give what the library gives: build the bundle, run it and playground.js in a vm, and compare
// with the library on every S case. Run by `npm test` (test/playground.test.js) and before each deploy.
'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { build, GLOBAL } = require('./build');
const lib = require('..');
const { CASES, K_CASES } = require('../audit/spec/cases');
const { startOf } = require('../audit/score');

function check() {
  const out = build(fs.mkdtempSync(path.join(os.tmpdir(), 'playground-')));
  try {
    const ctx = vm.createContext({});
    for (const f of ['bundle.js', 'playground.js']) vm.runInContext(fs.readFileSync(path.join(out, f), 'utf8'), ctx, { filename: f });
    const browser = ctx[GLOBAL], page = ctx.Playground;
    const plain = (v) => JSON.parse(JSON.stringify(v));
    const cases = [...CASES, ...K_CASES];
    assert.deepStrictEqual(cases.filter((c) => /\n/.test(c.xpath)).map((c) => c.id), ['G08'], 'a new multi-line case: the page model skips it');
    for (const c of cases) {
      // the page passes { start: true } or nothing; the S cases pass the class name too, which the bundle must handle alike
      for (const opts of [undefined, { start: startOf(c) }, { start: true }]) {
        const want = plain(lib.convert(c.xpath, opts));
        assert.deepStrictEqual(plain(browser.convert(c.xpath, opts)), want, `${c.id}: bundle differs`);
        if (/\n/.test(c.xpath)) continue; // the page reads one XPath per line (docs/known-issues.md)
        const [row] = page.convertLines(c.xpath, browser.convert, opts);
        assert.strictEqual(row.kind, want.status, `${c.id}: page kind`);
        assert.strictEqual(row.output, want.locator || null, `${c.id}: page chain`);
        assert.deepStrictEqual(plain(row.warnings), want.warnings || [], `${c.id}: page warnings`);
        assert.strictEqual(row.reason, want.reason?.message ?? null, `${c.id}: page reason`);
      }
    }
    for (const e of page.EXAMPLES) {
      for (const r of page.convertLines(e.text, browser.convert)) assert.strictEqual(r.kind, e.label, `example ${e.label}: ${r.input}`);
    }
    assert.strictEqual(page.convertLines('', browser.convert).length, 0);
    const src = fs.readFileSync(path.join(out, 'bundle.js'), 'utf8');
    assert(!/require\(['"](node:)?(fs|path|os|child_process)['"]\)/.test(src), 'the bundle carries Node-only code');
    return cases.length;
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}

if (require.main === module) console.log(`playground: ${check()} S cases match the library`);
module.exports = { check };
