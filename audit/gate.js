#!/usr/bin/env node
// The gate of a pull request: compares two commits and reads the task files (docs/agent-workflow-plan.md, "Gate").
//   node audit/gate.js [--base origin/main] [--judge-ok]     exit code 1 when a check is red
// It judges commits, not the working tree. CI runs the copy of the target branch. The file stands alone (no require of
// the repository), because that copy lies outside of it.
'use strict';

const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');

const JUDGE = ['test', 'contract', 'audit/score.js', 'audit/model.js', 'audit/spec', 'audit/corpus', 'audit/device', 'audit/gate.js', '.github/workflows'];
const MAX = 64 * 1024 * 1024;
const git = (...args) => execFileSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: MAX, stdio: ['ignore', 'pipe', 'pipe'] });
const lines = s => s.split('\n').filter(Boolean);
const text = v => typeof v === 'string' && v.trim() !== '';

// ---- task files

// What is fixed by the first commit of a task file
const promise = t => ({ problem: t.problem, criteria: t.criteria, outOfScope: t.outOfScope });

// The problems of a task file; `first` is the file as it was first committed
function checkTask(task, first) {
  const bad = [];
  if (!task || typeof task !== 'object' || Array.isArray(task)) return ['not an object'];
  if (!text(task.problem)) bad.push('no problem');
  if (!Array.isArray(task.outOfScope)) bad.push('outOfScope is not a list');
  const criteria = Array.isArray(task.criteria) ? task.criteria : [];
  if (!criteria.length && task.status !== 'blocked') bad.push('no criteria');
  const ids = criteria.map(c => c?.id);
  if (new Set(ids).size !== ids.length) bad.push('two criteria have the same id');
  const results = criteria.map(c => {
    if (!text(c?.id) || !text(c.text) || !text(c.command)) { bad.push(`criterion ${c?.id}: id, text and command are needed`); return undefined; }
    const e = task.evidence?.[c.id];
    if (!['pass', 'fail', 'not checked'].includes(e?.result)) bad.push(`criterion ${c.id}: no evidence with a result (pass, fail, not checked)`);
    else if (!text(e.output)) bad.push(`criterion ${c.id}: "${e.result}" without the output of the command or the reason`);
    return e?.result;
  });
  for (const id of Object.keys(task.evidence || {})) if (!ids.includes(id)) bad.push(`evidence for an unknown criterion ${id}`);
  const passed = results.filter(r => r === 'pass').length, all = results.length > 0 && passed === results.length;
  const open = criteria.filter((c, i) => results[i] !== 'pass').map(c => c?.id).join(', ');
  if (task.status === 'done') { if (!all) bad.push(`status is done, but these criteria are not "pass": ${open || 'none exist'}`); }
  else if (task.status === 'partial') { if (all || !passed) bad.push(`status is partial, but ${passed} of ${results.length} criteria pass`); }
  else if (task.status === 'blocked') {
    if (all) bad.push('status is blocked, but every criterion passes');
    if (!text(task.tried) || !text(task.missing)) bad.push('status is blocked: "tried" and "missing" are needed');
  } else bad.push(`status is ${JSON.stringify(task.status)}, not done, partial or blocked`);
  if (first && !isDeepStrictEqual(promise(task), promise(first))) bad.push('problem, criteria or outOfScope differ from the first commit of the file');
  return bad;
}

const readTask = (commit, file) => { try { return JSON.parse(git('show', `${commit}:${file}`)); } catch { return undefined; } };
const inTree = (commit, file) => git('ls-tree', '--name-only', commit, '--', file) !== '';

function tasks(base, head) {
  const red = [];
  const isTask = f => /^tasks\/.*\.json$/.test(f);
  // the log as well as the diff: a file that was added and removed again in the pull request is only in the log
  const log = lines(git('log', '--format=', '--name-only', '--no-renames', `${base}..${head}`, '--', 'tasks'));
  const files = [...new Set([...log, ...lines(git('diff', '--name-only', '--no-renames', base, head, '--', 'tasks'))])].filter(isTask);
  for (const f of files) {
    if (!inTree(head, f)) { red.push(`${f}: removed or renamed`); continue; }
    const task = readTask(head, f);
    if (!task) { red.push(`${f}: not valid JSON`); continue; }
    let from = base;
    if (!inTree(base, f)) {
      from = lines(git('log', '--reverse', '--topo-order', '--diff-filter=A', '--no-renames', '--format=%H', `${base}..${head}`, '--', f))[0] || head;
      const before = [...new Set(lines(git('log', '--format=', '--name-only', `${base}..${from}`, '--', '.', ':!tasks')))];
      if (before.length) red.push(`${f}: committed together with or after other changes (${before.slice(0, 3).join(', ')}); the criteria come first`);
    }
    const first = readTask(from, f);
    if (!first) red.push(`${f}: its first commit is not valid JSON`);
    red.push(...checkTask(task, first).map(m => `${f}: ${m}`));
  }
  return { red, ok: files.length ? `${files.length} task file(s)` : 'no task file changed' };
}

// ---- judge files

function judgeFiles(base, head) {
  const red = [];
  for (const l of lines(git('diff', '--numstat', '--no-renames', base, head, '--', ...JUDGE))) {
    const [, removed, file] = l.split('\t');
    if (removed === '0') continue;
    const old = lines(git('diff', '--no-renames', '-U0', '--no-color', base, head, '--', file)).filter(x => x.startsWith('-') && !x.startsWith('--- '));
    red.push(`${file}: ${removed} line(s) removed or changed${old.slice(0, 3).map(x => `\n      ${x.slice(0, 150)}`).join('')}`);
  }
  return red;
}

// ---- tests

const SWITCH = /\b(?:test|it|describe|suite|t|ctx|context)\.(?:skip|only|todo)\b|[{,]\s*(?:(?:skip|only|todo)\s*[,}]|(['"]?)(?:skip|only|todo)\1\s*:(?!\s*(?:0|false)\b))/;

function newSwitches(base, head) {
  const red = [];
  let file;
  for (const l of lines(git('diff', '--no-renames', '-U0', '--no-color', base, head, '--', 'test/*.js'))) {
    if (l.startsWith('+++ ')) file = l.slice(6);
    else if (l.startsWith('+') && SWITCH.test(l)) red.push(`${file}: new skip, only or todo: ${l.slice(1).trim().slice(0, 120)}`);
  }
  return red;
}

function runTests(dir) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap'], { cwd: dir, env, encoding: 'utf8', maxBuffer: MAX });
  const n = k => Number([...r.stdout.matchAll(new RegExp(`^# ${k} (\\d+)$`, 'gm'))].at(-1)?.[1] ?? NaN);
  const names = [...r.stdout.matchAll(/^ *(?:not )?ok \d+ - (.*?)(?: # (?:SKIP|TODO).*)?$/gm)].map(m => m[1]);
  return { tests: n('tests'), skipped: n('skipped'), todo: n('todo'), fail: n('fail') + n('cancelled'), names };
}

function tests(was, now) {
  const red = [];
  if (!(now.tests >= was.tests)) red.push(`${was.tests} → ${now.tests} tests; gone: ${was.names.filter(x => !now.names.includes(x)).slice(0, 5).join('; ') || '?'}`);
  if (!(now.skipped <= was.skipped)) red.push(`skipped: ${was.skipped} → ${now.skipped}`);
  if (!(now.todo <= was.todo)) red.push(`todo: ${was.todo} → ${now.todo}`);
  if (now.fail !== 0) red.push(`${now.fail} test(s) fail`);
  return { red, ok: `${was.tests} → ${now.tests} tests, skipped ${now.skipped}` };
}

// ---- score

function score(dir) {
  const r = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require("./audit/score").score()))'], { cwd: dir, encoding: 'utf8', maxBuffer: MAX });
  try { return JSON.parse(r.stdout); } catch { return { error: (r.stderr || '').split('\n').find(l => /Error/.test(l)) || 'no result' }; }
}

// `same()`: the score of the new code on the old cases and corpus. A new case with a close form lowers S and a new project
// in the corpus can lower C, without any change for the worse.
function scores(was, now, same) {
  if (was.error || now.error) return { red: [`audit/score.js gives no result: ${was.error || now.error}`] };
  const red = [], id = x => x.split(':')[0];
  for (const k of ['wrongS', 'missedS', 'notRunS', 'wrongR', 'missedR', 'notRunR']) {
    const old = new Set(was[k].map(id)), more = now[k].filter(x => !old.has(id(x)));
    if (more.length) red.push(`${k}: ${more.length} new (${more.slice(0, 5).join('; ')})`);
  }
  const falls = (a, b) => a !== null && !(b !== null && b >= a);
  let other;
  for (const k of ['S', 'R', 'C']) if (falls(was[k], now[k])) {
    other ??= same();
    if (other.error || falls(was[k], other[k])) red.push(`${k}: ${was[k]} → ${now[k] ?? 'no score'}`);
  }
  return { red, ok: ['S', 'R', 'C'].map(k => `${k} ${was[k]} → ${now[k]}`).join(', ') };
}

// ----

function main(argv) {
  const at = argv.indexOf('--base'), judgeOk = argv.includes('--judge-ok');
  const head = git('rev-parse', 'HEAD').trim();
  const base = git('merge-base', at < 0 ? 'origin/main' : argv[at + 1], head).trim();
  process.chdir(git('rev-parse', '--show-toplevel').trim());
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const tree = (name, commit) => {
    const dir = path.join(tmp, name);
    git('clone', '--quiet', '--shared', '--no-checkout', '.', dir); // a repository: one test lists the files of git
    git('-C', dir, 'checkout', '--quiet', '--detach', commit);
    return dir;
  };
  let red = 0;
  const show = (name, r, accepted) => {
    const bad = r.red.length && !accepted;
    if (bad) red++;
    console.log(`${bad ? 'RED  ' : 'green'} ${name}: ${r.red.length ? (accepted ? 'accepted with the label judge-ok' : 'see below') : r.ok}`);
    for (const m of r.red) console.log(`    - ${m}`);
  };
  try {
    const old = tree('base', base), now = tree('head', head);
    console.log(`gate: ${base.slice(0, 7)} → ${head.slice(0, 7)}`);
    show('score', scores(score(old), score(now), () => {
      const mixed = tree('mixed', head);
      for (const d of ['audit/spec', 'audit/corpus']) {
        fs.rmSync(path.join(mixed, d), { recursive: true, force: true });
        fs.cpSync(path.join(old, d), path.join(mixed, d), { recursive: true });
      }
      return score(mixed);
    }));
    const t = tests(runTests(old), runTests(now));
    t.red.push(...newSwitches(base, head));
    show('tests', t);
    show('judge files', { red: judgeFiles(base, head), ok: 'nothing removed or changed' }, judgeOk);
    show('tasks', tasks(base, head));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (red) process.exitCode = 1;
}

module.exports = { checkTask, scores, tests, SWITCH };
if (require.main === module) main(process.argv.slice(2));
