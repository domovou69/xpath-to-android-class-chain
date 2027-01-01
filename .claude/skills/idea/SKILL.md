---
name: idea
description: Judge whether an idea for this project is worth doing and end with do, backlog or drop. Writes no code.
argument-hint: <text>
disable-model-invocation: true
---

Idea: $ARGUMENTS

No product code, no prototype. Throw-away scripts that count something are fine, outside the repository.

1. **Known already?** Search `docs/known-issues.md`, `PLAN.md` and `gh pr list --state all --search`. An earlier decision
   stands unless something changed since; name what.
2. **Worth it?** Answer in a few lines: who notices the result and what shows it; what happens if we do not do it; the cost
   (time, % of the window, upkeep); a cheaper way to most of the effect. Use numbers from `audit/corpus/` where possible and
   say how you counted. "Unknown" is a valid answer.
3. **Cheapest check** for what is unknown. Under 10 minutes and without the emulator: do it now.
4. **Verdict**, with the reason:
   - `do`: a ready prompt for the next window, in Russian: model and effort, what to read, the task, when it is done, conditions.
   - `backlog`: with the trigger that would bring it back.
   - `drop`: with what would have to change.

`backlog` and `drop` become one row in `docs/known-issues.md` (a dropped idea has "Not planned" under "Fix when"), on a new
branch from fresh `origin/main` with a pull request; uncommitted files: stop and ask. Nothing to add: no pull request.

Tell the maintainer the verdict first.
