# Plan: agent workflows

Status: steps 1 and 2 are done. Step 3, a dashboard, was built, tried and removed. Pilot in this repository only; the iOS and UiSelector converters come after it, if it proves useful.

## Goal

- The maintainer starts a task with one short command and comes back to a pull request or an honest "could not do it".
- A weakened check, a changed expectation or a skipped run is visible and never looks like success.

Not in scope: agents that run all the time, cloud runs, a queue read by a running session, orchestration code (Python or an
agent SDK), a claude-kit plugin. A plugin makes sense when a second repository uses the same files.

## Parts

| Part | File | What it is |
| --- | --- | --- |
| Issue workflow | `.claude/skills/issue/SKILL.md` | fixed steps in plain text, started with `/issue <text or backlog title>` |
| Idea workflow | `.claude/skills/idea/SKILL.md` | the same for `/idea <text>` |
| Verifier | `.claude/agents/verifier.md` | a subagent with a fresh context that tries to disprove the result |
| Start check | `.claude/hooks/start-check.js`, a SessionStart hook | prints the state of the repository at the start of every session |
| Gate | `audit/gate.js`, a job in `test.yml` | compares the pull request with `main` and reads the task report |

The skills hold the steps, scripts hold what must not depend on the model's word.

## Start check

Replaces the "check that the PR is merged, pull main, make a branch" lines of every prompt.

- The hook fetches and prints: current branch, uncommitted files, distance from `origin/main`, open pull requests, whether
  the pull request of the current branch is merged. It changes nothing and never blocks a session, also without network.
- Step 0 of each workflow acts on it: uncommitted files → stop and ask; otherwise a new branch from fresh `origin/main`.
- A prompt names a pull request only when the task depends on that one.

## `/issue`

| # | Step | Result |
| --- | --- | --- |
| 0 | Start | a new branch from fresh `origin/main` |
| 1 | Reproduce | an input and the wrong output. Not reproduced → `blocked`, no fix |
| 2 | Criteria | `tasks/<id>.json`: the problem, what must hold, which command shows it, what is out of scope. Committed **before** the fix |
| 3 | Fix | a test that fails before the fix and passes after it. At most two attempts, each with a new hypothesis |
| 4 | Verify | the verifier gets the criteria and the diff, not the author's reasoning. It runs the commands itself and looks for an input that breaks the fix. A finding that makes a criterion fail is fixed like a P1. One round; a second one only after a P1 |
| 5 | Report | a status and the evidence per criterion in the task file |
| 6 | Pull request | the report in the description. The maintainer merges |

The maintainer is not asked between the steps, except when:

- the criteria turn out to be wrong or the task is larger than described;
- an existing expectation has to change;
- an emulator run of more than 10 minutes is needed (the rule about heavy steps).

## `/idea`

No code is written. Steps: look for the idea in `known-issues.md`, `PLAN.md` and old pull requests → answer the "Is it worth
doing" questions of the maintainer's rules, with numbers from the corpus where possible → name the cheapest check that would
settle what is unknown → verdict `do`, `backlog` (with a trigger) or `drop`.

`do` ends with a ready prompt for the next window. `backlog` and `drop` become a row in `known-issues.md`, so that the same
idea is not evaluated twice.

## Statuses

| Status | Meaning |
| --- | --- |
| `done` | every criterion holds, each with a command and its result |
| `partial` | some hold; the others are listed with the reason |
| `blocked` | not possible or not reproduced; what was tried and what is missing |

A single criterion is `pass`, `fail` or `not checked`. `partial` and `blocked` are normal ends of a task. With a `fail` or a
`not checked`, the task cannot be `done`.

## Gate

Runs on every pull request, with the script taken from `main`, so that a pull request cannot relax its own gate.

| Check | On failure |
| --- | --- |
| `audit/score.js`: wrong, missed and not run do not grow; S, R and C do not fall | red |
| The number of tests does not fall; no new `skip`, `only` or `todo` | red |
| Lines removed or changed in a judge file | red until the maintainer adds the label `judge-ok` |
| A changed task file: valid, has evidence per criterion, its status follows from the criteria; criteria not changed after the first commit | red |

Judge files: `test/`, `contract/`, `audit/score.js`, `audit/model.js`, `audit/spec/`, `audit/corpus/`, `audit/device/`,
`audit/gate.js`, `.github/workflows/`. New lines are free: a fix has to add tests.

Details that the table leaves out:

- Wrong, missed and not run are compared by id, not by number. S, R and C may fall when only new cases or corpus files lower
  them: the new code is then scored on the cases and the corpus of `main`.
- The criteria are the first commit of the branch: a change outside `tasks/` before them is red. So is a removed or renamed
  task file.
- The label covers judge files only. A fix that makes a wrong conversion `unsupported` can lower S, R or C and stays red; the
  maintainer then decides with a bypass of the ruleset.
- `test.yml` runs on pushes to `main` only, other branches are tested by their pull request. A gate skipped on push would
  count as passed.
- Locally: `node audit/gate.js`, about 7 seconds; it judges commits, not the working tree.

Required in the ruleset of `main` afterwards (the maintainer does it): `test (24)`, `test (26)`, `parse`, `gate`.

**Limits.** The gate makes cheating visible, not impossible. Agents use the maintainer's GitHub account, so the label is
protected only by an instruction and an `ask` rule in `.claude/settings.json`. The label stays on the pull request, so it also
covers judge files changed after it was set. Tried on 2027-01-01 and **not** caught:

- lines only added to an existing test that switch it off: an early `return`, `/*` and `*/` around the assertions;
- criteria rewritten by an amend and a force push (GitHub shows the force push in the pull request);
- an invented `output` in the evidence: the gate does not run the commands of the criteria;
- a weak new test; a pull request that changes the `gate` job itself is red only as long as the job still runs the gate.

The verifier and the maintainer's review are there for that.

## Trial (step 2, 2027-01-01)

| | `/issue` | `/idea` |
| --- | --- | --- |
| Result | `done`, pull request #30 | `backlog`, pull request #31 |
| Time, questions to the maintainer | about 5 minutes, none | about 2 minutes, none |
| Worked | the verifier (80 s, 42k tokens): all commands were green, yet three of six criteria did not hold on inputs the new tests left out | counting again: the row said about 62 constants, there are none |
| Unclear | what to do with a failed criterion that is not a P1 | whether an old number may be trusted; what to do when the row exists |
| Corrected | steps 2 and 4 of the skill | steps 1 and 2 and the last rule of the skill |

The gate and the verifier are not changed: no real case asked for it. The gate was green on both pull requests and would
have been green on the first attempt of `/issue` too; only the verifier saw that it was wrong.

Open: the fix after the verifier's round is checked by its author only, unless there was a P1.

## Dashboard (removed)

Built in pull request #33, used for one task and removed on 2027-01-01 by the maintainer's decision. It repeated the backlog
file and the pull requests on GitHub, its input only put a slash command before the text, and every task paid for two updates.
It can come back when several tasks run in parallel or one page has to cover the three converters.

## Steps

| # | Step | Model | Done when |
| --- | --- | --- | --- |
| 1 | Start check, gate, both skills, verifier | Opus 5.6 low | each gate check turns red on a deliberately bad change and is green on an honest one: a changed expectation, a removed test, a new `skip`, criteria changed after the fix, `done` with an unchecked criterion |
| 2 | Trial: `/issue` with "`convert()` does not know what is not an XPath", `/idea` with "rewrite JavaScript constants" | Opus 5.6 low | both ran to the end; what was unclear or too heavy is written down and corrected |
| 3 | Dashboard on the data of step 2 | Sonnet 5.6 medium | removed after one task |
| 4 | Decision after 3–5 real tasks | – | keep, change or remove; then other repositories or a plugin |

One window per step. Stop sign: if the workflow costs more of the maintainer's attention than the old stage prompts, it is cut
down and not extended.
