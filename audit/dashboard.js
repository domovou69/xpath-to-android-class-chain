#!/usr/bin/env node
// Builds the dashboard page (docs/agent-workflow-plan.md, "Dashboard") from GitHub, tasks/*.json and docs/known-issues.md.
//   node audit/dashboard.js [out.html]     default: _dashboard/index.html
// The page is a view: nothing here is a source of truth. The dashboard skill publishes the file.
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PROMPT_MODEL = 'Model: Opus 5.6, effort low.';
const run = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const git = (...args) => run('git', ['-c', 'core.quotePath=false', ...args]);
const gh = (...args) => JSON.parse(run('gh', args));
const lines = s => s.split('\n').filter(Boolean);
const isTask = f => /^tasks\/[^/]+\.json$/.test(f);

// ---- reading

// Every row of a priority table, wherever it stands in the file.
function backlog(markdown) {
    return markdown.split('\n').filter(l => /^\|\s*P[123]\s*\|/.test(l)).map(l => {
        const [priority, title, item, seen, when] = l.split(/(?<!\\)\|/).slice(1, -1).map(c => c.trim().replace(/\\\|/g, '|'));
        return { priority, title, item, seen, when };
    }).sort((a, b) => a.priority.localeCompare(b.priority));
}

// A number that cannot be read is null (shown as "?"), never 0.
function scores(markdown) {
    const row = name => markdown.split('\n').find(l => new RegExp(`^\\| ${name} \\| [\\d.]+ \\|`).test(l)) || '';
    const wrong = ['S', 'R'].map(n => row(n).match(/(\d+) wrong/));
    const converted = row('C').match(/^\| C \| ([\d.]+) \|/);
    return { wrong: wrong.every(Boolean) ? wrong.reduce((sum, m) => sum + Number(m[1]), 0) : null, converted: converted ? converted[1] : null };
}

function checks(rollup) {
    const state = c => c.conclusion || c.state || c.status;
    const failed = (rollup || []).filter(c => /FAILURE|ERROR|CANCELLED|TIMED_OUT|ACTION_REQUIRED/.test(state(c))).map(c => c.name || c.context);
    if (failed.length) return { ok: false, text: `${failed.join(', ')} red` };
    if (!rollup || !rollup.length) return { ok: false, text: 'no checks' };
    if (rollup.some(c => !/SUCCESS|SKIPPED|NEUTRAL/.test(state(c)))) return { ok: false, text: 'checks running' };
    return { ok: true, text: 'merge' };
}

// The stages of /issue, from what a branch holds. A task file exists only after reproduce and criteria.
function stages(task, changed, hasPr) {
    const done = [true, true, changed.some(f => !f.startsWith('tasks/')), Boolean(task.verifier), hasPr];
    const current = done.indexOf(false);
    return ['reproduce', 'criteria', 'fix', 'verify', 'PR'].map((name, i) => ({ name, state: done[i] ? 'done' : i === current ? 'now' : 'todo' }));
}

function parseTask(file, source) {
    try {
        return { file, ...JSON.parse(source) };
    } catch {
        return { file, title: file, status: 'unreadable task file', criteria: [] };
    }
}

// Tasks of local branches that have no finished pull request; an open one brings its task into "needs you".
function branchTasks(pulls) {
    const found = [];
    for (const branch of lines(git('for-each-ref', '--format=%(refname:short)', 'refs/heads'))) {
        const pr = pulls.find(p => p.headRefName === branch);
        if (branch === 'main' || (pr && pr.state !== 'OPEN')) continue;
        const changed = lines(git('diff', '--name-only', `origin/main...${branch}`));
        for (const file of lines(git('diff', '--name-only', '--diff-filter=AM', `origin/main...${branch}`, '--', 'tasks'))) {
            if (isTask(file)) found.push({ branch, pr, changed, task: parseTask(file, git('show', `${branch}:${file}`)) });
        }
    }
    return found;
}

function collect() {
    git('fetch', '-q', 'origin');
    const repo = gh('repo', 'view', '--json', 'url,nameWithOwner');
    const pulls = gh('pr', 'list', '--state', 'all', '--limit', '500', '--json', 'number,title,state,url,headRefName,mergedAt,closedAt,files');
    const open = gh('pr', 'list', '--state', 'open', '--limit', '100', '--json', 'number,statusCheckRollup');
    const releases = gh('release', 'list', '--limit', '1', '--json', 'tagName,publishedAt');
    const ci = gh('run', 'list', '--branch', 'main', '--workflow', 'test.yml', '--limit', '1', '--json', 'status,conclusion,url');
    const onMain = file => git('show', `origin/main:${file}`);
    const tasks = lines(git('ls-tree', '--name-only', 'origin/main', 'tasks/')).filter(isTask).map(f => parseTask(f, onMain(f)));
    return {
        repo, pulls, open, release: releases[0], ci: ci[0], tasks, branches: branchTasks(pulls),
        backlog: onMain('docs/known-issues.md'), results: onMain('docs/results.md'),
    };
}

// ---- the page's data

function model(d, now) {
    const taskLink = t => `${d.repo.url}/blob/main/${t.file}`;
    const needs = [];
    const inProgress = [];
    for (const p of d.pulls.filter(p => p.state === 'OPEN')) {
        const verdict = checks((d.open.find(o => o.number === p.number) || {}).statusCheckRollup);
        const own = d.branches.find(b => b.pr && b.pr.number === p.number);
        const status = own && own.task.status;
        needs.push({
            label: `PR #${p.number}`, title: p.title, url: p.url, task: own && own.task,
            action: status && status !== 'done' ? `${status}, ${verdict.text}` : verdict.text,
            state: verdict.ok && (!status || status === 'done') ? 'ok' : verdict.text === 'checks running' ? 'wait' : 'bad',
        });
    }
    for (const b of d.branches.filter(b => !b.pr)) {
        const row = { label: b.branch, title: b.task.title, task: b.task };
        if (b.task.status === 'in progress') inProgress.push({ ...row, stages: stages(b.task, b.changed, false) });
        else needs.push({ ...row, action: `${b.task.status}, no pull request`, state: 'bad' });
    }

    const history = d.pulls.filter(p => p.state !== 'OPEN').map(p => {
        const task = d.tasks.find(t => (p.files || []).some(f => f.path === t.file));
        return {
            label: `PR #${p.number}`, title: p.title, url: p.url, date: (p.mergedAt || p.closedAt || '').slice(0, 10), at: p.mergedAt || p.closedAt,
            action: p.state === 'MERGED' ? task ? task.status : 'merged' : 'closed',
            task, taskUrl: task && p.state === 'MERGED' ? taskLink(task) : undefined,
        };
    }).sort((a, b) => String(b.at).localeCompare(String(a.at)));

    const merged = history.find(h => h.action !== 'closed');
    const release = d.release;
    const last = release && (!merged || release.publishedAt > merged.at) ? `${release.tagName} released` : merged ? `${merged.label} ${merged.title}` : 'nothing yet';
    const next = needs.length ? `look at ${needs[0].label}` : inProgress.length ? `finish ${inProgress[0].label}` : 'nothing waits: start an issue or an idea';
    const ci = !d.ci ? { text: 'CI ?', state: 'wait' }
        : d.ci.status !== 'completed' ? { text: 'CI running', state: 'wait', url: d.ci.url }
            : d.ci.conclusion === 'success' ? { text: 'CI green', state: 'ok', url: d.ci.url }
                : { text: 'CI red', state: 'bad', url: d.ci.url };
    return {
        updated: now.toISOString(), repo: d.repo, version: release ? release.tagName : 'no release', ci, ...scores(d.results),
        last, next, needs, inProgress, backlog: backlog(d.backlog), history, promptModel: PROMPT_MODEL,
    };
}

// ---- the page

function render(data) {
    const json = JSON.stringify(data).split(os.homedir()).join('~').replace(/</g, '\\u003c');
    return fs.readFileSync(path.join(__dirname, 'dashboard.html'), 'utf8').replace('"__DATA__"', () => json);
}

if (require.main === module) {
    const out = path.resolve(process.argv[2] || path.join(ROOT, '_dashboard', 'index.html'));
    const data = model(collect(), new Date());
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, render(data));
    console.log(`${out}: needs you ${data.needs.length}, in progress ${data.inProgress.length}, backlog ${data.backlog.length}, history ${data.history.length}, ${data.ci.text}, wrong ${data.wrong ?? '?'}, converted ${data.converted ?? '?'} %`);
}

module.exports = { backlog, scores, checks, stages, model, render };
