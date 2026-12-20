// S-mode screens for LocatorLab (format: LocatorLab/app/src/main/kotlin/.../LabActivity.kt). Every S case
// runs on every screen, so each screen is both a place where cases match and a trap for the others:
//   attrs    one or more targets for every attribute, literal and function case, with near misses
//            (case variants, null vs. "", a Kelvin sign that lower-case() folds to "k", a range widget)
//   tree     duplicates at several depths, nested matches (a Button inside a Button, a ListView inside a
//            ListView), several matches per container, the same text inside and outside containers
//   deep     a 100-level chain with markers above and below the 70-level source limit
//   windows  a second window (PopupWindow) and a toast
//   nest     several containers of one class (one without matches, one nested in another), matches before,
//            between and after them; null vs. "" for text and content-desc, ids, a range widget
//   forms, nested   see below; tree14, tree133: random trees of nesting containers
//   traps    near misses that kill the mutants of the S cases no other screen tells apart (run.js --mutants)
//   twins, kin, cover, order, bare, traps-k   more of them, see below; traps-k is for the K cases
'use strict';

const P = 'com.example.app:id/';
const n = (c, t, x = {}) => ({ c, ...(t === undefined ? {} : { t }), ...x });
const TV = (t, x) => n('android.widget.TextView', t, x);
const BTN = (t, x) => n('android.widget.Button', t, x);
const box = (k, x = {}) => n('android.widget.LinearLayout', undefined, { k, ...x });
const row = (...k) => box(k, { row: true });
// lays leaves out in rows of `per`, so a screen with many leaves keeps readable sizes
const grid = (leaves, per = 4) => box(Array.from({ length: Math.ceil(leaves.length / per) }, (_, i) => row(...leaves.slice(i * per, i * per + per))));

const attrs = {
  name: 'attrs',
  root: grid([
    // A: attributes and class steps
    BTN('Sign in', { id: `${P}login`, b: { clickable: true, focusable: true } }),
    TV('Total'), TV('total'), TV('TOTAL'), TV('Subtotal'), TV(' Total '), TV('Total: 42'), TV('Grand Total USD'),
    n('android.widget.ImageButton', undefined, { d: 'Open menu', b: { clickable: true } }),
    n('android.widget.ImageView', undefined, { d: 'Main menu' }), n('android.widget.ImageView', undefined, { d: 'Menu open' }),
    n('android.widget.EditText', 'Email', { b: { focusable: true, clickable: true } }), n('android.widget.EditText', ''),
    TV('', { d: '' }), TV(undefined, { d: 'Has desc' }), TV('Has text'),
    TV('Empty id', { id: '' }), TV('Short id', { id: 'login' }), TV('Long id', { id: `${P}login_button` }),
    n('android.view.View', 'x'), n(null, 'x'), n('android.view.View', 'y'),
    n('com.example.app.Outer$Inner', 'Dollar class'),
    // B: booleans and index
    n('android.widget.CheckBox', 'Unchecked box', { b: { checkable: true } }),
    n('android.widget.CheckBox', 'Checked box', { b: { checkable: true, checked: true } }),
    TV('Disabled', { b: { enabled: false } }), TV('Focusable', { b: { focusable: true } }), TV('Focused', { b: { focusable: true, focused: true } }),
    TV('Long', { b: { 'long-clickable': true } }), TV('Scroll', { b: { scrollable: true } }), TV('Selected', { b: { selected: true } }),
    TV('Password', { b: { password: true } }),
    // C: string functions
    TV('v1.5'), TV('1x5'), n('android.widget.SeekBar', undefined, { range: 50 }), TV('50.0'),
    n('android.widget.SeekBar', undefined, { range: 1.5 }), n('android.widget.SeekBar', undefined, { range: 21.5 }), TV('21 items'),
    n('android.widget.RadioButton', 'Radio'),
    // normalize-space, string-length, translate: whitespace runs, a tab, CR LF, a character outside the BMP, a
    // 5-character float string, deleted characters
    TV('To tal'), TV('To  tal'), TV('To\ttal'), TV('Total\t'), TV('ab\r\nc'), TV('\u{1F600}abcd'),
    n('android.widget.SeekBar', undefined, { range: 10.25 }), TV('-A-b-'), TV('a-b'), TV('AB'),
    BTN('Hidden button', { hide: true }),
    // D: logic
    BTN('OK', { b: { clickable: true } }), BTN('OK', { b: { enabled: false } }), TV('Yes'), TV(undefined, { d: 'OK' }),
    TV('A', { b: { clickable: true } }), TV('B', { d: 'c' }), TV('A', { d: 'c' }), TV('B'), TV(undefined, { d: 'B' }),
    TV('ab'), TV('ba'), TV('a only'), TV('Ad banner'), TV('O'),
    // G: literals
    TV('Say "hi"'), TV('C:\\Temp\\'), TV("it's"), TV('a]b'), TV('a/b'), TV('Price: $5'), TV('Pay $5.00 (incl.) now'),
    TV('Line 1\nLine 2'), TV('Grüße'), TV('a;b'), TV('f(x)'), TV('bell\u0007'), TV('a"b'), TV('%s'), TV('${name}'), TV('xa\\by'),
    // H: regexes and case
    TV('Ok'), TV('ok'), TV('O\u212A'), TV('xyz'), TV('aeiou'), TV('Total: 4x'),
    // ^X$: $ also matches before a final \n, not before \r or a second \n; ^ only at the start
    TV('Total: 7\n'), TV('Total: 8\n\n'), TV('Total: 9\r'), TV('x\nTotal: 3'), TV('ok\n'),
    // V: numbers
    TV('1'), TV('1.0'), TV('01'),
    // E, X: classes and positions
    n('android.widget.ImageButton', 'Image', { b: { clickable: true } }), BTN('Add'), BTN('Add', { b: { enabled: false } }),
    TV('Hidden', { hide: true }),
  ]),
};

const item = (t, x) => row(TV(t, x), BTN('Add'));
const tree = {
  name: 'tree',
  root: box([
    row(BTN('Add'), TV('Name'), TV('Item')),
    n('android.widget.ListView', undefined, { id: `${P}list`, k: [item('Item'), item('Item'), box([item('Item'), TV('Deeper item')])] }),
    n('android.widget.ListView', undefined, { id: `${P}other_list`, k: [
      item('Item'),
      n('android.widget.ListView', undefined, { id: `${P}inner_list`, k: [item('Item'), item('Inner')] }),
    ] }),
    row(BTN('Outer', { k: [BTN('Inner button')] }), box([box([BTN('Deep button')])]), n('android.widget.ImageButton', 'Image')),
    row(TV('Name', { id: `${P}name_label` }), TV('Value'), TV('Total'), BTN('OK')),
    row(n('android.widget.CheckBox', 'Unchecked box', { b: { checkable: true } }), BTN('Add', { b: { enabled: false } }), TV('A'), TV('B')),
  ]),
};

// a chain of `depth` boxes; markers every 10 levels (the source stops at 70)
const chain = (depth) => {
  let node = TV('Deep marker');
  // each box has its own resource id, so equal bounds do not make fingerprints collide
  for (let d = depth; d > 0; d--) node = box(d % 10 === 0 ? [TV(`Depth ${d}`), node] : [node], { id: `${P}d${d}` });
  return node;
};
const deep = { name: 'deep', root: box([row(BTN('Add'), TV('Total')), box([chain(100)], { w: 4 })]) };

const windows = {
  name: 'windows',
  toast: 'Saved',
  root: box([row(BTN('Add'), TV('Item'), TV('Total')), box([BTN('OK'), TV('Name')], { w: 3 })]),
  popup: box([row(BTN('Popup button'), TV('Item', { id: `${P}popup_item` }), BTN('Add'))]),
};

const L = (id, k) => n('android.widget.ListView', undefined, { id: `${P}${id}`, k });
const nest = {
  name: 'nest',
  root: box([
    row(TV('Before'), BTN('Add'), TV(undefined, { d: 'menu before' })),
    L('empty', [row(BTN('No text'))]),
    L('first', [item('First 1'), item('First 2')]),
    row(TV('Between'), BTN('Add', { b: { clickable: true } })),
    // a first container with the id `second` and too few TextViews: the per-container instance then differs from
    // the XPath's position (E11)
    L('second', [item('Early 1'), item('Early 2')]),
    L('second', [item('Second 1'), L('nested', [item('Nested 1'), item('Nested 2')]), item('Second 2')]),
    L('third', [item('Third 1'), item('')]),
    row(TV('After'), n('android.widget.EditText', 'Typed'), n('android.widget.EditText', ''), n('android.widget.EditText')),
    row(TV('', { d: '' }), TV(undefined, { d: 'main menu' }), TV('No desc'), TV(''), n('android.widget.SeekBar', undefined, { range: 30 })),
    row(TV('Tagged', { id: `${P}tagged`, b: { clickable: true } }), TV('Untagged', { b: { clickable: true } }), TV('Short', { id: 'short' })),
  ]),
};

// Traps for the mutants of the S cases (audit/device/mutants.js, run.js --mutants): elements that tell a wrong
// conversion from the right one where no other screen does. Each element is close to a case's target but not it:
// the same value with more text after it or in another case, a subclass whose name ends like the class
// (CheckedTextView, ExpandableListView, MaterialButton), a lower-case package segment that a case-insensitive class
// regex would match, a container holding its match in another way. The order matters: the cases with instance(n),
// [1] or @index read the first element of a kind, so the traps of those come first or at index 0 of their row.
const CTV = 'android.widget.CheckedTextView';
const CHIP = 'com.example.app.buttons.Chip';
const MBTN = 'com.google.android.material.button.MaterialButton';
const traps = {
  name: 'traps',
  root: box([
    // C31: a lower-case "button" class before the buttons; E02, C29: "Add more" and "add" before the first "Add"
    row(n(CHIP, 'Chip'), BTN('Add more'), BTN('add'), n('com.example.app.ButtonBar', 'Bar')),
    // B15, A03, A25: a CheckedTextView first (index 0), then two TextViews; C29: the chip with the text "Add"
    row(n(CTV, 'Total'), n(CHIP, 'Add'), TV('Plain'), TV('Text')),
    // O01, D01, D02: an element at index 0 for each wrong form of Button + "OK"
    row(BTN('OK!', { b: { clickable: true } }), TV('Sign in!'), TV('Sign In'), TV('Deep marker 2')),
    row(BTN('ok', { b: { clickable: true } }), TV('deep marker'), TV('Hidden 2'), TV('hidden')),
    row(TV('OK'), TV(undefined, { d: 'Hidden' }), TV(undefined, { d: 'Open menu!' }), TV(undefined, { d: 'Open Menu' })),
    row(n(MBTN, 'OK'), TV(undefined, { d: 'OK!' }), TV(undefined, { d: 'ok' }), TV('Room 21')),
    // A16, X08: the class without its exact name, the text with more after it or in another case
    row(n('android.view.View', 'xy'), n('android.view.View', 'X'), n('android.widget.ImageView', 'x'), TV('TO TAL')),
    // D09, D10, X01, X04: the other branch, the other case, the description with more or in another case
    row(TV('a', { b: { clickable: true } }), TV('B', { b: { clickable: true } }), TV('A', { d: 'cc' }), TV('A', { d: 'C' })),
    row(TV(undefined, { d: 'c' }), TV('a', { d: 'c' }), TV('Total usd'), TV('USD total')),
    // G: each literal with more text after it and in another case
    grid([
      TV("it's!"), TV("IT'S"), TV('a]b!'), TV('A]B'), TV('a/b!'), TV('A/B'), TV('Price: $5!'), TV('PRICE: $5'),
      TV('Line 1\nLine 2!'), TV('LINE 1\nLINE 2'), TV('Grüße!'), TV('grüße'), TV('a;b!'), TV('A;B'), TV('f(x)!'), TV('F(X)'),
      TV('%s!'), TV('%S'), TV('${name}!'), TV('${NAME}'),
      TV('say "hi"'), TV('c:\\temp\\'), TV('$5.00 (INCL.)'), TV('A"B'), TV('xA\\By'), TV('total: 5'),
      // H11: the dot is one character (a letter, a CR), the description, another case
      TV('Line 1xLine 2'), TV('Line 1\rLine 2'), TV(undefined, { d: 'Line 1xLine 2' }), TV('line 1xline 2'),
    ]),
    // resource ids in another case or with more after them
    row(TV('Id 1', { id: `${P}Login` }), TV('Id 2', { id: 'Login' }), TV('Id 3', { id: 'login_extra' })),
    // subclasses whose names end like the class
    row(n('com.google.android.material.textfield.TextInputEditText', 'Typed'), n('androidx.appcompat.widget.AppCompatCheckBox', 'Agree', { b: { checkable: true } }),
      n('com.example.android.widget.ImageCard', 'Card')),
    // E09, E12, E13, E14, F01, F03, F10, F12, L05, C32: an ExpandableListView before the first ListView, with a
    // CheckedTextView first, a row and a ListView inside it. That ListView holds another: an outer instance(1) with a
    // childSelector starts at the inner one, finds no ListView in it and goes on to the next container (SEL-14), so it
    // finds another element than instance(0) (E13)
    n('android.widget.ExpandableListView', undefined, { id: `${P}list_more`, k: [n(CTV, 'Checked item'), item('Item'),
      L('exp_inner', [TV('E1'), L('exp_inner2', [TV('E2')])])] }),
    // the first ListView: a TextView straight inside it first, "Add more" and "add" but no "Add", two nested ListViews
    L('list', [TV('Direct item'), BTN('Add more'), BTN('add'), row(TV('Item 2'), BTN('Open')), row(TV('item'), BTN('Open')),
      L('in_a', [TV('A1')]), L('in_b', [TV('B1')])]),
    // F03: the id in another case; C32: a "listview" package segment
    box([TV('Item')], { id: `${P}List` }),
    n('com.example.app.listview.Feed', undefined, { k: [TV('Feed item')] }),
  ]),
};

// What the class chain cases need and the older screens do not have: an icon font glyph, a backtick, a hint, class names
// with `-`, letters whose upper case is another letter, a sibling of no width (it counts for @index only).
const forms = {
  name: 'forms',
  root: box([
    row(TV('\uE163'), TV('\uE164'), TV('a`b'), TV('a``b'), TV('bell?')),
    row(n('android.widget.EditText', 'typed', { hint: 'Email' }), n('android.widget.EditText', '', { hint: 'email' }), TV('Email')),
    row(n('com.example.app.my-view', 'Dash'), n('com.example.app.my.view', 'Dots'), n('com.example.app.Outer.Inner', 'Dot class')),
    row(TV('STRASSE'), TV('stra\u00DFe'), TV('STRA\u1E9EE'), TV('\u017Ftrasse'), TV('strasse')),
    row(TV('Gone', { w: 0 }), TV('Hidden sibling next'), TV('Second visible')),
    row(TV('TOTALX'), TV('TOTAL\u212A'), TV('to\u0130')),
  ]),
};

// Random trees of three classes that nest in each other, for the order and position forms (order-probe.js).
const NESTING = ['android.widget.FrameLayout', 'android.widget.LinearLayout', 'android.view.ViewGroup'];
// mulberry32: the same trees for the same seed on any machine
function rng(seed) {
  return k => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % k; };
}
function randomTree(seed) {
  const rnd = rng(seed);
  for (;;) {
    let id = 0;
    const make = d => {
      const node = { c: NESTING[rnd(3)], id: `n${id++}`, row: d % 2 === 1 };
      const kids = d >= 5 ? 0 : rnd(5);
      if (kids) node.k = Array.from({ length: kids }, () => make(d + 1));
      return node;
    };
    const root = make(0);
    if (id >= 25 && id <= 110) return { name: `tree${seed}`, root, nodes: id };
  }
}

// Parents nested in parents of the same kind, with a child before and after the inner one: the order of a child step,
// of an axis from several elements, and of a position over them differs from the document (CC-09, CC-16, CC-17).
const FR = (...k) => n('android.widget.FrameLayout', undefined, { k }), VG = (id, ...k) => n('android.view.ViewGroup', undefined, { id, ...(k.length ? { k } : {}) });
const leaf = id => n('android.widget.LinearLayout', undefined, { id });
const nested = {
  name: 'nested',
  root: box([
    n('android.widget.FrameLayout', undefined, { row: true, k: [leaf('a'), FR(leaf('b')), leaf('c')] }),
    FR(row(VG('g1'), FR(row(VG('g2'))), VG('g3'))),
    row(TV('Item', { id: 'i1' }), row(TV('Item', { id: 'i2' })), TV('Item', { id: 'i3' })),
    L('second', [TV('s1'), L('second', [TV('s2')]), TV('s3')]),
    row(BTN('b1'), row(BTN('b2'), TV('Name')), BTN('b3')),
    row(TV('t1'), row(TV('Name'), TV('t2')), TV('t3'), TV('Name')),
    row(box([leaf('l'), VG('h1'), VG('h2')]), VG('h3'), VG('h4', FR(BTN('in h4')))),
    row(leaf('m'), VG('h5', FR(TV('in h5'))), VG('h6')),
  ]),
};

// ---- The second set of traps for the mutants (run.js --mutants). Near misses come in two kinds: `more` has the target's
// value with something around it (CONTAINS), `other` has it in another case (==[c]). Class names are only strings for
// the app, so a container can be called FrameLayoutX or ANDROID.WIDGET.FRAMELAYOUT.
const AW = 'android.widget.';
const more = c => `${c}X`, other = c => c.toUpperCase();
const FL = `${AW}FrameLayout`, LL = `${AW}LinearLayout`, LV = `${AW}ListView`, VGR = 'android.view.ViewGroup', VW = 'android.view.View';
const hold = (c, k, x = {}) => n(c, undefined, { k, ...x });
const line = (c, k, x = {}) => hold(c, k, { row: true, ...x });
// a target in two classes and twice, its text inside a longer one, its text in another case
const twin = t => [TV(t), BTN(t), TV(`x${t}x`), TV(t.toUpperCase())];

// Single steps: every target twice and in two classes, with its near misses
const twins = {
  name: 'twins',
  root: grid([
    ...['Sign in', 'Total', 'Say "hi"', 'C:\\Temp\\', "it's", 'a]b', 'a/b', 'Price: $5', 'a`b', 'Line 1\nLine 2', 'Gr\u00FC\u00DFe', 'a"b', '\uE163', 'Depth', 'Hidden'].flatMap(twin),
    TV('Total'), TV('Tota'), TV('x Ad'), BTN('Grand USD'), TV('More USD'), BTN(' To tal '), TV('\tTo\ttal'), BTN('Total: 5'), BTN('-A-b'), TV('Dept'), TV('Hidde'), TV('Deep marke'),
    // regexes: one part of the wrapping each
    TV('xLine 1yLine 2'), BTN('Line 1yLine 2z'), TV('ok\r'), TV('AB\r'), TV('AB\n'),
    ...['Open menu', ''].flatMap(d => [TV(undefined, { d }), BTN(undefined, { d })]), TV(undefined, { d: 'men' }),
    ...['xB', 'b', 'B'].map(d => BTN(undefined, { d })), // X03
    TV('B', { d: 'xc' }), TV('B', { d: 'C' }), BTN('B', { d: 'c' }), TV('xB', { d: 'c' }), TV('b', { d: 'c' }), BTN('A'), // D11
    TV('Id 1', { id: `${P}login` }), TV('Id 2', { id: `${P}login` }), TV('Id 3', { id: `${P}logi` }),
    ...[more, other].map(f => n(f(`${AW}EditText`), 'Field')), n('com.example.app.Butto', 'Class'), n('com.example.app.ImageViewer', 'Class'),
    ...['com.example.app.Outer$Inner', 'com.example.app.Outer.Inner', 'com.example.app.my-view'].flatMap(c => [n(c, '1'), n(c, '2')]),
    ...[more, other].map(f => n(f('com.example.app.my-view'), '3')),
    n(null, 'x'), n(null, 'x'), n(more(VW), 'x'), n(other(VW), 'x'), TV('x'),
    ...['Email', 'Email', 'Email!'].map(hint => n(`${AW}EditText`, 'typed', { hint })),
    ...['checked', 'long-clickable', 'scrollable', 'selected', 'password'].flatMap(k => [TV(k, { b: { [k]: true } }), BTN(k, { b: { [k]: true } })]),
    n(`${AW}CheckBox`, 'Off 1'), n(`${AW}CheckBox`, 'Off 2'),
    n(`${AW}SeekBar`, undefined, { range: 50 }), n(`${AW}SeekBar`, undefined, { range: 50 }), n(`${AW}SeekBar`, '150.0'),
    BTN('OK', { b: { clickable: true } }), BTN('OK', { b: { clickable: true } }), TV('A', { b: { clickable: true } }), BTN('B', { b: { clickable: true } }),
  ], 6),
};

// Structure: rows of more than two of a kind with a row of the same kind between them, and a container of a near class,
// or with a near miss in it, for every container a case names
const kinds = c => [more(c), other(c)];
const four = (c, inner) => [hold(c, [TV('1')]), line(inner, [hold(c, [TV('1')]), hold(c, [TV('2')]), hold(c, [TV('3')])]), hold(c, [TV('2')]), hold(c, [TV('3')]), hold(c, [TV('4')])];
const three = () => ['1', '2', '3'].map(t => hold(LL, [TV(t)]));
const kin = {
  name: 'kin',
  root: box([
    // N10: near misses before the first TextView "Item", which is not straight inside a LinearLayout
    line(LL, [BTN('Item')]), line(LL, [TV('xItemx')]), line(LL, [TV('item')]), line(FL, [TV('Item')]),
    // E13, P03, E18
    line(LL, [line(VGR, [BTN('b1'), line(VGR, [BTN('c1'), BTN('c2'), BTN('c3')]), BTN('b2'), BTN('b3'), BTN('b4')])]), line(VGR, [line(LL, [BTN('1'), BTN('2'), BTN('3')])]),
    line(VGR, [TV('xAddx'), TV('ADD'), TV('Add'), TV('xAddx'), TV('ADD'), line(VGR, [TV('Add'), TV('Add'), TV('Add')]), BTN('Add'), TV('xAddx'), TV('ADD'), TV('Add'), TV('Add'), TV('xAddx')]),
    // E14-E17, F02
    line(FL, four(LL, FL)), line(FL, four(LL, VGR)), ...kinds(FL).map(c => line(c, four(LL, VGR))),
    line(FL, [BTN('1'), line(FL, [BTN('1'), BTN('2'), BTN('3')]), BTN('2'), BTN('3')]),
    // F01, F05
    line(LV, [BTN('Item'), TV('Item')]), ...kinds(LL).map(c => line(c, [TV('Item')])),
    line(LL, [TV('Item'), TV('xItemx'), TV('item'), BTN('Item'), line(FL, [TV('Item')])]),
    // F03, F04
    ...kinds(LL).map(c => line(FL, [hold(c, [hold(VGR, [TV('v')])])])), ...[...kinds(FL), VGR].map(c => line(c, [hold(LL, [hold(VGR, [TV('v')])])])),
    line(VGR, [hold(FL, [hold(LL, [TV('v')])]), line(VGR, [hold(FL, [hold(LL, [TV('v')])])]), ...kinds(FL).map(c => hold(c, [hold(LL, [TV('v')])]))]),
    // F06
    ...[...kinds(LV), LL].map(c => line(c, [TV('6')], { id: `${P}second` })), line(LV, [TV('6')], { id: `${P}second_2` }), line(LV, [TV('6')], { id: `${P}Second` }),
    // F10, F11, N08: one near miss for each half of each condition
    ...[...kinds(`${AW}Button`).map(c => n(c, 'Add')), BTN('xAddx'), BTN('ADD'), TV('Add')].map(b => line(LL, [b, TV('Item')])),
    ...[...kinds(`${AW}TextView`).map(c => n(c, 'Item')), TV('xItemx'), TV('item'), BTN('Item')].map(t => line(LL, [BTN('Add'), t])),
    // F14, N01, N05, N06
    ...[FL, ...kinds(LL)].map(c => line(c, [BTN('b'), TV('Name')])), line(LL, [BTN('b'), TV('Name'), line(FL, [BTN('deep'), TV('deep')]), TV('t')]),
    ...[BTN('Name'), TV('xNamex'), TV('NAME')].map(t => line(LL, [BTN('b'), t, TV('t'), BTN('b')])),
    line(VGR, [TV('out'), line(VGR, [TV('in'), TV('Name'), TV('in')])]),
    // N13
    line(VGR, [TV('0'), TV('Name'), BTN('1'), TV('2'), BTN('Name'), TV('3'), BTN('4')]),
    // N07, N09, N11, N12, N16, N18
    line(FL, [hold(LL, [TV('l')]), BTN('b', { k: [hold(FL, [TV('f')])] }), hold(VGR, [hold(FL, [TV('f')]), hold(FL, [TV('f')])]), hold(LL, [TV('l')]),
      hold(VGR, [hold(LV, [hold(FL, [TV('f')])])]), hold(VGR, [hold(FL, [TV('f')])]), line(FL, [hold(VGR, [TV('v')]), hold(VGR, [TV('v')])])]),
    line(FL, [hold(VGR, [TV('v')]), line(FL, [hold(LL, [TV('l')]), hold(VGR, [TV('v')]), hold(VGR, [TV('v')]), hold(VGR, [TV('v')])]), hold(VGR, [TV('v')]), hold(VGR, [TV('v')])]),
    line(FL, [hold(LV, [hold(LL, [TV('l')])])]),
  ]),
};

// The root is not a LinearLayout (P01), three Buttons in a row below it. A11: its first cell has the bounds of the case,
// [0,63][270,151]; inside it are one with the same bounds and one with another left (another top: `bare`). The heights are
// weights: 88 px of the 2211 px between the system bars, a quarter of the width.
const cover = {
  name: 'cover',
  root: hold(LV, [
    line(VGR, [hold(FL, [line(VGR, [TV('left'), TV('right')])]), TV('2'), TV('3'), TV('4')], { w: 88 }),
    line(LL, [TV('t'), BTN('1'), BTN('2'), BTN('3')], { w: 1000 }), line(LL, [TV('t'), BTN('1'), BTN('2'), BTN('3'), BTN('4')], { w: 586 }),
    // P01-P03: the path from the window root once more, further down; P02 finds nothing on this screen
    hold(FL, [hold(LL, [hold(FL, [hold(FL, [hold(LL, [line(LL, [TV('t'), BTN('1'), BTN('2'), BTN('3')]), line(LL, [TV('t'), BTN('1'), BTN('2')])])])])])], { w: 537 }),
  ]),
};

// The order alone gives a mutant away: a container nested in one of the same kind holds the first match in the document,
// and a wrong way up reaches the outer container first. In each block the outer one's own match comes last.
const order = {
  name: 'order',
  root: hold(LV, [
    line(TV().c, [hold(VW, [hold(TV().c, [BTN('Name'), TV('t')])], { t: 'Name' }), TV('t')]), // N05
    // F03: five wrong ways up before the inner match
    line(FL, [hold(LL, [TV('v'), hold(LV, [hold(VGR, [TV('v')])])]), hold(LV, [hold(LL, [hold(VGR, [TV('v')])])]), ...[LV, ...kinds(LL)].map(c => hold(c, [hold(VGR, [TV('v')])])),
      hold(FL, [hold(LL, [hold(VGR, [TV('v')])])]), hold(LL, [hold(VGR, [TV('v')])])]),
    line(VGR, [line(VW, [line(FL, [...kinds(FL).map(c => hold(c, [hold(LL, [TV('v')])])), hold(LL, [TV('v')])])])]), // F04
    line(LL, [hold(VW, [TV('Item')], { t: 'Item' }), TV('xItemx'), TV('ITEM'), hold(LL, [TV('Item')]), TV('Item')]), // F05
    line(LL, [hold(VW, [BTN('b')]), hold(LL, [BTN('b'), TV('Name')]), BTN('b')]), // F14
    line(VW, [hold(LL, [TV('l')]), line(VW, [hold(LL, [TV('l')]), hold(VGR, [hold(FL, [TV('f')])])]), hold(VGR, [hold(FL, [TV('f')])])]), // N11, N18
    // N07
    line(LV, [hold(VGR, [TV('v')]), line(VW, [hold(VGR, [TV('v')]), hold(VGR, [TV('v')])]), line(VW, [hold(VGR, [TV('v')]), hold(LL, [TV('l')]), hold(VGR, [TV('v')])]), hold(VGR, [TV('v')]), hold(LL, [TV('l')])]),
    line(LV, [hold(VGR, [TV('v')]), line(VGR, [hold(LL, [TV('l')]), line(VGR, [hold(VGR, [TV('v')]), hold(VGR, [TV('v')]), hold(LL, [TV('l')])]), hold(VGR, [TV('v')])])]),
    line(VW, [TV('Name'), BTN('1')]), // N13
    // E14, E15, E16
    line(VW, [hold(LL, [TV('1')]), hold(LL, [TV('2')]), line(VW, three()), hold(LL, [TV('3')])]),
    line(FL, [TV('0'), hold(LL, [TV('1')]), line(FL, three().slice(1)), hold(LL, [TV('2')])]), line(FL, [TV('0'), ...three()]),
    line(FL, [hold(LL, [TV('1')]), hold(LL, [TV('2')]), line(FL, three()), hold(LL, [TV('3')])]),
    line(FL, [hold(LL, [TV('1')]), line(LL, [line(FL, three())]), hold(LL, [TV('3')])]),
    line(FL, [line(LL, [line(VGR, three())]), line(LL, [line(FL, three())]), hold(LL, [TV('3')])]),
  ]),
};

// No LinearLayout but the window's own (E07), no TextView "Item" but its near misses next to a Button (F13)
const bare = {
  name: 'bare',
  root: hold(LV, [
    line(VGR, [hold(FL, [TV('top'), TV('bottom')]), TV('2'), TV('3'), TV('4')], { w: 88 }), // A11
    line(LV, [BTN('Open'), ...kinds(`${AW}TextView`).map(c => n(c, 'Item')), TV('xItemx'), TV('item'), BTN('Item')], { w: 2123 }),
  ]),
};

// The K cases without Compose: the same ids, texts and classes as in ComposeActivity.kt, with near misses
const near3 = id => [id, `x${id}x`, id.toUpperCase()];
const views = [VW, null, more(VW), other(VW), TV().c];
const items = [[VW, 'xitemx'], [VW, 'ITEM'], [`${AW}TextView`, 'item'], [more(VW), 'item'], [other(VW), 'item'], [null, 'item'], [VW, 'item'], [VW, 'other']].map(([c, id]) => n(c, 'i', { id }));
const trapsK = {
  name: 'traps-k',
  root: hold(LV, [
    // near misses before the first match (K08), the order as on the screen `order` (K07, K10, K11, K13, K14)
    line(FL, [n(VW, 'i', { id: 'xitemx' }), n(VW, 'i', { id: 'ITEM' })]),
    line(null, [hold(FL, [TV('t')]), hold(VW, [TV('t')]), TV('t')]), ...views.slice(1, 4).map(c => line(c, [TV('t')])),
    line(FL, [TV('Press'), line(FL, [TV('Press'), BTN('1')]), BTN('2')]), line(FL, [line(FL, [TV('Inner text')]), TV('Inner text')]),
    line(FL, [null, VW, null].map(c => n(c, 'i', { id: 'item' }))),
    line(FL, [n(VW, 'i', { id: 'item' }), n(VW, 'i', { id: 'item' }), n(VW, 'i', { id: 'xitemx' }), n(VW, 'i', { id: 'ITEM' }), ...kinds(VW).map(c => n(c, 'i', { id: 'item' })), line(FL, [null, null, null].map(c => n(c, 'i', { id: 'item' })), { id: 'item' }), n(VW, 'i', { id: 'item' })]),
    line(FL, [line(FL, [BTN('1'), line(FL, [BTN('1'), BTN('2')], { id: 'tagged_button' })]), BTN('2')], { id: 'tagged_button' }),
    line(FL, [...near3('tagged_text').flatMap(id => [TV('1', { id }), BTN('2', { id })]), TV('3', { id: 'untagged_tex' }), ...near3('untagged_text').slice(1).map(id => TV('3', { id }))]),
    ...views.map(c => line(c, near3('merged_row').map(id => n(c, 'r', { id })))), line(FL, [null, null, VW, VW].map(c => n(c, 'r', { id: 'merged_row' }))),
    ...[...near3('merged_row'), 'x'].map(id => line(FL, [line(FL, [TV('Second'), BTN('Second'), TV('xSecondx'), TV('SECOND')])], { id })),
    line(FL, near3('Compose icon').flatMap(d => [TV(undefined, { d }), TV(undefined, { d })])),
    line(FL, [TV('Press'), BTN('1'), BTN('2'), TV('Press'), hold(FL, [TV('x')]), BTN('3'), BTN('4')]),
    ...[BTN('Press'), TV('Other'), TV('xPressx'), TV('PRESS')].map(t => line(FL, [BTN('0'), t, BTN('1'), BTN('2')])),
    line(FL, [TV('Item 2'), TV('xItem 20x'), TV('ITEM 20')]),
    line(FL, [...items, line(FL, [...items, ...items, ...items]), ...items, ...items, ...items, ...items]),
    ...[...kinds(`${AW}TextView`), `${AW}ImageView`].map(c => line(FL, [n(c, 'c')], { b: { clickable: true } })), line(FL, [TV('c')], { b: { clickable: true } }),
    ...[...near3('tagged_button'), 'x'].map(id => line(FL, [BTN('1'), line(FL, [TV('1'), BTN('2'), TV('3')]), TV('2'), BTN('3'), TV('4')], { id })),
    ...[BTN('Inner text'), TV('Inner text'), TV('xInner textx'), TV('INNER TEXT')].map(t => line(FL, [t])),
  ]),
};

const treeA = randomTree(14), treeB = randomTree(133);

const SCREENS = [attrs, tree, deep, windows, nest, traps, forms, nested, treeA, treeB, twins, kin, cover, order, bare];

// The Compose screen is not JSON: ComposeActivity.kt builds it. Only the K cases run on it and on traps-k
// (audit/spec/cases.js).
const COMPOSE = { name: 'compose', activity: '.ComposeActivity' };

const K_SCREENS = [COMPOSE, trapsK];

module.exports = { SCREENS, K_SCREENS, randomTree };
