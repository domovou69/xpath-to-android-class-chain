#!/usr/bin/env node
// The scores of PLAN.md (v2): correct 1, close 0.5, wrong -1, invalid -1, missed 0, over the cases with an exact or
// close form. Wrong and invalid are what the device says: S from the stored runs; R is run on the device in stage 5, until
// then it has no wrong count and the labels of the frozen list are only compared.
//   node audit/score.js [--list]     --list: every R locator whose outcome differs from its label
'use strict';

const { convert } = require('../lib/converter');
const { judge } = require('./model');
const { CASES, K_CASES } = require('./spec/cases');
const { decodeEntry } = require('./corpus/decode');
const corpus = require('./corpus/android-locators.json');
const list = require('./corpus/r-list.json');
const runs = [require('./device/results/s.json'), require('./device/results/forms.json')].flatMap(d => Object.entries(d.runs));

const CREDIT = { exact: 1, close: 0.5, skip: 0, wrong: -1 };
const round = n => Math.round(n * 10) / 10;

// the start element of a case with `from`, as the scanner will pass it
const startOf = c => (c.from ? /([\w.]+)\)?(?:\[\d+\])?$/.exec(c.from)[1] : undefined);

// A stored run of a conversion: a difference a close warning does not cover is as wrong as one of an exact form; a toast
// is the README's limit
const isWrong = (r, v, toast) => v.outcome === 'CHAIN_ERROR' || (!!r.findElement && v.first === false) || (['SET', 'ORDER'].includes(v.outcome) && !toast && !!judge(r, v.xpath, v.chain));

// A conversion against the device runs of this XPath and chain: 'wrong' | 'not run' | the outcome
function onDevice(c, r) {
  if (r.outcome === 'skip') return 'skip';
  const ran = runs.filter(([, v]) => v.ran === [c.xpath, r.locator, c.from || ''].join(' ⇒ ')).map(([, v]) => v);
  if (!ran.length) return 'not run';
  return ran.some(v => isWrong(r, v, c.toast)) ? 'wrong' : r.outcome;
}

function score() {
  const s = { credit: 0, of: 0, wrong: [], missed: [], notRun: [] };
  for (const c of [...CASES, ...K_CASES]) {
    const got = onDevice(c, convert(c.xpath, { start: startOf(c) }));
    if (got === 'not run') s.notRun.push(c.id);
    if (got === 'wrong' || (c.expect === 'skip' && got !== 'skip')) s.wrong.push(c.id);
    if (c.expect === 'skip') continue;
    s.of++;
    s.credit += CREDIT[got] ?? 0;
    if (got === 'skip') s.missed.push(c.id);
  }
  const entries = new Map(corpus.map(e => [e.id, e]));
  const run = e => { const d = decodeEntry(e); return d ? convert(d.value, { placeholders: d.placeholders }) : { outcome: 'skip', reason: 'the literal is not read' }; };
  const R = { credit: 0, of: 0, missed: [], differ: [] };
  for (const row of list) {
    const r = run(entries.get(row.id));
    if (r.outcome !== row.best) R.differ.push({ id: row.id, label: row.best, outcome: r.outcome, why: r.reason || r.warnings.join('; ') || '', xpath: row.xpath });
    if (row.best === 'skip') continue;
    R.of++;
    R.credit += CREDIT[r.outcome];
    if (r.outcome === 'skip') R.missed.push(row.id);
  }
  const all = corpus.filter(e => ['xpath', 'xpath-dynamic'].includes(e.kind)).map(run);
  const n = o => all.filter(r => r.outcome === o).length;
  return {
    S: round(100 * s.credit / s.of), wrongS: s.wrong, missedS: s.missed, notRunS: s.notRun,
    R: round(100 * R.credit / R.of), missedR: R.missed, differ: R.differ,
    C: round(100 * (n('exact') + n('close')) / all.length), literals: { all: all.length, exact: n('exact'), close: n('close'), skip: n('skip') },
  };
}

module.exports = { score, startOf, isWrong };
if (require.main === module) {
  const { differ, ...t } = score();
  console.log(t);
  console.log(`${differ.length} R locators differ from their label`);
  if (process.argv.includes('--list')) for (const d of differ) console.log(`${d.id} ${d.label} → ${d.outcome} ${d.why}\n    ${d.xpath}`);
}
