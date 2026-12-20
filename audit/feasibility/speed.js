#!/usr/bin/env node
// Lookup speed: class chain vs UiSelector vs XPath, the same locators on two LocatorLab screens (small ≈60 leaves,
// large ≈600), the method of appium-android-locator-benchmark: per pass a fresh app start, one untimed lookup,
// then one cold lookup per locator and strategy, the order of the strategies rotating per locator and pass;
// guest load average < 1.5 before each pass; median over the passes.
// First, once per screen, every locator's three strategies must return the same elements (fingerprints), or the
// run stops.
//   node audit/feasibility/speed.js [--passes 7]   → audit/feasibility/speed/results.json, audit/feasibility/speed/summary.md
// Needs the emulator (AOSP_API_36, headless), LocatorLab installed and Appium (APPIUM_URL for port 4724).
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { CC, dev } = require('./paths');
const { Session, UI, wd, adb, launch, requirePower, device, stack, sleep } = dev('wd');

const args = process.argv.slice(2);
const PASSES = +(args[args.indexOf('--passes') + 1] || 0) || 7;
const P = 'com.example.app:id/';
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';

// screen: `rows` rows of 10 leaves, the targets in the last rows
const n = (c, t, x = {}) => ({ c, ...(t === undefined ? {} : { t }), ...x });
function screen(name, rows) {
  const k = [n('android.widget.TextView', 'Guard', { id: `${P}guard` })];
  for (let r = 0; r < rows; r++) {
    const leaves = [];
    for (let i = 0; i < 10; i++) {
      const no = r * 10 + i;
      leaves.push(i === 9 ? n('android.widget.Button', `Btn ${no}`) : n('android.widget.TextView', `Item ${no}`, { d: `Desc ${no}` }));
    }
    k.push(n('android.widget.LinearLayout', undefined, { row: true, id: `${P}row`, k: leaves }));
  }
  k.push(n('android.widget.LinearLayout', undefined, { row: true, id: `${P}row_target`, k: [
    n('android.widget.TextView', 'Target 1'), n('android.widget.Button', 'Go', { id: `${P}target_btn` }),
    n('android.widget.ImageView', undefined, { d: 'Close dialog' }), n('android.widget.CheckBox', 'Agree', { b: { checkable: true, checked: true } }),
    n('android.widget.TextView', 'Your order #4711 has shipped'), n('android.widget.TextView', 'Order #4711 shipped'),
  ] }));
  return { name, root: n('android.widget.LinearLayout', undefined, { k }) };
}
const SCREENS = [screen('speed-small', 6), screen('speed-large', 60)];

// [name, multi?, class chain, UiSelector, XPath]
const LOCATORS = [
  ['text', false, "**/android.widget.TextView[`text == 'Target 1'`]",
    'new UiSelector().className("android.widget.TextView").text("Target 1")', '//android.widget.TextView[@text="Target 1"]'],
  ['resource id', false, `**/*[\`resource-id == '${P}target_btn'\`]`,
    `new UiSelector().resourceId("${P}target_btn")`, `//*[@resource-id="${P}target_btn"]`],
  ['desc starts with', false, "**/android.widget.ImageView[`content-desc BEGINSWITH 'Close'`]",
    'new UiSelector().className("android.widget.ImageView").descriptionStartsWith("Close")', '//android.widget.ImageView[starts-with(@content-desc,"Close")]'],
  ['class + checked', false, '**/android.widget.CheckBox[`checked == true`]',
    'new UiSelector().className("android.widget.CheckBox").checked(true)', '//android.widget.CheckBox[@checked="true"]'],
  ['text contains', false, "**/android.widget.TextView[`text CONTAINS 'has shipped'`]",
    'new UiSelector().className("android.widget.TextView").textContains("has shipped")', '//android.widget.TextView[contains(@text,"has shipped")]'],
  ['regex', false, "**/android.widget.TextView[`text MATCHES 'Order #[0-9]+ shipped'`]",
    'new UiSelector().className("android.widget.TextView").textMatches("Order #[0-9]+ shipped")', '//android.widget.TextView[matches(@text,"^Order #[0-9]+ shipped$")]'],
  ['child of id', false, `**/android.widget.LinearLayout[\`resource-id == '${P}row_target'\`]/android.widget.Button`,
    `new UiSelector().resourceId("${P}row_target").childSelector(new UiSelector().className("android.widget.Button"))`,
    `//android.widget.LinearLayout[@resource-id="${P}row_target"]/android.widget.Button`],
  ['position', false, '**/android.widget.Button[-1]',
    // the last button: UiSelector has no "last", so instance(rows) is set per screen below
    null, '(//android.widget.Button)[last()]'],
  ['all buttons', true, '**/android.widget.Button',
    'new UiSelector().className("android.widget.Button")', '//android.widget.Button'],
  ['all with id', true, `**/*[\`resource-id == '${P}row'\`]`,
    `new UiSelector().resourceId("${P}row")`, `//*[@resource-id="${P}row"]`],
];
const STRATS = [['class chain', CC, 2], ['UiSelector', UI, 3], ['XPath', 'xpath', 4]];

async function one(s, using, value) {
  const t0 = performance.now();
  try { await wd('POST', s.url('/element'), { using, value }); return { ms: Math.round((performance.now() - t0) * 10) / 10 }; }
  catch (e) { return { ms: Math.round((performance.now() - t0) * 10) / 10, error: e.message.slice(0, 200) }; }
}
const load = () => +adb('shell', 'cat', '/proc/loadavg').split(' ')[0];
async function settle() {
  for (let i = 0; i < 60; i++) { const l = load(); if (l < 1.5) return l; await sleep(2000); }
  return load();
}
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };

(async () => {
  const host = requirePower();
  const s = await Session.open();
  const doc = { date: new Date().toISOString(), host, device: device(), stack: stack(s), passes: PASSES, screens: {} };
  const OUT = path.join(__dirname, 'speed');
  fs.mkdirSync(OUT, { recursive: true });
  try {
    for (const sc of SCREENS) {
      const rows = sc.root.k.length - 2;
      const locs = LOCATORS.map(l => (l[3] ? l : [l[0], l[1], l[2], `new UiSelector().className("android.widget.Button").instance(${rows})`, l[4]]));
      // equivalence check
      await launch(sc);
      const check = {};
      for (const [name, multi, ...v] of locs) {
        const fps = [];
        for (let i = 0; i < 3; i++) {
          const r = await s.findAll(STRATS[i][1], v[i]);
          if (r.error) throw new Error(`${sc.name} ${name} ${STRATS[i][0]}: ${r.error}`);
          const fp = []; for (const id of r.ids) fp.push(await s.fingerprint(id));
          fps.push(fp);
        }
        if (!(JSON.stringify(fps[0]) === JSON.stringify(fps[1]) && JSON.stringify(fps[1]) === JSON.stringify(fps[2])) || (!multi && fps[0].length !== 1))
          throw new Error(`${sc.name} ${name}: strategies differ ${fps.map(f => f.length).join('/')}`);
        check[name] = fps[0].length;
      }
      console.log(sc.name, 'same elements:', check);
      const times = {};
      for (let p = 0; p < PASSES; p++) {
        const l = await settle();
        await launch(sc);
        await one(s, 'id', `${P}guard`); // untimed: waits for the screen like a test's first lookup
        for (const [li, [name, multi, ...v]] of locs.entries()) {
          for (let k = 0; k < 3; k++) {
            const i = (k + p + li) % 3;
            const r = multi ? await s.findAll(STRATS[i][1], v[i]) : await one(s, STRATS[i][1], v[i]);
            if (r.error) throw new Error(`${sc.name} ${name} ${STRATS[i][0]} pass ${p}: ${r.error}`);
            ((times[name] ||= {})[STRATS[i][0]] ||= []).push(r.ms);
          }
        }
        console.log(`${sc.name} pass ${p + 1}/${PASSES} (load ${l})`);
        (doc.screens[sc.name] ||= { elements: check, loads: [] }).loads.push(l);
      }
      doc.screens[sc.name].times = times;
      fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(doc, null, 1) + '\n');
    }
  } finally { await s.close(); }
  // summary
  const lines = [`# Lookup speed (${doc.date.slice(0, 10)})`, '',
    `${doc.device.avd}, Android ${doc.device.android}; Appium ${doc.stack.appium}, driver ${doc.stack.uiautomator2Driver}, server ${doc.stack.uiautomator2Server}. ` +
    `${PASSES} passes, median ms of one cold lookup (findElement; findElements for the "all" rows).`, ''];
  for (const [name, sc] of Object.entries(doc.screens)) {
    lines.push(`## ${name}`, '', '| Locator | Matches | Class chain | UiSelector | XPath | CC / UiSel | CC / XPath |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const [loc, t] of Object.entries(sc.times)) {
      const m = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, median(v)]));
      lines.push(`| ${loc} | ${sc.elements[loc]} | ${m['class chain']} | ${m.UiSelector} | ${m.XPath} | ${(m['class chain'] / m.UiSelector).toFixed(2)} | ${(m['class chain'] / m.XPath).toFixed(2)} |`);
    }
    lines.push('');
  }
  fs.writeFileSync(path.join(OUT, 'summary.md'), lines.join('\n'));
  console.log(lines.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
