# Known issues and ideas

Problems that were found and deliberately not fixed, by priority. A row leaves this file when it is fixed.

- **P1**: silently wrong result on realistic input. Never stays here: fix it.
- **P2**: wrong or confusing but visible, or it blocks a planned stage.
- **P3**: needs input that real code does not contain, or is cosmetic.

| Priority | Title | Item | Seen in the corpus | Fix when |
| --- | --- | --- | --- | --- |
| P3 | Toasts found by text | `//*[@text="Saved"]` converts as exact, but when "Saved" is a toast the class chain finds nothing (CC-21, AT-14). The README names the limit, the scanner gives a hint when a name near the locator contains "toast" | 3 hints in the corpus | Done as decided; nothing planned |
| P3 | Format arguments in another order | `String.format("//A[@text='%s']/B[@text='%s']", a, b)`: the class chain names a step twice, so the arguments would shift. Reported, not written. `%1$s` could be written in Java, Kotlin and Ruby | no | When users ask |
| P3 | A runtime value as the position of a group | `"(//A)[" + i + "]"` and `String.format("(//A)[%s]", x)` become `**/A[…]` as `exact`. That holds for a whole number; a condition or `last()` in the value gives a class chain the driver does not read. xpath-to-uiselector warns that the value must be a whole number | no value is visible in the corpus | With the row "Runtime values are assumed to hold plain text" |
| P3 | `convert()` does not know what is not an XPath | A class chain, `id=foo` and `//XCUIElementTypeButton` are `unsupported`; the contract has `already-converted`, `not-xpath` and `other-platform` (`ignored`) for them, and xpath-to-class-chain gives those. The scanner is right: it filters them before | no | With the next change of `convert()` |
| P3 | `findElementByXPath("…")` | Selenium 3 calls are reported. Writing `findElement(AppiumBy.androidClassChain("…"))` is possible, but these clients are too old for the strategy | 48 calls, 1 project mostly | When users ask |
| P3 | Full class names instead of an import | A Java file without an `AppiumBy` import gets `io.appium.java_client.AppiumBy.…` in every call; adding the import would read better | 54 calls | When users ask |
| P3 | JavaScript constants and returned strings | `const ROW = '//…'`, `return '//…'`, `$(cond ? '//…' : '//…')`, `{ strategy: 'xpath', selector }` are reported, not written. xpath-to-class-chain rewrites constants; that takes much code | 114 JS/TS locators are reported, about 62 of them constants | When users ask |
| P3 | Kotlin scope functions | `driver.findElement(X).apply { findElement(By.xpath(".//A/..")) }`: the inner search is taken for one from the driver and reported as exact | no | When a real suite has it |
| P3 | `ALL_POSSIBLE` is looked up in the whole file | With it on one field, another field with chained `@AndroidFindBy` loses the warning about a search from an element | no | With a change to `annotatedField()` |
| P3 | Locators the scanner does not see | XPath in comments, Java text blocks, strings that start with `xpath=` (shirates), `import static …By.xpath`, heredocs. Left alone, not reported | about 45 lines of shirates | When users ask |
| P3 | Attributes of the page source without a rule | `@heading`, `@showing-hint`, `@pane-title`, … (AT-17) are skipped, and so are `@supplemental-description` and `@container-title`, new in server 11.10.10; for these two the reason still says that the page source has no such attribute. A class chain reads them, so they can be converted after a device check | no | When users ask |
| P3 | Several window roots | `//A[2]/..//A` with two windows loses the first window root; `audit/model.js` builds one window root only | no | With a change to `lowest()` |
| P3 | Runtime values are assumed to hold plain text | `text == '${name}'` breaks when the value at run time holds a quote, a backtick or a backslash; the converter cannot see the value. In `$('…')` of WebdriverIO a line break in the value also cuts the selector | no value is visible in the corpus | With the scanner's warnings, if users report it |
| P3 | Upper-case ligatures | `upper-case(@text)` with a value whose upper case has more letters (`ﬀ` → `FF`) matches in XPath, not in the class chain | no | Not planned |
| P3 | `<hierarchy>` has attributes of its own | `//*[@index="0"]/A` and other attribute tests that `<hierarchy>` could pass are read as tests on real elements, far from the root. The same for a negative test, `(//*[not(@text="x")] \| //A)[2]`, and for `[ancestor::*]` on a window root | no | When a real locator needs it |
| P3 | The judge does not check that a close warning names the order | `judge()` in `audit/model.js` accepts another order for every close form, also when its warning is about something else. All 22 ORDER runs of the R fuzz have an order warning | no | With a change to `judge()` |
| P3 | A changed warning keeps its old fuzz runs | `fuzz.js` runs a pair again when the XPath, locator, screen, outcome or `findElement` changes, not when only a warning is removed or reworded | no | With a change to `fuzz.js` |
| P3 | One newly converted XPath rebuilds all random screens | The batches of `fuzz-screens.js` depend on the whole set of XPaths, so `--resume` runs nearly everything again (about 70 min) | – | Before a rule that converts more of R |
| P3 | Playground reads one XPath per line | An XPath with a line break inside a string literal (`[@text="Line 1\nLine 2"]`) is split into two lines on the page and both parts are skipped; the library and the scanner are not affected | no: 1 of the 211 S cases (G08) | Not planned; with a change to `site/playground.js` |
| P3 | Carried files of the sibling LLM pilot | `audit/llm/` has `input.json`, `prompt.md`, `run.js` and `make-run-prompt.js` from xpath-to-uiselector; nothing here uses them (about 300 KB). `uiselector-key.json` stays: `audit/feasibility/sample.js` reads it | no | Not planned; remove with a change that touches `audit/llm/` |

## Possible new conversions

Conversions that a new driver version makes possible and the converter does not do, each with the maintainer's
decision. Empty: no newer driver than the pinned one was checked.
| P3 | `call-not-supported` for a part of an argument is not in the contract | `contract/README.md` defines the code by the call only, and `contract/cases.json` has no case for a string that is only a part of the argument. `docs/reference.md` names it | no | With the next change of `contract/`, copied to the three repositories |
