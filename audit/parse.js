// Does a changed source file still parse? tree-sitter grammars of Java, Kotlin, Python, Ruby, JavaScript and
// TypeScript (dev dependencies).
//   const damage = await loadParsers(); damage(before, after, '.java') → null or what is wrong
// A grammar can fail on a file that is fine, so the file after the change is compared with the file before it: no new
// syntax errors, and the same statements, calls and declarations.
'use strict';

const GRAMMAR = {
  '.java': 'java', '.kt': 'kotlin', '.py': 'python', '.rb': 'ruby',
  '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript', '.jsx': 'javascript',
  '.ts': 'typescript', '.mts': 'typescript', '.cts': 'typescript', '.tsx': 'tsx',
};

async function loadParsers() {
  const { Parser, Language } = require('web-tree-sitter');
  await Parser.init();
  const parsers = {};
  for (const [ext, name] of Object.entries(GRAMMAR)) {
    parsers[ext] = new Parser();
    parsers[ext].setLanguage(await Language.load(require.resolve(`tree-sitter-wasms/out/tree-sitter-${name}.wasm`)));
  }
  const look = (text, ext) => {
    const tree = parsers[ext].parse(text), seen = { errors: 0, shape: [] };
    const visit = (node, inString) => {
      if (node.isError || node.isMissing) seen.errors++;
      // a class chain can name a step twice, with the expressions in it
      if (!inString && /(?:statement|declaration|definition|call|invocation|annotation|method|class|function|argument_list|block|body)/.test(node.type)) seen.shape.push(node.type);
      for (const c of node.namedChildren) visit(c, inString || /string/.test(node.type));
    };
    visit(tree.rootNode, false);
    tree.delete();
    return seen;
  };
  return (before, after, ext) => {
    const a = look(before, ext), b = look(after, ext);
    if (b.errors > a.errors) return `${b.errors} syntax errors, ${a.errors} before`;
    return a.shape.join() === b.shape.join() ? null : 'another structure';
  };
}

module.exports = { loadParsers, GRAMMAR };
