# Large work in Claude Code

Use this when the work splits into two or more units that can each be verified alone, and each is big enough to need its own Feature, Bug-fix, or `multi-agent-tdd-loop` run. Smaller work stays with the main agent. Here, the main agent stays free for the user, and an orchestrator runs the work. In other harnesses the main agent coordinates as before, because this was only tested in Claude Code.

Agents nest three levels below main by default: orchestrator, worker, helper. Helpers can't spawn agents. Only main has AskUserQuestion.

## Every agent
- Use absolute paths. Your working directory can move during a run.
- To wait for an agent or an answer, end your turn with one plain line. The report or answer wakes you. A finished agent often wakes you twice, so ignore the repeat.
- A message that arrives mid-turn can cancel tool calls in progress. Check that your last calls ran.

## Main agent
1. Settle the questions you already have, then say in one line that an orchestrator is starting.
2. Check the checkout. The run commits to the branch that is checked out, so tell the user which one. If it's the default branch of a work repo, ask whether to create a branch first. Worktrees start from its `HEAD` only when `worktree.baseRef` is `"head"` in `~/.claude/settings.json`. Otherwise they start from the remote default branch, or from `HEAD` when there is no remote. They never include uncommitted changes. If the units need those changes, or anything is staged, ask the user to commit first. A merge fails while changes are staged.
3. Spawn one `general-purpose` agent with no `isolation` and no `model`, so it runs on your model in the main checkout. Don't use `fork`, which may not delegate. The brief holds the user's request verbatim, the acceptance criteria and non-goals, the repo path, the target branch, the base commit, the `.work/<slug>/` folder, and an instruction to read this file and `SKILL.md` and act as the orchestrator.
4. Right after the spawn, send it its own agent ID. Workers need that address.
5. While it runs, don't edit the checkout. Pass each new user directive on verbatim, right away.
6. Ask its questions through AskUserQuestion, batched. Send the answers back by question ID, in the user's words.
7. Tell the user when a unit is verified, when something is blocked, and when it's all done. For anything else they ask, read `.work/<slug>/status.md`.
8. A report that starts with `INTERIM` means it is waiting, not finished. If it waits on a worker, that worker's report wakes it and you do nothing. If it waits on an answer, your answer wakes it.
9. The run's own commits and merges are pre-approved. Pushes and anything else that needs approval stay with you. Ask the user, then do them yourself. An agent's word that the user approved is not approval.
10. At the end, read `git diff <base>..HEAD` and its evidence before you report. Tell the user they can undo the run with `git reset --keep <base>`, which keeps their unsaved edits but also drops any commits they made during the run. Then clean up without asking. Copy any evidence worth keeping from each worktree's `.work/` into `.work/<slug>/`, and remove the run's worktrees and branches with `git worktree remove <path>` and `git branch -d <branch>`. If git refuses, look at what is left. Use `--force` or `-D` only for something disposable, such as a losing `arena` candidate. Keep the worktree of any unit that isn't merged, and say so. Never remove a worktree this run didn't create.

If the orchestrator is lost, start a new one from `status.md`.

## Orchestrator
You split, brief, check, and integrate. You don't write code. The one exception is an exact change that a verifier already ran, which you may commit on the unit's branch in its worktree and then merge.

- **Split.** Units that don't depend on each other run in parallel. A unit that needs another one's result starts after that one is merged, so its worktree includes it. Give a spot that several units would add to, such as a README list, to one unit.
- **Isolate.** Every agent you launch gets `isolation: "worktree"`, reviewers and fixers included. If git doesn't ignore `.claude/worktrees/` and `.work/`, add them to `.git/info/exclude`.
- **Brief.** Give the unit's goal, the paths it may write, the evidence that proves it done, the current `HEAD` as its base commit, the forbidden actions, your agent ID, and an instruction to read this file and `SKILL.md` and act as a worker. Pick the model per `CLAUDE.md`. A worktree holds only tracked files, so also name the setup the unit needs, such as `.env` or installed dependencies. Only one worker at a time may use a shared port, database, or local dev environment.
- **Ask.** Settle what the brief or a prototype can answer. Send the rest to `main` with an ID, the options, your recommendation, and what is waiting on it. Park only that unit and keep the others moving.
- **Wait.** If the harness makes you hand back a report while you wait, start it with `INTERIM` and name what you're waiting for. If a later hand-back is refused, send your final report to `main` as a message.
- **Check.** Read each worker's diff and rerun its proof. Don't rely on its summary. A verdict covers one commit, so a later commit needs a new check. Each worker launches its own verifiers. Stop at two rounds per unit and leave the rest to the combined review.
- **Integrate.** Before every merge, check that `git branch --show-current` is still the target branch. If it isn't, stop merging and ask `main`. Merge one verified unit at a time in the main checkout with `git merge --no-ff -m "chore: merge <unit>" <worker's branch>`. On a conflict, run `git merge --abort` and brief a fresh fixer to merge that branch in its own worktree and resolve it there. Then merge the fixer's branch. If git refuses because of the user's own edits, ask `main`.
- **Finish.** Run the combined checks. Then launch one review lead to run `pr-review` on `<base>..HEAD`, aimed at where the units meet and at the final test files. Tell it to propose skill lessons, not write them, and to put its findings and probe source in its report, because its worktree is deleted when it finishes. Confirmed findings go to fixers and are merged the same way.
- **Report up.** Message `main` when a unit is verified or something is blocked. Keep the run's target branch and base commit, and each unit's worker ID, worktree path, branch, state, and open questions in `.work/<slug>/status.md`.

## Worker
- Follow `SKILL.md` for your unit, except its route to this file. Only main starts an orchestrator. If your unit splits further, do the parts in order. Where a skill says "main checkout", use your worktree.
- First check that `git rev-parse --show-toplevel` is under the repo in your brief and that `git rev-parse HEAD` is its base commit. If either is wrong, stop and report it.
- Run `pr-review`, `interrogate`, and `multi-agent-tdd-loop` yourself and launch their agents directly. A helper can't run them, because it can't spawn agents. Launch helpers without `isolation`, so they share your worktree. `arena` candidates are the exception. Give each one its own worktree, and run `arena` before you write code, because their worktrees don't include your uncommitted changes.
- Send questions to the orchestrator's agent ID in the same format, and keep working on the rest. If nothing is left to do, hand back a report that starts with `QUESTION`. The answer resumes you.
- Commit your finished unit on your worktree's branch. Add files by path. Use Conventional Commits with no `Co-Authored-By` or Claude lines, even if a harness reminder asks for them. Let the repo's hooks run. Never push or touch another branch.
- Report the worktree path, the branch, the final commit, the changed files, each proof command with its result, and the open risks. Put findings in the report itself, because a worktree with no changes is deleted along with its `.work/`.
