#!/usr/bin/env node
// Checks every class chain of a pilot run on the emulator against the elements of its own XPath: findElements by
// XPath and by class chain on each screen of the item, lists compared by fingerprint and order (as
// xpath-to-uiselector audit/llm/verify.js does).
//
// Screens per item:
//   S (edge cases)            the six edge-case screens of xpath-to-uiselector (attrs tree deep windows nest traps) + llm
//   R, generator reads it     its five random screens and its matrix screen (fuzz-screens.js, seed llm-verify-1) + llm
//   R, generator cannot       its hand-made or skeleton screen (screens.js), if any, + llm
//
// Verdict per item:
//   correct   EQUAL on every screen (TOAST excused unless the XPath targets a toast) and the XPath finds something
//   vacuous   EQUAL everywhere, but the XPath finds nothing on any screen: no evidence
//   wrong     another set or order on some screen, or a class chain for an XPath the server rejects
//   invalid   the server rejects the class chain
//   skip      the model skipped it
// `why` names the kind of each difference: TOAST, VIEW (the only XPath-only elements have no class name: the page
// source calls them android.view.View), ORDER, SET.
//   node audit/feasibility/llm-pilot/verify.js <run> [--resume] [--summary]   → audit/feasibility/llm-pilot/scores/<run>-device.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { CC, dev } = require('../paths');
const { Session, PKG, launch, requirePower, device, stack } = dev('wd');
const { SCREENS } = dev('screens');
const { generate, shape } = dev('fuzz-screens');
const { LLM, screenFor, fit } = require('./screens');

const args = process.argv.slice(2);
const run = args[0];
if (!run || run.startsWith('--')) { console.error('usage: verify.js <run> [--resume] [--summary]'); process.exit(2); }
const rec = JSON.parse(fs.readFileSync(path.join(__dirname, 'runs', `${run}.json`), 'utf8'));
const key = JSON.parse(fs.readFileSync(path.join(__dirname, 'key.json'), 'utf8'));
fs.mkdirSync(path.join(__dirname, 'scores'), { recursive: true });
const OUT = path.join(__dirname, 'scores', `${run}-device.json`);
const SEED = 'llm-verify-1';

const answer = new Map((rec.output || []).map(o => [o.id, o]));
const swapPkg = (s, pkg) => (s && pkg ? s.replaceAll(pkg, PKG).replaceAll(pkg.replace(/\./g, '\\.'), PKG.replace(/\./g, '\\.')) : s);
const items = Object.entries(key).map(([id, k]) => {
  const a = answer.get(id) || {};
  const pkg = (/@package\s*=\s*(["'])([^"']*)\1/.exec(k.xpath) || [])[2];
  const cc = typeof a.classchain === 'string' && !a.skip ? a.classchain : null;
  return { id, key: id, group: k.group, outcome: k.outcome, xpathOrig: k.xpath, ccOrig: cc,
    xpath: fit(swapPkg(k.xpath, pkg), 'xpath'), cc: fit(swapPkg(cc, pkg), 'cc'), skip: !cc, reason: a.reason || (answer.has(id) ? null : 'missing') };
});

// x523 (a 10-step /hierarchy path) sends fuzz-screens.js generate() into an endless loop: skeleton screen instead
const NOGEN = new Set(['x523']);
const readable = it => { if (NOGEN.has(it.id)) return false; try { shape(it.xpathOrig); return true; } catch { return false; } };
const R = items.filter(it => it.group === 'R' && readable(it));
const genCopies = R.map(it => ({ key: it.key, xpath: it.xpath })), matCopies = R.map(it => ({ key: it.key, xpath: it.xpath }));
const gen = generate(genCopies, SEED, 0, 'L');
const mat = generate(matCopies, SEED, 0, 'LM', { matrix: true });
const screensOf = new Map(items.map(it => [it.id, it.group === 'S' ? [...SCREENS, LLM] : [LLM]]));
for (const b of gen.batches) for (const k of b.items) screensOf.get(k).push(...b.screens);
const matScreens = new Map(mat.batches.flatMap(b => b.screens).map(sc => [sc.name, sc]));
for (const c of matCopies) if (c.home) screensOf.get(c.key).push(matScreens.get(c.home));
for (const it of items) if (it.group === 'R' && !readable(it)) { const sc = screenFor(it.id, it.xpathOrig); if (sc) screensOf.get(it.id).push(sc); }

async function lookup(s, cache, using, value) {
  const r = await s.findAll(using, value);
  if (r.error) return { error: r.error, ms: r.ms };
  const fp = [];
  for (const id of r.ids) { if (!cache.has(id)) cache.set(id, await s.fingerprint(id)); fp.push(cache.get(id)); }
  return { n: fp.length, fp, ms: r.ms };
}
function compare(x, c) {
  if (x.error) return 'XPATH_ERROR';
  if (c.error) return 'CC_ERROR';
  if (JSON.stringify(x.fp) === JSON.stringify(c.fp)) return 'EQUAL';
  if (JSON.stringify([...x.fp].sort()) === JSON.stringify([...c.fp].sort())) return 'ORDER';
  return 'SET';
}
function why(r, toastTarget) {
  if (r.outcome === 'ORDER') return 'ORDER';
  const xOnly = r.x.fp.filter(f => !r.c.fp.includes(f)), cOnly = r.c.fp.filter(f => !r.x.fp.includes(f));
  if (!toastTarget && !cOnly.length && xOnly.length && xOnly.every(f => f === '||||')) return 'TOAST';
  if (!cOnly.length && xOnly.length && xOnly.every(f => f.startsWith('|'))) return 'VIEW';
  return 'SET';
}

function verdict(it, rows) {
  if (it.skip) return { verdict: 'skip', reason: it.reason };
  if (rows.some(r => r.outcome === 'CC_ERROR')) return { verdict: 'invalid', error: rows.find(r => r.c.error).c.error };
  if (rows.some(r => r.outcome === 'XPATH_ERROR')) return { verdict: 'wrong', xpathError: rows.find(r => r.x.error).x.error };
  const toastTarget = /android\.widget\.Toast/.test(it.xpath);
  const bad = rows.filter(r => r.outcome !== 'EQUAL').map(r => ({ screen: r.screen, n: `${r.x.n}/${r.c.n}`, why: why(r, toastTarget),
    xOnly: r.x.fp.filter(f => !r.c.fp.includes(f)).slice(0, 3), cOnly: r.c.fp.filter(f => !r.x.fp.includes(f)).slice(0, 3) }));
  const left = bad.filter(b => b.why !== 'TOAST');
  const found = rows.some(r => r.x.n > 0);
  if (!left.length) return { verdict: found ? 'correct' : 'vacuous', screens: rows.length, ...(bad.length ? { excused: bad } : {}) };
  return { verdict: 'wrong', screens: rows.length, diffs: left };
}

function summarize(doc) {
  const res = {}, t = {};
  for (const it of items) {
    const rows = Object.values(doc.runs).filter(r => r.id === it.id);
    const v = verdict(it, rows);
    res[it.id] = { group: it.group, outcome: it.outcome, xpath: it.xpathOrig, classchain: it.ccOrig, ...v,
      xpathFound: Math.max(0, ...rows.map(r => r.x.n || 0)) };
    const k = `${it.group}|${it.outcome}`;
    (t[k] ||= {})[v.verdict] = (t[k][v.verdict] || 0) + 1;
    (t.all ||= {})[v.verdict] = (t.all[v.verdict] || 0) + 1;
  }
  doc.items = res;
  return t;
}

(async () => {
  const doc = fs.existsSync(OUT) && (args.includes('--resume') || args.includes('--summary'))
    ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { run, seed: SEED, runs: {} };
  const save = () => fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
  if (args.includes('--summary')) { console.log(summarize(doc)); save(); return; }
  const host = requirePower();
  const s = await Session.open();
  Object.assign(doc, { date: new Date().toISOString().slice(0, 10), host, device: device(), stack: stack(s) });
  const byScreen = new Map();
  for (const it of items) {
    if (it.skip) continue;
    for (const sc of screensOf.get(it.id)) {
      if (!byScreen.has(sc.name)) byScreen.set(sc.name, { sc, list: [] });
      byScreen.get(sc.name).list.push(it);
    }
  }
  const t0 = Date.now();
  try {
    for (const { sc, list } of byScreen.values()) {
      const todo = list.filter(it => !doc.runs[`${it.id}|${sc.name}`]);
      if (!todo.length) continue;
      await launch(sc);
      const cache = new Map();
      for (const it of todo) {
        const x = await lookup(s, cache, 'xpath', it.xpath);
        const c = await lookup(s, cache, CC, it.cc);
        const outcome = compare(x, c);
        doc.runs[`${it.id}|${sc.name}`] = { id: it.id, screen: sc.name, outcome, x, c };
      }
      save();
      console.log(`screen ${sc.name}: ${todo.length} items · ${((Date.now() - t0) / 6e4).toFixed(1)} min`);
    }
  } finally { save(); await s.close(); }
  console.log(summarize(doc));
  save();
})().catch(e => { console.error(e); process.exit(1); });
