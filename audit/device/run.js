#!/usr/bin/env node
// Proves the S cases (audit/spec/cases.js) on the emulator: findElements by XPath and by class chain on every screen,
// lists compared by fingerprint and order, findElement by class chain compared with the first XPath match.
//
// A case passes when
//   exact  every screen is EQUAL, at least one finds something, findElement agrees
//   close  the set or the order differs on some screen (otherwise it is exact) and, with `first`, findElement always
//          agrees
//   empty  neither finds anything, on purpose
//   skip   the XPath does what `finds` says; `tried` differs from the XPath on some screen
//   node audit/device/run.js [--forms] [--resume] [--only A01,K02] [--screens attrs,tree] [--summary]
//   → audit/device/results/s.json, with --forms (audit/spec/forms.js instead of the S cases) forms.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { wd, CC, Session, launch, requirePower, device, stack, sleep } = require('./wd');
const { SCREENS, COMPOSE } = require('./screens');
const spec = require('../spec/cases');
const forms = require('../spec/forms');

const args = process.argv.slice(2);
const FORMS = args.includes('--forms');
const { CASES, K_CASES, REJECTED, FACTS } = FORMS ? { CASES: forms.FORMS, K_CASES: forms.K_FORMS, REJECTED: [], FACTS: [] } : spec;
const list = k => (args.includes(k) ? args[args.indexOf(k) + 1].split(',') : null);
const OUT = path.join(__dirname, 'results', FORMS ? 'forms.json' : 's.json');
const only = list('--only'), onScreens = list('--screens');
const ELEMENT = 'element-6066-11e4-a52e-4f735466cecf';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function compare(a, b) {
  if (a.error) return 'XPATH_ERROR';
  if (b.error) return 'CHAIN_ERROR';
  if (!a.length && !b.length) return 'VACUOUS';
  if (same(a, b)) return 'EQUAL';
  return same([...a].sort(), [...b].sort()) ? 'ORDER' : 'SET';
}

class Finder {
  constructor(s) { this.s = s; this.seen = new Map(); }
  async read(id) { if (!this.seen.has(id)) this.seen.set(id, await this.s.fingerprint(id)); return this.seen.get(id); }
  async all(using, value, from) {
    if (!from) {
      const r = await this.s.findAll(using, value);
      if (r.error) return { error: r.error };
      const out = []; for (const id of r.ids) out.push(await this.read(id)); return out;
    }
    try {
      const a = await wd('POST', this.s.url(`/element/${from}/elements`), { using, value });
      const out = []; for (const e of a) out.push(await this.read(e[ELEMENT])); return out;
    } catch (e) { return { error: e.message.split('\n')[0].slice(0, 200) }; }
  }
  async one(value, from) {
    try { return await this.read((await wd('POST', this.s.url(from ? `/element/${from}/element` : '/element'), { using: CC, value }))[ELEMENT]); }
    catch (e) { return /no such element/.test(e.message) ? null : `error ${e.message.slice(0, 100)}`; }
  }
}

async function runCase(f, c) {
  let from;
  if (c.from) { const r = await f.s.findAll('xpath', c.from); from = r.ids?.[0]; if (!from) return { outcome: 'NO_START' }; }
  const xs = await f.all('xpath', c.xpath, from);
  const chain = c.chain || c.tried;
  const n = v => (v.error ? 'error' : v.length);
  if (!chain) return { outcome: xs.error ? 'XPATH_ERROR' : 'XPATH_ONLY', n: `${n(xs)}`, ...(xs.error ? { error: xs.error } : {}) };
  const cs = await f.all(CC, chain, from), outcome = compare(xs, cs);
  const res = { outcome, n: `${n(xs)}/${n(cs)}` };
  if (!['EQUAL', 'VACUOUS'].includes(outcome)) Object.assign(res, { xpath: xs, chain: cs });
  // findElement: only where it says something the lists do not
  if (c.chain && !xs.error && !cs.error && xs.length) res.first = (await f.one(chain, from)) === xs[0];
  return res;
}

// a toast is an element with no attributes but its text: allowed as the only extra XPath match
const toastOnly = r => r.outcome === 'SET' && r.xpath.length === r.chain.length + 1 && r.xpath.filter(v => !r.chain.includes(v)).every(v => /\.Toast\||^\|{4}$/.test(v));

function verdict(c, rows) {
  const on = p => rows.filter(p).map(r => r.screen);
  if (!rows.length) return { ok: false, why: 'not run' };
  const found = rows.some(r => parseInt(r.n, 10) > 0);
  const err = on(r => r.outcome === 'CHAIN_ERROR'), xerr = on(r => r.outcome === 'XPATH_ERROR');
  const differs = rows.filter(r => ['SET', 'ORDER'].includes(r.outcome) && !(c.toast && c.expect === 'exact' && toastOnly(r)));
  const kinds = [...new Set(differs.map(r => r.outcome))].join('+'), where = differs.map(r => `${r.screen} ${r.outcome} ${r.n}`).join(', ');
  if (err.length) return { ok: false, why: `the server rejects the chain: ${rows.find(r => r.outcome === 'CHAIN_ERROR').chain.error}` };
  if (c.expect === 'skip') {
    const did = xerr.length ? 'error' : found ? 'elements' : 'nothing';
    if (did !== c.finds) return { ok: false, why: `the XPath: ${did}, expected ${c.finds}` };
    if (c.tried && !differs.length) return { ok: false, why: 'the tried chain never differs' };
    return { ok: true, ...(c.tried ? { differs: where } : {}) };
  }
  if (xerr.length) return { ok: false, why: 'the server rejects the XPath' };
  if (c.empty) return found || differs.length ? { ok: false, why: `should find nothing: ${where}` } : { ok: true };
  if (!found) return { ok: false, why: 'vacuous: the XPath finds nothing on any screen' };
  const wrongFirst = on(r => r.first === false);
  if (c.expect === 'exact') {
    if (differs.length) return { ok: false, why: where };
    return wrongFirst.length ? { ok: false, why: `findElement differs on ${wrongFirst}` } : { ok: true };
  }
  if (c.first && wrongFirst.length) return { ok: false, why: `findElement differs on ${wrongFirst}` };
  if (!differs.length) return FORMS || c.shown === false ? { ok: true, shown: false } : { ok: false, why: 'close, but no screen shows a difference' };
  return { ok: true, kinds, differs: where, ...(wrongFirst.length ? { firstDiffers: wrongFirst.join(',') } : {}) };
}

function summarize(doc) {
  const t = {}, bad = [];
  doc.verdicts = {};
  for (const c of [...CASES, ...K_CASES]) {
    const v = verdict(c, Object.entries(doc.runs).filter(([k]) => k.startsWith(`${c.id}|`)).map(([k, r]) => ({ screen: k.split('|')[1], ...r })));
    doc.verdicts[c.id] = { expect: c.expect, ...v };
    const k = `${c.expect} ${v.ok ? 'confirmed' : 'NOT CONFIRMED'}`;
    t[k] = (t[k] || 0) + 1;
    if (!v.ok) bad.push(`${c.id} ${c.expect}: ${v.why}\n    ${c.xpath}\n    ${c.chain || c.tried || ''}`);
  }
  for (const c of [...REJECTED, ...FACTS]) if (doc.facts[c.id] && !doc.facts[c.id].ok) bad.push(`${c.id}: ${JSON.stringify(doc.facts[c.id])} ${c.chain}`);
  t['facts confirmed'] = Object.values(doc.facts).filter(f => f.ok).length;
  return { t, bad };
}

(async () => {
  const keep = args.some(a => ['--resume', '--summary', '--only', '--screens'].includes(a)) && fs.existsSync(OUT);
  const doc = keep ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { runs: {}, facts: {} };
  const report = () => { const { t, bad } = summarize(doc); fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n'); console.log(t); for (const b of bad) console.log(b); return bad.length; };
  if (args.includes('--summary')) { process.exitCode = report() ? 1 : 0; return; }
  // a changed case or screen is run again: the key of a stored run is the id, the value holds what was run
  const what = c => [c.xpath, c.chain || c.tried || '', c.from || ''].join(' ⇒ ');
  const host = requirePower();
  const s = await Session.open({ 'appium:adbExecTimeout': 120000, 'appium:uiautomator2ServerInstallTimeout': 120000, 'appium:uiautomator2ServerLaunchTimeout': 120000 });
  Object.assign(doc, { date: new Date().toISOString().slice(0, 10), host, device: device(), stack: stack(s) });
  const t0 = Date.now();
  try {
    for (const sc of [...SCREENS, COMPOSE]) {
      if (onScreens && !onScreens.includes(sc.name)) continue;
      const wanted = (sc === COMPOSE ? K_CASES : CASES).filter(c => (only ? only.includes(c.id) : true));
      const todo = wanted.filter(c => onScreens || only || doc.runs[`${c.id}|${sc.name}`]?.ran !== what(c));
      const facts = sc.name === 'attrs' && !only ? [...REJECTED, ...FACTS] : [];
      if (!todo.length) continue;
      await launch(sc, sc.toast ? 0 : 500); // a toast lives for 3.5 s
      const f = new Finder(s);
      todo.sort((a, b) => !!b.toast - !!a.toast); // the toast is gone after a few seconds
      let toast = todo.some(c => c.toast) || !!sc.toast;
      for (const c of todo) {
        if (toast && !c.toast) { await sleep(4000); toast = false; } // the other cases run without it
        doc.runs[`${c.id}|${sc.name}`] = { ...(await runCase(f, c)), ran: what(c) };
      }
      for (const c of facts) {
        const a = await f.all(CC, c.chain);
        if (!c.same) { doc.facts[c.id] = { ok: /invalid selector/i.test(a.error || ''), got: a.error || `${a.length} elements` }; continue; }
        const b = c.only ? [await f.one(c.same)] : await f.all(CC, c.same);
        doc.facts[c.id] = { ok: a.length > 0 && same(a, b), n: a.length };
      }
      fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
      console.log(`${sc.name}: ${todo.length} cases · ${((Date.now() - t0) / 6e4).toFixed(1)} min`);
    }
  } finally { await s.close(); }
  process.exitCode = report() ? 1 : 0;
})().catch(e => { console.error(e); process.exit(1); });
