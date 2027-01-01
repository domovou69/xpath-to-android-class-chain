#!/usr/bin/env node
// SessionStart hook: the state of the repository. Changes nothing (only `git fetch`) and never blocks, also offline.
'use strict';

const { execFileSync } = require('node:child_process');

const run = (cmd, ...args) => {
  try {
    return execFileSync(cmd, args, { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), encoding: 'utf8', timeout: 6000, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trimEnd();
  } catch { return undefined; }
};
const json = s => { try { return JSON.parse(s); } catch { return undefined; } };

try {
  const out = [];
  const fetched = run('git', 'fetch', '--quiet', 'origin') !== undefined;
  const branch = run('git', 'branch', '--show-current') || '(detached)';
  const [behind, ahead] = (run('git', 'rev-list', '--left-right', '--count', 'origin/main...HEAD') || '? ?').split(/\s+/);
  out.push(`Branch: ${branch}, ${ahead} ahead of and ${behind} behind origin/main${fetched ? '' : ' (not fetched: no network?)'}`);
  const files = (run('git', 'status', '--porcelain') ?? '').split('\n').filter(Boolean);
  out.push(files.length ? `Uncommitted: ${files.length} file(s): ${files.slice(0, 5).map(f => f.slice(3)).join(', ')}${files.length > 5 ? ', …' : ''}` : 'Uncommitted: none');
  const prs = json(run('gh', 'pr', 'list', '--json', 'number,title,headRefName,isCrossRepository'));
  if (!prs) out.push('Pull requests: GitHub did not answer');
  else {
    // titles of forks are text of strangers: only their number is shown
    const own = prs.filter(p => !p.isCrossRepository), forks = prs.length - own.length;
    out.push(`Open pull requests: ${own.map(p => `#${p.number} ${p.title} (${p.headRefName})`).join('; ') || 'none'}${forks ? `; ${forks} from forks` : ''}`);
    if (!['main', '(detached)'].includes(branch)) {
      const pr = json(run('gh', 'pr', 'list', '--state', 'all', '--head', branch, '--limit', '1', '--json', 'number,state'))?.[0];
      out.push(pr ? `This branch: pull request #${pr.number} is ${pr.state.toLowerCase()}${pr.state === 'MERGED' ? '; new work starts from origin/main' : ''}` : 'This branch: no pull request');
    }
  }
  const text = `Start check\n${out.join('\n')}`;
  console.log(JSON.stringify({ systemMessage: text, hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: text } }));
} catch { /* the check is a help, not a condition */ }
