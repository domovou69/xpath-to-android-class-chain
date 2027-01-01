// The scanner: the fixtures in test/scanner and the real files in audit/corpus/contexts are rewritten as expected, and
// still parse. `node test/scanner.test.js --update` writes the expected files; read the diff.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { scanText } = require('../lib/scanner');
const { checkReport } = require('../contract/check');
const { lex } = require('../lib/lexer');

const DIR = path.join(__dirname, 'scanner'), CONTEXTS = path.join(__dirname, '..', 'audit', 'corpus', 'contexts');
const CLI = path.join(__dirname, '..', 'xpath-to-android-class-chain.js');
const FILES = [
  ...['Calls.java', 'Calls.kt', 'calls.py', 'calls.rb', 'calls.tsx'].map(f => path.join(DIR, f)),
  ...['LoginPage.java', 'XPathTest.kt', 'page_screen.py', 'selectors.ts'].map(f => path.join(CONTEXTS, f)),
];
const expectedFile = f => path.join(DIR, 'expected', path.basename(f));
const read = f => fs.readFileSync(f, 'utf8');

// The new text with --loose, then one line per locator, and the lines that are different without --loose
function report(file) {
  const ext = path.extname(file);
  const { records, output } = scanText(read(file), ext, { loose: true });
  const line = r => [r.line, r.status, r.call, r.edit ? 'edit' : r.blocked?.code, r.edit ? null : r.locator, (r.blocked || r.reason)?.message, ...(r.warnings || []), r.hint && 'TOAST'].filter(Boolean).join(' | ');
  const plain = scanText(read(file), ext).records;
  const differ = plain.filter((r, i) => line(r) !== line(records[i])).map(line);
  return { output, text: `${output}\n=== REPORT, --loose ===\n${records.map(line).join('\n')}\n=== REPORT, the lines that differ without --loose ===\n${differ.join('\n')}\n` };
}

if (process.argv.includes('--update')) {
  fs.mkdirSync(path.join(DIR, 'expected'), { recursive: true });
  for (const f of FILES) fs.writeFileSync(`${expectedFile(f)}.txt`, report(f).text);
  process.exit(0);
}

for (const f of FILES) {
  test(`${path.basename(f)} is rewritten as expected`, () => {
    assert.strictEqual(report(f).text, read(`${expectedFile(f)}.txt`));
  });
  test(`${path.basename(f)}: a second run changes nothing`, () => {
    const { output } = report(f);
    assert.strictEqual(scanText(output, path.extname(f), { loose: true }).output, output);
  });
}

let parsers = true;
try { require.resolve('web-tree-sitter'); } catch { parsers = false; }
test('the rewritten files still parse', { skip: !parsers && 'dev dependencies are not installed (the CI job `parse` has them)' }, async () => {
  const { loadParsers, GRAMMAR } = require('../audit/parse');
  const damage = await loadParsers();
  for (const f of FILES.filter(x => GRAMMAR[path.extname(x)])) assert.strictEqual(damage(read(f), report(f).output, path.extname(f)), null, f);
  // the check sees damage
  const java = read(FILES[0]);
  assert.ok(damage(java, java.replace('/a.Row")', '/a.Row"'), '.java'));
  assert.ok(damage(java, java.replace('"//a.Button"', '"//a.Button'), '.java'));
});

const one = (content, ext, opts) => scanText(content, ext, opts).records;

test('C# and data files are reported with the class chain, never changed', () => {
  for (const [ext, content] of [
    ['.cs', 'driver.FindElement(MobileBy.XPath("//a.Row[@text=\'x\']"));'],
    ['.json', '{"row": "//a.Row[@text=\\"x\\"]"}'],
    ['.yaml', 'row: //a.Row[@text="x"]'],
    ['.yml', 'row: "//a.Row[@text=\'x\']"'],
    ['.properties', 'row=//a.Row[@text="x"]'],
  ]) {
    const { records, output } = scanText(content, ext);
    assert.strictEqual(output, content);
    assert.deepStrictEqual(records.map(r => [r.status, r.locator]), [['exact', "**/a.Row[`text == 'x'`]"]], ext);
    assert.ok(records[0].blocked && !records[0].edit);
  }
});

test('URLs, paths and iOS locators are not Android XPaths', () => {
  assert.deepStrictEqual(one('a("//cdn.x.com/lib.js"); b("https://x.com//a[1]"); c("//")', '.js'), []);
  assert.deepStrictEqual(one("x = { ios: '//*[@name=\"x\"]', android: '//a.Row[@text=\"x\"]' }", '.js').map(r => r.reason?.message || r.blocked.code), ['an iOS locator', 'no-call']);
  const ios = one('By.xpath("//XCUIElementTypeButton");', '.java')[0];
  assert.deepStrictEqual([ios.status, ios.reason.code], ['ignored', 'other-platform']);
});

test('a toast hint needs the name and a test on the text', () => {
  const hint = (code, ext = '.java') => !!one(code, ext)[0].hint;
  assert.ok(hint('By TOAST_MESSAGE = By.xpath("//*[@text=\'Saved\']");'));
  assert.ok(hint('page.checkToast(driver, By.xpath("//*[@text=\'Saved\']"));'));
  assert.ok(hint('{"savedToast": "//*[@text=\'Saved\']"}', '.json'));
  assert.ok(!hint('By title = By.xpath("//*[@text=\'Saved\']");'));
  assert.ok(!hint('log("toast"); By title = By.xpath("//*[@text=\'a toast\']"); // toast'));
  assert.ok(!hint('By toast = By.xpath("//*[@resource-id=\'x\']");'));
  assert.ok(!hint('By toast = By.id("x");\nBy title = By.xpath("//*[@text=\'Saved\']");'));
});

test('a search from an element is never exact', () => {
  const X = '".//*[@text=\'Wi-Fi\']/.."';
  for (const [ext, code] of [
    ['.java', `new WebDriverWait(driver, T).until(ExpectedConditions.visibilityOfElementLocated(ROW)).findElement(By.xpath(${X}));`],
    ['.java', `WebElement deviceRow = page.row(); deviceRow.findElement(By.xpath(${X}));`],
    ['.java', `wait.until(ExpectedConditions.presenceOfNestedElementLocatedBy(ROW, By.xpath(${X})));`],
    ['.java', `By TITLE = By.xpath(${X});`],
    ['.py', `WebDriverWait(self.driver, 10).until(EC.presence_of_element_located(ROW)).find_element(AppiumBy.XPATH, ${X})`],
    ['.kt', `driver.findElements(ROWS).last().findElement(By.xpath(${X}))`],
  ]) assert.deepStrictEqual(one(code, ext).map(r => r.status), ['unsupported'], code);
  for (const driver of ['driver', 'getDriver()', 'Driver.get()', 'DriverManager.getInstance().getDriver()', 'this.androidDriver']) {
    assert.strictEqual(one(`${driver}.findElement(By.xpath("//a.Row"));`, '.java')[0].status, 'exact', driver);
  }
  assert.strictEqual(one('driver_card.findElement(By.xpath("//a.Row"));', '.java')[0].status, 'close');
});

test('an XPath call around a text that is not an XPath stays unsupported, so that it is counted', () => {
  for (const x of ['id=foo', 'login', '**/a.B']) assert.strictEqual(one(`By.xpath("${x}");`, '.java')[0].status, 'unsupported', x);
});

test('WebdriverIO: a search from an element is never exact, a search from the driver is', () => {
  const status = (from, x = '//a.Text') => one(`${from}$('${x}');`, '.js')[0].status;
  for (const from of ['', 'browser.', 'driver.', 'this.driver.', 'await ', 'return ', 'foo();\n', 'browser.getInstance("a").']) assert.strictEqual(status(from), 'exact', from);
  for (const from of ['$("~a").', '(await $("~a")).', '$$("~a")[0].', '(await $$("~a"))[0].', 'driver.$("~a").', '$("~a")\n  .', 'row.', 'this.row.', 'this.', 'rowAt(1).',
    '(await rowAt(1)).', 'custom$("a").', 'const el = await $("~a"); el.', 'const driver2 = $("~a"); driver2.', 'row?.']) {
    assert.strictEqual(status(from), 'close', from);
  }
  assert.strictEqual(status('$("~a").', './/a.Text/..'), 'unsupported');
  // names that every object has are not calls of WebdriverIO
  assert.strictEqual(one("constructor('//a.List/a.Row')", '.js')[0].call, undefined);
});

test('WebdriverIO: the prefix is in the string, a line break stays an escape', () => {
  const [r] = one(`$('//a.Row[@text="x"]')`, '.js');
  assert.deepStrictEqual([r.locator, r.edit], ["**/a.Row[`text == 'x'`]", { string: `"-android class chain:**/a.Row[\`text == 'x'\`]"` }]);
  // WebdriverIO reads the selector with (.+); the converter writes a line break of the XPath as an escape of the class chain
  for (const [br, escape] of [['\\n', '\\n'], ['\\r', '\\r'], ['\\u2028', '\\u2028'], ['\\u2029', '\\u2029'], ['\\x0a', '\\n']]) {
    const [b] = one(`$('//a.Row[@text="1${br}2"]')`, '.js');
    assert.strictEqual(b.locator, `**/a.Row[\`text == '1${escape}2'\`]`);
    assert.strictEqual(eval(b.edit.string), `-android class chain:${b.locator}`);
  }
});

test('a Python template that is formatted later keeps its fields', () => {
  const action = x => { const r = one(`ROW = (AppiumBy.XPATH, "${x}")`, '.py', { loose: true })[0]; return r.edit ? 'change' : r.blocked.code; };
  assert.strictEqual(action("//a.List/*[@text='{}']"), 'string-not-writable');
  assert.strictEqual(action("//*[@text='{}' and (@index='1' or @content-desc='a' or @content-desc='b')]"), 'string-not-writable');
  assert.strictEqual(action("//a.Row[@text='{}']"), 'change');
  assert.strictEqual(action("//a.List/*[@text='{name}']"), 'change');
});

test('close locators are changed only with --loose', () => {
  const code = 'driver.findElements(By.xpath("//a.List/a.Row")); driver.findElement(By.xpath("//a.List/a.Row"));';
  const show = opts => scanText(code, '.java', opts).records.map(r => [r.status, r.edit ? 'edit' : r.blocked.code]);
  assert.deepStrictEqual(show(), [['close', 'needs-loose'], ['exact', 'edit']]);
  assert.deepStrictEqual(show({ loose: true }), [['close', 'edit'], ['exact', 'edit']]);
});

test('needs-loose is given only when nothing else blocks the record', () => {
  // close, and a Selenium 3 method that has no class chain form
  const code = 'driver.findElementsByXPath("//a.List/a.Row");';
  for (const loose of [false, true]) {
    const [r] = one(code, '.java', { loose });
    assert.deepStrictEqual([r.status, r.blocked.code], ['close', 'call-not-supported'], `loose ${loose}`);
  }
});

test('the lexer keeps the length and the lines, and sees strings only', () => {
  const cases = [
    ['.js', "const r = /['\"]/; x = `a ${b ? '`' : \"}\"} c`; // 'no'", ['a ${b ? \'`\' : "}"} c']],
    ['java', 'char c = \'"\'; String s = "a\\"b"; /* "no" */', ['"', 'a\\"b']],
    ['kotlin', 'val s = "a ${m["k"]} b"; val r = """x "y" \\"""', ['a ${m["k"]} b', 'x "y" \\']],
    ['python', "# it's\nx = r'a\\'b' + \"\"\"c\n\"d\" \"\"\"", ["a\\'b", 'c\n"d" ']],
    ['ruby', "x = 'a' # it's\ny = \"#{h['k']}\"\nz = /'/", ['a', "#{h['k']}"]],
  ];
  for (const [lang, text, strings] of cases) {
    const r = lex(text, lang.replace('.', ''));
    assert.deepStrictEqual(r.strings.map(s => s.raw), strings, lang);
    assert.strictEqual(r.code.length, text.length);
    assert.strictEqual(r.code.split('\n').length, text.split('\n').length);
  }
});

test('the command line: preview, --write, --json, errors', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'class-chain-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'A.java'), java = 'By a = By.xpath("//a.Row");\r\n';
  fs.writeFileSync(file, java, { mode: 0o640 });
  fs.mkdirSync(path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, 'node_modules', 'B.java'), java);
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

  const preview = run(dir);
  assert.strictEqual(preview.status, 0);
  assert.match(preview.stdout, /would change: 1[^]*Nothing was written/);
  assert.strictEqual(read(file), java);

  const json = JSON.parse(run(dir, '--json', '--write').stdout);
  assert.deepStrictEqual(checkReport(json), []);
  assert.deepStrictEqual([json.format, json.mode, json.options, json.files, json.summary, json.records[0].file],
    [1, 'write', { loose: false }, 1, { exact: 1, close: 0, unsupported: 0, ignored: 0, edits: 1, blocked: 0 }, 'A.java']);
  assert.strictEqual(read(file), 'By a = io.appium.java_client.AppiumBy.androidClassChain("**/a.Row");\r\n');
  assert.strictEqual(fs.statSync(file).mode & 0o777, 0o640);
  assert.deepStrictEqual(fs.readdirSync(dir).sort(), ['A.java', 'node_modules']);

  const link = path.join(dir, 'link.java'), real = path.join(dir, 'node_modules', 'B.java');
  fs.symlinkSync(real, link);
  assert.strictEqual(run(link, '--write').status, 0);
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.match(read(real), /androidClassChain/);

  const wdio = path.join(dir, 'page.ts');
  fs.writeFileSync(wdio, 'const a = $("//a.Row");');
  assert.match(run(wdio).stdout, /version 10\.3\.0/);
  assert.doesNotMatch(run(file).stdout, /WebdriverIO/);
  fs.rmSync(wdio);

  const latin = Buffer.from([0x22, 0xe9, 0x22]);
  fs.writeFileSync(path.join(dir, 'latin.java'), latin);
  const bad = run(dir, '--write');
  assert.strictEqual(bad.status, 2);
  assert.match(bad.stdout, /latin\.java: not valid UTF-8/);
  assert.deepStrictEqual(fs.readFileSync(path.join(dir, 'latin.java')), latin);

  for (const args of [[], ['--wirte', dir], ['--exact', dir], [path.join(dir, 'none')], [dir, dir]]) assert.strictEqual(run(...args).status, 1, args.join(' '));
  assert.match(execFileSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' }), /--write[^]*--loose/);
});
