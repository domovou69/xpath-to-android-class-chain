#!/usr/bin/env node
// The scores of PLAN.md (v2): correct 1, close 0.5, wrong -1, invalid -1, missed 0, over the cases with an exact or
// close form. Wrong and invalid are what the device says: S from the stored runs, R from the verdicts of the device fuzz
// (device/fuzz.js). A converted R locator without a current verdict is an error: notRunR, no R score, exit code 1. The
// labels of the frozen list are only compared.
//   node audit/score.js [--list]     --list: every R locator whose outcome differs from its label
'use strict';

const { convert } = require('../lib/converter');
const { judge } = require('./model');
const { CASES, K_CASES } = require('./spec/cases');
const { decodeEntry } = require('./corpus/decode');
const corpus = require('./corpus/android-locators.json');
const list = require('./corpus/r-list.json');
const fuzz = require('./device/results/fuzz.json');
const runs = [require('./device/results/s.json'), require('./device/results/forms.json')].flatMap(d => Object.entries(d.runs));

const CREDIT = { exact: 1, close: 0.5, unsupported: 0, wrong: -1 };
// results/s.json and the frozen list r-list.json were recorded with the word `skip`; it is read as `unsupported`, the files stay
const label = w => (w === 'skip' ? 'unsupported' : w);
const round = n => Math.round(n * 10) / 10;

// the start element of a case with `from`, as the scanner will pass it
const startOf = c => (c.from ? /([\w.]+)\)?(?:\[\d+\])?$/.exec(c.from)[1] : undefined);

// A stored run of a conversion: a difference a close warning does not cover is as wrong as one of an exact form; a toast
// is the README's limit
const isWrong = (r, v, toast) => v.outcome === 'CHAIN_ERROR' || (!!r.findElement && v.first === false) || (['SET', 'ORDER'].includes(v.outcome) && !toast && !!judge(r, v.xpath, v.chain));

// A conversion against the device runs of this XPath and chain: 'wrong' | 'not run' | the outcome
function onDevice(c, r) {
  if (r.status === 'unsupported') return 'unsupported';
  const ran = runs.filter(([, v]) => v.ran === [c.xpath, r.locator, c.from || ''].join(' ⇒ ')).map(([, v]) => v);
  if (!ran.length) return 'not run';
  return ran.some(v => isWrong(r, v, c.toast)) ? 'wrong' : r.status;
}

// A conversion of R against its item in results/fuzz.json: 'unsupported' | 'wrong' | the outcome | { not: why it proves nothing }
function onFuzz(item, r) {
  if (r.status === 'unsupported') return 'unsupported';
  if (!item) return { not: 'not in fuzz.json' };
  if (item.locator !== r.locator) return { not: 'the locator changed' };
  if (item.outcome !== r.status || (r.status === 'close' && item.findElement !== r.findElement)) return { not: 'the outcome changed' };
  return item.verdict === 'wrong' ? 'wrong' : item.verdict === 'confirmed' ? r.status : { not: item.verdict };
}

function score() {
  const s = { credit: 0, of: 0, wrong: [], missed: [], notRun: [] };
  for (const c of [...CASES, ...K_CASES]) {
    const got = onDevice(c, convert(c.xpath, { start: startOf(c) }));
    if (got === 'not run') s.notRun.push(c.id);
    if (got === 'wrong' || (c.expect === 'unsupported' && got !== 'unsupported')) s.wrong.push(c.id);
    if (c.expect === 'unsupported') continue;
    s.of++;
    s.credit += CREDIT[got] ?? 0;
    if (got === 'unsupported') s.missed.push(c.id);
  }
  const entries = new Map(corpus.map(e => [e.id, e]));
  const run = e => { const d = decodeEntry(e); return d ? convert(d.value, { placeholders: d.placeholders }) : { status: 'unsupported', reason: { message: 'the literal is not read' } }; };
  const items = new Map(Object.values(fuzz.items).flatMap(i => i.ids.map(id => [id, i])));
  const R = { credit: 0, of: 0, wrong: [], missed: [], notRun: [], differ: [] };
  for (const row of list) {
    const r = run(entries.get(row.id)), got = onFuzz(items.get(row.id), r);
    if (got.not) R.notRun.push(`${row.id}: ${got.not}`);
    if (got === 'wrong') R.wrong.push(row.id);
    if (r.status !== label(row.best)) R.differ.push({ id: row.id, label: label(row.best), outcome: r.status, why: r.reason?.message || r.warnings.join('; ') || '', xpath: row.xpath });
    if (label(row.best) === 'unsupported') continue;
    R.of++;
    R.credit += CREDIT[got] ?? 0;
    if (r.status === 'unsupported') R.missed.push(row.id);
  }
  const all = corpus.filter(e => ['xpath', 'xpath-dynamic'].includes(e.kind)).map(run);
  const n = o => all.filter(r => r.status === o).length;
  return {
    S: round(100 * s.credit / s.of), wrongS: s.wrong, missedS: s.missed, notRunS: s.notRun,
    R: R.notRun.length ? null : round(100 * R.credit / R.of), wrongR: R.wrong, missedR: R.missed, notRunR: R.notRun, differ: R.differ,
    C: round(100 * (n('exact') + n('close')) / all.length), literals: { all: all.length, exact: n('exact'), close: n('close'), unsupported: n('unsupported') },
  };
}

module.exports = { score, startOf, isWrong, onFuzz };
if (require.main === module) {
  const { differ, notRunR, ...t } = score();
  console.log(t);
  if (notRunR.length) {
    console.error(`R has no score: ${notRunR.length} converted locators without a current device verdict (${notRunR.slice(0, 5).join('; ')}). Run: node audit/device/fuzz.js --resume`);
    process.exitCode = 1;
  }
  console.log(`${differ.length} R locators differ from their label`);
  if (process.argv.includes('--list')) for (const d of differ) console.log(`${d.id} ${d.label} → ${d.outcome} ${d.why}\n    ${d.xpath}`);
}
