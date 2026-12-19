// Where the strings and the comments of a source file are. Not a parser: enough to never take a quote in a comment, a
// regex or another string for the start of a locator, and to read the code around a string without its neighbours.
//
//   lex(content, lang) → { strings: [{ start, end, prefix, quote, raw, char }], code }
//     start/end  the whole literal with its prefix and quotes; raw  the text between the quotes
//     char       a character literal (Java, Kotlin)
//     code       `content` with comments, string bodies and regexes replaced by spaces: same length, same lines
'use strict';

const C_LIKE = new Set(['java', 'kotlin', 'groovy', 'csharp', 'js', 'php']);
const REGEX = new Set(['js', 'ruby', 'groovy']);
const HOLE = { kotlin: '${', groovy: '${', js: '${', ruby: '#{' };

// Which quotes a language has, longest first
const QUOTES = {
  java: ['"""', '"', "'"], kotlin: ['"""', '"', "'"], groovy: ['"""', "'''", '"', "'"], python: ['"""', "'''", '"', "'"],
  csharp: ['"""', '"', "'"], ruby: ['"', "'", '`'], js: ['`', '"', "'"], php: ['"', "'"],
};

const interpolates = (lang, quote) => (lang === 'js' ? quote === '`' : lang in HOLE && quote[0] !== "'");

// The end of the string that opens with `quote`; `from` is the first character after it. -1: it never closes.
function closing(text, from, quote, lang, prefix) {
  const verbatim = lang === 'csharp' && prefix.includes('@');
  const raw = (lang === 'kotlin' && quote === '"""') || verbatim;
  const multiline = quote.length === 3 || verbatim || lang === 'ruby' || lang === 'php' || quote === '`';
  for (let i = from; i < text.length; i++) {
    if (text[i] === '\\' && !raw) { i++; continue; }
    if (text[i] === '\n' && !multiline) return -1;
    if (interpolates(lang, quote) && text.startsWith(HOLE[lang], i)) {
      const end = hole(text, i + 2, lang);
      if (end < 0) return -1;
      i = end;
      continue;
    }
    if (!text.startsWith(quote, i)) continue;
    if (verbatim && text[i + 1] === '"') { i++; continue; }
    // """…"""" : the last three quotes close it
    if (quote.length === 3) while (text[i + 3] === quote[0]) i++;
    return i;
  }
  return -1;
}

// The `}` that ends an interpolation, strings inside it skipped
function hole(text, from, lang) {
  let depth = 1;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
    else if (c === '"' || c === "'") {
      const end = closing(text, i + 1, c, lang, '');
      if (end < 0) return -1;
      i = end;
    }
  }
  return -1;
}

const HEREDOC = /<<([~-]?)(['"]?)([A-Z_][A-Z_0-9]*)\2/y;

function lex(content, lang) {
  const strings = [];
  const blanks = [];
  const quotes = QUOTES[lang];
  let last = ''; // the last character of code that is not a space
  for (let i = 0; i < content.length;) {
    const c = content[i];
    const skipTo = end => { blanks.push([i, end]); i = end; };
    const line = () => { const n = content.indexOf('\n', i); return n < 0 ? content.length : n; };

    if (C_LIKE.has(lang) && content.startsWith('//', i)) { skipTo(line()); continue; }
    if (C_LIKE.has(lang) && content.startsWith('/*', i)) { const n = content.indexOf('*/', i + 2); skipTo(n < 0 ? content.length : n + 2); continue; }
    if (c === '#' && (lang === 'python' || lang === 'ruby' || lang === 'php')) { skipTo(line()); continue; }
    if (lang === 'ruby') {
      if (content.startsWith('=begin', i) && (i === 0 || content[i - 1] === '\n')) {
        const n = content.indexOf('\n=end', i);
        skipTo(n < 0 ? content.length : n + 5);
        continue;
      }
      if (c === '?' && /["'`]/.test(content[i + 1] || '') && !/[\w)\]]/.test(content[i - 1] || ' ') && !/\w/.test(content[i + 2] || '')) { skipTo(i + 2); last = 'x'; continue; }
      HEREDOC.lastIndex = i;
      const h = HEREDOC.exec(content);
      if (h) {
        const body = line();
        const m = new RegExp(`\\n${h[1] ? '[ \\t]*' : ''}${h[3]}[ \\t]*(?=\\r?\\n|$)`).exec(content.slice(body));
        // the rest of the opening line is dropped with the body
        if (m) { skipTo(body + m.index + m[0].length); last = 'x'; continue; }
      }
    }
    if (c === '/' && REGEX.has(lang) && regexStart(content, i, last)) {
      const m = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/.exec(content.slice(i, i + 2000));
      if (m) { skipTo(i + m[0].length); last = 'x'; continue; }
    }
    const quote = quotes.find(q => content.startsWith(q, i));
    if (!quote) {
      if (!/\s/.test(c)) last = c;
      i++;
      continue;
    }
    const before = content.slice(Math.max(0, i - 3), i);
    const prefix = (lang === 'python' ? /(?<![\w])[rRfFbBuUtT]{1,2}$/ : lang === 'csharp' ? /(?:\$@|@\$|\$+|@)$/ : /(?!)/).exec(before)?.[0] || '';
    const end = closing(content, i + quote.length, quote, lang, prefix);
    last = 'x';
    if (end < 0) { i += quote.length; continue; }
    strings.push({
      start: i - prefix.length, end: end + quote.length, prefix, quote, raw: content.slice(i + quote.length, end),
      char: quote === "'" && ['java', 'kotlin', 'csharp'].includes(lang),
    });
    blanks.push([i + quote.length, end]);
    i = end + quote.length;
  }
  const out = [];
  let at = 0;
  for (const [a, b] of blanks) {
    out.push(content.slice(at, a), content.slice(a, b).replace(/[^\n]/g, ' '));
    at = b;
  }
  out.push(content.slice(at));
  return { strings, code: out.join('') };
}

// A `/` that starts a regex: no value stands before it
function regexStart(content, i, last) {
  if (!last || '(,=:[!&|?{};~<>+'.includes(last)) return true;
  return /(?:^|[^\w.])(?:return|when|if|unless|and|or|not|in|case|typeof)\s*$/.test(content.slice(Math.max(0, i - 12), i));
}

module.exports = { lex };
