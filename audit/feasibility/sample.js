#!/usr/bin/env node
// Draws the pilot sample: 100 XPaths from audit/llm/uiselector-key.json (from xpath-to-uiselector), stratified by group
// (S edge cases, R real-world) and by the UiSelector converter's outcome (exact / close / skip). Skips are drawn more
// often than their share, since the forms UiSelector cannot express are where class chain may add something.
// Within a stratum: round-robin over projects (R) after a seeded shuffle, so one project cannot fill it.
//   node audit/feasibility/sample.js   → audit/feasibility/llm-pilot/input.json ({ id, xpath }), audit/feasibility/llm-pilot/key.json (+ group, ref, outcome)
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const QUOTA = { 'S|exact': 12, 'S|close': 4, 'S|skip': 10, 'R|exact': 40, 'R|close': 8, 'R|skip': 26 };
const SEED = 'class-chain-stage0';

// seeded PRNG (mulberry32 over a string hash)
let h = 1779033703;
for (const c of SEED) h = Math.imul(h ^ c.charCodeAt(0), 3432918353), h = (h << 13) | (h >>> 19);
let a = h >>> 0;
const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = x => { for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };

const key = JSON.parse(fs.readFileSync(path.join(__dirname, '../llm/uiselector-key.json'), 'utf8'));
const outcome = v => (v.converter.uiselector ? (v.converter.warning ? 'close' : 'exact') : 'skip');
const strata = {};
for (const [id, v] of Object.entries(key)) (strata[`${v.group}|${outcome(v)}`] ||= []).push({ id, ...v });

const picked = [];
for (const [s, n] of Object.entries(QUOTA)) {
  const byProject = new Map();
  for (const it of shuffle(strata[s])) {
    const p = it.project || 'S';
    if (!byProject.has(p)) byProject.set(p, []);
    byProject.get(p).push(it);
  }
  const queues = shuffle([...byProject.values()]);
  const out = [];
  while (out.length < n && queues.some(q => q.length)) for (const q of queues) if (q.length && out.length < n) out.push(q.shift());
  picked.push(...out);
}
picked.sort((x, y) => x.id.localeCompare(y.id));

const dir = path.join(__dirname, 'llm-pilot');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'input.json'), JSON.stringify(picked.map(({ id, xpath }) => ({ id, xpath })), null, 1) + '\n');
fs.writeFileSync(path.join(dir, 'key.json'), JSON.stringify(Object.fromEntries(picked.map(it =>
  [it.id, { group: it.group, ref: it.ref, project: it.project || null, outcome: outcome(it), xpath: it.xpath, uiselector: it.converter.uiselector || null }])), null, 1) + '\n');
const count = {};
for (const it of picked) count[`${it.group}|${outcome(it)}`] = (count[`${it.group}|${outcome(it)}`] || 0) + 1;
console.log(picked.length, count, 'projects:', new Set(picked.map(it => it.project).filter(Boolean)).size);
