#!/usr/bin/env node
// Upstream watch: is the npm latest of appium or appium-uiautomator2-driver newer than the version pinned in
// package.json (the one the results of this repository are valid for)? If so, opens one issue with the follow-up
// checklist; an open issue with the same title is not duplicated. No LLM, no secrets beyond the workflow token.
//   node audit/upstream/check.js            → prints the decision, creates the issue (needs `gh` and GH_TOKEN)
//   DRY_RUN=1 node audit/upstream/check.js  → prints the issue instead of creating it
// In GitHub Actions the same text goes to the run's Summary page (GITHUB_STEP_SUMMARY).
// Test hooks: LATEST_JSON (file: { "<package>": { version, dependencies } }) replaces the npm registry,
// OPEN_ISSUES_JSON (file: [{ title }]) replaces `gh issue list`.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const WATCHED = ['appium', 'appium-uiautomator2-driver'];
const LABEL = 'upstream';
const REPO = 'https://github.com/appium';

const num = v => String(v).split(/[-+]/)[0].split('.').map(Number);
function isNewer(a, b) {
  const x = num(a), y = num(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

// pinned: { pkg: version }, latest: { pkg: { version, dependencies } }, openTitles: string[]
function plan(pinned, latest, openTitles, pinnedServer) {
  const changes = WATCHED.filter(p => isNewer(latest[p].version, pinned[p])).map(p => ({ pkg: p, from: pinned[p], to: latest[p].version }));
  if (!changes.length) return { action: 'none', reason: 'pinned versions are the latest' };
  const title = 'Upstream: ' + changes.map(c => `${c.pkg} ${c.to}`).join(', ');
  if (openTitles.includes(title)) return { action: 'skip', reason: 'an open issue has this title', title };
  const driver = latest['appium-uiautomator2-driver'];
  const server = String((driver.dependencies || {})['appium-uiautomator2-server'] || '').replace(/^[\^~]/, '');
  const body = [
    'New npm latest since the versions pinned in `package.json` and [docs/environment.md](docs/environment.md):',
    '', ...changes.map(c => `- \`${c.pkg}\` ${c.from} → **${c.to}**`), '',
    '## Check (workflow: docs/workflow.md, Watch → Analyse → Check)', '',
    server && pinnedServer && server !== pinnedServer
      ? `- [ ] UiAutomator2 server ${pinnedServer} → **${server}** (pinned by the drivers). Compare the watched folders \`utils/classchain/\`, \`utils/predicate/\`, the attribute reads and the page source: ${REPO}/appium-android/compare/appium-uiautomator2-server@${pinnedServer}...appium-uiautomator2-server@${server}`
      : `- [ ] The server pinned by the latest driver is \`${server || 'unknown'}\` (same as now: ${pinnedServer || 'unknown'}). Look for changes in the driver's own docs and code only.`,
    `- [ ] New conversions the release makes possible: ${REPO}/appium-uiautomator2-driver/releases`,
    '- [ ] .NET client: does a release know `-android class chain` yet? https://github.com/appium/dotnet-client/releases',
    '- [ ] Then re-run the device runs on the new stack and update `package.json` and `docs/environment.md`.',
  ].join('\n');
  return { action: 'open', title, body, changes };
}

// One line per watched package, printed on every run, so that a run with nothing new shows what it compared.
const versionLines = (pinned, latest) => WATCHED.map(p =>
  `${p}: pinned ${pinned[p]}, latest ${latest[p].version}: ${isNewer(latest[p].version, pinned[p]) ? 'newer release' : 'no newer release'}`);

async function latestOf(pkg, v = 'latest') {
  const r = await fetch(`https://registry.npmjs.org/${pkg}/${v}`);
  if (!r.ok) throw new Error(`npm registry: ${pkg} → HTTP ${r.status}`);
  return r.json();
}

async function main() {
  const root = path.join(__dirname, '../..');
  const dev = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).devDependencies;
  const pinned = Object.fromEntries(WATCHED.map(p => [p, dev[p]]));
  if (WATCHED.some(p => !/^\d+\.\d+\.\d+/.test(pinned[p] || ''))) throw new Error('package.json must pin an exact version of ' + WATCHED.join(' and '));
  const latest = process.env.LATEST_JSON
    ? JSON.parse(fs.readFileSync(process.env.LATEST_JSON, 'utf8'))
    : Object.fromEntries(await Promise.all(WATCHED.map(async p => [p, await latestOf(p)])));
  const drv = 'appium-uiautomator2-driver';
  const pinnedMeta = process.env.LATEST_JSON ? latest[`${drv}@${pinned[drv]}`] : await latestOf(drv, pinned[drv]);
  const pinnedServer = String(((pinnedMeta || {}).dependencies || {})['appium-uiautomator2-server'] || '').replace(/^[\^~]/, '');
  const dry = !!process.env.DRY_RUN;
  const openTitles = process.env.OPEN_ISSUES_JSON
    ? JSON.parse(fs.readFileSync(process.env.OPEN_ISSUES_JSON, 'utf8')).map(i => i.title)
    : dry && !process.env.GH_TOKEN ? []
    : JSON.parse(execFileSync('gh', ['issue', 'list', '--label', LABEL, '--state', 'open', '--json', 'title', '--limit', '100'], { encoding: 'utf8' })).map(i => i.title);
  const d = plan(pinned, latest, openTitles, pinnedServer);
  const lines = versionLines(pinned, latest);
  const decision = `${d.action}: ${d.reason || d.title}`;
  const body = d.action === 'open' && dry ? '\n' + d.body + '\n' : '';
  console.log([...lines, decision].join('\n') + '\n' + body);
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Upstream schedule\n\n${lines.map(l => `- ${l}`).join('\n')}\n\n**${decision}**\n${body}`);
  }
  if (d.action !== 'open' || dry) return;
  execFileSync('gh', ['label', 'create', LABEL, '--color', 'ededed', '--description', 'A new upstream release to check', '--force'], { stdio: 'inherit' });
  execFileSync('gh', ['issue', 'create', '--title', d.title, '--label', LABEL, '--body', d.body], { stdio: 'inherit' });
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { plan, isNewer, versionLines };
