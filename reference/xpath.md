# XPath as the server runs it

PsychoPath, XPath 2.0, package `xpath2-processor` 2.0.11 at the tag. `Evaluator` = `X/DefaultEvaluator.java`,
`F/` = `X/internal/function/`. [Path prefixes](README.md). The rows were read from the source; the S cases that
cite them (`audit/spec/cases.js`) ran on the device in stage 2.

| Id | Fact | Source | For the converter |
| --- | --- | --- | --- |
| XP-01 | XPath 2.0 is used unless `enforceXPath1` is on (default off) | `S/core/AccessibilityNodeInfoDumper.java:464-468`, `S/model/settings/EnforceXpath1.java:21` | `ends-with`, `matches`, `lower-case`, sequences are valid input |
| XP-02 | `//B[n]` is `/descendant-or-self::node()/B[n]`: the position counts under each parent. `(expr)[n]` counts over the whole result | `Evaluator:1238-1251`, `:2076-2105`, `:2122-2140` | Two different forms: CC-08 and CC-11 |
| XP-03 | Every step result is sorted into document order without duplicates | `Evaluator:1100-1170`, `X/internal/types/NodeType.java:416-430` | A class chain does not sort: CC-16, CC-17 |
| XP-04 | On a reverse axis positions count from the nearest element; the result is in document order again | `Evaluator:2076-2112` | `ancestor::A[1]` → `^A[1]` |
| XP-05 | `contains`, `starts-with`, `ends-with` compare characters, case-sensitive. A missing attribute is `""`; an empty second argument is always true | `F/FnContains.java:67-94`, `F/FnStartsWith.java:65-92`, `F/FnEndsWith.java:65-91` | Exact for a non-empty literal; for `''` drop the test |
| XP-06 | `matches(a, p, flags)` searches a part of the value, compiles with `UNIX_LINES` plus the flags, and rewrites `-[` to `&&[^`. `i` is ignored if `p` contains `\p{` or `\P{`. Flags must be a piece of `smix`, so `is` is an error | `F/AbstractRegExFunction.java:32-72`, `F/FnMatches.java:69-100` | PR-10. A pattern that matches `""` also matches a missing attribute: add `OR a == nil` |
| XP-07 | `lower-case`, `upper-case` use Java case mapping; a missing attribute gives `""` | `F/FnLowerCase.java:80-93`, `F/FnUpperCase.java:78-91` | PR-09 |
| XP-08 | `translate` maps the listed characters only; a listed character without a counterpart is deleted | `F/FnTranslate.java:106-169` | `translate(@a,'ABC…','abc…')='x'` → `MATCHES` with one character class per letter, not `[c]` |
| XP-09 | `=` between an attribute and a number converts the attribute to a double; between an attribute and a string it compares strings | `F/FsEq.java:210-237` | `@index=1` → `index == 1`. `@text=1` fails ("Can't cast to required type") as soon as one text is not a number: skip |
| XP-10 | `normalize-space` trims and collapses space, tab, CR, LF; `string-length` counts code points | `F/FnNormalizeSpace.java:113-187`, `F/FnStringLength.java:86-105` | `MATCHES` forms; `[\\s\\S]{n}` for the length, not `(?s:.{n})`: Android's regex engine (ICU) takes `\r\n` as one `.` |
| XP-11 | A union is one set in document order | `F/OpUnion.java:66-83` | `//A\|//B` → `` **/*[`class IN {'A','B'}`] `` (no `OR class == nil` unless one is `android.view.View`). Branches of different shape: skip |
| XP-12 | `<hierarchy>` can be a step, also for `*`, but is never returned; neither are attributes or text | `S/core/AccessibilityNodeInfoDumper.java:422-447` | `//B/..` of a window root: nothing in both |
| XP-13 | The XML has no text nodes: the values are attributes | `S/core/AccessibilityNodeInfoDumper.java:221-252` | `text()='x'` matches nothing, `contains(text(),'x')` is an error ("Value does not match a required type"): skip with a reason |
| XP-14 | A predicate that is one number is a position, any other is true or false | `Evaluator:1989-2012`, `:2015-2044` | `[2]`, `[last()]`, `[position()=2]` are positions |
