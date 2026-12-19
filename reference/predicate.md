# Predicate

Parser: `S/utils/predicate/PredicateParser.java` (`Parser` below). Evaluator:
`S/utils/classchain/PredicateEvaluator.java` (`Evaluator` below). [Path prefixes](README.md).

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| PR-01 | `NOT` binds tighter than `AND`, `AND` tighter than `OR`; also `!`, `&&`, `\|\|`. Parentheses work; nesting is limited to 64 | `Parser:177-232`, `:48` | source | Same precedence as XPath `and` / `or`; long flat `or` lists are safe |
| PR-02 | The left side is an attribute name, the right side a literal. No functions, no attribute against attribute | `Parser:283-316`, `:479-483` | JVM | `@text=@content-desc`, `string-length(…)`, `concat(…)`: no direct form |
| PR-03 | Strings take `'` or `"`. Escapes: `\\ \' \" \n \r \t \xHH \uHHHH`; any other backslash is an error | `Parser:498-557` | JVM | Double every backslash, also in regexes: `\d` → `\\d`. Write an icon font glyph (private use, prints as nothing) as `\uHHHH` |
| PR-04 | Types are checked: text attributes take strings, booleans take `true`/`false`/`YES`/`NO`/`1`/`0`, numbers take numbers. `checked == 'true'`, `index == '1'`, `text == 5` are errors | `Parser:664-698`, `:653-662` | JVM | `@checked='true'` → `checked == true`, `@index='1'` → `index == 1`. A boolean compared with any other string is never true in XPath |
| PR-05 | Only `== nil`, `!= value` and `IN {…, nil}` are true for a missing value. Every other operator is false, also `CONTAINS ''` and `MATCHES '.*'` | `Evaluator:156-176` | JVM | `@a!='x'` is false in XPath when `a` is missing: `a != 'x' AND a != nil`. `not(@a='x')` → `a != 'x'` |
| PR-06 | `== ''` matches an empty value, not a missing one | `Evaluator:156-171` | JVM | `@text=''` converts directly because `text` is never missing (AT-04) |
| PR-07 | `IN {'a','b'}` is equality with any member and takes modifiers | `Evaluator:86-92` | JVM | `@a=('x','y')`, `@a='x' or @a='y'` |
| PR-08 | `==`, `BEGINSWITH`, `ENDSWITH`, `CONTAINS` are case-sensitive Java string tests. `CONTAINS` on `actions` matches a whole list entry | `Evaluator:156-201` | JVM | Exact for `=`, `starts-with`, `ends-with`, `contains` with a non-empty literal |
| PR-09 | `[c]` lower-cases both sides with `Locale.ROOT`: the Kelvin sign equals `k`, `ß` is not `ss`, `İ` is not `i` | `Evaluator:222-232` | device | `lower-case(@a)='x'` → `a ==[c] 'x'`, only if the literal is lower case (otherwise nothing matches). `upper-case(@a)='OK'` → `a MATCHES '[oO][kK]'`: `[c]` also takes the Kelvin sign. With `S` or `I` in the literal: skip (`ß`, `ſ`, `ı` have them as upper case) |
| PR-10 | `MATCHES` must match the whole value and compiles without flags, so `.` stops at a line break | `Evaluator:188-215` | JVM | `matches(@a,'p')` → `(?d)(?s:.*)(?:p)(?s:.*)`; inline flags for `s`, `m`, `i`, `x` |
| PR-11 | `MATCHES[c]` adds `CASE_INSENSITIVE` and `UNICODE_CASE`. Android's regex engine is ICU: `(?i)` folds Unicode there, `(?i)k` matches the Kelvin sign and `(?i)ß` matches `SS` (the JVM does neither) | `Evaluator:203-216` | device | Use `(?i:…)` for the `i` flag of `matches()`: both sides then run on the same engine and found the same |
| PR-12 | An invalid regex, unknown attribute or bad literal fails the whole search with `invalid selector`, before anything is searched | `Parser:619-626`, `:313` | JVM | A bad output is loud, not silent |
| PR-13 | `<`, `>`, `BETWEEN` compare numbers by value and strings by character code | `Evaluator:93-102`, `:143-154` | JVM | `@index>1` → `index > 1`. On a text attribute XPath compares numerically: skip |
| PR-14 | `LIKE` is a glob over the whole value | `Evaluator:203-212` | source | Not needed |
