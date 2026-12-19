# Known issues and ideas

Problems that were found and deliberately not fixed, by priority. A row leaves this file when it is fixed.

- **P1**: silently wrong result on realistic input. Never stays here: fix it.
- **P2**: wrong or confusing but visible, or it blocks a planned stage.
- **P3**: needs input that real code does not contain, or is cosmetic.

| Priority | Title | Item | Seen in the corpus | Fix when |
| --- | --- | --- | --- | --- |
| P2 | `generate()` in `audit/device/fuzz-screens.js` loops forever on a long absolute path | A 10-step `/hierarchy/...` XPath (`x523` of the LLM inputs) never returns from `generate()`. Audit tool only. xpath-to-uiselector skips such paths, so its fuzz never reached it; a class chain can express absolute paths, so **the stage 5 fuzz would hang**. The stage 0 pilot used a skeleton screen for that id. Fix: an iteration cap, or handle a long absolute path | yes (1 literal of the sample) | Before the stage 5 fuzz |
| P2 | x194: ``text == ''`` disagreed once | In the stage 0 device check the XPath found 4 elements and the class chain 1 on two screens, twice; three direct repeats gave 1 and 1 | yes (1 literal) | Stage 2, on the pinned stack |

## Possible new conversions

Conversions that a new driver version makes possible and the converter does not do, each with the maintainer's
decision. Empty until there is a converter.
