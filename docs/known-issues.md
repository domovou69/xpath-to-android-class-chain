# Known issues and ideas

Problems that were found and deliberately not fixed, by priority. A row leaves this file when it is fixed.

- **P1**: silently wrong result on realistic input. Never stays here: fix it.
- **P2**: wrong or confusing but visible, or it blocks a planned stage.
- **P3**: needs input that real code does not contain, or is cosmetic.

| Priority | Title | Item | Seen in the corpus | Fix when |
| --- | --- | --- | --- | --- |
| P2 | `generate()` in `audit/device/fuzz-screens.js` loops forever on a long absolute path | A 10-step `/hierarchy/...` XPath (`x523` of the LLM inputs) never returns from `generate()`. Audit tool only. xpath-to-uiselector skips such paths, so its fuzz never reached it; a class chain can express absolute paths, so **the stage 5 fuzz would hang**. The stage 0 pilot used a skeleton screen for that id. Fix: an iteration cap, or handle a long absolute path | yes (1 literal of the sample) | Before the stage 5 fuzz |
| P2 | `lib/xpath.js` does not read `(…)[n]/path` and `last()-1` | `(//A)[2]//B` throws "a path that continues after a filter expression", `(//A)[last()-1]` "unsupported syntax: -". The device accepts both and the class chains are exact (S cases E04, E08, E09, E10, N10) | yes (24 distinct with a step after a filter) | Stage 3, with the parser work |

## Possible new conversions

Conversions that a new driver version makes possible and the converter does not do, each with the maintainer's
decision. Empty until there is a converter.
