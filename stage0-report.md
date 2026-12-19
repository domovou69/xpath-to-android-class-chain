# Stage 0 — is an XPath → Android class chain converter worth building?

Date: 2026-12-19. Scope: facts for the maintainer's decision; no GitHub repository yet. Scripts and raw data are in
[stage0/](stage0/); they use the device oracle of `xpath-to-uiselector` (LocatorLab, screens, WebDriver client),
since the kickoff copied into [audit/device/](audit/device/).

**Result in one line:** class chain expresses 77 of the 100 sampled XPaths exactly (UiSelector: 52 exact + 12 close),
covers axes and logic UiSelector never had, is faster than UiSelector on multi-element lookups, and the Appium
clients have started to deprecate UiSelector. The plain model got 5 of its 75 answers wrong and missed 2. By the
agreed rule: **build the converter.**

## 1. What class chain and predicate string can do

Sources (pinned): driver docs at
[v10.8.8 `docs/guides/android-class-chain.md`](https://github.com/appium/appium-uiautomator2-driver/blob/v10.8.8/docs/guides/android-class-chain.md),
[v10.8.8 `docs/reference/locator-strategies.md`](https://github.com/appium/appium-uiautomator2-driver/blob/v10.8.8/docs/reference/locator-strategies.md);
server source at
[`appium-uiautomator2-server@11.7.14` `utils/classchain/`](https://github.com/appium/appium-android/tree/appium-uiautomator2-server@11.7.14/packages/uiautomator2-server/app/src/main/java/io/appium/uiautomator2/utils/classchain)
and [`utils/predicate/`](https://github.com/appium/appium-android/tree/appium-uiautomator2-server@11.7.14/packages/uiautomator2-server/app/src/main/java/io/appium/uiautomator2/utils/predicate).
Availability: class chain since driver 10.1.0 / server 11.5.0
([#1093](https://github.com/appium/appium-uiautomator2-driver/issues/1093)), predicate string since 10.2.0 / 11.6.0
([#1094](https://github.com/appium/appium-uiautomator2-driver/issues/1094)). The Sauce Labs image the project targets
(appium4-2026-11) pins driver 10.1.0: **class chain yes, predicate string no.** Between server 11.5.0 and 11.7.14 the
class chain engine got one fix (a walk stops at a cycle of children, appium-android #257) and the predicate string
strategy (#181).

| Feature | Class chain | XPath (UiA2) | UiSelector |
| --- | --- | --- | --- |
| Child / descendant steps | `/`, `**/` | yes | `childSelector` (descendant only) |
| Parent, ancestors | `..`, `^Class` | yes | `fromParent` (close) |
| Siblings | `>Class`, `<Class`, `~Class` | yes | no |
| Predicate on descendants | `[$pred$]` (one element's own attributes, any depth) | any path | no |
| Position | `[n]`, `[-n]`, over the whole chain so far | per parent; `(expr)[n]` global | `instance(n)` global |
| Logic | `AND` `OR` `NOT`, parentheses | yes | AND only |
| Text tests | `==` `BEGINSWITH` `ENDSWITH` `CONTAINS` `LIKE` `MATCHES` (whole value), `IN`, `BETWEEN`, `<` `>` | XPath 2.0 functions | `text` / `textContains` / `textStartsWith` (case-insensitive) / `textMatches` |
| Case | **case-sensitive** by default; `[c]` folds case, `[d]` diacritics | case-sensitive | `*Contains`/`*StartsWith` case-insensitive |
| Attributes | every plain page-source attribute, aliases, `bounds.left…height`, `actions` | page-source attributes | a fixed set |
| Attribute values | read by `UiElementSnapshot.getAttributeValue`, as the page source does | page source | the node's own values (range widgets differ) |
| Class | exact; `class MATCHES` / `CONTAINS` for patterns | exact | exact, `classNameMatches` |
| Depth limit | `snapshotMaxDepth` (70), as XPath | 70 | none |
| Toasts | **not searched** | found (page source adds them) | no |
| Scrolling | no | no | `UiScrollable` |

What class chain cannot do that XPath can:
- **a position per parent on a typed step** (`//A/B[2]` = the second `B` of each `A`; class chain `[2]` is the second of
  all matches). `//A/*[2]` can still be written as ``A/*[`index == 1`]``;
- a union of different paths (only `OR` inside one step's predicate), `following::` / `preceding::` beyond siblings,
  a path inside a predicate (`[./A/B]`, `[../X]`), a self-or-descendant test (`[descendant-or-self::…]`);
- XPath functions that have no operator: `string-length`, `normalize-space`, `translate`, `substring`, `count()`,
  numeric casts of a text (`@text=1`);
- toasts.

Device facts measured here (`stage0/probe.js`): `text == ''` matches both a missing and an empty text, like XPath
`@text=""`; a missing resource id is `nil` (`resource-id == ''` matches nothing, as XPath `@resource-id=""` does);
a node without a class name is `android.view.View` for XPath but matches only `class == nil` in a class chain, so
the exact form of an XPath `android.view.View` step is ``*[`class == 'android.view.View' OR class == nil`]``.

## 2. Status of driver#812 and deprecation signals

Facts only:

- [appium-uiautomator2-driver#812](https://github.com/appium/appium-uiautomator2-driver/issues/812) "UiSelector being
  deprecated": **closed as completed on 2026-11-28**, the closing comment points to the new predicate string and class
  chain strategies ("as fast as UiSelector ones with even more sophisticated features").
- Driver docs ([v10.8.8 locator-strategies.md](https://github.com/appium/appium-uiautomator2-driver/blob/v10.8.8/docs/reference/locator-strategies.md#uiautomator)):
  a warning that Google plans to deprecate and remove `UiSelector`, which "will render all `-android uiautomator`-based
  locators invalid"; "Prefer Predicate String and Class Chain for new tests"; the driver logs a warning once per
  session for `UiScrollable` locators. Class chain is "the recommended replacement of UiAutomator locators".
- Driver changelog: 10.4.0 converts CSS selectors to class chain instead of UiSelector
  ([#1095](https://github.com/appium/appium-uiautomator2-driver/issues/1095)); 10.3.0 adds a gesture `mobile: scroll`
  and a guide on migrating from `UiScrollable` ([#1091](https://github.com/appium/appium-uiautomator2-driver/issues/1091)).
- **Clients:** java-client 11.1.0 "Add the Android class chain and predicate string locators and deprecate
  `UiSelector`" ([#2508](https://github.com/appium/java-client/pull/2508),
  [CHANGELOG at v11.1.0](https://github.com/appium/java-client/blob/v11.1.0/CHANGELOG.md)); python-client v6.7.11
  marks `AppiumBy.ANDROID_UIAUTOMATOR` `@deprecated` ("Use ANDROID_PREDICATE or ANDROID_CLASS_CHAIN")
  ([appiumby.py at v6.7.11](https://github.com/appium/python-client/blob/v6.7.11/appium/webdriver/common/appiumby.py)).
  The Ruby client has the new strategy names since 14.3.0; .NET has them on `main` only, not in 9.1.0
  (corrected at the kickoff, see [PLAN.md](PLAN.md)).
- Google: the [UI Automator legacy page](https://developer.android.com/training/testing/other-components/ui-automator-legacy)
  says "UiCollection, UiObject, UiScrollable, and UiSelector are being deprecated in a future release", **with no
  date or version**. The [uiautomator release notes](https://developer.android.com/jetpack/androidx/releases/test-uiautomator)
  up to 2.4.1 (2026-11-04) have no entry that deprecates or removes `UiSelector` / `UiObject`.

## 3. Speed on the emulator

`stage0/speed.js`, [stage0/speed/summary.md](stage0/speed/summary.md). AOSP_API_36 headless (4 cores), Appium 4.0.1,
driver 10.1.0, server 11.5.0. 10 locators, the same elements for all three strategies (checked by fingerprints first);
two LocatorLab screens (≈60 and ≈600 leaves, targets at the end); 7 passes, each a fresh app start + one untimed
lookup, then one cold lookup per locator and strategy, order rotating; median.

**Limit:** the host was heavily loaded during the run (another app; host load average 17, swapping), so the guest
never settled below load 1.5 and the passes split into fast (~300 ms) and slow (~1500 ms) ones. Only differences
seen in the fast and the slow passes alike are reported. The first locator after a launch (`text`) carries a
first-lookup cost and is left out.

| Lookup, large screen | Class chain | UiSelector | XPath |
| --- | --- | --- | --- |
| single element (7 locators), range of medians | 278–1143 ms | 298–1280 ms | 322–1945 ms |
| all 61 buttons (findElements) | **1380 ms** | 5960 ms | 1912 ms |
| all 60 rows by id (findElements) | **1746 ms** | 4345 ms | 1995 ms |

- **Single element:** the three strategies are in one band; per locator the winner changes and the spreads overlap.
  Class chain is not slower than UiSelector, and is faster than XPath for an id lookup (0.59×).
- **Many matches:** class chain is 3–4× faster than UiSelector (in every pass, including the fastest:
  302 vs 671 ms, 360 vs 730 ms) and 0.7–0.9× of XPath. This agrees with the driver docs' own table.
- A quiet-host rerun (≈25 min) would firm up the single-element numbers; it would not change the decision.

## 4. Model pilot

Sample ([stage0/sample.js](stage0/sample.js)): 100 XPaths from `xpath-to-uiselector` `audit/llm/input.json`, stratified
by group and by the UiSelector converter's outcome, skips drawn more often: S 12 exact / 4 close / 10 skip, R 40 exact /
8 close / 26 skip; 19 projects. Run: Opus 5.5 medium, no rules, isolated like `audit/llm/run.js` (empty temp folder,
Read + Write, no settings/MCP/session), prompt [stage0/pilot/prompt.md](stage0/pilot/prompt.md). **2.0 min, $0.46**
(CLI `total_cost_usd`, API price), 13.5k output tokens.

Device check ([stage0/pilot/verify.js](stage0/pilot/verify.js)): every class chain against the elements of its own
XPath, findElements by both, compared by fingerprint and order. S items on the six edge-case screens + the `llm`
screen; R items on five random screens and a matrix screen generated from the XPath, + `llm`; R XPaths the generator
cannot read (21) on a hand-made or skeleton screen ([stage0/pilot/screens.js](stage0/pilot/screens.js)): the target
path plus near misses (earlier and later siblings for each position, a sibling without each attribute test, two
containers so a position per parent and a global position differ). 19 min.

| Verdict | Count | Items |
| --- | --- | --- |
| correct | 68 | 9 of them are XPaths the UiSelector converter skips (unions, `contains(@class)`, `(//A)[3]//B`, absolute paths, `(//A/descendant::B)[n]`), 9 are its close forms |
| wrong | 5 | 3 × `android.view.View` step without `class == nil` (x091, x467, x606); `upper-case(@text)="OK"` → `text ==[c] 'OK'` also takes the Kelvin sign (x672); x194 (see below) |
| invalid | 0 | |
| skip | 25 | 23 right (10 XPaths that match nothing on Android or are invalid, 13 not expressible); **2 missed**: x313 `/parent::`, x394 `/..//` — the model said "class chains have no parent axis" (true on iOS, not on Android) |
| nothing matched | 2 | x442 `@package` (LocatorLab cannot set a package), x489 `@resource-id=""` (matches nothing on both sides) |

x194 (``text == ''``): in the verify run the XPath found 4 elements and the class chain 1 on two screens, twice; three
direct repeats on the same screen gave 1 and 1. Not resolved; counted as wrong.

The model's skip / convert decisions agreed with my own labels (made before the run) on 98 of 100. Its mistakes are
systematic: the class-less node rule, a Unicode case fold, and iOS knowledge applied to Android.

## 5. How many XPaths class chain can express

My labels ([stage0/pilot/expressible.json](stage0/pilot/expressible.json)), written before the model run and checked
against the device results:

| | Count |
| --- | --- |
| expressible exactly (as XPath elements, same order) | **77** (6 need the `class == nil` form for `android.view.View`) |
| not expressible | 13: 11 positions per parent on typed steps (mostly long `/hierarchy/…[n]` paths), 1 self-or-descendant union, 1 numeric text comparison |
| nothing to express (web/iOS attributes, invalid XPath, an XPath that matches nothing in the page source) | 10 |

The UiSelector converter on the same 100: 52 exact, 12 close, 36 skipped. Of the 90 XPaths that can match on Android,
class chain covers 86 % exactly against UiSelector's 58 % exact (71 % with close forms). A converter could add close
forms for the 11 per-parent positions (global position + warning when each parent has one match).

## 6. Recommendation by the agreed rule

1. "Class chain is not faster, can do nothing new, and there are no deprecation signals → don't build": **not met**.
   It is faster for multi-element lookups, adds axes, siblings, `OR`/`NOT`, `ENDSWITH` and case-sensitive substring
   tests (exact where UiSelector was close), and the Java and Python clients already deprecate UiSelector.
2. "The model makes ≈0 mistakes → rules and a skill instead of code": **not met**. Plain Opus medium: 5 wrong of 75
   answers (6.7 %) + 2 missed.
3. Otherwise → **build the converter.**

Note for the decision: the mistakes are few and systematic; with rules (as in xpath-to-uiselector, where rules took
plain Opus from 43 wrong to 0) a model might reach ≈0. That is the cheaper alternative, but by the agreed rule the
plain run decides.

## 7. Project size by stage

The XPath AST parser, the scanner, LocatorLab, the screens and the fuzz of `xpath-to-uiselector` are reused; the
class chain emitter, the reference rows and the edge cases are new.

| Stage | Content | Estimate |
| --- | --- | --- |
| 0 | this report | done |
| 1 | kickoff: repo, PLAN.md, reference rows from the server source (class chain, predicate, attribute reads), client API per language (`AppiumBy.androidClassChain`, `AppiumBy.ANDROID_CLASS_CHAIN`, WDIO has no prefix → `driver.$('-android class chain:…')`?) | ≈1.5 h |
| 2 | edge cases (≈150 S, from the uiselector set + axes, siblings, `class == nil`, case folds) and the oracle with class chain | ≈2 h |
| 3 | converter core: AST → steps, axes, predicates, positions, quoting; close forms with warnings | ≈3 h |
| 4 | scanner and strategy rewrite in source files (Java, Kotlin, Python, JS/TS, C#, Ruby) | ≈2 h |
| 5 | device fuzz on the real-world corpus + mutants per S case (the uiselector #49 method) | ≈2.5 h |
| 6 | docs, upstream watch, release (npm), playground | ≈1.5 h |
| | **total** | **≈12.5 h** |

## Side findings

- `xpath-to-uiselector` `audit/device/fuzz-screens.js` `generate()` loops forever on x523 (a 10-step `/hierarchy`
  path, A-ref from the corpus). Audit tooling only, not the converter; a backlog item for that repo.
- The model's "no parent axis" error shows that a class chain prompt or skill must state the Android axes explicitly.
