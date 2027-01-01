// The call that names the XPath strategy of a string, and what it becomes.
//
// Read in the sources of the latest client releases on 2026-12-19, WebdriverIO on 2027-01-01 (docs/clients.md):
//   java-client 11.1.0   AppiumBy.androidClassChain(String); androidClassChain() on @AndroidFindBy and @AndroidBy
//   Python 6.7.11        AppiumBy.ANDROID_CLASS_CHAIN = '-android class chain'
//   ruby_lib_core 14.5.1 :android_class_chain in APPIUM_EXTRA_FINDERS
//   WebdriverIO 10.3.0   $('-android class chain:…'), $$('…'): the strategy is a prefix of the string
// MobileBy exists in none of the first three any more.
'use strict';

const STRATEGY = '-android class chain';
const PREFIX = `${STRATEGY}:`;

// Each pattern ends right before the string. It runs over the code without strings and comments, so a name in a
// comment or in another string does not count. Group `m` is the text that is replaced, `q` a package or module name.
const JVM = [
  /(?<m>(?<![\w$.])(?<q>(?:[\w$]+\.)*)(?<cls>AppiumBy|MobileBy|By)\s*\.\s*xpath)\s*\(\s*$/d,
  /(?<ann>(?<![\w$])(?:AndroidFindBy|AndroidBy|FindBy|iOSXCUITFindBy|iOSXCUITBy|iOSFindBy|iOSBy))\s*\([^()]*?(?<m>\bxpath)\s*=\s*$/d,
  /(?<m>\bfindElements?ByXPath)\s*\(\s*$/d,
  /(?<m>\bHow\.XPATH)\s*,\s*using\s*=\s*$/d,
];
const PATTERNS = {
  java: JVM,
  kotlin: JVM,
  groovy: JVM,
  python: [
    /(?<m>(?<![\w.])(?<q>(?:\w+\.)*)(?<cls>AppiumBy|MobileBy|By)\.XPATH)\s*,\s*(?:value\s*=\s*)?$/d,
    /(?<m>\bfind_elements?_by_xpath)\s*\(\s*$/d,
  ],
  ruby: [
    /(?<m>(?<![\w:]):xpath)\s*,\s*$/d,
    /(?<hash>(?<m>(?<![\w:]):xpath)\s*=>|(?<m2>(?<![\w:])xpath:))\s*$/d,
  ],
  csharp: [/(?<m>\b(?:MobileBy|By)\.XPath|\bFindElements?ByXPath)\s*\(\s*$/d, /(?<m>\bXPath)\s*=\s*$/d],
  js: [/(?<m>(?<![\w$])(?<selector>\$\$?))\s*\(\s*$/d, /(?<m>\bBy\.xpath)\s*\(\s*$/d, /(?<m>(?<![\w$])xpath\s*:)\s*$/d],
  php: [/(?<m>\bWebDriverBy::xpath)\s*\(\s*$/d],
};

const LOOKBACK = 600;

// The strategy of the string that starts at `at` (its prefix included):
//   { name, start, end, cls, qualifier, annotation, hash, string }   start/end: the text to replace
//   { name, start, selector: true }   $('…') of WebdriverIO: nothing to replace, and the string can be any selector
// `previous` is the string before it, for the strategy written as a string: find_element("xpath", "…").
function findStrategy(file, at, previous) {
  const { code, content, lang } = file;
  const base = Math.max(0, at - LOOKBACK);
  const head = code.slice(base, at);
  for (const re of PATTERNS[lang] || []) {
    const m = re.exec(head);
    if (!m) continue;
    if (m.groups.selector) return { name: m.groups.m, start: at, end: at, selector: true };
    const [start, end] = m.indices.groups.m || m.indices.groups.m2;
    return {
      name: head.slice(start, end).replace(/\s+/g, ''), start: base + start, end: base + end, cls: m.groups.cls, qualifier: m.groups.q || '',
      annotation: m.groups.ann, hash: !!m.groups.hash,
    };
  }
  if (previous && previous.raw === 'xpath' && !previous.char && /^\s*,\s*(?:value\s*=\s*)?$/.test(code.slice(previous.end, at))) {
    return { name: content.slice(previous.start, previous.end), start: previous.start, end: previous.end, string: previous };
  }
  return null;
}

const JAVA_IMPORT = /^[ \t]*import\s+io\.appium\.java_client\.(?:AppiumBy|\*)(?!\s+as\b|[\w.])/m;
const PYTHON_IMPORT = /^from\s+[\w.]+\s+import\s+(?:\([^)]*?|[^\n(]*?)\bAppiumBy\b(?!\s+as\b)/m;

// The text that replaces the strategy → { text }, { prefix } when the strategy is written in the string, or { why } when
// this call cannot be changed. `find`: the string is an argument of findElement(s) or of an expected condition, or of a
// pair (strategy, string); in JavaScript an argument of findElement(s) only.
// A class the file does not import is written with its full name (Java, Kotlin) or as the strategy string (Python), so
// the file still compiles.
function rewriteStrategy(s, file, find) {
  const { lang, code } = file;
  if (lang === 'java' || lang === 'kotlin') {
    if (s.annotation === 'AndroidFindBy' || s.annotation === 'AndroidBy') return { text: 'androidClassChain' };
    if (s.annotation) return { why: `@${s.annotation} has no class chain: use @AndroidFindBy(androidClassChain = …)` };
    if (!s.cls) return { why: `${s.name} has no class chain form: use findElement(AppiumBy.androidClassChain(…))` };
    if (s.cls === 'AppiumBy') return { text: `${s.qualifier}AppiumBy.androidClassChain` };
    return { text: `${JAVA_IMPORT.test(code) ? '' : 'io.appium.java_client.'}AppiumBy.androidClassChain` };
  }
  if (lang === 'python') {
    if (s.cls === 'AppiumBy') return { text: `${s.qualifier}AppiumBy.ANDROID_CLASS_CHAIN` };
    if (s.cls) return { text: PYTHON_IMPORT.test(code) ? 'AppiumBy.ANDROID_CLASS_CHAIN' : `'${STRATEGY}'` };
    if (!s.string) return { why: `${s.name} has no class chain form: use find_element(AppiumBy.ANDROID_CLASS_CHAIN, …)` };
    if (find) return { text: `${s.string.quote}${STRATEGY}${s.string.quote}` };
    return { why: 'the code that reads the strategy name "xpath" is not known' };
  }
  if (lang === 'js') {
    if (s.selector) return { prefix: PREFIX };
    if (s.string && find) return { text: `${s.string.quote}${STRATEGY}${s.string.quote}` };
    if (s.name === 'By.xpath') return { why: `By.xpath has no class chain form: use $('${PREFIX}…') of WebdriverIO` };
    return { why: 'the code that reads the strategy name xpath is not known' };
  }
  // Ruby
  if ((s.hash || s.string) && !find) return { why: 'the code that reads the strategy name xpath is not known' };
  if (s.string) return { text: `${s.string.quote}android_class_chain${s.string.quote}` };
  return { text: s.name === 'xpath:' ? 'android_class_chain:' : ':android_class_chain' };
}

module.exports = { STRATEGY, findStrategy, rewriteStrategy };
