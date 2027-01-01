// What the code around a locator says about it: the call it is passed to, where the search starts, the names near it.
// All functions read `code`, the source without strings and comments (lib/lexer.js).
'use strict';

const REACH = 4000;

// Calls that use the first element only. findElement(s) of the clients; the expected conditions of Selenium 4.55.0 whose
// body calls findElement once (ExpectedConditions.java, expected_conditions.py).
const ONE = new Set([
  'findElement', 'find_element',
  'presenceOfElementLocated', 'visibilityOfElementLocated', 'invisibilityOfElementLocated', 'elementToBeClickable',
  'elementToBeSelected', 'elementSelectionStateToBe', 'textToBePresentInElementLocated', 'textToBePresentInElementValue',
  'textToBe', 'textMatches', 'attributeToBe', 'attributeContains', 'frameToBeAvailableAndSwitchToIt',
  'presence_of_element_located', 'visibility_of_element_located', 'invisibility_of_element_located', 'invisibility_of_element',
  'element_to_be_clickable', 'element_located_to_be_selected', 'element_located_selection_state_to_be',
  'text_to_be_present_in_element', 'text_to_be_present_in_element_value', 'text_to_be_present_in_element_attribute',
  'element_attribute_to_include', 'frame_to_be_available_and_switch_to_it',
]);
const MANY = new Set([
  'findElements', 'find_elements', 'ByChained', 'ByAll',
  'presenceOfAllElementsLocatedBy', 'visibilityOfAllElementsLocatedBy', 'invisibilityOfElementWithText',
  'numberOfElementsToBe', 'numberOfElementsToBeMoreThan', 'numberOfElementsToBeLessThan',
  'presence_of_all_elements_located', 'visibility_of_any_elements_located', 'visibility_of_all_elements_located',
]);
const FIND = /^find_?elements?$/i;
// WebdriverIO. $ throws on a second match (strictSelectors, on by default); a class chain of a close form finds the same
// elements or fewer, so a $ that passes with the XPath passes with the class chain and returns the same element.
const WEBDRIVERIO = new Map([['$', 'findElement'], ['$$', 'findElements']]);

const OPEN = '([{', CLOSE = ')]}';

// The position of the bracket that opens what closes at `i`, or -1
function opening(code, i) {
  let depth = 0;
  for (const stop = Math.max(0, i - REACH); i >= stop; i--) {
    if (CLOSE.includes(code[i])) depth++;
    else if (OPEN.includes(code[i]) && --depth === 0) return i;
  }
  return -1;
}

// The innermost named call around `at`: { name, open, args }, args = the code between its bracket and `at`. Brackets
// without a name (a Python tuple) are passed. null: an array, a block, a statement.
function enclosingCall(code, at, lang) {
  if (lang === 'ruby') {
    const bare = /(?<![\w])(find_elements?)[ \t]+$/.exec(code.slice(Math.max(0, at - 200), at));
    if (bare) return { name: bare[1], open: at - bare[0].length + bare[1].length, args: '' };
  }
  for (let i = at - 1, stop = Math.max(0, at - REACH); i >= stop; i--) {
    const c = code[i];
    if (CLOSE.includes(c)) { i = opening(code, i); if (i < 0) return null; continue; }
    if (c === ';' || c === '{' || c === '[') return null;
    if (c !== '(') continue;
    const name = /([\w$]+)\s*$/.exec(code.slice(Math.max(0, i - 100), i))?.[1];
    if (name) return { name: (lang === 'js' && WEBDRIVERIO.get(name)) || name, open: i, args: code.slice(i + 1, at) };
  }
  return null;
}

// The expression before `.findElement(`, as text: `driver`, `self.driver.instance`, `page.find_element(…)`
function receiver(code, call) {
  let i = call.open - 1;
  const back = re => { while (i >= 0 && re.test(code[i])) i--; };
  back(/\s/); back(/[\w$]/);
  const end = i + 1;
  for (;;) {
    back(/\s/);
    if (code[i] !== '.') break;
    i--;
    back(/[?!]/); back(/\s/);
    while (code[i] === ')' || code[i] === ']') { i = opening(code, i) - 1; if (i < -1) return '?'; back(/\s/); }
    back(/[\w$@]/);
  }
  return code.slice(i + 1, end).replace(/\s+/g, '').replace(/[.?!]+$/, '');
}

// driver, androidDriver, getDriver(), driver.get(), self.driver.instance; not deviceRow or driver_card
const DRIVER = /(?:^[@$]*|\.)(?:\w*(?:driver|appium|browser|session)\d*|device)(?:\.(?:get|instance|getInstance|value|current))*$/i;
const ELEMENT_TYPE = '(?:Web|Mobile|Android|RemoteWeb|Appium)Element';
// The second locator of these is searched from the element of the first one
const NESTED = /^(?:ByChained|(?:presence|visibility)OfNestedElements?LocatedBy)$/;

// Where the search starts: 'driver', 'element' or 'unknown'
function searchesFrom(code, call, lang) {
  const flat = text => { for (let t; (t = text.replace(/\([^()]*\)/g, '')) !== text;) text = t; return text; };
  if (NESTED.test(call.name)) return flat(call.args).includes(',') ? 'element' : 'driver';
  if (!FIND.test(call.name)) return 'driver';
  const full = receiver(code, call);
  const text = flat(full).replace(/[?!]/g, '');
  if (lang === 'js') {
    // $('…').$('…'), (await $('…')).$('…'), $$('…')[0].$('…')
    if (/\$\$?\(/.test(full)) return 'element';
    // (await row()).$('…'); `this` is the element in a command added with addCommand
    if (full && (!text || text === 'this')) return 'unknown';
  }
  if (/^(?:this|self|super|cls)?$/.test(text)) return 'driver';
  if (/find_?element/i.test(text) || /\.until$/.test(text)) return 'element';
  const name = /([\w$]+)(?:\[[^\]]*\])?$/.exec(text)?.[1];
  if (name) {
    const id = `(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`;
    if (lang === 'js' && new RegExp(`${id}\\s*=[^=;\\n]*\\$\\$?\\s*\\(`).test(code)) return 'element';
    if (new RegExp(`\\b${ELEMENT_TYPE}\\s+${id}|${id}\\s*:\\s*${ELEMENT_TYPE}|${id}\\s*=[^=;\\n]*\\bfind_?element`, 'i').test(code)) return 'element';
  }
  return DRIVER.test(text) ? 'driver' : 'unknown';
}

// The annotations of a page object field: is the field a list, is the search one link of a chain.
//   @AndroidFindBy(…) @AndroidFindBy(…), @AndroidFindBys({ @AndroidBy(…), @AndroidBy(…) })
// are searched one inside the other (DefaultElementByBuilder.buildMobileBy → ByChained; every link uses findElements).
// @AndroidFindAll and LocatorGroupStrategy.ALL_POSSIBLE search each one from the start.
const ANNOTATIONS = /(?:@[\w.:]+(?:\s*\((?:[^()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*\))?\s*)+/g;
function annotatedField(code, at, lang) {
  ANNOTATIONS.lastIndex = 0;
  for (let m; (m = ANNOTATIONS.exec(code)) && m.index <= at;) {
    const end = m.index + m[0].length;
    if (end <= at) continue;
    const field = /^[^;={(\n]*/.exec(code.slice(end, end + 300))[0];
    const name = lang === 'kotlin' ? /\b(?:va[lr])\s+([\w$]+)/.exec(field)?.[1] : /([\w$]+)\s*$/.exec(field)?.[1];
    const links = [...m[0].matchAll(/(?<![\w$])(?:AndroidFindBy|AndroidBy)\s*\(/g)].filter(l => m.index + l.index < at);
    const all = /ALL_POSSIBLE/.test(code) || /AndroidFindAll\b/.test(m[0].slice(0, at - m.index));
    const total = [...m[0].matchAll(/(?<![\w$])(?:AndroidFindBy|AndroidBy)\s*\(/g)].length;
    const cls = [...code.slice(0, m.index).matchAll(/\bclass\s+[\w$]+[^{]*/g)].at(-1)?.[0] || '';
    return {
      name: name || '',
      list: /\b(?:Mutable)?List\s*</.test(field),
      chained: total > 1,
      inside: (!all && links.length > 1) || /(?:\bextends\s+|:\s*)Widget\b/.test(cls),
    };
  }
  return null;
}

// --- names near the locator ---

const BLOCK = new Set(['if', 'for', 'while', 'switch', 'catch', 'when', 'synchronized', 'with', 'try', 'else', 'do']);

// The code of the statement before `at`, without the other arguments and items next to the locator
function statementHead(code, at, lang) {
  const braces = lang !== 'python';
  const lines = lang !== 'java' && lang !== 'csharp' && lang !== 'php';
  let out = '', skipping = false;
  for (let i = at - 1, stop = Math.max(0, at - REACH); i >= stop; i--) {
    const c = code[i];
    if (c === ';' || (braces && (c === '{' || c === '}'))) return { head: out, start: i };
    if (CLOSE.includes(c)) { const o = opening(code, i); if (o < 0) break; i = o; out = ` ${out}`; continue; }
    if (OPEN.includes(c)) { skipping = false; out = ` ${out}`; continue; }
    if (c === ',') { skipping = true; continue; }
    if (c === '\n' && lines && !insideBrackets(code, i, braces)) return { head: out, start: i };
    if (!skipping) out = c + out;
  }
  return { head: out, start: Math.max(0, at - REACH) };
}

// Is the line break at `i` inside ( or [ (for Python also {) that opened before it
function insideBrackets(code, i, braces) {
  for (const stop = Math.max(0, i - REACH); i >= stop; i--) {
    const c = code[i];
    if (c === ')' || c === ']' || (c === '}' && !braces)) { i = opening(code, i); if (i < 0) return false; continue; }
    if (c === '(' || c === '[' || (c === '{' && !braces)) return true;
    if (c === ';' || c === '{' || c === '}') return false;
    if (!braces && /^\n(?:def|class|import|from|if|for|while|return)\b/.test(code.slice(i, i + 8))) return false;
  }
  return false;
}

// The method around `at`
function methodName(code, at, lang) {
  if (lang === 'python' || lang === 'ruby') {
    const line = code.lastIndexOf('\n', at - 1) + 1;
    const indent = /^[ \t]*/.exec(code.slice(line))[0].length;
    const defs = [...code.slice(0, at).matchAll(/^([ \t]*)(?:async\s+)?def\s+(?:self\.)?(\w+)/gm)];
    return defs.reverse().find(d => d[1].length < indent || d.index >= line)?.[2] || '';
  }
  for (let i = at - 1; i >= 0; i--) {
    if (code[i] === '}') { const o = openingBrace(code, i); if (o < 0) return ''; i = o; continue; }
    if (code[i] !== '{') continue;
    const header = /[^;{}]*$/.exec(code.slice(Math.max(0, i - 500), i))[0];
    if (/\b(?:class|interface|object|enum)\s+\w/.test(header)) return '';
    const name = /([\w$]+)\s*\([^{}]*$/.exec(header.replace(/@[\w.]+\s*(?:\([^()]*\))?/g, ' '))?.[1] || /\b(?:const|let|var|get)\s+([\w$]+)/.exec(header)?.[1];
    if (name && !BLOCK.has(name)) return name;
  }
  return '';
}

function openingBrace(code, i) {
  let depth = 0;
  for (; i >= 0; i--) {
    if (code[i] === '}') depth++;
    else if (code[i] === '{' && --depth === 0) return i;
  }
  return -1;
}

// Is there a name with "toast" around the locator: the variable or field, the key, the call, the method
function namedToast(file, at, field) {
  const { code, content, lang } = file;
  const key = /["']?([\w.-]+)["']?\s*[:=]\s*$/.exec(content.slice(Math.max(0, at - 200), at))?.[1] || '';
  const names = code ? [statementHead(code, at, lang).head, methodName(code, at, lang)] : [];
  return [key, field?.name || '', ...names].some(n => /toast/i.test(n));
}

module.exports = { ONE, MANY, opening, enclosingCall, receiver, searchesFrom, annotatedField, namedToast };
