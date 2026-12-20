# Attribute reads

A class chain reads an attribute through `UiElementSnapshot.getAttributeValue`, the same switch that fills the page
source XPath runs on (`S/model/UiElementSnapshot.java:142-260`, `:270-273`). The differences are in what is written to
the XML. `Snapshot` = `S/model/UiElementSnapshot.java`, `Dumper` = `S/core/AccessibilityNodeInfoDumper.java`,
`Attribute` = `S/utils/Attribute.java`. [Path prefixes](README.md).

| Id | Fact | Source | Check | For the converter |
| --- | --- | --- | --- | --- |
| AT-01 | The page source writes an attribute under its first name only. A predicate also takes aliases: `name` = `text`, `className`, `contentDescription`, `resourceId`, … | `Dumper:234`, `Attribute:27-86`, `Parser:162-173` ([predicate.md](predicate.md)) | JVM | `@name`, `@contentDescription` match **nothing** in XPath: never pass them through. Accept first names only |
| AT-02 | A `null` value is not written, so the XML attribute is absent; a predicate sees `nil` | `Dumper:230-233`, `Snapshot:132-136` | source | `[@a]` → `a != nil` |
| AT-03 | The tag is the class name with `$ @ # &` turned into dots and other invalid characters replaced; a missing or blank class gives `android.view.View`. The `class` attribute keeps the real value | `Dumper:180-203`, `:209-219` | feasibility run | `//android.view.View` → `` **/*[`class == 'android.view.View' OR class == nil`] ``. Not covered: a class that is only spaces. `@class='…'` → `class == '…'` without `nil` |
| AT-04 | `text` is never missing: `null` becomes `""` | `Snapshot:181-182`, `S/core/AxNodeInfoHelper.java:153-162` | feasibility run | `@text=''` → `text == ''`; `[@text]` is always true |
| AT-05 | `text` of an element with range info (SeekBar, ProgressBar, RatingBar) is the value as a float string, `50.0`, in both strategies | `S/core/AxNodeInfoHelper.java:158-160` | source | No difference, unlike `UiSelector` |
| AT-06 | `resource-id` is missing when empty | `S/core/AxNodeInfoHelper.java:118-130` | feasibility run | `@resource-id=''` matches nothing in both |
| AT-07 | `content-desc`, `class`, `package` may be empty or missing | `Snapshot:149-164` | source | `contains(@content-desc,'')` is true in XPath when missing (XP-05): drop the test |
| AT-08 | `checkable`, `checked`, `clickable`, `enabled`, `focusable`, `focused`, `long-clickable`, `password`, `scrollable`, `selected`, `displayed` are never missing | `Snapshot:145-180`, `:237-238` | source | `[@checked]` is always true; `not(@checked='true')` → `checked == false` |
| AT-09 | `extras`, `actions`, `text-size`, `text-unit` are not in the page source with default settings; a predicate reads the last three anyway. `original-text` is never in it | `Snapshot:304-324`, `Attribute:50`, `Parser:52-54` | source | XPath tests on them match nothing: skip |
| AT-10 | `index` is the place among **all** children the parent reports, also those without a visible area and null ones. A view set to `INVISIBLE` is not reported and not counted | `Snapshot:393-407`, `S/utils/classchain/AxTreeAccess.java:207-219` | device | `@index='n'` is exact. `//A/*[n]` counts visible children only, so `index == n-1` differs after a hidden sibling (12 of 72 elements of the AOSP Settings screen): use the forms of CC-11, CC-12 |
| AT-11 | `bounds` is the string `[l,t][r,b]` in XML. A predicate has only the numbers `bounds.left`, `.top`, `.right`, `.bottom`, `.width`, `.height` | `Snapshot:233-234`, `Parser:319-333`, `S/utils/classchain/ClassChainEvaluator.java:397-419` | JVM (syntax) | `@bounds='[0,1][2,3]'` → four comparisons with `AND`; partial tests: skip |
| AT-12 | Invisible children are left out, with their subtree, in both | `Snapshot:401-412` | source | No difference |
| AT-13 | XPath builds no children at depth 70 or more, counted from `<hierarchy>` = 0 | `Snapshot:380-388`, `:119-129` | source | Same limit as CC-20 |
| AT-14 | Toasts are added as children of `<hierarchy>` while they are on the screen | `Snapshot:326-361` | feasibility run | A broad XPath such as `//*` also returns a visible toast; a class chain does not |
| AT-15 | Characters that XML 1.0 does not allow become `?` in the page source only | `S/utils/XMLHelpers.java:51-61` | source | A literal with `?` in place of a control character: not realistic, backlog if seen |
| AT-16 | XPath gets only the attributes whose `@name` text occurs in the expression, or all for `@*` | `S/utils/ElementLocationHelpers.java:321-329` | source | `attribute::text` and `@ text` match nothing: skip |
| AT-17 | The page source also has `a11y-important`, `heading`, `showing-hint`, `drawing-order`, `window-id`, `live-region`, `dismissable`, … on every element, and `error`, `pane-title`, `input-type`, `selection-start`, … when they have a value | `Attribute:27-86`, `Snapshot:68-83`, `:304-324` | device (review of stage 3) | XPath tests on them can match: skip until each has a proven rule |
