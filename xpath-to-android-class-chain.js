#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { scanPath } = require('./lib/scanner');

const USAGE = `xpath-to-android-class-chain: rewrites Appium XPath locators as Android class chains

  xpath-to-android-class-chain <file-or-folder> [flags]

Without flags it shows what would change and writes nothing. Java, Kotlin, Python and Ruby files are rewritten, the call
and the string; C#, JavaScript, TypeScript and data files are only reported, with the class chain ready.

  --write     save the changes in place; run it on a clean git tree
  --exact     change only the locators that are exact; close ones are reported
  --json      print the report as JSON
  --help      show this help
  --version   show the version

Every locator is one of
  exact   the class chain finds the same elements in the same order
  close   it can differ, the warning says how
  skip    no class chain finds the same elements, the reason says why

Exit code: 0 done, 1 wrong arguments, 2 some files could not be read or written.`;

const FLAGS = new Set(['--write', '--exact', '--json', '--help', '-h', '--version']);

function fail(message) {
  console.error(`${message}\nRun with --help to see the usage.`);
  process.exit(1);
}

function text({ files, records, errors }, write) {
  const out = [];
  let file = null;
  for (const r of records) {
    if (r.file !== file) { file = r.file; out.push('', file); }
    out.push(`  ${r.line}  ${r.outcome}${{ change: '', report: ', not changed', skip: '' }[r.action]}`);
    out.push(r.action === 'change' ? `    - ${r.strategy}  ${r.xpath}` : `    ${r.xpath}`);
    if (r.action === 'change') out.push(`    + ${r.newStrategy}  ${r.newText}`);
    else if (r.classChain) out.push(`    class chain: ${r.classChain}`);
    for (const w of r.warnings || []) out.push(`    warning: ${w}`);
    if (r.reason) out.push(`    reason: ${r.reason}`);
    if (r.hint) out.push(`    hint: ${r.hint}`);
  }
  const { exact, close, report, skip } = count(records);
  out.push('', `${files} files read, ${records.length} XPath locators found`,
    `  ${write ? 'changed' : 'would change'}: ${exact + close} (exact ${exact}, close ${close})`,
    `  class chain only in this report: ${report}`, `  skipped: ${skip}`);
  if (!write && exact + close) out.push('Nothing was written. Add --write to save the changes.');
  for (const e of errors) out.push(`not processed: ${e.file}: ${e.error}`);
  return out.join('\n').trimStart();
}

const count = records => {
  const n = { exact: 0, close: 0, report: 0, skip: 0 };
  for (const r of records) n[r.action === 'change' ? r.outcome : r.action]++;
  return n;
};

function main(argv) {
  const flags = new Set(argv.filter(a => a.startsWith('-'))), paths = argv.filter(a => !a.startsWith('-'));
  if (flags.has('--help') || flags.has('-h')) { console.log(USAGE); return; }
  if (flags.has('--version')) { console.log(require('./package.json').version); return; }
  const unknown = [...flags].filter(f => !FLAGS.has(f));
  if (unknown.length) fail(`Unknown flag: ${unknown.join(', ')}`);
  if (paths.length !== 1) fail(paths.length ? 'Only one file or folder at a time.' : 'Name the file or folder with the tests.');
  if (!fs.existsSync(paths[0])) fail(`Not found: ${paths[0]}`);

  const write = flags.has('--write');
  const result = scanPath(paths[0], { write, exact: flags.has('--exact') });
  console.log(flags.has('--json') ? JSON.stringify({ mode: write ? 'write' : 'preview', summary: count(result.records), ...result }, null, 2) : text(result, write));
  if (result.errors.length) process.exitCode = 2;
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { convert: require('./lib/converter').convert, ...require('./lib/scanner') };
