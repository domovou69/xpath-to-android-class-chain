# Class chain

Files are under `S/utils/classchain/` unless a path is given ([path prefixes](README.md)).

## Syntax

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| CC-01 | A chain is steps separated by `/`. `**/` before a step makes it a descendant step, without it the step takes children. A leading `/`, a trailing `/`, an empty chain or a space outside a predicate is an error | `ClassChainParser.java:55-72`, `:96-98` | JVM | Emit no leading `/` and no spaces between steps |
| CC-02 | The first step is relative to the node above all windows: `A` is a window root, `**/A` any element | `AxTreeAccess.java:106-123` | source | `/hierarchy/A` → `A`; `//A` → `**/A` |
| CC-03 | A step type is `*` or a class name: Java identifiers joined by dots. `$` is allowed, `-` is not | `ClassChainParser.java:143-167`, `:251-259` | JVM | Any other name: `` *[`class == '…'`] `` |
| CC-04 | The type must equal the class name exactly; no subclasses. A node without a class matches only `*` | `ClassChainEvaluator.java:303-307` | JVM | `//android.view.View` needs `class == nil` too (AT-03) |
| CC-05 | `` [`p`] `` tests the element, `[$p$]` needs at least one descendant that passes, at any depth. A marker inside its own predicate is doubled | `ChainStep.java:34-46`, `ClassChainParser.java:169-204`, `ClassChainEvaluator.java:303-351` | JVM | `//A[.//B[@t='x']]` → `[$class == 'B' AND text == 'x'$]`. One element must pass the whole predicate |
| CC-06 | Several predicates are allowed and all must pass; they stand before the position. One position per step, not zero; a negative one counts from the end | `ClassChainParser.java:79-95`, `:217-244` | JVM | `A[2][@x]` (a test after the position) has no direct form |
| CC-07 | There is no negation, union or predicate on an axis inside a predicate: a predicate reads attributes of one element | `S/utils/predicate/PredicateParser.java:212-232` | source | `not(.//B)`, `not(../B)`: skip |

## Positions

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| CC-08 | On a child or descendant step `[n]` counts over all matches of the step, from all elements of the previous step together | `ClassChainEvaluator.java:156-168`, `:364-372` | device | `(//A)[n]` → `**/A[n]`, `(//A//B)[n]` → `**/A/**/B[n]`, `[last()]` → `[-1]`: no difference found |
| CC-09 | The count follows the order of CC-16 | `ClassChainEvaluator.java:174-219` | device | `(//A/B)[1]` → ``**/B/..[`class == 'A'`]/B[1]`` is exact. `(//A/B)[n]`, n ≥ 2 or `last()`: skip, the n-th match can be another element when an `A` contains another `A` |
| CC-10 | When every earlier step has one match at most, the global position is the position per parent | follows from CC-08 | device | `/hierarchy/A/B[2]` → `A/B[2]` with one window root. A later step is safe only after a step that cannot match twice |
| CC-11 | `//A/B[n]` with n ≥ 2 **is expressible** through the axes, because their positions are per element (CC-15). The short form `**/A/B/<B[-1]/>B[n-1]` finds the same elements, the first one can differ. In document order: ``**/B/<B[-1]/..[`class == 'A'`]/B/<B[-1]/>B[n-1]``, for `//B[n]`: `**/B/<B[-1]/>B[n-1]`; with n ≥ 3 insert `/<B[n-1]/>B[n-1]` after the first `**/B`, which keeps only the parents with n children | follows from CC-15 | device | Exact, also for `*` and with predicates (repeated in every `B` step) |
| CC-12 | `//A/B[1]` and `//A/B[last()]` have no such form: the detour loses a parent with a single `B` | follows from CC-15 | device | `[1]`: ``**/B/..[`class == 'A'`]/B[1]``, findElement exact, findElements returns one element: close. `[last()]`, and `[1]` with a step after it: skip, unless the parent is one element (CC-10) |

## Axes

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| CC-13 | `..` parent, `^T` ancestors, `>T` following siblings, `<T` preceding siblings, `~T` all other siblings. None may follow `**/`; `..` takes no type and no position, predicates are allowed | `ClassChainParser.java:102-140`, `:90-92`, `ChainStep.java:78-80` | JVM | `parent::A` → `` ..[`class == 'A'`] `` |
| CC-14 | There is no parent above a window root; the other window roots are its siblings | `AxTreeAccess.java:228-247` | source | XPath reaches `<hierarchy>` there, but never returns it (XP-12) |
| CC-15 | A position on an axis counts **for each element of the previous step**, nearest first for `^` and `<`, in document order for `>` and `~`. The server has a unit test for it, `axisPositionsAreCountedPerNode` | `ClassChainEvaluator.java:234-251`, `:254-299` | device | `B/following-sibling::C[1]` → `B/>C[1]` selects the same elements. `(//B/following-sibling::C)[1]` does not convert this way |

The [driver guide](https://github.com/appium/appium-uiautomator2-driver/blob/v10.8.8/docs/guides/android-class-chain.md#rules)
(v10.8.8) says the opposite of CC-15 (the position is applied to the merged matches of the step) and of CC-17
(matches of a chain with axes come in document order). The code at both tags does neither, and the device agrees with the
code (stage 2, `audit/device/order-probe.js`).

## Order of the results

XPath returns document order (XP-03). `findElement` takes the first match, so a different order can mean a **different
element**.

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| CC-16 | Child and descendant steps go through the elements of the previous step one by one, without duplicates. `**/` steps keep document order. A child step does not when those elements are nested: all children of the outer one come first | `ClassChainEvaluator.java:174-219` | device | `//A/B` → ``**/B/..[`class == 'A'`]/B``: same elements, the first one always right, the order of the others can differ: close for findElements. The plain `**/A/B` can start with another element. Exact when the parents are equally deep (a path from the root) or one element. On 10 screens of the AOSP apps the order differed for 3 of 145 class pairs, the first element never |
| CC-17 | Axis results are grouped by the element they start from; `^` and `<` give the nearest first. Nothing sorts them later | `ClassChainEvaluator.java:234-251`, `S/utils/ElementLocationHelpers.java:110-127`, `S/utils/NodeInfoList.java:31-42` | device | Start where the order is right: `//B/..` → `**/*/B/..`; `//B/ancestor::A` → ``**/A[$class == 'B'$]``; `//B/following-sibling::C[1]` → `**/C/<B[1]/>C[1]` (all exact); `//B/following-sibling::C` → `**/C/<B[-1]/>C` (first one right). `ancestor::A[1]`, `preceding-sibling::C[1]`: close, the first one can differ when several `B` match |
| CC-18 | `findElement` stops at the first match in this order and gives the same element as the first of `findElements` | `ClassChainEvaluator.java:58-101` | JVM | One verdict covers both calls |
| CC-19 | `//A[B]` → `**/A/B/..` and `//A[.//B]` → `[$…$]` showed no difference in elements or order | follows from CC-05, CC-13 | device | Preferred forms |

## Search scope

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| CC-20 | The tree is live, with the page source's rules: invisible children are left out, depth is limited by `snapshotMaxDepth` (default 70), window roots are at depth 1 | `AxTreeAccess.java:190-225`, `S/model/settings/SnapshotMaxDepth.java:26` | source | No difference to XPath on a driver-level search (AT-12, AT-13) |
| CC-21 | Toasts are not in the tree | `AxTreeAccess.java:196-199` (window roots only) | feasibility run | `//android.widget.Toast`: skip |
| CC-22 | A search from an element never returns that element. XPath from an element searches a document whose root is that element, so `//T` can return it | `AxTreeAccess.java:107-113`, `S/core/AccessibilityNodeInfoDumper.java:161-169`, `:265-267` | source | `element.findElement(xpath("//T"))` can differ; the scanner cannot always see the receiver |
