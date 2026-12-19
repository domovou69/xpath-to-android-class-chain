// Hand-made LocatorLab screens for the pilot XPaths that xpath-to-uiselector's screen generator does not read
// (absolute /hierarchy paths, positions per parent, parent and descendant axes, a union inside a predicate).
//   skeleton(xpath)  builds the elements a path of child / descendant steps selects, plus near misses: at a step
//                    with a position, the earlier siblings of the same class (each with a straight copy of the
//                    rest of the path) and one after; at a step with an attribute test, a sibling without it.
//                    A relative path (//…) gets two containers, so a position per parent and a position over
//                    the whole result differ.
//   HAND             screens written for one XPath each.
//   LLM              the `llm` screen of xpath-to-uiselector audit/llm/verify.js (copied: that file runs on require).
// Absolute paths: LocatorLab's window is decor FrameLayout / LinearLayout / content FrameLayout / LabActivity's own
// FrameLayout / the screen root, one FrameLayout more than the apps the XPaths come from. fit() inserts that level
// into the XPath and into a class chain that starts with the same three steps, the way verify.js swaps a package.
'use strict';

const n = (c, t, x = {}) => ({ c, ...(t === undefined ? {} : { t }), ...x });
const TV = (t, x) => n('android.widget.TextView', t, x);
const box = (k, x = {}) => n('android.widget.LinearLayout', undefined, { k, ...x });
const row = (...k) => box(k, { row: true });
const VG = (d, k) => n('android.view.ViewGroup', undefined, { d, k });

const DECOR = ['android.widget.FrameLayout', 'android.widget.LinearLayout', 'android.widget.FrameLayout'];
const XP_PREFIX = '/hierarchy/' + DECOR.join('/') + '/';
const CC_PREFIX = DECOR.join('/') + '/';
const FRAME = 'android.widget.FrameLayout/';
function fit(s, kind) {
  if (!s) return s;
  const p = kind === 'xpath' ? XP_PREFIX : CC_PREFIX;
  return s.startsWith(p) ? p + FRAME + s.slice(p.length) : s;
}

// ---------------------------------------------------------------------------
// skeleton
// ---------------------------------------------------------------------------
function split(path) {
  const out = []; let cur = '', depth = 0, q = null;
  for (const ch of path) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '[') depth++; else if (ch === ']') depth--;
    if (ch === '/' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}
const ATTR = { 'resource-id': 'id', text: 't', 'content-desc': 'd' };
function parseSteps(xpath) {
  let s = xpath, abs = false;
  if (s.startsWith(XP_PREFIX)) { abs = true; s = s.slice(XP_PREFIX.length); }
  else if (s.startsWith('//')) s = s.slice(2);
  else throw new Error('not a path');
  return { abs, steps: split(s).map((raw, i, all) => {
    // `//` inside the path: an empty piece marks a descendant step
    if (raw === '') return null;
    const m = /^([\w.$*]+)((?:\[[^\]]*\])*)$/.exec(raw);
    if (!m) throw new Error(`step ${raw}`);
    const step = { name: m[1], desc: i > 0 && all[i - 1] === '', pos: null, attrs: {} };
    for (const [, p] of m[2].matchAll(/\[([^\]]*)\]/g)) {
      if (/^\d+$/.test(p)) step.pos = +p;
      else {
        const a = /^@([\w-]+)\s*=\s*(["'])(.*)\2$/.exec(p);
        if (!a || !ATTR[a[1]]) throw new Error(`predicate ${p}`);
        step.attrs[ATTR[a[1]]] = a[3];
      }
    }
    return step;
  }).filter(Boolean) };
}
const cls = st => (st.name === '*' ? 'android.view.ViewGroup' : st.name);
let tag = 0;
// a straight copy of steps[i..]: one element per step, all tests passed
function chain(steps, i, mark) {
  const st = steps[i];
  const kids = i + 1 < steps.length ? [chain(steps, i + 1, mark)] : [];
  return n(cls(st), i + 1 === steps.length ? mark : undefined, { ...st.attrs, ...(kids.length ? { k: kids } : {}) });
}
// the element of steps[i] on the target path, with its children for steps[i + 1]
function build(steps, i) {
  const st = steps[i];
  const node = n(cls(st), i + 1 === steps.length ? `T${++tag}` : undefined, { ...st.attrs });
  if (i + 1 < steps.length) node.k = level(steps, i + 1);
  return node;
}
// the children for steps[i]: the target, near misses when the step has a position or attribute test
function level(steps, i) {
  const st = steps[i];
  const target = build(steps, i);
  const kids = [];
  if (st.pos) {
    for (let p = 1; p < st.pos; p++) kids.push(chain(steps, i, `P${++tag}`));
    kids.push(target, chain(steps, i, `A${++tag}`));
  } else kids.push(target);
  if (Object.keys(st.attrs).length) kids.push(n(cls(st), `N${++tag}`, { k: i + 1 < steps.length ? [chain(steps, i + 1, `M${++tag}`)] : undefined }));
  return kids;
}
function skeleton(xpath, name) {
  const { abs, steps } = parseSteps(xpath);
  if (abs) {
    // steps[0] is LabActivity's own FrameLayout (fit()); the screen root is the element of steps[1]
    const k = level(steps, 1);
    // the screen has one root: the first step's siblings go into the same root only when it has no position
    if (k.length !== 1) throw new Error('absolute path with a position on the first step');
    return { name, root: k[0] };
  }
  // relative: two containers, the second one deeper, plus a stray copy outside both
  return { name, root: box([box(level(steps, 0)), box([box(level(steps, 0))]), TV('stray')]) };
}

// ---------------------------------------------------------------------------
// hand-made screens
// ---------------------------------------------------------------------------
const V = (t, k) => n('android.view.View', t, k ? { k } : {});
const BTN = t => n('android.widget.Button', t);
const HAND = {
  // (//android.app.Dialog/descendant::android.view.View)[5]/child::android.view.View — a position over all dialogs
  x241: { name: 'h-x241', root: box([
    n('android.app.Dialog', undefined, { k: [V('v1', [V('v2')]), V('v3', [V('v4'), V('v5', [V('v6'), TV('t7'), V('v8')])]), V('v9', [V('v10')])] }),
    n('android.app.Dialog', undefined, { k: [V('w1', [V('w2', [V('w3')])])] }),
  ]) },
  // //android.widget.TextView[@text="Mabetim"]/parent::android.view.View — a class-less parent is View in the source
  x313: { name: 'h-x313', root: box([
    V(undefined, [TV('Mabetim')]), box([TV('Mabetim')]), V(undefined, [TV('Mabetim2')]),
    n(null, undefined, { k: [TV('Mabetim')] }), V(undefined, [V(undefined, [TV('Mabetim')])]),
  ]) },
  // //TextView[contains(@text,'Вы лучузул')]/..//ViewGroup[@resource-id="HAP_DOFIWA_TESIWIZ"]//Button
  x394: { name: 'h-x394', root: box([
    box([TV('Вы лучузул 1'), n('android.view.ViewGroup', undefined, { id: 'HAP_DOFIWA_TESIWIZ', k: [box([BTN('b1')]), BTN('b2')] }),
      n('android.view.ViewGroup', undefined, { k: [BTN('b3')] })]),
    box([TV('Мы лучузул'), n('android.view.ViewGroup', undefined, { id: 'HAP_DOFIWA_TESIWIZ', k: [BTN('b4')] })]),
    box([box([TV('Вы лучузул 2')]), n('android.view.ViewGroup', undefined, { id: 'HAP_DOFIWA_TESIWIZ', k: [BTN('b5')] })]),
  ]) },
  // //*[starts-with(@resource-id,"com.example.app:id/item_7")][descendant-or-self::*[@text="Settings" or @content-desc="Next"]]
  x638: { name: 'h-x638', root: box([
    TV('Settings', { id: 'com.example.app:id/item_7' }),
    box([TV('x', { d: 'Next' })], { id: 'com.example.app:id/item_7' }),
    box([box([TV('Settings')])], { id: 'com.example.app:id/item_70' }),
    box([TV('other')], { id: 'com.example.app:id/item_7' }),
    TV('Settings', { id: 'com.example.app:id/item_8' }),
    box([TV('Settings', { id: 'com.example.app:id/item_7' })], { id: 'com.example.app:id/item_7x' }),
  ]) },
};

// the `llm` screen of xpath-to-uiselector audit/llm/verify.js
const ID = 'com.example.app:id/item_7';
const LLM = {
  name: 'llm',
  root: box([
    row(n('android.widget.SeekBar', undefined, { range: 1.5 }), n('android.widget.SeekBar', undefined, { range: 21.5 }),
      n('android.widget.ProgressBar', undefined, { range: 50 }), TV('Total 1.5 kg')),
    VG('popon_wepejazuk_zeru', [TV('a', { id: ID })]),
    VG('popon_wepejazuk_zeru', [TV('b')]),
    VG('popon_wepejazuk_zeru', [TV('c', { id: ID }), TV('d', { d: 'Settings' }), TV('e', { id: ID })]),
    VG('popon_wepejazuk_zeru', [n('android.widget.ImageView', undefined, { d: 'Settings', id: ID })]),
    n('android.widget.ScrollView', undefined, { k: [row(n('android.widget.ImageView', undefined, { d: 'i1' }), n('android.widget.ImageView', undefined, { d: 'i2' }))] }),
    n('android.widget.ScrollView', undefined, { k: [row(n('android.widget.ImageView', undefined, { d: 'i3' }), n('android.widget.ImageView', undefined, { d: 'i4' }))] }),
    n('android.view.View', undefined, { id: 'cuzoces-moduvu', k: [row(TV('m1'), TV('m2'))] }),
    n('android.view.View', undefined, { id: 'cuzoces-moduvu', k: [row(TV('m3'), TV('m4'))] }),
    box([TV('s1'), TV('s2')], { id: 'com.example.app:id/second' }),
    box([TV('s3'), TV('s4'), TV('s5')], { id: 'com.example.app:id/second' }),
    row(TV('u1', { id: 'io.zofujize.vikuwag.vajotin:id/danob_danob_hac' }), TV('u2', { id: 'danob_danob_hac' }), TV('u3', { id: 'x:id/danob_danob_hac_2' })),
    row(TV('Total\n'), TV(' Total\t'), TV('To tal'), TV('Tot'), TV('Totally')),
    row(TV('\u{1F600}\u{1F600}\u{1F600}\u{1F600}\u{1F600}'), TV('abcde'), TV('abcd'), TV('OK'), TV('oK'), TV('OkK')),
  ]),
};

// a screen for an R XPath the generator does not read: hand-made, else a skeleton, else none (`llm` only)
function screenFor(id, xpath) {
  if (HAND[id]) return HAND[id];
  let sc = null;
  try { sc = skeleton(fit(xpath, 'xpath'), `h-${id}`); } catch { return null; }
  // a web step (tbody, tr) is never in an Android tree: no screen, as for the other web XPaths
  return /"c":"(?![\w$]*\.)[\w$]+"/.test(JSON.stringify(sc).replace(/"c":"android\.view\.ViewGroup"/g, '')) ? null : sc;
}

module.exports = { LLM, HAND, skeleton, screenFor, fit };
