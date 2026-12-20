# What changed between server 11.5.0 and 11.7.14

Compared: the sources at the two tags, server package and `xpath2-processor`. The feasibility run ran on 11.5.0.

**No rule changes for a default, single-display session.** The chain parser, predicate parser, predicate evaluator,
tree access, attribute reads and page source dumper are identical files.

| Change | Since | Where | Effect on the converter |
| --- | --- | --- | --- |
| New strategy `-android predicate string` = ``**/*[`p`]`` | 11.6.0 | `S/model/By.java`, `S/utils/classchain/ClassChain.java:38-43`, `S/model/internal/ElementsLookupStrategy.java:31` | None: output stays class chain |
| The active window is taken from the display in `currentDisplayId`, if that setting was set | 11.6.1 | `S/utils/AXWindowHelpers.java:125-182` | None: both strategies use the same roots |
| Walks stop at a cycle of children (a broken accessibility tree) | 11.7.14 | `S/utils/classchain/ClassChainEvaluator.java:187-188`, `:328-342` | None on a correct tree |
| `xpath2-processor` 2.0.7 → 2.0.11: an integer compared with or added to a decimal no longer loses the fraction; `round()` of halves | between | `F/FsEq.java:108-150`, `F/FsPlus.java`, `X/internal/types/XSDecimal.java`, `XSDouble.java`, `XSFloat.java` | Only numeric expressions such as `count(*) < 1.5`; none is converted |
| The rest: W3C actions (wheel), drivers of other lookups, build files | | | None |

The facts where this reference corrects the feasibility report (axis positions, positions per parent, result order) are
**not** caused by an update: the code was the same in 11.5.0.
