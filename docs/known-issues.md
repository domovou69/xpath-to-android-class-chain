# Known issues and ideas

Problems that were found and deliberately not fixed, by priority. A row leaves this file when it is fixed.

- **P1**: silently wrong result on realistic input. Never stays here: fix it.
- **P2**: wrong or confusing but visible, or it blocks a planned stage.
- **P3**: needs input that real code does not contain, or is cosmetic.

| Priority | Title | Item | Seen in the corpus | Fix when |
| --- | --- | --- | --- | --- |
| P2 | `generate()` in `audit/device/fuzz-screens.js` loops forever on a long absolute path | A 10-step `/hierarchy/...` XPath (`x523` of the LLM inputs) never returns from `generate()`. Audit tool only. xpath-to-uiselector skips such paths, so its fuzz never reached it; a class chain can express absolute paths, so **the stage 5 fuzz would hang**. The stage 0 pilot used a skeleton screen for that id. Fix: an iteration cap, or handle a long absolute path | yes (1 literal of the sample) | Before the stage 5 fuzz |
| P3 | Runtime values are assumed to hold plain text | `text == '${name}'` breaks when the value at run time holds a quote, a backtick or a backslash; the converter cannot see the value | no value is visible in the corpus | With the scanner's warnings, if users report it |
| P3 | Upper-case ligatures | `upper-case(@text)` with a value whose upper case has more letters (`ﬀ` → `FF`) matches in XPath, not in the class chain | no | Not planned |
| P3 | `<hierarchy>` has attributes of its own | `//*[@index="0"]/A` and other attribute tests that `<hierarchy>` could pass are read as tests on real elements, far from the root | no | When a real locator needs it |

## Possible new conversions

Conversions that a new driver version makes possible and the converter does not do, each with the maintainer's
decision. Empty: no newer driver than the pinned one was checked.
