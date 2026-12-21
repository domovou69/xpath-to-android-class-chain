// Builds the playground into _site/: the converter wrapped for the browser, plus the page.
// The modules are read from lib/ and never copied into site/. The scanner and the CLI use the file system and stay out.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, '_site');
const CORE = path.join(ROOT, 'lib');
const MODULES = ['converter', 'strategy', 'xpath', 'predicate']; // what lib/converter.js requires, any order
const GLOBAL = 'ClassChain'; // window.ClassChain
const EXPORTS = { convert: ['converter', 'convert'] };
const PAGE = ['index.html', 'playground.js'];

// A module that touches the file system or the process cannot run in a browser: fail the build, not the page.
const NODE_ONLY = /require\(\s*['"](node:)?(fs|path|os|child_process|process|worker_threads)['"]\s*\)|\bprocess\.(argv|env|exit|cwd)|\bBuffer\./;

function bundle() {
  const defs = MODULES.map((name) => {
    const src = fs.readFileSync(path.join(CORE, `${name}.js`), 'utf8');
    const bad = NODE_ONLY.exec(src);
    if (bad) throw new Error(`${name}.js uses ${bad[0]}: it cannot run in a browser`);
    return `  ${JSON.stringify('./' + name)}: function (module, exports, require) {\n${src}\n  },`;
  }).join('\n');
  const api = Object.entries(EXPORTS)
    .map(([k, [mod, exp]]) => `${JSON.stringify(k)}: load(${JSON.stringify('./' + mod)})[${JSON.stringify(exp)}]`)
    .join(', ');
  return `(function (root) {
'use strict';
var defs = {
${defs}
};
var cache = {};
function load(id) {
  id = id.replace(/\\.js$/, '');
  if (!defs[id]) throw new Error('not in the bundle: ' + id);
  if (!cache[id]) {
    var m = { exports: {} };
    cache[id] = m;
    defs[id](m, m.exports, load);
  }
  return cache[id].exports;
}
root[${JSON.stringify(GLOBAL)}] = { ${api} };
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;
}

function build(out = OUT) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'bundle.js'), bundle());
  for (const f of PAGE) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return out;
}

if (require.main === module) { build(); console.log(`built ${OUT}`); }
module.exports = { build, bundle, OUT, GLOBAL, MODULES };
