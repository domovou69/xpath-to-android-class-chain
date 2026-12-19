// The source files of the corpus projects, at the commits of sources.md, for audit/scan-corpus.js.
//   node audit/corpus/fetch.js <folder>      needs `gh` (file lists); the files come from raw.githubusercontent.com
// The files stay out of git: several projects have no license.
'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { EXTENSIONS } = require('../../lib/scanner');

// Test folders of the projects that hold an app too
const ONLY = {
  'MetaMask/metamask-sdk': /(^|\/)e2e\//, 'a-ghorbani/pocketpal-ai': /^e2e\//, 'ldi-github/shirates-core': /src\/test\//,
  'session-foundation/session-appium': /^(?!run\/desktop)/, 'dimagi/dimagi-qa': /mobile.*\.py$/i, 'NetherlandsForensicInstitute/puma': /\.py$/,
  'TypeLife/appium-unittest': /\.py$/, 'PerfectoCode/Community-Samples': /\.java$/,
};
const SKIP = /(^|\/)(node_modules|build|dist|target|res|vendor|\.github)\/|package(-lock)?\.json$|tsconfig[^/]*\.json$|\.d\.ts$|\.min\.|(^|\/)(iOS|Calabash|Splunk|ALM)\//;

async function main(out) {
  const md = fs.readFileSync(path.join(__dirname, 'sources.md'), 'utf8');
  for (const [, repo, sha] of md.matchAll(/github\.com\/([\w.-]+\/[\w.-]+)\/tree\/([0-9a-f]{40})\)/g)) {
    const { tree } = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/git/trees/${sha}?recursive=1`], { encoding: 'utf8', maxBuffer: 1 << 28 }));
    const files = tree.filter(f => f.type === 'blob' && f.size < 200000 && EXTENSIONS.has(path.extname(f.path).toLowerCase())
      && !SKIP.test(f.path) && (!ONLY[repo] || ONLY[repo].test(f.path)));
    let failed = 0;
    const queue = [...files];
    await Promise.all(Array.from({ length: 12 }, async () => {
      for (let f; (f = queue.pop());) {
        const to = path.join(out, repo.replace('/', '__'), f.path);
        if (!to.startsWith(path.join(out, '/')) || fs.existsSync(to)) continue;
        const r = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/${f.path.split('/').map(encodeURIComponent).join('/')}`).catch(() => null);
        if (!r?.ok) { failed++; continue; }
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
      }
    }));
    console.log(repo, files.length, failed ? `failed ${failed}` : '');
  }
}

if (!process.argv[2]) { console.error('usage: node audit/corpus/fetch.js <folder>'); process.exit(1); }
main(path.resolve(process.argv[2]));
