#!/usr/bin/env node
// Device fuzz: every converted XPath of the frozen list R, findElements by XPath and by class chain on generated screens,
// lists compared by fingerprint and order, findElement by class chain compared with the first XPath match.
//   random    five screens per batch (fuzz-screens.js); every XPath of the batch runs on all five
//   matrix    each XPath on the screen that holds its own matrix cell: every condition broken in every way
//   witness   the XPaths the two above cannot build, or build without a match (witness.js)
// Wrong is what judge() of audit/model.js says: any difference of an exact form, and one of a close form that its
// warning does not cover. An XPath that finds nothing on every screen proves nothing: `vacuous`.
//   node audit/device/fuzz.js [--resume] [--plan] [--summary] [--screens b0s0,w3]   → audit/device/results/fuzz.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { wd, CC, Session, launch, requirePower, device, stack } = require('./wd');
const { SEED, currentItems, generate } = require('./fuzz-screens');
const { rebase, witnessScreens } = require('./witness');
const { convert } = require('../../lib/converter');
const { decodeEntry } = require('../corpus/decode');
const { judge } = require('../model');

const OUT = path.join(__dirname, 'results', 'fuzz.json');
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
const args = process.argv.slice(2);

// Shapes that fuzz-screens.js builds, but seldom or never so that they match: a step after (…)[n] (the n-th element has
// to hold it) and @index on a child step (the element gets a box of its own, so it is no longer a child). They get
// witness screens as well.
const LOOSE = /\)\[\d+\]\/|[^/]\/[^/]*@index\b/;

function plan() {
  const items = currentItems(e => {
    const d = decodeEntry(e);
    return d ? { ...convert(d.value, { placeholders: d.placeholders }), xpath: d.value, placeholders: d.placeholders } : { status: 'unsupported' };
  });
  const byKey = new Map(items.map(i => [i.key, i])), screens = [];
  const left = new Set();
  for (const matrix of [false, true]) {
    const add = (g) => {
      for (const b of g.batches) for (const screen of b.screens) {
        const on = matrix ? b.items.filter(k => byKey.get(k).home === screen.name) : b.items;
        if (on.length) screens.push({ screen, items: on });
      }
      return new Set(g.nogen.map(n => n.key));
    };
    const p = matrix ? 'm' : 'b', rest = add(generate(items, SEED, 0, p, { matrix }));
    const still = add(generate(items.filter(i => rest.has(i.key)), SEED, 0, `${p}l`, { matrix, alone: true }));
    for (const k of still) left.add(k);
  }
  for (const k of left) {
    const it = byKey.get(k), xpath = rebase(it.xpath);
    if (xpath === it.xpath) continue;
    const r = convert(xpath);
    if (r.status !== it.outcome) throw new Error(`another outcome after rebase: ${it.xpath}`);
    Object.assign(it, { xpath, locator: r.locator });
  }
  const w = witnessScreens([...left].map(k => byKey.get(k)));
  const x = witnessScreens(items.filter(i => !left.has(i.key) && LOOSE.test(i.xpath)), { prefix: 'x' });
  return { items, byKey, screens: [...screens, ...w.screens, ...x.screens], failed: [...w.failed, ...x.failed] };
}

const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 12);

// A proxy or session failure says nothing about the locator: null, and the pair is run again by --resume
const refused = e => /invalid selector|xpath|class chain|syntax/i.test(e);

async function pair(s, read, it) {
  const all = async (using, value) => {
    const r = await s.findAll(using, value);
    if (r.error) return { error: r.error };
    const out = []; for (const id of r.ids) out.push(await read(id)); return out;
  };
  const want = await all('xpath', it.xpath), got = await all(CC, it.locator);
  for (const [side, r] of [['XPATH_ERROR', want], ['CHAIN_ERROR', got]]) if (r.error) return refused(r.error) ? { outcome: side, why: r.error } : null;
  const same = want.join('\n') === got.join('\n');
  const res = { outcome: same ? 'EQUAL' : [...want].sort().join('\n') === [...got].sort().join('\n') ? 'ORDER' : 'SET', n: `${want.length}/${got.length}` };
  let why = same ? null : judge(it, want, got);
  if (!why && want.length && it.findElement) {
    let first;
    try { first = await read((await wd('POST', s.url('/element'), { using: CC, value: it.locator }))[ELEMENT]); } catch (e) { if (!/no such element/.test(e.message)) return null; }
    if (first !== want[0]) why = 'findElement returns another element';
  }
  if (why) Object.assign(res, { why, xOnly: want.filter(v => !got.includes(v)).slice(0, 3), cOnly: got.filter(v => !want.includes(v)).slice(0, 3) });
  return res;
}

function summarize(doc, { items, failed }) {
  const t = { pairs: 0, EQUAL: 0, ORDER: 0, SET: 0 }, runs = new Map();
  for (const [k, r] of Object.entries(doc.runs)) {
    const [key] = k.split('|');
    t.pairs++; t[r.outcome] = (t[r.outcome] || 0) + 1;
    if (!runs.has(key)) runs.set(key, []);
    runs.get(key).push({ screen: k.split('|')[1], ...r });
  }
  doc.items = {};
  const v = {}, bad = [];
  for (const it of items) {
    const rows = runs.get(it.key) || [], wrong = rows.filter(r => r.why);
    const verdict = !rows.length ? 'not run' : wrong.length ? 'wrong' : rows.some(r => parseInt(r.n, 10)) ? 'confirmed' : 'vacuous';
    doc.items[it.key] = { ids: it.ids, outcome: it.outcome, ...(it.outcome === 'close' ? { findElement: it.findElement } : {}), verdict, locator: it.raw };
    v[`${it.outcome} ${verdict}`] = (v[`${it.outcome} ${verdict}`] || 0) + 1;
    if (verdict !== 'confirmed') bad.push(`${verdict} ${it.key} ${wrong.map(r => `${r.screen} ${r.n}: ${r.why}`).slice(0, 2).join('; ')}\n    ${it.xpath}\n    ${it.locator}`);
  }
  doc.totals = { ...t, items: v };
  return { bad, failed };
}

(async () => {
  const p = plan(), pairs = p.screens.reduce((a, s) => a + s.items.length, 0);
  if (args.includes('--plan')) { console.log(`${p.items.length} XPaths, ${p.screens.length} screens, ${pairs} pairs`); for (const f of p.failed) console.log(f.reason, p.byKey.get(f.key).xpath); return; }
  const keep = args.some(a => ['--resume', '--summary', '--screens'].includes(a)) && fs.existsSync(OUT);
  const doc = keep ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { runs: {} };
  const save = () => { const r = summarize(doc, p); fs.writeFileSync(OUT, JSON.stringify({ ...doc, runs: undefined, items: undefined }, null, 1).slice(0, -2) + ['items', 'runs'].map(k => `,\n "${k}": {\n${Object.entries(doc[k]).map(([a, b]) => `${JSON.stringify(a)}: ${JSON.stringify(b)}`).join(',\n')}\n }`).join('') + '\n}\n'); return r; };
  const report = () => { const { bad } = save(); console.log(doc.totals); for (const b of bad.slice(0, 40)) console.log(b); process.exitCode = bad.length ? 1 : 0; };
  // a changed screen, XPath, locator or outcome is run again; what is no longer planned goes away
  const ran = (it, text) => hash([it.xpath, it.locator, text].join(' ⇒ '));
  const planned = new Map();
  for (const sc of p.screens) { sc.text = JSON.stringify(sc.screen); for (const k of sc.items) planned.set(`${k}|${sc.screen.name}`, ran(p.byKey.get(k), sc.text)); }
  const claims = k => { const was = doc.items?.[k], it = p.byKey.get(k); return !was || (was.outcome === it.outcome && (it.outcome === 'exact' || was.findElement === it.findElement)); };
  for (const [k, r] of Object.entries(doc.runs)) if (planned.get(k) !== r.ran || !claims(k.split('|')[0])) delete doc.runs[k];
  if (args.includes('--summary')) { report(); return; }

  const host = requirePower(), only = args.includes('--screens') ? args[args.indexOf('--screens') + 1].split(',') : null;
  const open = () => Session.open({ 'appium:adbExecTimeout': 120000, 'appium:uiautomator2ServerInstallTimeout': 120000, 'appium:uiautomator2ServerLaunchTimeout': 120000 });
  let s = await open(), failedPairs = 0, done = 0;
  Object.assign(doc, { date: new Date().toISOString().slice(0, 10), seed: SEED, host, device: device(), stack: stack(s) });
  const t0 = Date.now();
  try {
    for (const [i, { screen, items }] of p.screens.entries()) {
      if (only && !only.includes(screen.name)) continue;
      const todo = items.filter(k => only || !doc.runs[`${k}|${screen.name}`]);
      if (!todo.length) continue;
      const seen = new Map(), read = async id => { if (!seen.has(id)) seen.set(id, await s.fingerprint(id)); return seen.get(id); };
      let lost = 0;
      try {
        await launch(screen, 300);
        for (const k of todo) {
          const r = await pair(s, read, p.byKey.get(k));
          if (r) { doc.runs[`${k}|${screen.name}`] = { ...r, ran: planned.get(`${k}|${screen.name}`) }; done++; } else if (++lost > 3) break;
        }
      } catch (e) { lost++; console.log(`${screen.name}: ${e.message.split('\n')[0].slice(0, 160)}`); }
      if (lost) { failedPairs += lost; await s.close(); s = await open(); }
      if (i % 10 === 9 || i === p.screens.length - 1) {
        save();
        console.log(`${i + 1}/${p.screens.length} screens · ${Object.keys(doc.runs).length}/${pairs} pairs · ${Object.values(doc.runs).filter(r => r.why).length} wrong · ${failedPairs} failed in transit · ${((Date.now() - t0) / 6e4).toFixed(1)} min`);
      }
    }
  } finally { save(); await s.close(); }
  console.log(`${done} pairs in ${((Date.now() - t0) / 6e4).toFixed(1)} min`);
  report();
})().catch(e => { console.error(e); process.exit(1); });
