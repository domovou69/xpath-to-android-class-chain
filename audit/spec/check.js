#!/usr/bin/env node
// Checks the S cases against reference/ without a device: every reference row is cited by a case, every cited row
// exists, ids are unique, a close case has a warning, an unsupported case a reason, chains and XPaths are well formed enough.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { CASES, K_CASES, REJECTED, FACTS } = require('./cases');
const { parseXPath } = require('../../lib/xpath');

function check() {
  const dir = path.join(__dirname, '..', '..', 'reference');
  const rows = new Set(fs.readdirSync(dir).flatMap(f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^\| ([A-Z]{2}-\d{2}) \|/gm)].map(m => m[1])));
  const errors = [], todo = [], cited = new Set(), ids = new Set();
  const S = [...CASES, ...K_CASES];
  for (const c of [...S, ...REJECTED, ...FACTS]) {
    const bad = m => errors.push(`${c.id}: ${m}`);
    if (ids.has(c.id)) bad('id used twice');
    ids.add(c.id);
    if (!c.refs?.length) bad('cites no reference row');
    for (const ref of c.refs || []) { cited.add(ref); if (!rows.has(ref)) bad(`unknown reference row ${ref}`); }
  }
  for (const c of S) {
    const bad = m => errors.push(`${c.id}: ${m}`);
    if (c.expect === 'unsupported') {
      if (!c.reason) bad('unsupported without a reason');
      if (c.chain) bad('unsupported with a chain');
      if (!['elements', 'nothing', 'error'].includes(c.finds)) bad(`finds: ${c.finds}`);
    } else {
      if (!c.chain) bad('no chain');
      if (c.expect === 'close' && (!c.warning || typeof c.first !== 'boolean')) bad('close without a warning or `first`');
      try { parseXPath(c.xpath); } catch (e) {
        // valid XPath that lib/xpath.js does not read yet is work for the converter stage, not an error of the case
        if (e.kind === 'unsupported') todo.push(`${c.id}: ${e.message}`); else bad(`the XPath does not parse: ${e.message}`);
      }
    }
    for (const chain of [c.chain, c.tried].filter(Boolean)) if (/^\/|\/$|undefined|aw\.|P:/.test(chain)) bad(`malformed chain ${chain}`);
  }
  for (const row of rows) if (!cited.has(row)) errors.push(`reference row ${row} has no case`);
  return { errors, todo, rows: rows.size, cases: S.length };
}

module.exports = { check };
if (require.main === module) {
  const { errors, todo, rows, cases } = check();
  for (const e of errors) console.error(e);
  for (const t of todo) console.log(`parser: ${t}`);
  console.log(`${cases} cases, ${rows} reference rows, ${errors.length} errors`);
  process.exit(errors.length ? 1 : 0);
}
