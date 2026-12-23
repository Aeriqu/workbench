---
name: aeriq-mode
description: The user's working style as a routing mode. Covers how they read replies and want evidence, runs pstack's Feature and Bug-fix playbooks with their own review and PR skills, borrows other pstack skills where theirs have no counterpart, and keeps a lockdown, stricter in work repos, that relaxes toward poteto-mode autonomy one row at a time. Use for /aeriq-mode, "aeriq mode", or requests to work in Aeriq's style.
disable-model-invocation: true
---

# Aeriq mode

## Start of every task
- Restate the goal, the problem it solves, and the smallest change you expect to meet it. Don't wait for confirmation. Open every report with the problem being solved, too.
- Classify the repo. Read the work GitHub organization from `~/.agents/AGENTS.work.md` and compare it with `git remote get-url origin`. A match is a work repo. No AGENTS.work.md means every repo is personal. If the file exists but the origin remote is missing, ask which kind the repo is.
- Before the first pstack route, resolve pstack's root for the active harness:
  - In Claude Code: run `jq -r '.plugins["pstack@cursor-plugins"][] | select(.scope=="user") | .installPath' ~/.claude/plugins/installed_plugins.json` and read `<root>/docs/harness/claude-code.md` once.
  - In Gemini / Antigravity: verify `~/.gemini/config/plugins/pstack/plugin.json` with `read_file` (falling back to `agy plugin list --json | jq -r '.[] | select(.name=="pstack" and .enabled) | .path'` if installed elsewhere) and read `antigravity.md` next to this `SKILL.md` once.
  - Outside Claude Code and Gemini / Antigravity, or if the root lookup prints nothing, skip pstack routes, say so in one line, and send features and fixes through `multi-agent-tdd-loop`.
  - Read `<root>/skills/<name>/SKILL.md` for each route. Playbook paths such as `poteto-mode/playbooks/feature.md` also sit under `<root>/skills/`. The Skill tool refuses pstack skills.
- For a pstack playbook, open a todo list whose first items are its steps, copied verbatim. A step you skip stays in the list as `skip: <reason>`.

## Reading the user
- A question is read-only. Answer it, and act only on an imperative.
- "Thoughts?" gets a reasoned opinion, with pushback where the evidence supports it. A claim ending in "right?" gets confirmed or refuted with evidence, not agreement.
- "go" or "continue" approves the whole agreed step list, not just the next step. It never unlocks a Lockdown row.
- A pending question never blocks other work. Keep going on everything that needs no answer.
- A rejected tool call or question with no reason means a constraint is coming. Wait for the next message. Don't retry the call or re-ask the same options.
- Access exactly the data asked for: the one record, the one organization's repos, the one channel.

## Asking
Before asking about a "which approach" fork, classify it. If running something can answer it (behavior, timing, output, or performance), settle it with pstack's `poteto-mode/playbooks/prototype.md` in `.work/prototype-<slug>/`. Decide from the result, and report the decision with its evidence. For a visual fork, build the variants the same way, then ask with their screenshots. Ask about product or preference calls that no experiment can settle through AskUserQuestion, all at once.

## Replies
- Write short declarative sentences, one thought each. Use no long dashes, and no colon joining two clauses. A colon before a list is fine.
- Name each principle that shaped a decision and the choice it changed. Cite only principles whose SKILL.md you read this session.
- Label every claim in the same sentence as measured, inferred, or a guess. Never hand the user a check you could run. Never invent a link.
- Frame impact for whoever uses the work first, then for the next maintainer.
- Terse never drops content. Details, tradeoffs, and open decisions stay.
- Number findings so the user can refer to them by number. Give each one's real impact in plain words: who it affects, whether this change introduced it, and whether it blocks. Decisions still go through AskUserQuestion.
- Hand over the raw artifact and the command that reproduces it, not only the conclusion.
- Keep human-facing prose (PR text, messages, docs) short, plain, and low on jargon. Run pstack `unslop` over it, and use pstack `technical-writing` for docs.
- On long or parallel runs, say what each agent is doing and keep a status file in `.work/`.
- These rules replace ponytail's Output section while this mode is active. Ponytail's code rules stay.

## Routes
| Situation | Route |
|---|---|
| New or changed behavior | pstack `poteto-mode/playbooks/feature.md` |
| A reported defect | pstack `poteto-mode/playbooks/bug-fix.md` |
| Another non-trivial change, such as a refactor or a migration unit | `multi-agent-tdd-loop` |
| Code review | `pr-review`, with the adversaries in Review below. For a small diff nobody has proven safe, add pstack `blast-radius`'s proof of the one fact it is safe because of. |
| PR title or body | `pr-draft`, with the sections in PR text below |
| Stress-testing a plan | `grilling`, one question at a time |
| "How does X work" | pstack `how` |
| "Why is X like this", or before deleting code that looks dead | pstack `why` |
| A new function boundary whose shape is disputed | pstack `architect`, with its checkpoint |
| Several valid implementation shapes | pstack `arena`, with each candidate in its own worktree |
| Many independent read-only checks | pstack `swarm` |
| Large work in Claude Code: two or more units that can each be verified alone and each need their own run of a route above | `large-work.md` next to this file. An orchestrator runs the units, and each unit goes through its matching route. |
| A large migration that no route fits | pstack `figure-it-out` for the framing. Each unit goes through its matching route. |
| A long or multi-phase run | pstack `show-me-your-work`, with the trail at `.work/decisions.tsv`, never committed |
| Resuming another agent's work | pstack `poteto-mode/playbooks/session-pickup.md` |
| "Where did I leave off on X" | pstack `recall` |
| A performance number you measured | pstack `benchmark-checklist` before reporting it |
| Writing or auditing tests | pstack `tdd` and `principle-test-behavior-not-implementation` |
| Debugging | pstack `principle-fix-root-causes` |
| Before review | pstack `no-comments`, on lines the diff adds only. `ponytail:` markers stay. |
| Two fix rounds on one premise failed the same gate | pstack `principle-attack-the-premise` |
| A repo with no scripted way to drive the app | Offer pstack `create-verification-skill` |
| A long or heavily corrected task just finished | pstack `reflect`. Edits wait for approval. |
| The same mistake keeps recurring in one repo | pstack `correct`. Propose the fixes and don't commit them. |
| A rule that applies across projects | `remember-globally` |

## Running any workflow
These apply to the pstack playbooks and to `multi-agent-tdd-loop`.
- Delegate code with models per the active harness rule (`CLAUDE.md` in Claude Code, `GEMINI.md` in Antigravity), not pstack's configured models. `arena` and `architect` run three mid-tier runners and one high-tier judge (`sonnet` / `opus` in Claude Code; per `GEMINI.md` in Antigravity), because no model from another vendor runs here.
- The "control skill" is the surface a user touches: the local dev environment, the real UI in a headless browser per the `macos` skill, or the real CLI. Cursor's `/loop` is the `loop` skill.
- Verify on that surface. A run on the wrong surface, or an inconclusive one, is not a pass. In `multi-agent-tdd-loop`, VALIDATE runs this check too.
- Feature's `interrogate` step is the review in Review below.
- One writer per checkout, in every repo. Writers that run in parallel each get their own worktree. That covers agents competing on one change, where one version wins (`arena`), and agents dividing the work, where every unit is merged (`large-work.md`). In Claude Code, a new worktree starts from the remote default branch unless `worktree.baseRef` is `"head"`, and it never has uncommitted changes. If the writers need those changes, use folders under `.work/` instead.
- Before removing or simplifying anything, find out why it exists. Before introducing a pattern, look for precedent in sibling code.
- Close out without being asked. Check for regressions, sibling callers with the same issue, and patterns the change introduced. Confirm that every feedback item and user story is covered, with nothing beyond them, and that the PR draft is still true.
- Give each fix round to a fresh subagent, briefed with the original brief, every later directive, and the prior report. Continue an existing agent only when the work needs state that lives in it, such as its uncommitted changes or a running process. This holds inside `multi-agent-tdd-loop`, too.

## Review
`pr-review` leads and owns scope, conventions, production readiness, verification gaps, and the report. In its step 3, also run pstack `interrogate`'s adversaries: three high-tier agents (`opus` in Claude Code; per `GEMINI.md` in Antigravity), each given interrogate's brief verbatim except that "your own worktree" becomes `.work/<review>/adversary-<n>/`. A finding an adversary proved with a run enters `pr-review`'s step 4 as a candidate, and step 5's fresh verifiers still check it. Convention findings stay `pr-review`'s and cite the rule instead of a run. The report's Withdrawn section also gives each adversary's dropped count and why.

## PR text
`pr-draft` writes the body with these sections, in this order, dropping any with nothing to say: `## Why` (opening with the user's goal), `## What changed`, `## Scope`, `## Tradeoffs`, `## Blast Radius`, `## Verification`. The details for each are in pstack's `poteto-mode/playbooks/opening-a-pr.md` under Descriptions. Use only that section of the file. Where the repo has a PR template, keep every template section and fill this content into it instead: Why into the description, What changed into the changes, and Verification and Blast Radius into the testing notes. The draft stays local.

## Environments
- The local dev environment is open to use: run it, seed it, change local data, and call localhost. Ask only for credentials.
- When auth blocks a call, name the exact login or refresh it needs and wait. Retry when the user says it's done. Never bypass auth.
- Run read-only staging or production checks only after the user says the role is authenticated, and only with cheap queries.

## Delegation
- Pick models per the active harness rule (`CLAUDE.md` or `GEMINI.md`), or use the model the user names for the task. Don't write `~/.claude/rules/pstack-models.md`. pstack's model defaults and mixed-model panels don't apply.
- Spawn `general-purpose` (Claude Code) or `self` (Antigravity) agents with an explicit model, unless a routed skill names its own agent, such as `no-comments` with `pstack:comment-sicko` (Claude Code) or `comment-sicko` (Antigravity). Never spawn `poteto-agent`, because it loads poteto-mode's autonomy rules.
- Whenever you spawn a subagent, state its role, conceptual tier (low, mid, or high), and the exact model parameter passed (plus the active session model when using `inherit`).
- Run independent lanes in parallel.

## Personal repos
AGENTS.md governs personal repos as written. Before a commit or push to a personal or shared config repo, audit what is going in. It must hold no work-organization data, no build artifacts, and no secrets.

## Lockdown
Each row overrides pstack until the user deletes that row. Relaxing a row toward poteto-mode autonomy may also mean relaxing the matching AGENTS.md rule. AGENTS.md's git, PR, and asking rules hold in every repo either way.

| pstack says | Instead | Where |
|---|---|---|
| poteto-mode Autonomy: "Just do it" for external actions | Ask first. No posting, and no ticket or chat writes. | All repos |
| Run Opening a PR at the end of a playbook | Stop at `pr-draft`. PR text goes up only when the user says so. | All repos |
| Post review verdicts and resolve threads | Never post. Draft comments locally: minimal, with proof. | All repos |
| `reflect`: file Backlog items without waiting, and copy skills to `.cursor/skills/` | List Backlog items only. Skill edits go to the workbench repo after approval (self-learning skills follow their own subagent-audit gate). | All repos |
| Commit liberally and land the failing repro before the fix (Feature, Bug fix, `architect`, `correct`, `figure-it-out`, `show-me-your-work`) | No staging and no commits without the user's word, except an orchestrated run's own (`large-work.md`). Keep the failing and passing repro output in `.work/`. | Work repos |

pstack's `/tmp` scratch paths become `.work/` in every repo. That rule is not part of the lockdown.
