#!/usr/bin/env node
// Stage 2 probe, before the S cases: which class chain keeps the elements AND the order of an XPath when containers
// nest, how positions on axes count, how the regex modifiers fold case, and what `text == ''` finds (x194).
//   forms    every form of FORMS on random trees of three nesting classes (LabActivity, seeded)
//   case     case folding in MATCHES, ==[c] (PR-09, PR-11)
//   x194     the two random screens where stage 0 saw a difference, three rounds each
//   system   `//A/B` for every parent / child class pair on screens of the AOSP system apps
// XPath lookups are slow (seconds on a busy host), so the trees are seeds picked because their containers nest in
// the ways that matter, and on system screens the XPath order of `//A/B` is read from the page source; the XPath
// itself runs for every pair that differs and for one that does not.
//   node audit/device/order-probe.js [--trees 1,2,…] [--only forms,case,x194,system] [--resume] [--summary]
//   → audit/device/results/order-probe.json
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { CC, Session, adb, launch, requirePower, device, stack, sleep } = require('./wd');

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const TREES = opt('--trees', '1,2,43,14,260,133,198,372').split(',').map(Number);
const PARTS = opt('--only', 'forms,case,x194,system').split(',');
const OUT = path.join(__dirname, 'results', 'order-probe.json');

const A = 'android.widget.FrameLayout', B = 'android.widget.LinearLayout', C = 'android.view.ViewGroup';
const up = c => `..[\`class == '${c}'\`]`;
const FORMS = [
  // [group, XPath, { form name: class chain }]
  ['//A/B', `//${A}/${B}`, { short: `**/${A}/${B}`, ordered: `**/${B}/${up(A)}/${B}` }],
  ['//A/B/C', `//${A}/${B}/${C}`, { short: `**/${A}/${B}/${C}`, ordered: `**/${C}/${up(B)}/${up(A)}/${B}/${C}` }],
  ['//C//A/B', `//${C}//${A}/${B}`, { short: `**/${C}/**/${A}/${B}`, ordered: `**/${C}/**/${A}/**/${B}/${up(A)}/${B}` }],
  ['(//A/B)[1]', `(//${A}/${B})[1]`, { short: `**/${A}/${B}[1]`, ordered: `**/${B}/${up(A)}/${B}[1]` }],
  ['//A/B[1]', `//${A}/${B}[1]`, { 'no position': `**/${B}/${up(A)}/${B}`, 'global [1]': `**/${A}/${B}[1]`, siblings: `**/${A}/*/<${B}[-1]` }],
  ['//A/B[last()]', `//${A}/${B}[last()]`, { 'global [-1]': `**/${A}/${B}[-1]`, siblings: `**/${A}/*/>${B}[-1]` }],
  ...[2, 3].flatMap(n => {
    const self = n > 2 ? `/<${B}[${n - 1}]/>${B}[${n - 1}]` : '';
    return [
      [`//A/B[${n}]`, `//${A}/${B}[${n}]`, { 'global [n]': `**/${A}/${B}[${n}]`, short: `**/${A}/${B}/<${B}[-1]/>${B}[${n - 1}]`,
        ordered: `**/${B}${self}/<${B}[-1]/${up(A)}/${B}/<${B}[-1]/>${B}[${n - 1}]` }],
      [`//B[${n}]`, `//${B}[${n}]`, { short: `**/${B}/<${B}[-1]/>${B}[${n - 1}]`, ordered: `**/${B}${self}/<${B}[-1]/>${B}[${n - 1}]` }],
    ];
  }),
  ['//A/*[1]', `//${A}/*[1]`, { 'index == 0': `**/${A}/*[\`index == 0\`]` }],
  ['//A/*[2]', `//${A}/*[2]`, { 'index == 1': `**/${A}/*[\`index == 1\`]` }],
  ['//B/>C', `//${B}/following-sibling::${C}`, { short: `**/${B}/>${C}`, ordered: `**/${C}/<${B}[-1]/>${C}` }],
  ['//B/>C[1]', `//${B}/following-sibling::${C}[1]`, { short: `**/${B}/>${C}[1]`, ordered: `**/${C}/<${B}[1]/>${C}[1]` }],
  ['//B/<C', `//${B}/preceding-sibling::${C}`, { short: `**/${B}/<${C}` }],
  ['//B/<C[1]', `//${B}/preceding-sibling::${C}[1]`, { short: `**/${B}/<${C}[1]`, 'from C': `**/${C}/>${B}[1]/<${C}[1]` }],
  ['//B/..', `//${B}/..`, { short: `**/${B}/..`, ordered: `**/*/${B}/..` }],
  ['//B/../C', `//${B}/../${C}`, { short: `**/${B}/../${C}`, 'from parent': `**/*/${B}/../${C}` }],
  ['//B/^A', `//${B}/ancestor::${A}`, { short: `**/${B}/^${A}`, ordered: `**/${A}[$class == '${B}'$]` }],
  ['//B/^A[1]', `//${B}/ancestor::${A}[1]`, { short: `**/${B}/^${A}[1]` }],
  ['//A[B]', `//${A}[${B}]`, { short: `**/${A}/${B}/..` }],
  ['//A[.//B]', `//${A}[.//${B}]`, { short: `**/${A}[$class == '${B}'$]` }],
  ['(//A//B)[2]', `(//${A}//${B})[2]`, { short: `**/${A}/**/${B}[2]` }],
];

const TV = (t, id) => ({ c: 'android.widget.TextView', ...(t === undefined ? {} : { t }), id });
const CASE = { name: 'case', root: { c: B, k: ['ok', 'OK', 'O\u212A', 'o\u212A', 'stra\u00DFe', 'STRASSE', 'STRA\u1E9EE', '\u0130x', 'ix', 'Ix', '\u0131x', '\u00E4', '\u00C4',
  'ok\n', 'ok\r', 'ok\u0085', 'ok\u2028'].map((t, i) => TV(t, `t${i}`)) } };
const CASES = [
  ["matches(@text,'ok','i')", "MATCHES '(?d)(?s:.*)(?i:ok)(?s:.*)'", "MATCHES[c] '(?s:.*)ok(?s:.*)'", "CONTAINS[c] 'ok'"],
  ["matches(@text,'^ok$')", "MATCHES '(?d)(?s:.*)(?:^ok$)(?s:.*)'", "MATCHES '(?s:.*)(?:^ok$)(?s:.*)'", "== 'ok'"],
  ["matches(@text,'ok.$')", "MATCHES '(?d)(?s:.*)(?:ok.$)(?s:.*)'", "MATCHES '(?s:.*)(?:ok.$)(?s:.*)'"],
  ["matches(@text,'\u00E4','i')", "MATCHES '(?d)(?s:.*)(?i:\u00E4)(?s:.*)'", "MATCHES '(?d)(?s:.*)(?iu:\u00E4)(?s:.*)'", "MATCHES[c] '(?s:.*)\u00E4(?s:.*)'"],
  ["matches(@text,'stra\u00DFe','i')", "MATCHES '(?d)(?s:.*)(?i:stra\u00DFe)(?s:.*)'", "==[c] 'stra\u00DFe'"],
  ["matches(@text,'^ix','i')", "MATCHES '(?d)(?s:.*)(?i:^ix)(?s:.*)'", "BEGINSWITH[c] 'ix'"],
  ["lower-case(@text)='ok'", "==[c] 'ok'"],
  ["upper-case(@text)='OK'", "==[c] 'OK'", "MATCHES '[oO][kK]'"],
  ["upper-case(@text)='STRASSE'", "==[c] 'STRASSE'"],
].map(([x, ...c]) => [x, `//*[${x}]`, Object.fromEntries(c.map(p => [p, `**/*[\`text ${p}\`]`]))]);

// x194: the corpus literal holds a private-use character (an icon font glyph) that prints as nothing. Stage 0's model
// dropped it and wrote `text == ''`; the XPath looks for the glyph. Screens rebuilt by stage 0's generator.
const HAP = text => `**/android.widget.TextView[\`resource-id == 'HAP__COFA__Busapuloj' AND text == ${text}\`]`;
const X194 = ['//android.widget.TextView[@resource-id="HAP__COFA__Busapuloj" and @text="\uE163"]',
  { 'glyph dropped (stage 0)': HAP("''"), glyph: HAP("'\uE163'"), 'glyph escaped': HAP("'\\uE163'") }];

const SYSTEM = [
  ['settings', '-a android.settings.SETTINGS'], ['display', '-a android.settings.DISPLAY_SETTINGS'], ['wifi', '-a android.settings.WIFI_SETTINGS'],
  ['apps', '-a android.settings.MANAGE_APPLICATIONS_SETTINGS'], ['date', '-a android.settings.DATE_SETTINGS'],
  ['contacts', '-a android.intent.action.VIEW -d content://contacts/people'], ['dialer', '-a android.intent.action.DIAL'],
  ['clock', '-a android.intent.action.SHOW_ALARMS'], ['files', '-a android.intent.action.OPEN_DOCUMENT -c android.intent.category.OPENABLE -t "*/*"'],
  ['home', '-a android.intent.action.MAIN -c android.intent.category.HOME'],
];

// mulberry32: the same trees for the same seed on any machine
function rng(seed) {
  return k => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % k; };
}
function randomTree(seed) {
  const rnd = rng(seed);
  for (;;) {
    let id = 0;
    const make = d => {
      const node = { c: [A, B, C][rnd(3)], id: `n${id++}`, row: d % 2 === 1 };
      const kids = d >= 5 ? 0 : rnd(5);
      if (kids) node.k = Array.from({ length: kids }, () => make(d + 1));
      return node;
    };
    const root = make(0);
    if (id >= 25 && id <= 110) return { name: `tree${seed}`, root, nodes: id };
  }
}

async function ids(s, cache, using, value, read) {
  const r = await s.findAll(using, value);
  if (r.error) return { error: r.error };
  const out = [];
  for (const id of r.ids) { if (!cache.has(id)) cache.set(id, await read(id)); out.push(cache.get(id)); }
  return out;
}
function compare(x, c) {
  if (x.error) return 'XPATH_ERROR';
  if (c.error) return 'CC_ERROR';
  if (!x.length && !c.length) return 'VACUOUS';
  const first = x[0] === c[0] ? '' : '+FIRST';
  if (x.join('\n') === c.join('\n')) return 'EQUAL';
  if ([...x].sort().join('\n') === [...c].sort().join('\n')) return `ORDER${first}`;
  return `SET${first}`;
}

async function compareAll(s, doc, screen, forms, read) {
  const cache = new Map();
  for (const [group, xpath, chains] of forms) {
    const x = await ids(s, cache, 'xpath', xpath, read);
    for (const [form, chain] of Object.entries(chains)) {
      const c = await ids(s, cache, CC, chain, read);
      const outcome = compare(x, c);
      doc.runs.push({ part: screen.part, screen: screen.name, group, form, chain, outcome, n: `${x.length ?? 'error'}/${c.length ?? 'error'}`,
        ...(outcome === 'EQUAL' || outcome === 'VACUOUS' ? {} : { x, c }) });
    }
  }
}

function summarize(doc) {
  const t = {};
  for (const r of doc.runs) {
    const k = `${r.part === 'system' ? 'system //A/B' : `${r.part} ${r.group}`} · ${r.form}`;
    (t[k] ||= {})[r.outcome] = (t[k][r.outcome] || 0) + 1;
  }
  return t;
}

(async () => {
  const keep = (args.includes('--resume') || args.includes('--summary')) && fs.existsSync(OUT);
  const doc = keep ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { runs: [] };
  const print = () => { for (const [k, v] of Object.entries(summarize(doc))) console.log(k.padEnd(62), JSON.stringify(v)); };
  if (args.includes('--summary')) { print(); return; }
  const save = () => fs.writeFileSync(OUT, JSON.stringify(doc, null, 1) + '\n');
  const host = requirePower();
  // longer install and start timeouts: the host may be busy; they do not touch the searches
  const s = await Session.open({ 'appium:adbExecTimeout': 120000, 'appium:uiautomator2ServerInstallTimeout': 120000, 'appium:uiautomator2ServerLaunchTimeout': 120000 });
  Object.assign(doc, { date: new Date().toISOString().slice(0, 10), host, device: device(), stack: stack(s) });
  const done = new Set(doc.runs.map(r => r.screen));
  const t0 = Date.now();
  const step = name => { save(); console.log(`${name} done · ${((Date.now() - t0) / 6e4).toFixed(1)} min`); };
  const rid = id => s.attr(id, 'resource-id');
  try {
    if (PARTS.includes('forms')) for (const i of TREES) {
      const sc = { part: 'forms', ...randomTree(i) };
      if (done.has(sc.name)) continue;
      await launch(sc);
      await compareAll(s, doc, sc, FORMS, rid);
      step(`${sc.name} (${sc.nodes} nodes)`);
    }
    if (PARTS.includes('case') && !done.has('case')) {
      await launch(CASE);
      await compareAll(s, doc, { part: 'case', name: 'case' }, CASES, id => s.attr(id, 'text').then(JSON.stringify));
      step('case');
    }
    if (PARTS.includes('x194')) for (const sc of JSON.parse(fs.readFileSync(path.join(__dirname, 'x194-screens.json'), 'utf8'))) {
      const name = `x194-${sc.name}`;
      if (done.has(name)) continue;
      await launch(sc);
      await compareAll(s, doc, { part: 'x194', name }, [[sc.name, ...X194]], id => s.fingerprint(id));
      step(name);
    }
    if (PARTS.includes('system')) for (const [name, intent] of SYSTEM) {
      if (done.has(name)) continue;
      adb('shell', `am start -W ${intent} </dev/null`);
      await sleep(3000);
      const pairs = new Map(), open = [];
      for (const m of (await s.source()).matchAll(/<(\/?)([\w.$-]+)([^>]*?)(\/?)>/g)) {
        if (m[1]) { open.pop(); continue; }
        const at = k => (new RegExp(` ${k}="([^"]*)"`).exec(m[3]) || [])[1] ?? '';
        const pair = `${open.at(-1)}/${m[2]}`;
        if (open.length > 1 && !/(^|\/)android\.view\.View(\/|$)/.test(pair)) pairs.set(pair, [...(pairs.get(pair) || []), `${at('class')}|${at('resource-id')}|${at('bounds')}`]);
        if (!m[4]) open.push(m[2]);
      }
      const cache = new Map();
      const read = async id => (await Promise.all(['class', 'resource-id', 'bounds'].map(k => s.attr(id, k)))).map(v => (v == null || v === 'null' ? '' : v)).join('|');
      let control = false;
      for (const [pair, x] of pairs) {
        const [a, b] = pair.split('/'), runs = [];
        for (const [form, chain] of Object.entries({ short: `**/${a}/${b}`, ordered: `**/${b}/${up(a)}/${b}` })) {
          const c = await ids(s, cache, CC, chain, read), outcome = compare(x, c);
          runs.push({ part: 'system', screen: name, group: pair, form, chain, outcome, n: `${x.length}/${c.length ?? 'error'}`, ...(outcome === 'EQUAL' ? {} : { x, c }) });
        }
        if (runs.some(r => r.outcome !== 'EQUAL') || !control) {
          control = true;
          const same = (await ids(s, cache, 'xpath', `//${a}/${b}`, read)).join('\n') === x.join('\n');
          for (const r of runs) r.xpathAgrees = same; // the XPath returned what the page source says
        }
        doc.runs.push(...runs);
      }
      step(`${name} (${pairs.size} pairs)`);
    }
  } finally { save(); await s.close(); }
  print();
})().catch(e => { console.error(e); process.exit(1); });
