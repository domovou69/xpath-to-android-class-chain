# Workflow

How the project is kept correct when Appium changes: six steps, two loops. Adapted from
[xpath-to-uiselector](https://github.com/domovou69/xpath-to-uiselector/blob/main/docs/workflow.md). Parts marked
*(stage N)* do not exist yet.

```mermaid
flowchart LR
  W["1 Watch<br/>CI"] --> A["2 Analyse<br/>Claude"]
  A --> C["3 Check<br/>emulator"]
  C --> R["4 Review<br/>fresh context"]
  R --> P["5 PR + merge<br/>maintainer"]
  P --> REL["6 Release<br/>npm"]
  C -- "fix loop" --> C
  R -. "backlog" .-> KI[("known-issues.md")]
  KI -. "fix on touch" .-> C
```

| Step | Who | Output |
| --- | --- | --- |
| 1 Watch | CI, no LLM | an issue with the changed upstream files, or nothing |
| 2 Analyse | Claude, maintainer decides | which rules may have changed; new conversions to implement or defer |
| 3 Check | Claude on the emulator | verdicts per case; a fix, a new case and a new trap element when one is wrong |
| 4 Review | Claude in a fresh context | silent wrong results fixed now, the rest in the backlog |
| 5 PR + merge | maintainer | merged PR, closed issue |
| 6 Release | maintainer publishes | npm version, tag, GitHub release |

## 1. Watch

Target: the **latest npm release** of `appium-uiautomator2-driver` and the server it pins. The watched files are the ones
the reference rows cite: the server's `utils/classchain/`, `utils/predicate/`, the attribute reads and the page
source. It also watches the client that cannot call the strategy yet: .NET releases.

How it runs: [upstream-schedule.yml](../.github/workflows/upstream-schedule.yml) on the 7th of January, April, July and
October (and by hand, a dry run by default). [audit/upstream/check.js](../audit/upstream/check.js) compares the npm
latest of `appium` and `appium-uiautomator2-driver` with the versions pinned in `package.json`. A newer one opens one
issue (label `upstream`, the title names the versions, an open issue with the same title is not repeated). The issue
carries the checklist: the compare link of the server tags the two drivers pin, the driver releases and the .NET
page. Every run prints the pinned and the latest versions and the decision, in the log and on the run's Summary page.
That client is not tracked by state; the driver releases often enough that the checklist
shows up every quarter. The Sauce Labs image is not watched while it is behind. Locally:
`DRY_RUN=1 node audit/upstream/check.js` (real registry) or with `LATEST_JSON` and `OPEN_ISSUES_JSON` fixtures, as in
[test/upstream.test.js](../test/upstream.test.js).

## 2. Analyse

- New conversions come first: list what the release makes possible that the converter skips. Each is implemented or
  recorded in [known-issues.md](known-issues.md), never dropped silently.
- Then the changed files against the `reference/` rows. No rule touched: only the versions in
  `docs/environment.md` move.

## 3. Check

- Cheap checks first: unit tests, `spec:check`, the offline model
  (`node audit/model.js <seed> <count>`, several seeds at once) and `node audit/score.js --list`. The emulator only when a
  rule may have changed.
- Only an unexpected verdict is a finding. A close case that differs the way its warning says is expected.

| Check | Runs | What it proves |
| --- | --- | --- |
| `npm test` | every PR | the parser, the literal reader and the screens work without a device |
| Gate (`node audit/gate.js`) | every PR | nothing was weakened against `main`: score, tests, judge files, task files ([plan and limits](agent-workflow-plan.md#gate)) |
| `spec:check` | every PR | every reference row is cited by at least one S case |
| Model fuzz (short in `npm test`, longer with `audit/model.js`) | every converter change | XPath and class chain agree on random trees; a model, so a hint and not a proof |
| Score (`audit/score.js --list`) | every converter change | S, R, C, wrong, missed, and each difference from the R labels |
| Scanner over the corpus projects (`audit/corpus/fetch.js <folder>`, then `audit/scan-corpus.js <folder> --save`) | every scanner change | how many locators change, and that no file is damaged: it parses as before and a second run changes nothing |
| Forms (`node audit/device/run.js --forms`) | every new or changed chain form | the chains the converter writes, where they differ from the S cases, are right on the device |
| S cases (`npm run spec:device`) | after a stack or converter change | XPath and class chain return the same elements in the same order on the trap screens |
| R fuzz (`node audit/device/fuzz.js --resume`, then `--summary`) | when `audit/score.js` gives no R score; a changed set of converted XPaths rebuilds the screens, about 70 min | the same for every converted real-world XPath |
| Mutants (`node audit/device/run.js --mutants`; `--plan` for the size, `--resume`, `--summary`) | after a change of the S cases or screens | the screens can tell a wrong class chain from a right one; a mutant that survives gets a trap in `audit/device/screens.js` or a reason in `audit/device/survivors.js` |

## 4. Review

One review round per change set, in a fresh context.

## 5. PR and merge

CI runs the unit tests on Node 24 and 26, once with the parsers of the changed languages installed, and the gate. The maintainer merges.

## 6. Release

Only when what the converter writes changed. The maintainer runs `npm publish`; then an `npx` check in a clean
folder, the tag and the GitHub release.
