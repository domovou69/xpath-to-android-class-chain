# Plan — xpath-to-android-class-chain

Converts Appium XPath locators in Android tests to UiAutomator2 class chain locators (`-android class chain`), and
refuses to convert the ones that have no class chain finding the same elements.

Started 2026-12-19. Related projects: [xpath-to-uiselector](https://github.com/domovou69/xpath-to-uiselector) (the
same input, target `UiSelector`; the parser, the device oracle and the corpus come from it),
[xpath-to-class-chain](https://github.com/domovou69/xpath-to-class-chain) (iOS). Feasibility study:
[audit/feasibility/README.md](audit/feasibility/README.md).

## 0. Health check

Checked 2026-12-19 against the sources and release pages.

| Component | Latest release | Deprecation notices | Vendor direction | Verdict |
| --- | --- | --- | --- | --- |
| `-android class chain` (driver strategy) | since driver 10.1.0 / server 11.5.0, 2026-11-23 | none found | The driver docs call it the recommended replacement of UiAutomator locators ([driver#812](https://github.com/appium/appium-uiautomator2-driver/issues/812) closed with it) | green, 3 years; young: less than a month old, so behaviour may still change |
| `-android predicate string` | since driver 10.2.0 / server 11.6.0, 2026-11-24 | none found | The same as the class chain ``**/*[`predicate`]`` ([guide](https://github.com/appium/appium-uiautomator2-driver/blob/v10.8.8/docs/guides/android-class-chain.md#predicate-string-strategy)) | green, 3 years |
| `appium-uiautomator2-driver` | 10.8.8, 2026-12-18 | none for the driver; `UiSelector` is to be removed by Google (no date) | Several releases a week | green, 3 years |
| UiAutomator2 server | 11.7.15 on npm; driver 10.8.8 pins 11.7.14 | none found | Monorepo `appium/appium-android` | green, 3 years |
| Appium | 4.1.0, 2026-12-09 | none found | Driver needs `^4.0.0-beta.8` | green, 3 years |

### Clients: can a test call the strategy?

| Client | Latest release | Class chain | Since | What the scanner writes |
| --- | --- | --- | --- | --- |
| java-client (Java, Kotlin) | 11.1.0 | `AppiumBy.androidClassChain(…)`, `@AndroidFindBy(androidClassChain = …)` | **11.1.0**, 2026-11-30 | the call and the string; an older client fails to compile |
| Python | 6.7.11 | `AppiumBy.ANDROID_CLASS_CHAIN` | **6.2.0**, 2026-11-26; missing in 7.0.0-beta.1 | the call and the string |
| Ruby (`ruby_lib_core`) | 14.5.1 | `:android_class_chain` | **14.3.0**, 2026-11-26 | the call and the string |
| .NET | 9.1.0 | `MobileBy.AndroidClassChain(…)` on `main` only ([#1188](https://github.com/appium/dotnet-client/pull/1188), merged 2026-12-03) | **not released** | report only until a release has it |
| WebdriverIO | 10.3.0 | the prefix `-android class chain:` in `$()` and `$$()` ([`findStrategy.ts`](https://github.com/webdriverio/webdriverio/blob/v10.3.0/packages/webdriverio/src/utils/findStrategy.ts)) | **10.3.0**, 2026-12-31 | the string; the strategy in `findElement(s)('xpath', …)` |

Read from the sources at those tags; only WebdriverIO was also run (2027-01-01). TypeScript and JavaScript are 30 % of the corpus
by project.

## Why and what next

- Goal: an npm package that rewrites XPath to class chain in test sources, exact or not at all.
- Why: the Java, Python and Ruby clients already deprecate `UiSelector`. Class chain expresses 77 of 100 sampled
  XPaths exactly (`UiSelector`: 52), and is 3–4× faster than `UiSelector` when many elements match.
- If the device contradicts an exact form: that form becomes close or a skip; the project goes on.
- If the model plus rules reaches 0 wrong later: publish the rules as a skill next to the converter.

## Target versions

**The latest releases: Appium 4.2.0, driver 10.13.4, server 11.10.10** (until 2026-12-31: 4.1.0, 10.8.8, 11.7.14). Older
drivers from 10.1.0 have the strategy but are not tested; the README will say so. Pins and device:
`docs/environment.md`.

## Facts the rules build on

Measured in stage 0 on driver 10.1.0 / server 11.5.0, or read from the sources; each has rows in
[reference/](reference/README.md). Stage 2 confirmed or corrected them on the pinned stack.

| Fact | Consequence |
| --- | --- |
| A node without a class is `android.view.View` in the page source, but `class == nil` in a class chain | `//android.view.View` → ``**/*[`class == 'android.view.View' OR class == nil`]`` |
| `text == ''` matches an empty and a missing text | `@text=""` converts directly |
| A missing `resource-id` is `nil`; `resource-id == ''` matches nothing | the same as XPath `@resource-id=""`: nothing matches |
| Positions on child and descendant steps are global: `[n]` counts over all matches of the step, never per parent | `(//A)[n]` is exact. `//A/B[n]` with n ≥ 2 is exact through the axes (CC-11). `//A/B[1]` is close: findElement right, findElements one element. `//A/B[last()]`: skip. `index` also counts children without a visible area, so it does not replace a position |
| Results are not sorted: a child step after nested elements, and axis steps, can leave document order | `//A/B` → ``**/B/..[`class == 'A'`]/B``: the first element is always right, the order of a findElements list can differ. The plain `**/A/B` can start with another element |
| Toasts are not searched | `//android.widget.Toast` is a skip |
| `MATCHES` takes the whole value, a Java regex, no flags | XPath `matches()` searches a substring and compiles with `UNIX_LINES`: wrap the pattern and set inline flags |
| Text tests are case-sensitive; `[c]` folds case like Unicode | `contains`, `starts-with`, `ends-with` are exact; `upper-case` with `[c]` also takes the Kelvin sign: write `MATCHES '[oO][kK]'` |
| Android has axes: `..`, `^`, `>`, `<`, `~` (iOS has no parent axis) | axes convert; the position on an axis counts per element, as in XPath (corrected in stage 1; the driver guide says otherwise) |
| `snapshotMaxDepth` (70) limits class chain as it limits XPath | no depth difference, unlike `UiSelector` |

## Rules

From `locator-converter:build`: exact, close with a warning, or skip with a reason; the device proves a rule before
the converter has it; wrong conversions are a headline number of their own; published results are never rescored.

## Scoring (fixed before the first measurement)

Version v2. Correct 1, close match 0.5, wrong −1, invalid −1, missed 0; a right skip is outside the denominator.

- Edge cases (S): 100 × sum of credit / cases with an exact or close form, all cases weigh the same.
- Real-world locators (R): the same over the distinct Android XPaths with an exact or close form. The list is frozen at
  the end of stage 2 from the reference rows, not from what the converter converts.
- Conversion rate (C): converted / all Android literals of the corpus (1645).
- Headline: R, S, C, wrong, missed. Release needs 0 wrong and 0 missed on S, 0 wrong on R.

## Kit plugins

| Plugin / skill | What it gives this project | Scope |
| --- | --- | --- |
| `locator-converter:build` | the method, scoring, scanner traps | project, stages 1–5 |
| `mobile-test-runs:android-emulator` | headless start, quiet guest; its hook refuses timed runs on battery | project, stages 2, 3, 5 |
| `publishing:npm-release`, `publishing:github-pages-playground` | release and playground steps; its hook keeps `npm publish` with the user | project, stage 6 |
| `git-guard`, `project-kit` | already on | user |

Not proposed: `llm-benchmark` (no model comparison in this plan), third-party plugins (nothing with a noticeable gain).

## Lessons from the previous project

| # | What it did | What it cost | Here |
| --- | --- | --- | --- |
| 1 | Mutants were added after 2.0.0 | 239 of 507 survived, a sixth screen and a second full run | the `traps` screen is here from the start; mutants run in stage 5, before the release |
| 2 | Compose screen and cases added after 2.0.0 | a separate stage | Compose cases are part of stage 2 |
| 3 | `(//A//B)[n]` looked exact in the source, the device said no | a correction round | every form with a position or an axis gets a device case before the converter |
| 4 | Rules written as "case-insensitive", "no flags" from memory of the API | wrong reference rows, fixed after the fuzz | rows cite file and line at the server tag, then the device |
| 5 | Client support assumed (stage 0 of this project: ".NET also has the names") | wrong for released .NET and for WebdriverIO | client table above; stage 4 checks each call against the released client |

## Scope

- In: Java, Kotlin, Python, Ruby and JS/TS (WebdriverIO) sources rewritten (the call and the string); C#, data files reported with the
  class chain until their client supports it.
- Out: `UiSelector` → class chain (maybe a separate tool later); WebView and iOS XPaths; non-default driver settings;
  physical phones; speed measurements (done in stage 0).

## Stages

One branch and one PR per stage. "Window" is the share of a 5-hour usage window, derived from the share per hour of
xpath-to-uiselector (≈12 % per hour), not measured here. Wall times are from the [feasibility report](audit/feasibility/README.md), section 7.

| # | Stage | Output | Wall time | Window | Model / effort | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | Feasibility | [audit/feasibility/README.md](audit/feasibility/README.md) | — (0 left) | — | Opus 5.5 high | done |
| 1 | Kickoff and reference | this plan, carry-over; [`reference/`](reference/README.md) rows for class chain, predicate, attribute reads, XPath, each with file and line at server 11.7.14; what changed since 11.5.0 | ≈1.5 h | ≈18 % | Opus 5.5 medium | done |
| 2 | Edge cases and oracle | [211 S cases](audit/spec/cases.js) (155 exact, 18 close, 38 skip; one skip added in stage 3) and 18 chain facts, all confirmed on the device; `spec:check`; [R list](audit/corpus/r-list.json) frozen: 1610 distinct Android XPaths, 1308 exact, 96 close, 206 skip | ≈2 h | ≈24 % | Opus 5.5 medium | done |
| 3 | Converter core | [lib/converter.js](lib/converter.js): XPath → exact, close with warnings (and whether findElement is right) or skip with a reason; [offline model](audit/model.js) of both engines with a fuzz; [73 forms](audit/spec/forms.js) confirmed on the device. S 94.8, R 96.3 (against the labels), C 87.4; on S 0 wrong, 0 missed; on R 1 missed | ≈3 h | ≈36 % | **Opus 5.5 high** | done |
| 4 | Scanner and strategy rewrite | [lib/scanner.js](lib/scanner.js) and the [command line](xpath-to-android-class-chain.js): Java, Kotlin, Python, Ruby rewritten; C#, JS/TS, data files reported; preview, `--write`, `--exact`, `--json`. On the [20 corpus projects](audit/corpus/scan.json): 3634 locators, 1101 changed in 191 files (65 close), 1754 reported, 779 skipped, 0 files damaged. No Ruby in the corpus: fixtures only | ≈2 h | ≈24 % | Opus 5.5 medium | done |
| 5a-1 | Fuzz run | `audit/device/fuzz.js`: every converted XPath of R on random, matrix and witness screens, differences only counted; then a short speed check of the long forms (3 passes) while the emulator is up | ≈10 min + 1–2 h in the background | ≈3 % | Sonnet 5.5 low | done 2026-12-20: 7998 pairs, 0 wrong, 0 not run, 68 vacuous (of 1403 XPaths); long forms: results/speed-long.json |
| 5a-2 | Differences | cause of each wrong or vacuous pair, fixes, only the affected pairs again; 0 wrong. Skipped when 5a-1 finds none | ≈40 min | ≈8 % | Opus 5.5 medium | done 2026-12-20: all 68 vacuous came from the screens, not the converter (54 paths from the window root built 3 levels too deep, 9 steps after `(…)[n]`, 5 child steps with `@index`); 295 pairs run again; now 8073 pairs, 1403 of 1403 XPaths confirmed, 0 wrong, 0 vacuous |
| 5a-3 | Score and PR | R wrong count from the device in `audit/score.js`, one review round, PR | ≈30 min | ≈6 % | Opus 5.5 medium | done 2026-12-20: S 94.8, R 96.3 (0 wrong, from the device), C 87.4, the same as before; a converted R locator without a current device verdict is now an error |
| 5b-1 | Mutant generator | `audit/device/mutants.js`: wrong class chains for each of the 173 converted S cases; `run.js --mutants` with the verdict; tests; no emulator | ≈20 min | ≈5 % | Opus 5.5 medium | done 2026-12-20: 1965 mutants, 17247 pairs at most; a killed mutant does not run again, so 35–60 min expected at the fuzz speed (147 min if none died) |
| 5b-2 | Mutant run | `run.js --mutants` on the emulator, survivors only counted; then `speed-long.js` again (3 passes) | ≈10 min + about 1 h in the background | ≈3 % | Sonnet 5.5 low | done 2026-12-20: 1479 of 1965 mutants killed, 486 survived, 0 not run; 6797 pairs, 0 lost, 6 min. findElement times confirmed |
| 5b-3 | Survivors and PR | a trap or a recorded reason for every surviving mutant, the affected cases again, one review round, PR | ≈40 min | ≈8 % | Opus 5.5 medium | done 2026-12-20: of 1965 mutants 1855 killed, 110 survive with a [recorded reason](audit/device/survivors.js), 0 without; six new trap screens, all 211 S cases confirmed on them, converter unchanged; S 94.8, R 96.3, C 87.4 as before |
| 6a | Docs | [README](README.md) as the npm page, [docs/reference.md](docs/reference.md), [docs/results.md](docs/results.md); examples checked against the converter, commands against the packed package in a clean folder | ≈20 min | ≈4 % | Opus 5.5 medium | done 2026-12-20 |
| 6b | Upstream watch and package | a quarterly workflow (the 7th of January, April, July, October) that opens an issue on a new npm latest of Appium or the driver; `files`, `keywords`, `homepage` in `package.json`; `npm pack` checked | ≈15 min | ≈3 % | Sonnet 5.5 medium | done 2026-12-20: `upstream-schedule.yml` + `audit/upstream/check.js` (tested on same, new and duplicate cases); `files` cuts the package from 114 files / 748 kB to 12 files / 38 kB; packed archive installed and run in a clean folder; `stage0/` moved to `audit/feasibility/` |
| 6c | Playground | GitHub Pages page from the library's own modules, parity check on all S cases, link in the README | ≈25 min | ≈5 % | Sonnet 5.5 medium | done 2026-12-20 (PR #12): `site/` builds `lib/converter.js` + `xpath.js` + `predicate.js` into one browser script, `site/check.js` (in `npm test` and before each deploy) matches the page with the library on 211 S cases, `pages.yml`, [docs/playground.md](docs/playground.md); live, Pages enabled |
| 6d | Release 1.0.0 | after 6c, so that the npm page has the playground link: version PR (README: badge instead of "Not on npm yet"), tag, `npm publish` by the user, `npx` check in a clean folder, GitHub release | ≈10 min | ≈2 % | Sonnet 5.5 low | done 2026-12-20: [1.0.0 on npm](https://www.npmjs.com/package/xpath-to-android-class-chain), tag `v1.0.0`, [GitHub release](https://github.com/domovou69/xpath-to-android-class-chain/releases/tag/v1.0.0); `npx` in a clean folder prints 1.0.0 and converts a test XPath. CI moved to Node 24 and 26 in the same session (PR #14) |
| 6 | Docs, upstream watch, release | reference for users, watch on npm latest, npm 1.0.0 (published by the user), playground | ≈1.5 h | ≈18 % | Opus 5.5 medium | done 2026-12-20: 6a–6d below, 1.0.0 on npm |
| | Total | | ≈12.5 h over 6 sessions | ≈150 % of one window | | |

Cheaper path: drop the playground (≈30 min) and the Compose cases (≈20 min); ship Java, Kotlin and Python only in
stage 4 (≈40 min). Lost: no online try-out, no evidence on Compose screens, no Ruby. Do not cut stage 5: the model
pilot's mistakes were of the kind only the device shows.

Done means, per stage: 1, every fact above has a row; 2, no S case without a device verdict; 3, S has 0 wrong and 0
missed; 4, the context files are rewritten as expected and still parse; 5, 0 wrong on R, every surviving mutant has a
recorded reason; 6, `npx` works in a clean folder.

## After the release

- WebdriverIO: an issue instead of a PR, the maintainers write the code:
  [webdriverio#16648](https://github.com/webdriverio/webdriverio/issues/16648) (2026-12-21) asks for
  `-android class chain` in `DIRECT_SELECTOR_REGEXP`. 10.3.0 (2026-12-31) has it, so JS/TS is rewritten: 1069 of 1343
  corpus locators, 0 files damaged, checked on the emulator with the released package ([docs/clients.md](docs/clients.md)).

## Decisions

| Date | Decision | Why | By |
| --- | --- | --- | --- |
| 2026-12-19 | Build the converter | the agreed stage 0 rule: class chain is faster for many matches and covers more; plain Opus had 5 wrong of 75 | user |
| 2026-12-19 | Target the latest releases of Appium, the driver and their dependencies, not the Sauce Labs image | the strategy needs a current driver; replaces the earlier "Sauce Labs image as the minimum" | user |
| 2026-12-19 | Copy the locator-neutral code instead of depending on the sibling checkout | the repository must work on its own | user |
| 2026-12-19 | Core and mutants on Opus high, the rest on medium | cost | user |
| 2026-12-19 | Enable `locator-converter`, `mobile-test-runs` and `publishing` for this project (`.claude/settings.json`) | stages 1–6 use their skills and hooks | user |
| 2026-12-19 | No WebdriverIO PR until the converter is finished and published on npm; then a separate task, outside the stages | the converter comes first | user |
| 2026-12-19 | `//A/B` and a final `//A/B[1]`: exact for findElement, close with a warning for findElements or an unknown call; `//A/B[n]`, n ≥ 2: exact; `//A/B[last()]` and a `[1]` with a step after it: skip, unless the parent is one element | order probe on the device: the first element is never wrong in these forms | user |
| 2026-12-19 | `ancestor::A[1]`, `preceding-sibling::A[1]`, `following-sibling::A[n]`: close with a warning that the first element can differ when several elements match before the axis. S and R compare whole lists, so every close form counts 0.5 | the usual locator starts from one element, where they are right | Claude, stage 2; confirmed by the user, stage 3 |
| 2026-12-19 | The expected outcome of two S cases follows the converter: F07 `//*/A` is exact (it is `//A`), P02 `/hierarchy/A/…/C[2]/D[1]` is close (a step before the position can match several elements on another screen) | F07: the hand-written chain lost the window root (form W46); P02: rows CC-10, CC-12 | user |
| 2026-12-19 | Toasts found by text: the locator converts as exact, the README names the limit, and the scanner (stage 4) adds a hint when the name around the locator contains "toast" | the XPath does not show that a toast is meant; a warning on every text locator would be noise | user |
| 2026-12-19 | Client calls are checked against the latest releases, not the first ones with the strategy; the first ones are only the minimum versions in the README | users upgrade to the current client | user |
| 2026-12-19 | Close locators are rewritten with a warning; `--exact` leaves them alone | the preview shows the warning before anything is written | Claude, stage 4 |
| 2026-12-19 | The remaining stages run on Opus 5.5 medium; stage 5 is split into two windows (fuzz, then mutants) | cost and context use | user |
| 2026-12-20 | The upstream watch runs once a quarter, on the 7th of January, April, July and October, as in the sibling converters | one schedule for all converters, chosen to match the Sauce Labs image updates; this project still targets npm latest, because the Sauce image is behind for now | user |
| 2026-12-20 | Physical phones and other Android versions are not checked; the README says so and asks for issues | cost | user |
| 2026-12-20 | CI on Node 24 and 26 only, `engines.node >=24`, actions at their current majors (PR #14, same change in the sibling converters) | Node 20 and 22 are end of life and the actions forced Node 24; customers are not affected | user |
| 2026-12-21 | WebdriverIO: an issue ([#16648](https://github.com/webdriverio/webdriverio/issues/16648)), not a PR | the prefix is a one-line change the maintainers can make; an issue asks without pushing | user |
| 2027-01-01 | Stack moved to Appium 4.2.0, driver 10.13.4, server 11.10.10; only the S cases and the forms were run again, the R fuzz and the mutants were not | the class chain and predicate code of the server did not change; 4065 comparisons gave the same result as on the old stack | user |
| 2027-01-01 | JS/TS with WebdriverIO is rewritten: `$`, `$$`, `findElement(s)('xpath', …)`; everything else is reported. Older WebdriverIO is not blocked: the README, the docs and one line of the command line name 10.3.0 | 10.3.0 has the prefix; an older version fails with a clear error | user |

## Risks and limits

- The strategy is weeks old and the driver ships several times a week: pins stay fixed within a stage and move between
  stages, with the S cases re-run.
- The order and first-element forms are long (`//A/B` goes up and down again). Measured on two large screens
  (`audit/device/results/speed-long.json`): findElements is 60-80 ms slower than the XPath for `[n]` and following-sibling
  on a flat list of 400 elements, about equal elsewhere.
- The R labels come from [r-list.js](audit/spec/r-list.js), which reads the reference rows, not from the device. Stage 5
  ran every converted one and found no wrong conversion; the list stays as frozen. The converter already differs from 10 labels (`node audit/score.js --list`).
- 22 of the 29 close forms and the S case P02 never differed from the XPath on the test screens (`shown: false` in
  `audit/device/results/forms.json`): their warning follows from the reference rows, not from a seen difference.

## Open questions

- **Predicate string.** ``**/*[`p`]`` could be written as a predicate string. Recommended: always write class chain,
  one strategy for every result; revisit if users ask.
