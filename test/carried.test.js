// The parts copied from xpath-to-uiselector work in this repository on their own (no device, no converter).
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const corpus = require('../audit/corpus/android-locators.json');
const { decodeEntry } = require('../audit/corpus/decode');
const { currentItems, generate, stats } = require('../audit/device/fuzz-screens');
const { SCREENS } = require('../audit/device/screens');
const { parseXPath, XPathError } = require('../lib/xpath');

const ROOT = path.join(__dirname, '..');

test('every Android literal of the corpus decodes and parses, or is rejected with a reason', () => {
  let parsed = 0, rejected = 0;
  for (const e of corpus.filter(x => x.kind === 'xpath' || x.kind === 'xpath-dynamic')) {
    const d = decodeEntry(e);
    if (!d) { rejected++; continue; }
    try { parseXPath(d.value); parsed++; } catch (err) { if (!(err instanceof XPathError)) throw err; rejected++; }
  }
  assert.strictEqual(parsed + rejected, 1645);
  assert.ok(parsed > 1500, `only ${parsed} parsed`);
});

test('the screen generator runs with any converter', () => {
  // a stand-in converter: single-step text tests only
  const convert = e => {
    const d = decodeEntry(e);
    if (!d || !/^\/\/[\w.]+\[@text="[^"]*"\]$/.test(d.value)) return { status: 'unsupported' };
    return { status: 'exact', xpath: d.value, locator: `L ${d.value}`, warnings: [], placeholders: d.placeholders };
  };
  const items = currentItems(convert);
  assert.ok(items.length > 50);
  for (const it of items) assert.strictEqual(it.locator, `L ${it.xpath}`);
  const a = generate(items), b = generate(currentItems(convert));
  assert.deepStrictEqual(a, b);
  assert.deepStrictEqual(a.nogen, []);
  for (const batch of a.batches) for (const sc of batch.screens) assert.ok(stats(sc).b64kb <= 100);
});

test('a long path from the window root is left out, it does not stop the screen generator', () => {
  const step = c => `/android.widget.${c}Layout`;
  const items = [`/hierarchy${[...'FLFLFLFLFL'].map(c => step(c === 'F' ? 'Frame' : 'Linear')).join('')}`, '//android.widget.TextView[@text="a"]']
    .map((xpath, i) => ({ key: `k${i}`, xpath }));
  const g = generate(items);
  assert.deepStrictEqual(g.nogen, [{ key: 'k0', reason: 'from the window root' }]);
  assert.deepStrictEqual(g.batches.flatMap(b => b.items), ['k1']);
});

test('edge-case screens have distinct names', () => {
  const names = SCREENS.map(s => s.name);
  assert.deepStrictEqual(names, ['attrs', 'tree', 'deep', 'windows', 'nest', 'traps', 'forms', 'nested', 'tree14', 'tree133', 'twins', 'kin', 'cover', 'order', 'bare']);
});

test('no script reads a neighbouring checkout or a home folder path', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.js'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n');
  for (const f of files.filter(x => !x.startsWith('test/'))) {
    assert.doesNotMatch(readFileSync(path.join(ROOT, f), 'utf8'), /projects\/xpath-to|\.\.\/xpath-to|UISEL\b|\/Users\//, f);
  }
});
