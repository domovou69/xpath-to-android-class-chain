// S cases: edge cases derived from reference/, each with its class chain written by hand before the converter exists.
//
//   exact  the class chain finds the same elements in the same order
//   close  it converts with `warning`. `first: true`: findElement still returns the same element as the XPath, only a
//          findElements list differs, so the converter may call it exact where the call is findElement
//   unsupported   no class chain; `reason` says why. `finds`: what the XPath itself does on the device (elements | nothing |
//          error). `tried`: the chain one would guess; the device shows that it is wrong
// REJECTED lists chains the server must refuse, FACTS lists pairs of chains that must find the same.
//
// `empty`: both find nothing on purpose, the literal alone does not tell.
// `aw.` stands for `android.widget.` and `P:` for the id prefix `com.example.app:id/`, both in XPaths and chains.
// audit/device/run.js proves every case on the emulator; `npm run spec:check` checks that every reference row is cited.
//
// How the chains are written (the converter emits the same):
//   - contains, starts-with, ends-with → CONTAINS, BEGINSWITH, ENDSWITH;
//   - matches(a, p) → MATCHES '(?d)(?s:.*)(?:p)(?s:.*)', `i` → (?i:p), every backslash doubled;
//   - a child step `//A/B` goes up from B: `**/B/..[A]/B`. The plain `**/A/B` can start with another element (CC-16).
'use strict';

const r = String.raw;
const x = s => s.replaceAll('aw.', 'android.widget.').replaceAll('P:', 'com.example.app:id/');
// q(type, predicate) → **/type[`predicate`]
const pred = p => '[`' + p + '`]';
const q = (type, p) => `**/${type}${pred(p)}`;
const up = (cls, p) => '..' + pred(`class == '${cls}'${p ? ` AND ${p}` : ''}`);
const has = p => `[$${p}$]`;
const V = 'android.view.View';
const VIEW = `class == '${V}' OR class == nil`;
const re = (p, f = '') => `MATCHES '(?d)(?s:.*)(?${f}:${p})(?s:.*)'`;

const exact = (id, xpath, chain, refs, note) => ({ id, xpath: x(xpath), expect: 'exact', chain: x(chain), refs, ...(note ? { note } : {}) });
const close = (id, xpath, chain, refs, warning, first = true) => ({ id, xpath: x(xpath), expect: 'close', chain: x(chain), refs, warning, first });
const unsupported = (id, xpath, finds, reason, refs, tried) => ({ id, xpath: x(xpath), expect: 'unsupported', finds, reason, refs, ...(tried ? { tried: x(tried) } : {}) });

const ORDER = 'findElements may return the elements in another order when the parents are nested in each other';
const ONE = 'findElements returns one element; the XPath returns the first one of every parent';
const START = 'when several elements match the step before the axis, the order can differ, the first element too';

const F = 'aw.FrameLayout', L = 'aw.LinearLayout', G = 'android.view.ViewGroup', T = 'aw.TextView', B = 'aw.Button', LV = 'aw.ListView';

const CASES = [
  // --- A: attributes and class steps ---
  exact('A01', `//${B}`, `**/${B}`, ['CC-01', 'CC-02', 'CC-04']),
  exact('A02', '//*[@text="Sign in"]', q('*', "text == 'Sign in'"), ['CC-05', 'PR-08']),
  exact('A03', `//${T}[@text="Total"]`, q(T, "text == 'Total'"), ['CC-04', 'PR-08']),
  exact('A04', '//*[@content-desc="Open menu"]', q('*', "content-desc == 'Open menu'"), ['AT-01']),
  exact('A05', '//*[@resource-id="P:login"]', q('*', "resource-id == 'P:login'"), ['AT-01', 'AT-06']),
  exact('A06', '//*[@class="aw.EditText"]', q('*', "class == 'aw.EditText'"), ['CC-04']),
  exact('A07', '//*[@package="io.github.domovou69.locatorlab"]', q('*', "package == 'io.github.domovou69.locatorlab'"), ['AT-07']),
  exact('A08', '//*[@text=""]', q('*', "text == ''"), ['AT-04', 'PR-06']),
  unsupported('A09', '//*[@resource-id=""]', 'nothing', 'an empty resource-id is never written, so the XPath matches nothing', ['AT-06']),
  exact('A10', '//*[@content-desc=""]', q('*', "content-desc == ''"), ['AT-07', 'PR-06']),
  exact('A11', '//*[@bounds="[0,63][270,151]"]', q('*', 'bounds.left == 0 AND bounds.top == 63 AND bounds.right == 270 AND bounds.bottom == 151'), ['AT-11']),
  unsupported('A12', '//*[contains(@bounds,"[0,63]")]', 'elements', 'bounds is four numbers in a class chain, part of the string cannot be tested', ['AT-11']),
  exact('A13', `//${B}[@displayed="true"]`, q(B, 'displayed == true'), ['AT-08']),
  unsupported('A14', '//*[@displayed="false"]', 'nothing', 'invisible elements are not in the page source', ['AT-12', 'CC-20']),
  exact('A15', '//*[@password="true"]', q('*', 'password == true'), ['AT-08', 'PR-04']),
  exact('A16', '//*[@hint="Email"]', q('*', "hint == 'Email'"), ['AT-01', 'AT-02']),
  unsupported('A17', '//com.example.app.Outer$Inner', 'error', 'not a valid XPath name: $ is not allowed', ['AT-03', 'CC-03']),
  exact('A18', '//com.example.app.Outer.Inner', q('*', "class IN {'com.example.app.Outer.Inner', 'com.example.app.Outer$Inner'}"), ['AT-03', 'PR-07'], 'the tag has a dot where the class has $'),
  exact('A19', '//*[@class="com.example.app.Outer$Inner"]', '**/com.example.app.Outer$Inner', ['AT-03', 'CC-03']),
  exact('A20', '//com.example.app.my-view', q('*', "class == 'com.example.app.my-view'"), ['CC-03']),
  exact('A21', `//${V}`, q('*', VIEW), ['AT-03', 'CC-04']),
  exact('A22', `//${V}[@text="x"]`, q('*', `(${VIEW}) AND text == 'x'`), ['AT-03', 'PR-01']),
  exact('A23', `//*[@class="${V}"]`, `**/${V}`, ['AT-03']),
  exact('A24', '//*[not(@class)]', q('*', 'class == nil'), ['AT-02', 'AT-03', 'PR-05']),
  unsupported('A25', '//*[@name="OK"]', 'nothing', 'the page source has no name attribute', ['AT-01'], q('*', "name == 'OK'")),
  unsupported('A26', '//*[@contentDescription="Open menu"]', 'nothing', 'the page source writes content-desc', ['AT-01'], q('*', "contentDescription == 'Open menu'")),
  unsupported('A27', '//*[@text-size]', 'nothing', 'text-size is not in the page source with default settings', ['AT-09']),
  unsupported('A28', '//*[attribute::text="OK"]', 'nothing', 'the server writes only attributes named with @ in the XPath', ['AT-16']),
  exact('A29', '//aw.EditText[@text]', '**/aw.EditText', ['AT-04']),
  exact('A30', '//*[@content-desc]', q('*', 'content-desc != nil'), ['AT-02', 'PR-05']),
  exact('A31', '//*[not(@content-desc)]', q('*', 'content-desc == nil'), ['AT-02', 'PR-05']),
  exact('A32', '//*[@resource-id]', q('*', 'resource-id != nil'), ['AT-02', 'AT-06']),
  exact('A33', '//*[@content-desc!=""]', q('*', "content-desc != '' AND content-desc != nil"), ['PR-05']),
  exact('A34', '//*[@text!=""]', q('*', "text != ''"), ['AT-04', 'PR-05']),
  unsupported('A35', '//*[@text="Total" or @heading="false"]', 'elements', 'the attribute is in the page source, but has no proven rule', ['AT-17']),

  // --- B: booleans and numbers ---
  exact('B01', '//*[@checked="true"]', q('*', 'checked == true'), ['PR-04', 'AT-08']),
  exact('B02', '//aw.CheckBox[@checked="false"]', q('aw.CheckBox', 'checked == false'), ['PR-04']),
  exact('B03', '//*[@enabled=true()]', q('*', 'enabled == true'), ['PR-04']),
  exact('B04', '//*[not(@checked="true")]', q('*', 'checked == false'), ['AT-08']),
  unsupported('B05', '//*[@checked="TRUE"]', 'nothing', 'the value is true or false in lower case', ['PR-04']),
  exact('B06', '//*[@checked]', '**/*', ['AT-08']),
  exact('B07', '//*[@index="2"]', q('*', 'index == 2'), ['AT-10', 'PR-04']),
  exact('B08', `//${T}[@index=0]`, q(T, 'index == 0'), ['AT-10', 'XP-09']),
  unsupported('B09', '//*[@index="02"]', 'nothing', 'index is written without leading zeros', ['AT-10']),
  exact('B10', '//*[@index>1]', q('*', 'index > 1'), ['PR-13', 'XP-09']),
  unsupported('B11', '//*[@text=1]', 'error', 'the server fails when a text is not a number', ['XP-09']),
  ...['clickable', 'checkable', 'focusable', 'focused', 'long-clickable', 'scrollable', 'selected'].map((a, i) =>
    exact(`B${12 + i}`, `//*[@${a}="true"]`, q('*', `${a} == true`), ['AT-08', 'PR-04'])),

  // --- C: string functions ---
  exact('C01', '//*[contains(@text,"Total")]', q('*', "text CONTAINS 'Total'"), ['PR-08', 'XP-05']),
  exact('C02', '//*[starts-with(@text,"Total")]', q('*', "text BEGINSWITH 'Total'"), ['PR-08', 'XP-05']),
  exact('C03', '//*[ends-with(@text,"USD")]', q('*', "text ENDSWITH 'USD'"), ['XP-01', 'PR-08']),
  exact('C04', '//*[contains(@resource-id,":id/login")]', q('*', "resource-id CONTAINS ':id/login'"), ['PR-08']),
  exact('C05', '//*[contains(@class,"Button")]', q('*', "class CONTAINS 'Button'"), ['PR-08']),
  exact('C06', '//*[contains(@content-desc,"")]', '**/*', ['XP-05', 'AT-07'], 'true for a missing value too, CONTAINS would not be'),
  exact('C07', '//aw.SeekBar[@text="50.0"]', q('aw.SeekBar', "text == '50.0'"), ['AT-05']),
  unsupported('C08', '//*[contains(text(),"Total")]', 'error', 'the page source has no text nodes, and contains() fails on nothing; use @text', ['XP-13']),
  unsupported('C09', '//*[text()="Total"]', 'nothing', 'the page source has no text nodes, use @text', ['XP-13']),
  exact('C10', '//*[normalize-space(@text)="Total"]', q('*', r`text MATCHES '[ \t\r\n]*Total[ \t\r\n]*'`), ['XP-10', 'PR-03', 'PR-10']),
  exact('C11', '//*[normalize-space(@text)="To tal"]', q('*', r`text MATCHES '[ \t\r\n]*To[ \t\r\n]+tal[ \t\r\n]*'`), ['XP-10', 'PR-03']),
  unsupported('C12', '//*[normalize-space(@text)=" Total"]', 'nothing', 'normalize-space never returns a leading space', ['XP-10']),
  exact('C13', '//*[string-length(@text)=5]', q('*', r`text MATCHES '[\\s\\S]{5}'`), ['XP-10', 'PR-10'], 'one character outside the BMP counts as one; (?s:.{5}) would take \\r\\n as one'),
  exact('C14', '//*[string-length(@content-desc)=0]', q('*', "content-desc == '' OR content-desc == nil"), ['XP-10', 'PR-05']),
  exact('C15', '//*[@text=concat("Tot","al")]', q('*', "text == 'Total'"), ['PR-02']),
  exact('C16', '//*[substring(@text,1,3)="Tot"]', q('*', "text BEGINSWITH 'Tot'"), ['PR-02', 'PR-08'], 'the literal is as long as the substring'),
  unsupported('C17', '//*[@text=@content-desc]', 'elements', 'a class chain cannot compare two attributes', ['PR-02']),
  exact('C18', '//*[matches(@class,"Image(Button|View)$")]', q('*', `class ${re('Image(Button|View)$')}`), ['XP-06', 'PR-10']),

  // --- D: logic ---
  exact('D01', `//${B}[@text="OK" and @enabled="true"]`, q(B, "text == 'OK' AND enabled == true"), ['PR-01']),
  exact('D02', '//*[@text="OK"][@clickable="true"]', q('*', "text == 'OK'") + pred('clickable == true'), ['CC-06']),
  exact('D03', '//*[@text="Yes" or @text="OK"]', q('*', "text IN {'Yes', 'OK'}"), ['PR-07']),
  exact('D04', '//*[@text="OK" or @content-desc="OK"]', q('*', "text == 'OK' OR content-desc == 'OK'"), ['PR-01']),
  exact('D05', '//*[not(contains(@text,"Ad"))]', q('*', "NOT text CONTAINS 'Ad'"), ['PR-01']),
  exact('D06', '//*[not(contains(@content-desc,"menu"))]', q('*', "NOT (content-desc CONTAINS 'menu')"), ['PR-01', 'PR-05'], 'true for a missing value in both'),
  exact('D07', '//*[@text!="OK"]', q('*', "text != 'OK'"), ['PR-05', 'AT-04']),
  exact('D08', '//*[@content-desc!="OK"]', q('*', "content-desc != 'OK' AND content-desc != nil"), ['PR-05']),
  exact('D09', '//*[not(@content-desc="OK")]', q('*', "content-desc != 'OK'"), ['PR-05']),
  exact('D10', '//*[@clickable="true" and (@text="A" or @text="B")]', q('*', "clickable == true AND text IN {'A', 'B'}"), ['PR-01', 'PR-07']),
  exact('D11', '//*[@text="A" or @text="B" and @content-desc="c"]', q('*', "text == 'A' OR text == 'B' AND content-desc == 'c'"), ['PR-01'], '`and` binds tighter in both'),
  unsupported('D12', '//*[@text="A" and @text="B"]', 'nothing', 'one attribute cannot have two values', ['PR-08']),
  exact('D13', '//*[@resource-id="P:login" or @id="login" or @resource-id="login"]', q('*', "resource-id IN {'P:login', 'login'}"), ['AT-01', 'PR-07'], '@id is never written: the branch is dropped'),

  // --- E: positions ---
  exact('E01', `(//${B})[2]`, `**/${B}[2]`, ['CC-08', 'XP-02']),
  exact('E02', '(//*[@text="Add"])[last()]', q('*', "text == 'Add'") + '[-1]', ['CC-06', 'CC-08', 'XP-14']),
  exact('E03', `(//${B})[position()=2]`, `**/${B}[2]`, ['XP-14']),
  exact('E04', `(//${B})[last()-1]`, `**/${B}[-2]`, ['CC-06']),
  unsupported('E05', `(//${B})[position()<3]`, 'elements', 'a class chain position is one number', ['CC-06']),
  exact('E06', `(//${LV}//${T})[5]`, `**/${LV}/**/${T}[5]`, ['CC-08']),
  exact('E07', `(//${F}//${L})[last()]`, `**/${F}/**/${L}[-1]`, ['CC-08']),
  exact('E08', `(//${LV})[2]//${T}`, `**/${LV}[2]/**/${T}`, ['CC-08', 'CC-10']),
  exact('E09', `(//${L})[2]/*[1]`, `**/${L}[2]/*[1]`, ['CC-10'], 'one parent: the global position is the position under it'),
  exact('E10', `(//${L})[2]/*[last()]`, `**/${L}[2]/*[-1]`, ['CC-10']),
  exact('E11', `(//${F}/${L})[1]`, `**/${L}/${up(F)}/${L}[1]`, ['CC-09', 'CC-16']),
  unsupported('E12', `(//${F}/${L})[4]`, 'elements', 'a child step has no document order when the parents are nested, so the n-th match can be another element', ['CC-09'], `**/${F}/${L}[4]`),
  exact('E13', `//${B}[2]`, `**/${B}/<${B}[-1]/>${B}[1]`, ['CC-11', 'XP-02']),
  exact('E14', `//${L}[3]`, `**/${L}/<${L}[2]/>${L}[2]/<${L}[-1]/>${L}[2]`, ['CC-11', 'CC-17']),
  exact('E15', `//${F}/${L}[2]`, `**/${L}/<${L}[-1]/${up(F)}/${L}/<${L}[-1]/>${L}[1]`, ['CC-11', 'CC-15']),
  exact('E16', `//${F}/${L}[3]`, `**/${L}/<${L}[2]/>${L}[2]/<${L}[-1]/${up(F)}/${L}/<${L}[-1]/>${L}[2]`, ['CC-11', 'CC-15']),
  exact('E17', `//${F}/*[2]`, `**/*/<*[-1]/${up(F)}/*/<*[-1]/>*[1]`, ['CC-11', 'AT-10']),
  exact('E18', '//*[@text="Add"][2]', `**/*${pred("text == 'Add'")}/<*${pred("text == 'Add'")}[-1]/>*${pred("text == 'Add'")}[1]`, ['CC-11', 'CC-06']),
  close('E19', `//${F}/${L}[1]`, `**/${L}/${up(F)}/${L}[1]`, ['CC-12'], ONE),
  close('E20', `//${L}[1]`, `**/${L}[1]`, ['CC-12', 'XP-02'], ONE),
  close('E21', `//${F}/*[1]`, `**/*/${up(F)}/*[1]`, ['CC-12', 'AT-10'], ONE),
  unsupported('E22', `//${F}/${L}[last()]`, 'elements', 'the last child of every parent has no class chain', ['CC-12'], `**/${F}/${L}[-1]`),
  unsupported('E23', `//${F}/${L}[1]/${G}`, 'elements', 'the first child of every parent has no class chain, and a step follows it', ['CC-12'], `**/${F}/${L}[1]/${G}`),
  unsupported('E24', '//*[2][@text="Total"]', 'elements', 'a class chain tests the element before it counts', ['CC-06'], `**/*${pred("text == 'Total'")}[2]`),
  unsupported('E25', `//${L}/*[2][@text="Second visible"]`, 'elements', 'index also counts invisible elements', ['AT-10', 'CC-06'], q('*', "index == 1 AND text == 'Second visible'")),

  // --- F: child and descendant steps, tests on them ---
  exact('F01', `//${LV}//${T}[@text="Item"]`, `**/${LV}/**/${T}${pred("text == 'Item'")}`, ['CC-16']),
  close('F02', `//${F}/${L}`, `**/${L}/${up(F)}/${L}`, ['CC-16', 'XP-03'], ORDER),
  close('F03', `//${F}/${L}/${G}`, `**/${G}/${up(L)}/${up(F)}/${L}/${G}`, ['CC-16'], ORDER),
  close('F04', `//${G}//${F}/${L}`, `**/${G}/**/${F}/**/${L}/${up(F)}/${L}`, ['CC-16'], ORDER),
  close('F05', `//${L}/${T}[@text="Item"]`, `**/${T}${pred("text == 'Item'")}/${up(L)}/${T}${pred("text == 'Item'")}`, ['CC-16'], ORDER),
  close('F06', `//${LV}[@resource-id="P:second"]/*`, `**/*/${up(LV, "resource-id == 'P:second'")}/*`, ['CC-16', 'CC-13'], ORDER),
  exact('F07', `//*/${L}`, `**/${L}`, ['XP-12', 'CC-14'], '//*/A is //A: every element has a parent, <hierarchy> for the window root'),
  exact('F08', `//${F}[${L}]`, `**/${F}/${L}/..`, ['CC-19']),
  exact('F09', `//${F}[${L} and ${G}]`, `**/${F}/${L}/../${G}/..`, ['CC-19']),
  exact('F10', `//${L}[.//${B}]`, `**/${L}${has(`class == '${B}'`)}`, ['CC-05', 'CC-19']),
  exact('F11', `//${L}[.//${B}[@text="Add"] and .//${T}[@text="Item"]]`, `**/${L}${has(`class == '${B}' AND text == 'Add'`)}${has(`class == '${T}' AND text == 'Item'`)}`, ['CC-05', 'CC-06']),
  exact('F12', '//*[.//*[@text="Price: $5"]]', `**/*${has("text == 'Price: $$5'")}`, ['CC-05'], 'a $ inside [$…$] is doubled'),
  exact('F13', `//${L}[.//${T}[@text="Item"]]//${B}`, `**/${L}${has(`class == '${T}' AND text == 'Item'`)}/**/${B}`, ['CC-05']),
  close('F14', `//${L}[.//*[@text="Name"]]/${B}`, `**/${B}/${up(L)}${has("text == 'Name'")}/${B}`, ['CC-05', 'CC-16'], ORDER),
  unsupported('F15', `//${L}[not(.//${B})]`, 'elements', 'a class chain cannot say "has no such descendant"', ['CC-07']),
  unsupported('F16', `//${L}[count(${T})=2]`, 'elements', 'a class chain cannot count children', ['CC-07']),
  unsupported('F17', `//${L}[.//${LV}//${B}]`, 'elements', 'the test inside [$…$] reads one element', ['CC-05', 'CC-07']),
  exact('F18', `//${B}[ancestor::${LV}]`, `**/${LV}/**/${B}`, ['CC-16']),
  exact('F19', `//${LV}/descendant::${T}`, `**/${LV}/**/${T}`, ['CC-16']),
  exact('F20', `.//${B}`, `**/${B}`, ['CC-02']),

  // --- N: axes ---
  exact('N01', '//*[@text="Name"]/..', `**/*/*${pred("text == 'Name'")}/..`, ['CC-13', 'CC-17']),
  exact('N02', `//${L}/..`, `**/*/${L}/..`, ['CC-13', 'CC-17', 'XP-12'], 'the parent of a window root is never returned'),
  exact('N03', `//${L}/parent::${F}`, `**/${F}/${L}/..`, ['CC-13', 'CC-19']),
  exact('N04', `//${L}/../..`, `**/*/*/${L}/../..`, ['CC-13', 'CC-17']),
  close('N05', `//*[@text="Name"]/../${T}`, `**/${T}/../*${pred("text == 'Name'")}/../${T}`, ['CC-13', 'CC-16'], ORDER),
  exact('N06', `//*[@text="Name"]/..//${T}`, `**/*/*${pred("text == 'Name'")}/../**/${T}`, ['CC-13', 'CC-16']),
  exact('N07', `//${L}/../${G}[2]`, `**/${G}/<${G}[-1]/../${L}/../${G}/<${G}[-1]/>${G}[1]`, ['CC-11', 'CC-13']),
  exact('N08', `//${T}[@text="Item"]/ancestor::${L}`, `**/${L}${has(`class == '${T}' AND text == 'Item'`)}`, ['CC-05', 'CC-17']),
  close('N09', `//${L}/ancestor::${F}[1]`, `**/${L}/^${F}[1]`, ['CC-15', 'CC-17', 'XP-04'], START, false),
  exact('N10', `(//${T}[@text="Item"])[1]/ancestor::${L}[1]`, `**/${T}${pred("text == 'Item'")}[1]/^${L}[1]`, ['CC-15', 'XP-04']),
  close('N11', `//${L}/following-sibling::${G}`, `**/${G}/<${L}[-1]/>${G}`, ['CC-13', 'CC-17'], ORDER),
  exact('N12', `//${L}/following-sibling::${G}[1]`, `**/${G}/<${L}[1]/>${G}[1]`, ['CC-15', 'CC-17']),
  exact('N13', '//*[@text="Name"]/following-sibling::*[1]', `**/*/<*${pred("text == 'Name'")}[1]/>*[1]`, ['CC-15']),
  close('N14', `//${L}/following-sibling::${G}[2]`, `**/${L}/>${G}[2]`, ['CC-15', 'CC-17'], START, false),
  close('N15', `//${L}/following-sibling::*[last()]`, `**/${L}/>*[-1]`, ['CC-15', 'CC-17'], START, false),
  close('N16', `//${L}/preceding-sibling::${G}`, `**/${G}/>${L}[-1]/<${G}[-1]`, ['CC-13', 'CC-17'], ONE),
  close('N17', `//${L}/preceding-sibling::${G}[1]`, `**/${L}/<${G}[1]`, ['CC-15', 'CC-17', 'XP-04'], START, false),
  exact('N18', `//${L}/following-sibling::${G}[1]//${F}`, `**/${G}/<${L}[1]/>${G}[1]/**/${F}`, ['CC-15', 'CC-16']),
  unsupported('N19', `(//${L}/following-sibling::${G})[1]`, 'elements', 'a position after an axis counts for each start element', ['CC-15'], `**/${L}/>${G}[1]`),
  unsupported('N20', `//${L}[not(../${F})]`, 'elements', 'a test cannot leave the element', ['CC-07']),
  unsupported('N21', '//*[@text="Name"]/following::aw.Button', 'elements', 'a class chain has no following axis', ['CC-13']),

  // --- G: literals ---
  exact('G01', `//*[@text='Say "hi"']`, q('*', `text == 'Say "hi"'`), ['PR-03']),
  exact('G02', r`//*[@text="C:\Temp\"]`, q('*', r`text == 'C:\\Temp\\'`), ['PR-03']),
  exact('G03', `//*[@text="it's"]`, q('*', `text == "it's"`), ['PR-03']),
  exact('G04', '//*[@text="a]b"]', q('*', "text == 'a]b'"), ['CC-05']),
  exact('G05', '//*[@text="a/b"]', q('*', "text == 'a/b'"), ['CC-01']),
  exact('G06', '//*[@text="Price: $5"]', q('*', "text == 'Price: $5'"), ['CC-05'], 'a $ inside `…` stays single'),
  exact('G07', '//*[@text="a`b"]', q('*', "text == 'a``b'"), ['CC-05'], 'a backtick inside `…` is doubled'),
  exact('G08', '//*[@text="Line 1\nLine 2"]', q('*', r`text == 'Line 1\nLine 2'`), ['PR-03']),
  exact('G09', '//*[@text="Grüße"]', q('*', "text == 'Grüße'"), ['PR-08']),
  exact('G10', '//*[@text="a""b"]', q('*', `text == 'a"b'`), ['PR-03']),
  exact('G11', '//*[@text="\uE163"]', q('*', r`text == '\uE163'`), ['PR-03'], 'an icon font glyph prints as nothing: write it as an escape'),
  unsupported('G12', '//*[@text="bell\u0007"]', 'nothing', 'the page source writes ? for a control character', ['AT-15'], q('*', r`text == 'bell\x07'`)),

  // --- H: regexes and case ---
  exact('H01', r`//*[matches(@text,"^Total: \d+$")]`, q('*', `text ${re(r`^Total: \\d+$`)}`), ['XP-06', 'PR-03', 'PR-10']),
  exact('H02', '//*[matches(@text,"total","i")]', q('*', `text ${re('total', 'i')}`), ['PR-11', 'XP-06']),
  exact('H03', '//*[matches(@text,"^ok$","i")]', q('*', `text ${re('^ok$', 'i')}`), ['PR-11'], 'the Kelvin sign matches k in both'),
  exact('H04', '//*[matches(@content-desc,"a*")]', q('*', `content-desc ${re('a*')} OR content-desc == nil`), ['XP-06', 'PR-05'], 'the pattern matches an empty value'),
  exact('H05', '//*[matches(@text,"[a-z-[aeiou]]+")]', q('*', `text ${re('[a-z&&[^aeiou]]+')}`), ['XP-06']),
  exact('H06', '//*[matches(@text,"Line 1.Line 2")]', q('*', `text ${re('Line 1.Line 2')}`), ['PR-10', 'XP-06'], '. stops at \\n only, not at \\r: (?d)'),
  exact('H07', '//*[matches(@text,"Line 1.Line 2","s")]', q('*', `text ${re('Line 1.Line 2', 's')}`), ['PR-10', 'XP-06']),
  exact('H08', r`//*[matches(@text,"^\p{Lu}+$","i")]`, q('*', `text ${re(r`^\\p{Lu}+$`)}`), ['XP-06'], 'the server drops the i flag when the pattern has \\p{'),
  unsupported('H09', '//*[matches(@text,"total","is")]', 'error', 'the server rejects the flags "is"', ['XP-06']),
  exact('H10', '//*[lower-case(@text)="ok"]', q('*', "text ==[c] 'ok'"), ['PR-09', 'XP-07']),
  unsupported('H11', '//*[lower-case(@text)="OK"]', 'nothing', 'lower-case never returns OK', ['XP-07', 'PR-09'], q('*', "text ==[c] 'OK'")),
  exact('H12', '//*[contains(lower-case(@text),"total")]', q('*', "text CONTAINS[c] 'total'"), ['PR-09', 'XP-07']),
  exact('H13', '//*[upper-case(@text)="OK"]', q('*', "text MATCHES '[oO][kK]'"), ['PR-09', 'XP-07', 'PR-10'], '[c] also takes the Kelvin sign'),
  unsupported('H14', '//*[upper-case(@text)="STRASSE"]', 'elements', 'several characters map to SS, S and I in upper case', ['PR-09', 'XP-07'], q('*', "text ==[c] 'STRASSE'")),
  exact('H15', '//*[translate(@text,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz")="ok"]', q('*', "text MATCHES '[oO][kK]'"), ['XP-08']),
  exact('H16', '//*[translate(@text,"AB-","ab")="ab"]', q('*', "text MATCHES '-*[aA]-*[bB]-*'"), ['XP-08'], 'a listed character without a counterpart is deleted'),

  // --- X: unions and other forms ---
  exact('X01', '//*[@text="A"] | //*[@text="B"]', q('*', "text IN {'A', 'B'}"), ['XP-11', 'PR-07']),
  exact('X02', `//${B} | //aw.ImageButton`, q('*', `class IN {'${B}', 'aw.ImageButton'}`), ['XP-11']),
  exact('X03', '//*[@text="A"] | //*[@content-desc="B"]', q('*', "text == 'A' OR content-desc == 'B'"), ['XP-11']),
  exact('X04', '//*[@text=("A","B")]', q('*', "text IN {'A', 'B'}"), ['PR-07', 'XP-01']),
  exact('X05', `//*[self::${T} or self::${V}][@text="x"]`, q('*', `(class IN {'${T}', '${V}'} OR class == nil) AND text == 'x'`), ['AT-03', 'PR-07']),
  unsupported('X06', `//${LV}/${T} | //${L}//${B}`, 'elements', 'the branches have different steps', ['XP-11']),

  // --- P: paths from the root, scope ---
  exact('P01', `/hierarchy/${F}/${L}/${F}/${F}/${L}/${L}/${B}`, `${F}/${L}/${F}/${F}/${L}/${L}/${B}`, ['CC-02', 'CC-16'], 'all parents are equally deep, so they cannot be nested'),
  // not shown: every step before [2] finds one element on these screens, the warning follows from the rows
  { ...close('P02', `/hierarchy/${F}/${L}/${F}/${F}/${L}/${L}[2]/${T}[1]`, `${F}/${L}/${F}/${F}/${L}/${L}/<${L}[-1]/>${L}[1]/${T}[1]`, ['CC-10', 'CC-12'], ONE), shown: false },
  exact('P03', `/hierarchy/${F}/${L}/${F}/${F}/${L}/${L}/${B}[2]`, `${F}/${L}/${F}/${F}/${L}/${L}/${B}/<${B}[-1]/>${B}[1]`, ['CC-10', 'CC-11']),
  exact('P04', `/hierarchy//${B}`, `**/${B}`, ['CC-02']),
  unsupported('P05', '//hierarchy', 'nothing', '<hierarchy> is never returned', ['XP-12']),
  { ...unsupported('P06', '//aw.Toast[@text="Saved"]', 'elements', 'a class chain does not search toasts', ['CC-21', 'AT-14'], q('aw.Toast', "text == 'Saved'")), toast: true },
  { ...exact('P07', '//*', '**/*', ['CC-02', 'AT-14'], 'except a toast that is on the screen'), toast: true },
  exact('P08', '//*[contains(@text,"Depth")]', q('*', "text CONTAINS 'Depth'"), ['CC-20', 'AT-13'], 'both stop at depth 70'),
  exact('P09', '//*[contains(@text,"Hidden")]', q('*', "text CONTAINS 'Hidden'"), ['AT-12', 'CC-20']),
  { ...exact('P10', '//*[@text="Deep marker"]', q('*', "text == 'Deep marker'"), ['CC-20', 'AT-13'], 'the element is at depth 100'), empty: true },
  unsupported('P11', `/hierarchy/${F}/following-sibling::*`, 'nothing', 'the only window root has no siblings', ['CC-14']),
  // searches from an element (`from` finds it)
  { ...exact('P12', `.//${T}`, `**/${T}`, ['CC-22'], 'no element of the searched class is the start element'), from: x(`(//${LV})[2]`) },
  { ...unsupported('P13', `//${LV}`, 'elements', 'from an element, XPath also returns that element, a class chain never does', ['CC-22'], `**/${LV}`), from: x(`(//${LV})[2]`) },
];

// Compose builds its own nodes; these run on the Compose screen only.
const K_CASES = [
  exact('K01', '//*[@resource-id="tagged_text"]', q('*', "resource-id == 'tagged_text'"), ['AT-06']),
  { ...exact('K02', '//*[@resource-id="untagged_text"]', q('*', "resource-id == 'untagged_text'"), ['AT-06'], 'without testTagsAsResourceId a testTag is not reported'), empty: true },
  exact('K03', `//${V}[@resource-id="merged_row"]`, q('*', `(${VIEW}) AND resource-id == 'merged_row'`), ['AT-03']),
  exact('K04', '//*[@resource-id="merged_row"]//*[@text="Second"]', `**/*${pred("resource-id == 'merged_row'")}/**/*${pred("text == 'Second'")}`, ['CC-16']),
  exact('K05', '//*[@content-desc="Compose icon"]', q('*', "content-desc == 'Compose icon'"), ['AT-07']),
  exact('K06', `//${B}`, `**/${B}`, ['CC-04']),
  exact('K07', `//${T}[@text="Press"]/following-sibling::${B}[1]`, `**/${B}/<${T}${pred("text == 'Press'")}[1]/>${B}[1]`, ['CC-15']),
  exact('K08', '(//*[@resource-id="item"])[5]', q('*', "resource-id == 'item'") + '[5]', ['CC-08']),
  { ...exact('K09', '//*[@text="Item 20"]', q('*', "text == 'Item 20'"), ['CC-20'], 'the row is outside the visible part of the list'), empty: true },
  close('K10', `//${V}/${T}`, `**/${T}/..${pred(VIEW)}/${T}`, ['CC-16', 'AT-03'], ORDER),
  exact('K11', `//${V}[@resource-id="item"][3]`, ['**/*', '/<*', '/>*'].map((s, i) => s + pred(VIEW) + pred("resource-id == 'item'") + ['', '[2]', '[2]'][i]).join('') + `/<*${pred(VIEW)}${pred("resource-id == 'item'")}[-1]/>*${pred(VIEW)}${pred("resource-id == 'item'")}[2]`, ['CC-11']),
  exact('K12', `//*[@clickable="true"][.//${T}]`, `**/*${pred('clickable == true')}${has(`class == '${T}'`)}`, ['CC-05']),
  exact('K13', '//*[@resource-id="tagged_button"]/*[2]', `**/*/<*[-1]/..${pred("resource-id == 'tagged_button'")}/*/<*[-1]/>*[1]`, ['CC-11']),
  exact('K14', `//${T}[@text="Inner text"]/..`, `**/*/${T}${pred("text == 'Inner text'")}/..`, ['CC-13']),
];

// Chains the server must refuse: a wrong output of the converter is an error, not a silent miss.
const REJECTED = [
  ['R01', '/**/*', ['CC-01']], ['R02', '**/*/', ['CC-01']], ['R03', '**/* /*', ['CC-01']],
  ['R04', '**/com.example.app.my-view', ['CC-03']],
  ['R05', '**/*[0]', ['CC-06']], ['R06', `**/*[2]${pred("text == 'x'")}`, ['CC-06']],
  ['R07', '**/..', ['CC-13']], ['R08', '**/*/..[1]', ['CC-13']],
  ['R09', q('*', r`text MATCHES '\d'`), ['PR-03']],
  ['R10', q('*', "checked == 'true'"), ['PR-04']], ['R11', q('*', "index == '1'"), ['PR-04']], ['R12', q('*', 'text == 5'), ['PR-04']],
  ['R13', q('*', 'text == content-desc'), ['PR-02']],
  ['R14', q('*', "text MATCHES '('"), ['PR-12']], ['R15', q('*', "nosuch == 'x'"), ['PR-12']],
].map(([id, chain, refs]) => ({ id, chain, refs }));

// Two chains that must find the same elements.
const FACTS = [
  ['Z01', q('*', "text LIKE 'Tot*'"), q('*', "text BEGINSWITH 'Tot'"), ['PR-14']],
  ['Z02', q('*', "name == 'Total'"), q('*', "text == 'Total'"), ['AT-01']],
  ['Z03', `**/${x(B)}${pred("text == 'OK'")}[1]`, q(x(B), "text == 'OK'"), ['CC-18'], 'findElement'],
].map(([id, chain, same, refs, only]) => ({ id, chain, same, refs, ...(only ? { only } : {}) }));

module.exports = { CASES, K_CASES, REJECTED, FACTS };
