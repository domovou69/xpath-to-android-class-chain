#!/usr/bin/env node
// One isolated model run, the same conditions as xpath-to-uiselector audit/llm/run.js: a fresh temp folder outside
// any repository with input.json only, tools Read + Write, no settings, hooks, MCP servers or saved session, and
// none of the parent session's environment.
//   node audit/feasibility/llm-pilot/run.js <haiku|sonnet|opus> <low|medium|high|xhigh> <name>  → audit/feasibility/llm-pilot/runs/<model>-<effort>-<name>.json
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const MODELS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5', opus: 'claude-opus-5-5' };
const EFFORTS = ['low', 'medium', 'high', 'xhigh']; // never max
const [model, effort, name] = process.argv.slice(2);
if (!MODELS[model] || !EFFORTS.includes(effort) || !name) { console.error('usage: run.js <model> <effort> <name>'); process.exit(2); }
const CLI = process.env.CLAUDE_BIN || (() => {
  const ext = path.join(os.homedir(), '.vscode/extensions');
  const dir = fs.readdirSync(ext).filter(d => d.startsWith('anthropic.claude-code-')).sort().pop();
  return path.join(ext, dir, 'resources/native-binary/claude');
})();
const OUT = path.join(__dirname, 'runs');
fs.mkdirSync(OUT, { recursive: true });
const file = `${model}-${effort}-${name}.json`;
if (fs.existsSync(path.join(OUT, file))) { console.error(`runs/${file} exists`); process.exit(2); }

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'locators-'));
fs.copyFileSync(path.join(__dirname, 'input.json'), path.join(work, 'input.json'));
const prompt = fs.readFileSync(path.join(__dirname, 'prompt.md'), 'utf8');
const env = Object.fromEntries(['HOME', 'USER', 'LOGNAME', 'PATH', 'SHELL', 'TMPDIR', 'LANG'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
const args = ['-p', prompt, '--model', MODELS[model], '--effort', effort, '--tools', 'Read,Write',
  '--setting-sources', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
  '--permission-mode', 'acceptEdits', '--no-session-persistence', '--output-format', 'json'];
const t0 = Date.now(), started = new Date().toISOString();
const p = spawnSync(CLI, args, { cwd: work, env, encoding: 'utf8', maxBuffer: 1e9, timeout: 60 * 60e3 });
const wallMs = Date.now() - t0;

let cli = null; try { cli = JSON.parse(p.stdout); } catch { /* kept raw below */ }
let output = null, error = null;
try { output = JSON.parse(fs.readFileSync(path.join(work, 'output.json'), 'utf8')); if (!Array.isArray(output)) throw new Error('not an array'); }
catch (e) { error = e.message; output = null; }
const rec = {
  model, modelId: MODELS[model], effort, name, promptText: prompt, started, wallMs,
  cliVersion: spawnSync(CLI, ['--version'], { encoding: 'utf8' }).stdout.trim(),
  exitCode: p.status, timedOut: !!(p.error && p.error.code === 'ETIMEDOUT'), stderr: (p.stderr || '').slice(-4000),
  error, cli: cli || { rawStdout: (p.stdout || '').slice(-4000) }, output,
};
fs.writeFileSync(path.join(OUT, file), JSON.stringify(rec, null, 1) + '\n');
fs.rmSync(work, { recursive: true, force: true });
const cost = cli && cli.total_cost_usd != null ? `$${cli.total_cost_usd.toFixed(2)}` : '$?';
console.log(`${file}: ${error || `${output.length} entries`} · ${(wallMs / 60e3).toFixed(1)} min · ${cost} · exit ${p.status}`);
