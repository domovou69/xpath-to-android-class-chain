#!/usr/bin/env node
// Lookup speed of the long class chains (a step up and down again: //A/B, //A/B[n], sibling axes) against their XPath,
// on two large screens:
//   grid   60 rows of 10 elements in nested boxes, about 660 elements
//   flat   one list with 400 elements of one class: the worst case for a position or a sibling axis
// Per pass: a fresh app start, guest load below 1.5, one untimed lookup, then each lookup once, the strategies in turn.
// Median over the passes. Both sides must return the same number of elements, or one for a close [1].
//   node audit/device/speed-long.js [--passes 7]   → audit/device/results/speed-long.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { wd, CC, Session, adb, launch, requirePower, device, stack, sleep } = require('./wd');
const { convert } = require('../../lib/converter');

const PASSES = Number(process.argv[process.argv.indexOf('--passes') + 1]) || 7;
const T = 'android.widget.TextView', L = 'android.widget.LinearLayout', B = 'android.widget.Button', S = 'android.widget.ScrollView';
const n = (c, t, x = {}) => ({ c, ...(t === undefined ? {} : { t }), ...x });
const leaf = i => (i % 10 === 9 ? n(B, `Btn ${i}`) : n(T, `Item ${i}`));
const rows = Array.from({ length: 60 }, (_, r) => n(L, undefined, { row: true, id: `com.example.app:id/row_${r}`, k: Array.from({ length: 10 }, (_x, i) => leaf(r * 10 + i)) }));
const SCREENS = [
  { name: 'speed-grid', root: n(S, undefined, { k: Array.from({ length: 6 }, (_, i) => n(L, undefined, { k: rows.slice(i * 10, i * 10 + 10) })) }) },
  { name: 'speed-flat', root: n(L, undefined, { k: Array.from({ length: 400 }, (_, i) => n(T, `Item ${i}`)) }) },
];
const LOCATORS = {
  'speed-grid': [`//${T}[@text="Item 598"]`, `//${L}/${B}`, `//${L}/${T}`, `//${L}/${T}[1]`, `//${L}/${T}[5]`, `//${L}[@resource-id="com.example.app:id/row_59"]/${T}`,
    `//${L}[@resource-id="com.example.app:id/row_59"]/${T}[5]`, `//${L}/${L}/${B}`, `//${S}//${B}`, `//${T}[@text="Item 590"]/following-sibling::${B}`, `//${T}[@text="Item 590"]/../${B}`],
  'speed-flat': [`//${T}[@text="Item 399"]`, `//${L}/${T}`, `//${L}/${T}[1]`, `//${L}/${T}[2]`, `//${L}/${T}[390]`, `//${T}[@text="Item 10"]/following-sibling::${T}[1]`],
};
const median = a => { const b = [...a].sort((x, y) => x - y); return b.length % 2 ? b[(b.length - 1) / 2] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2; };

(async () => {
  const host = requirePower(), s = await Session.open(), all = {};
  const doc = { date: new Date().toISOString().slice(0, 10), passes: PASSES, host, device: device(), stack: stack(s), loads: [], screens: {} };
  const first = async (using, value) => { const t0 = performance.now(); await wd('POST', s.url('/element'), { using, value }).catch(() => {}); return performance.now() - t0; };
  try {
    for (let p = 0; p < PASSES; p++) for (const sc of SCREENS) {
      for (let i = 0; i < 60 && parseFloat(adb('shell', 'cat', '/proc/loadavg')) >= 1.5; i++) await sleep(5000);
      doc.loads.push(parseFloat(adb('shell', 'cat', '/proc/loadavg')));
      await launch(sc);
      await s.findAll('xpath', '//*[@text="warm-up"]');
      for (const [i, x] of LOCATORS[sc.name].entries()) {
        const r = convert(x), m = (all[`${sc.name}|${x}`] ||= { r, xpath: [], chain: [], xpathOne: [], chainOne: [] });
        const turns = [['xpath', 'xpath', x], ['chain', CC, r.locator]];
        if ((p + i) % 2) turns.reverse();
        for (const [k, using, value] of turns) {
          const a = await s.findAll(using, value);
          if (a.error) throw new Error(`${value}: ${a.error}`);
          m[k].push(a.ms); m[`${k}N`] = a.ids.length;
          m[`${k}One`].push(await first(using, value));
        }
      }
      console.log(`pass ${p + 1}/${PASSES} ${sc.name}, load ${doc.loads.at(-1)}`);
    }
  } finally { await s.close(); }
  for (const [k, m] of Object.entries(all)) {
    const [name, x] = k.split('|'), ms = a => Math.round(median(a));
    (doc.screens[name] ||= []).push({ xpath: x, chain: m.r.locator, outcome: m.r.outcome, n: `${m.xpathN}/${m.chainN}`, findElements: { xpath: ms(m.xpath), chain: ms(m.chain) }, findElement: { xpath: ms(m.xpathOne), chain: ms(m.chainOne) } });
  }
  fs.writeFileSync(path.join(__dirname, 'results', 'speed-long.json'), JSON.stringify(doc, null, 1) + '\n');
  const short = v => v.replace(/android\.widget\./g, '').replace(/com\.example\.app:id\//g, '');
  for (const [name, list] of Object.entries(doc.screens)) for (const r of list) console.log(`${name} ${r.n} all ${r.findElements.xpath}→${r.findElements.chain} ms, one ${r.findElement.xpath}→${r.findElement.chain} ms  ${short(r.xpath)}`);
})().catch(e => { console.error(e); process.exit(1); });
