# Known issues and ideas

Problems that were found and deliberately not fixed, by priority. A row leaves this file when it is fixed.

- **P1**: silently wrong result on realistic input. Never stays here: fix it.
- **P2**: wrong or confusing but visible, or it blocks a planned stage.
- **P3**: needs input that real code does not contain, or is cosmetic.

| Priority | Title | Item | Seen in the corpus | Fix when |
| --- | --- | --- | --- | --- |
| P2 | `generate()` in `audit/device/fuzz-screens.js` loops forever on a long absolute path | A 10-step `/hierarchy/...` XPath (`x523` of the LLM inputs) never returns from `generate()`. Audit tool only. xpath-to-uiselector skips such paths, so its fuzz never reached it; a class chain can express absolute paths, so **the stage 5 fuzz would hang**. The stage 0 pilot used a skeleton screen for that id. Fix: an iteration cap, or handle a long absolute path | yes (1 literal of the sample) | Before the stage 5 fuzz |
| P3 | Toasts found by text | `//*[@text="Saved"]` converts as exact, but when "Saved" is a toast the class chain finds nothing (CC-21, AT-14). The README names the limit, the scanner gives a hint when a name near the locator contains "toast" | 3 hints in the corpus | Done as decided; nothing planned |
| P3 | Format arguments in another order | `String.format("//A[@text='%s']/B[@text='%s']", a, b)`: the class chain names a step twice, so the arguments would shift. Reported, not written. `%1$s` could be written in Java, Kotlin and Ruby | no | When users ask |
| P3 | `findElementByXPath("…")` | Selenium 3 calls are reported. Writing `findElement(AppiumBy.androidClassChain("…"))` is possible, but these clients are too old for the strategy | 48 calls, 1 project mostly | When users ask |
| P3 | Full class names instead of an import | A Java file without an `AppiumBy` import gets `io.appium.java_client.AppiumBy.…` in every call; adding the import would read better | 54 calls | When users ask |
| P3 | Kotlin scope functions | `driver.findElement(X).apply { findElement(By.xpath(".//A/..")) }`: the inner search is taken for one from the driver and reported as exact | no | When a real suite has it |
| P3 | `ALL_POSSIBLE` is looked up in the whole file | With it on one field, another field with chained `@AndroidFindBy` loses the warning about a search from an element | no | With a change to `annotatedField()` |
| P3 | Locators the scanner does not see | XPath in comments, Java text blocks, strings that start with `xpath=` (shirates), `import static …By.xpath`, heredocs. Left alone, not reported | about 45 lines of shirates | When users ask |
| P2 | The device score does not check what a close warning covers | `audit/score.js`: a close form whose chain returns an element the XPath does not, or finds something when the XPath finds nothing, still earns 0.5. No stored result has it. `judge()` in `audit/model.js` already checks it | no | Before the stage 5 fuzz |
| P3 | Attributes of the page source without a rule | `@heading`, `@showing-hint`, `@pane-title`, … (AT-17) are skipped. A class chain reads them, so they can be converted after a device check | no | When users ask |
| P3 | Several window roots | `//A[2]/..//A` with two windows loses the first window root; `audit/model.js` builds one window root only | no | With a change to `lowest()` |
| P3 | Runtime values are assumed to hold plain text | `text == '${name}'` breaks when the value at run time holds a quote, a backtick or a backslash; the converter cannot see the value | no value is visible in the corpus | With the scanner's warnings, if users report it |
| P3 | Upper-case ligatures | `upper-case(@text)` with a value whose upper case has more letters (`ﬀ` → `FF`) matches in XPath, not in the class chain | no | Not planned |
| P3 | `<hierarchy>` has attributes of its own | `//*[@index="0"]/A` and other attribute tests that `<hierarchy>` could pass are read as tests on real elements, far from the root. The same for a negative test, `(//*[not(@text="x")] \| //A)[2]`, and for `[ancestor::*]` on a window root | no | When a real locator needs it |

## Possible new conversions

Conversions that a new driver version makes possible and the converter does not do, each with the maintainer's
decision. Empty: no newer driver than the pinned one was checked.
