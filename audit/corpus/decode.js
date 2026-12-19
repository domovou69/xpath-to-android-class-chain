// A corpus literal as the scanner reads it: decoded for its language and quote kind, runtime parts as placeholders.
'use strict';

const { literalKind, decodeLiteral } = require('../../lib/literal');

const EXT = { Java: '.java', Kotlin: '.kt', Python: '.py', 'C#': '.cs', TypeScript: '.ts', JavaScript: '.js' };

// { value, placeholders, kind }, or null for an escape this tool does not read
function decodeEntry(e) {
  // The corpus keeps no string prefix: braces in Python / C# literals are read as f-string / $"" holes, as the
  // corpus build counts them dynamic.
  const braces = /\{\w*\}/.test(e.source);
  const prefix = braces ? (e.lang === 'Python' ? 'f' : e.lang === 'C#' ? '$' : '') : '';
  const kind = literalKind(EXT[e.lang], e.quote, prefix);
  const decoded = decodeLiteral(e.source, kind, e.quote);
  return decoded && { ...decoded, kind };
}

module.exports = { EXT, decodeEntry };
