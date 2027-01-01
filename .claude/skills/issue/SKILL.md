---
name: issue
description: Fix one problem from a description or a title in docs/known-issues.md, from reproduction to a pull request.
argument-hint: <text or backlog title>
disable-model-invocation: true
---

Problem: $ARGUMENTS

Work through the steps without asking in between. `partial` and `blocked` are normal ends; a result that only looks done is
not. Ask the maintainer only when the criteria turn out wrong or the task is larger than described, when an existing
expectation has to change, or before an emulator run of more than 10 minutes.

0. **Start.** Read the start check. Uncommitted files: stop and ask. Otherwise `git fetch`, then
   `git switch -c fix/<slug> --no-track origin/main`.
1. **Reproduce.** Find the row in `docs/known-issues.md` if there is one. Show an input and the wrong output. Not
   reproduced: no fix, status `blocked`, go to 5.
2. **Criteria.** Write `tasks/<yyyy-mm-dd>-<slug>.json` with status `in progress` and commit it alone, before any other
   change. Each criterion has a command that shows it, and at least one covers what must not change. A command that runs
   your own new test shows only the inputs you put in: for each criterion also test its edge, such as the same thing
   written another way, a mix of two kinds, a broken one. From here on
   `problem`, `criteria` and `outOfScope` are fixed; never amend or rebase this commit away. If they are wrong, ask; after a
   "yes" start again on a new branch. After the commit, update the dashboard (`dashboard` skill).
3. **Fix.** First a test that fails, then the fix. At most two attempts, each with a new hypothesis; then `partial` or
   `blocked`. Remove the row from `docs/known-issues.md` when it is fixed. Commit.
4. **Verify.** Start the `verifier` agent with the path of the task file and the commit range, nothing else. Fix P1 and
   every finding that makes a criterion fail, also when its command is green: this is the second attempt of step 3. None
   left: `partial`. The rest goes to `docs/known-issues.md`. A second round only after a P1; without one, write in
   `verifier` and in the pull request that the verifier has not seen the last fix.
5. **Report.** Fill in `evidence` and `status` from real output, take the verifier's result where it differs from yours, and
   commit. Run `node audit/gate.js`. Red: repair the cause. Red for a judge file: leave it red and say why in the pull
   request. The label `judge-ok` is the maintainer's; never add it.
6. **Pull request.** Push and open it: problem, criteria with evidence, the verifier's findings, what was not checked. Do not
   merge. Update the dashboard (`dashboard` skill). Tell the maintainer the status first, then what needs a decision.

```json
{
  "title": "convert() names what is not an XPath",
  "problem": "convert('id=foo') gives unsupported; the contract asks for not-xpath",
  "criteria": [{ "id": "1", "text": "id=foo gives ignored / not-xpath", "command": "node --test test/converter.test.js" }],
  "outOfScope": ["the scanner"],
  "status": "done",
  "evidence": { "1": { "result": "pass", "output": "pass 21, fail 0" } },
  "verifier": "no findings; 6 tries"
}
```

- `result`: `pass`, `fail`, `not checked`; `output`: the decisive line, or the reason for `not checked`.
- `done`: every criterion passes. `partial`: some do. `blocked`: also needs `tried` and `missing`; not reproduced means
  `criteria: []`.
