// The converter: the S cases, the forms proven on the device, and what no case covers.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { convert: contract } = require('../lib/converter');
const { checkResult } = require('../contract/check');
const { parseXPath } = require('../lib/xpath');
const { CASES, K_CASES } = require('../audit/spec/cases');
const { FORMS, K_FORMS } = require('../audit/spec/forms');
const { startOf, score } = require('../audit/score');
const { fuzz } = require('../audit/model');

// Each result is also checked against the contract
const convert = (xpath, opts) => {
  assert.deepStrictEqual(checkResult(contract(xpath, opts)), [], xpath);
  return contract(xpath, opts);
};

const forms = [...FORMS, ...K_FORMS];
const form = id => forms.find(f => f.id === id);

test('every S case gives its outcome and a chain proven on the device', () => {
  for (const c of [...CASES, ...K_CASES]) {
    const r = convert(c.xpath, { start: startOf(c) });
    assert.strictEqual(r.status, c.expect, `${c.id}: ${r.reason?.message || r.warnings}`);
    if (r.status === 'unsupported') { assert.ok(r.reason, c.id); continue; }
    assert.strictEqual(r.locator, (form(`W-${c.id}`) || c).chain, c.id);
    if (c.expect === 'exact') continue;
    assert.strictEqual(r.findElement, c.first, c.id);
    assert.deepStrictEqual(r.warnings, [c.warning], c.id);
  }
});

test('every form gives its outcome and chain', () => {
  for (const f of forms) {
    const r = convert(f.xpath);
    assert.strictEqual(r.status, f.expect, `${f.id}: ${r.reason?.message || r.warnings}`);
    assert.strictEqual(r.locator, f.chain, f.id);
    if (f.expect === 'close') assert.strictEqual(r.findElement, f.first, f.id);
  }
});

test('every form is confirmed on the device, with the XPath and the chain it has now', () => {
  const run = JSON.parse(readFileSync(require.resolve('../audit/device/results/forms.json'), 'utf8'));
  for (const f of forms) {
    assert.ok(run.verdicts[f.id]?.ok, `${f.id}: ${run.verdicts[f.id]?.why}`);
    for (const [k, r] of Object.entries(run.runs)) if (k.startsWith(`${f.id}|`)) assert.strictEqual(r.ran, [f.xpath, f.chain || f.tried || '', ''].join(' ⇒ '), `${f.id} changed after its run`);
  }
});

test('S has no wrong, missed or unproven case', () => {
  const { wrongS, missedS, notRunS } = score();
  assert.deepStrictEqual({ wrongS, missedS, notRunS }, { wrongS: [], missedS: [], notRunS: [] });
});

test('every converted locator of R has a current device verdict, none is wrong', () => {
  const { wrongR, notRunR } = score();
  assert.deepStrictEqual({ wrongR, notRunR }, { wrongR: [], notRunR: [] });
});

test('the model of both engines finds no wrong form', () => {
  for (const [seed, root] of [[1, false], [2, true]]) assert.deepStrictEqual(fuzz(seed, 1500, root, 60).bad, []);
});

const outcome = (xpath, opts) => { const r = convert(xpath, opts); return r.locator || r.reason.message; };

test('runtime values', () => {
  const H = '\uF8FF', opts = { placeholders: new Map([[H, '${x}']]) };
  // the quote of the XPath stays: the value can contain the other one
  assert.strictEqual(outcome(`//*[@text="${H}"]`, opts), `**/*[\`text == "${H}"\`]`);
  assert.strictEqual(outcome(`//*[@text='a ${H}']`, opts), `**/*[\`text == 'a ${H}'\`]`);
  assert.strictEqual(outcome(`//*[@index='${H}']`, opts), `**/*[\`index == ${H}\`]`);
  assert.strictEqual(outcome(`//*[not(@checked='${H}')]`, opts), `**/*[\`checked != ${H}\`]`);
  assert.strictEqual(outcome(`(//a.B)[${H}]`, opts), `**/a.B[${H}]`);
  for (const x of [`//a.B[${H}]`, `//${H}`, `//*[@${H}="x"]`, `//*[matches(@text,"${H}")]`, `//*[normalize-space(@text)="${H}"]`]) assert.strictEqual(convert(x, opts).status, 'unsupported', x);
  const lower = convert(`//*[lower-case(@text)="${H}"]`, opts);
  assert.deepStrictEqual([lower.status, lower.findElement], ['close', false]);
  assert.strictEqual(convert(`//*[lower-case(@text)=lower-case("${H}")]`, opts).status, 'exact');
  // without the list the same character is an icon font glyph
  assert.strictEqual(outcome(`//*[@text="${H}"]`), "**/*[`text == '\\uF8FF'`]");
});

test('a search from an element of an unknown class is close, the first element can differ', () => {
  const r = convert('.//a.B', { start: true });
  assert.deepStrictEqual([r.status, r.findElement], ['close', false]);
  assert.strictEqual(convert('.//a.B/..', { start: true }).status, 'unsupported');
});

test('an unsupported result says why', () => {
  for (const [x, why] of [
    ['//a.B[contains(text(),"a") or @text="a"]', /no text nodes/],
    ['/a.B/a.C', /hierarchy/], ['//a.B[0]', /whole number/], ['//a.B[@data-testid="x"]', /never true/], ['foo(', /unexpected end/],
    ['//a.B[1]/a.C', /first child of every parent/], ['//a.B[last()]', /last child of every parent/], ['//a.B/text()', /not an element/],
  ]) { const r = convert(x); assert.strictEqual(r.status, 'unsupported', x); assert.match(r.reason.message, why, x); }
});

test('an attribute of the page source without a proven rule is never dropped', () => {
  for (const x of ['@text="a" or @heading="false"', '@text="a" and not(@showing-hint="true")', '@text="a" or @pane-title', '@text="a" or contains(@error,"b")']) assert.match(convert(`//*[${x}]`).reason.message, /not supported yet/, x);
  assert.match(convert('//a.B[@text="a"] | //a.B[@heading="true"]').reason.message, /not supported yet/);
  // the server has no @label: the test is never true
  assert.strictEqual(convert('//*[@text="a" or @label="a"]').status, 'exact');
  assert.match(convert('//*[contains(@class,"Toast")]').reason.message, /toasts/);
});

test('the parser reads a path after a filter and last()-n', () => {
  const a = parseXPath('(//a.B)[last()-1]/a.C');
  assert.deepStrictEqual(a.from.preds, [{ type: 'last', minus: 1 }]);
  assert.deepStrictEqual(a.steps.map(s => s.sep + s.test.name), ['/a.C']);
  assert.throws(() => parseXPath('//a.B[last()+1]'), { kind: 'unsupported' });
  assert.throws(() => parseXPath('"x"/a.B'), { kind: 'unsupported' });
});

test('a text that is not an Android XPath is ignored, with the code of the contract', () => {
  for (const [code, list] of Object.entries({
    'already-converted': ['**/android.widget.Button', '**/a.B[`text == "a/b"`]', 'a.B[`text == "x"`]', '-android class chain:**/a.B[1]'],
    'not-xpath': ['id=foo', 'com.app:id/foo', 'id=com.app:id/foo', '~login', 'login_button', '.btn', 'new UiSelector().text("a/b")', '', ' ',
      'UiSelector().text("a")', 'UiScrollable(UiSelector()).scrollTextIntoView("a")', '~Home/Settings', 'com.app:id/foo-bar', 'name=foo'],
    'other-platform': ['//XCUIElementTypeButton', '(//XCUIElementTypeCell)[2]/*', '**/XCUIElementTypeButton[`name == "a"`]', '-ios predicate string:name == "a"',
      'type == "XCUIElementTypeButton" AND name == "Login"', 'label == "Login"', 'name CONTAINS "a" AND visible == 1'],
  })) for (const x of list) { const r = convert(x); assert.deepStrictEqual([r.status, r.reason.code], ['ignored', code], x); }
  // an XPath, though one without a class chain or a broken one
  for (const x of ['..', '.', 'a.A/a.B', '//a[', '//a.B[last()][@text="XCUIElementTypeButton"]', '//a.B[last()][@text="`"]', 'id("x")', '//a.B[@text=`x`]', "//a.B[@text='Don't `allow`']",
    '//a.B[@text="XCUIElementTypeButton]', '//*[@text="XCUIElementTypeButton]', '//a.B[last()] | //XCUIElementTypeButton[@name="a"]', 'child::a.B', '@text', '*']) assert.strictEqual(convert(x).status, 'unsupported', x);
  assert.strictEqual(convert('//a.B[@text="XCUIElementTypeButton"]').status, 'exact');
  assert.strictEqual(convert('//a.B | //XCUIElementTypeButton').status, 'exact');
});

test('convert() gives the contract: strategy, status and a reason with a code', () => {
  assert.deepStrictEqual(contract("//a.B[@text='x']"), { status: 'exact', strategy: '-android class chain', locator: "**/a.B[`text == 'x'`]", warnings: [], findElement: true });
  const close = contract('//a.A/a.B');
  assert.deepStrictEqual([close.status, close.findElement, close.warnings.length], ['close', true, 1]);
  assert.deepStrictEqual(Object.keys(contract('//a.B[last()]')), ['status', 'reason']);
  assert.strictEqual(contract('//a.B[last()]').reason.code, 'no-equivalent');
  assert.strictEqual(contract('foo(').reason.code, 'invalid-xpath');
});
