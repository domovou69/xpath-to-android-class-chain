// The scanner over the real files of the corpus projects (audit/corpus/fetch.js). Nothing is written.
//   node audit/scan-corpus.js <folder> [--list] [--save]
// Per language: locators found, changed, reported, skipped; files changed and files damaged. A file is damaged when it
// parses worse than before, when a second run would change it again, or when a new string is not where it was put.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { scanText, EXTENSIONS } = require('../lib/scanner');
const { loadParsers, GRAMMAR } = require('./parse');

const LANGUAGE = { '.java': 'Java', '.kt': 'Kotlin', '.py': 'Python', '.rb': 'Ruby', '.cs': 'C#', '.js': 'JS / TS', '.ts': 'JS / TS', '.tsx': 'JS / TS', '.jsx': 'JS / TS' };

async function main(root, flags) {
  const damage = await loadParsers();
  const rows = {}, why = {}, damaged = [];
  let files = 0, hints = 0;
  for (const rel of fs.readdirSync(root, { recursive: true }).sort()) {
    const ext = path.extname(rel).toLowerCase(), full = path.join(root, rel);
    if (!EXTENSIONS.has(ext) || !fs.statSync(full).isFile()) continue;
    const text = fs.readFileSync(full, 'utf8');
    files++;
    const { records, output } = scanText(text, ext, { loose: true });
    if (!records.length) continue;
    const row = rows[LANGUAGE[ext] || 'data'] ||= { files: 0, found: 0, change: 0, changeClose: 0, report: 0, skip: 0, changedFiles: 0, damaged: 0 };
    row.files++;
    for (const r of records) {
      const action = r.edit ? 'change' : r.blocked ? 'report' : 'skip', reason = (r.blocked || r.reason)?.message;
      row.found++;
      row[action]++;
      if (r.edit && r.status === 'close') row.changeClose++;
      if (r.hint) hints++;
      if (!r.edit) { const k = `${action}: ${reason}`; why[k] = (why[k] || 0) + 1; }
      if (flags.has('--list')) console.log(`${rel}:${r.line}\t${r.status}\t${action}\t${r.xpath.replace(/\s+/g, ' ')}\t${r.edit?.call?.to || ''}\t${r.edit?.string || r.locator || ''}\t${reason || r.warnings}${r.hint ? '\tHINT' : ''}`);
    }
    if (output === text) continue;
    row.changedFiles++;
    const again = scanText(output, ext, { loose: true }).records.some(r => r.edit);
    const lost = records.some(r => r.edit && !output.includes(r.edit.string));
    const bad = GRAMMAR[ext] ? damage(text, output, ext) : 'a language that must not be changed';
    if (bad || again || lost) { row.damaged++; damaged.push(`${rel}: ${bad || (again ? 'changed again by a second run' : 'a string is lost')}`); }
  }
  const result = { date: new Date().toISOString().slice(0, 10), files, languages: rows, hints, damaged: damaged.length, reasons: Object.fromEntries(Object.entries(why).sort((a, b) => b[1] - a[1])) };
  if (flags.has('--list')) return;
  console.log(JSON.stringify(result, null, 1));
  damaged.forEach(d => console.log('DAMAGED', d));
  if (flags.has('--save')) fs.writeFileSync(path.join(__dirname, 'corpus', 'scan.json'), `${JSON.stringify(result, null, 1)}\n`);
}

const [root, ...flags] = process.argv.slice(2);
if (!root) { console.error('usage: node audit/scan-corpus.js <folder> [--list] [--save]'); process.exit(1); }
main(path.resolve(root), new Set(flags));
