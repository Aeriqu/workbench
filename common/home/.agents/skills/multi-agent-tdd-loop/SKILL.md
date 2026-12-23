---
name: multi-agent-tdd-loop
description: Coordinate role-matched subagents through TDD, high meaningful coverage, adversarial/red-team and production-readiness audits, state-gated fix loops, aligned documentation, an improvement finder, and a final pr-review gate. Use for non-trivial features, bug fixes, migrations, or cross-cutting changes, or when the user asks for agents, TDD, high coverage, iterative review, documentation alignment, or improvement discovery.
---
## When to Use
Use for non-trivial features, bug fixes, migrations, cross-cutting changes, or explicit requests for agents, TDD, high coverage, iterative review, documentation alignment, or improvement discovery. Trivial changes need no agent ceremony.

## Harness mechanics

### Claude Code
- Children are Agent tool subagents. `Explore` and `Plan` agents cannot write files, so use them only for quick scouting/advice whose bounded handoff is their returned result. Every role that must persist an artifact (analysis lanes with full notes, auditors, red-team, state checker, improvement finder, final reviewer and its verifiers) and every writer uses `subagent_type: "general-purpose"`; read-only roles are told in their prompt not to modify the repository and to write only to their assigned artifact path. Writers run sequentially in the main checkout; do not use `isolation: "worktree"` unless the user asks for isolated writers.
- Role matching (node table) uses the Agent `model` override: e.g. a fast model for scouts, and reviewers on a model different from the writer's when a complementary perspective helps. Omit the override when the default fits.
- Every child prompt must begin with the nonce preflight instruction (Invariants) and the absolute artifact directory, since children do not inherit this skill or know the parent's scratchpad path.
- "Artifacts" are full reports, command logs, and coverage output that children write under the parent's session scratchpad directory (outside the repository). Children return only the bounded handoff and artifact paths.
- Launch independent read-only lanes as multiple Agent calls in one message so they run concurrently. Agents run in the background; wait for their completion notifications rather than polling. Use SendMessage (a deferred tool: load it with ToolSearch first) to continue a child with its context, for example a fix worker's next round.
- When the parent is itself a subagent, "main checkout" means its own worktree, and ESCALATE and user decisions go to the agent that launched it.

### Gemini / Antigravity
- Children are subagents launched via `invoke_subagent`. `research` runs in a read-only sandbox with no write tools, so use it only for pure read-only scouts whose bounded handoff is their returned message. Every role that must persist an artifact or run probes in `.work/` (analysis lanes with full notes, auditors, red-team, state checker, improvement finder, final reviewer and its verifiers) and every writer uses `TypeName: "self"` (or a custom agent via `define_subagent`); read-only roles are told in their prompt not to modify repository files and to write only to their assigned artifact or `.work/` path.
- Role matching: follow `GEMINI.md`'s low / mid / high policy — set `Model` to `flash` (or `flash_lite`) for low-tier scouts, and `inherit` for mid/high roles (implementation, audits, verification) because `invoke_subagent` does not expose a separate mid-versus-high selector and opaque `pro` should be avoided.
- Parallel read-only lanes are launched concurrently; communicate or resume via `send_message` with their `conversationId`. Do not poll; reactive wakeup handles completions automatically.
- Store full child reports in artifacts (`<appDataDir>/brain/<conversation-id>`) and return bounded handoffs to the coordinator.

## Invariants
These hold at every node.
- **Nonce preflight.** Every agent, the parent and each child, starts before any repository read or mutation by reading exactly 16 random bytes from `/dev/urandom` and rendering them as a visible 32-character hexadecimal string in its own context (for example, `od -An -N16 -tx1 /dev/urandom`). A pipe to `/dev/null`, a hidden assignment, a byte count, a digest, or any other discarded stream does not count. No acknowledgement, echo, or durable receipt is required. The nonce is a context marker, not a credential: never put it in repository files or durable documentation. If the source cannot be read or returns no valid string, block that agent rather than silently skipping the preflight; Unix/macOS `/dev/urandom` availability is an execution prerequisite.
- **The parent coordinates only.** It owns the user contract, path classification, routing, gate decisions, and compact handoffs. It does not explore the repository, code, run tests, edit documentation, audit, or repeat a node's work; it may request only targeted evidence when a decision or gate is ambiguous.
- **Bounded handoffs.** Full reports, command logs, source notes, and coverage stay in artifacts. Children return status, key findings or finding IDs, changed paths, blockers, the node's token, and artifact references. The parent routes by finding ID and artifact reference; it never copies full reports or transcripts into its context or into child prompts.
- **One writer per checkout.** CODE and DOCS are the only write nodes; they run sequentially, and one worker owns writes per worktree. Every other node is read-only and writes only its assigned artifact.
- **Gate tokens.** Each gate emits exactly its token. A missing, ambiguous, or contradictory token, or a check blocked by a tool or environment failure, is unknown validation, never success: re-run the node or escalate. Seek authorized resolution rather than bypassing safeguards.
- **Escalation.** Any node goes to ESCALATE when the same issue survives three rounds, reviewers conflict without evidence, or a scope, product, or architecture decision appears. There is no global iteration limit: do not stop on a cosmetic round counter while concrete work remains, and report the actual blocker.
- **Skipped nodes.** A node off the taken path is not applicable. Record it as such with a reason; never fabricate its evidence or verdict.
- **Authorization.** Do not commit, push, open a PR, merge, or deploy without separate authorization.

## Graph
The graph is the single source of routing. Edge labels name the token or condition that selects the edge. Any node can also take the ESCALATE edge under Invariants.

```mermaid
flowchart TD
  CLASSIFY["CLASSIFY<br/>parent: contract + path"] --> ANALYZE["ANALYZE<br/>read-only lanes ∥"]
  ANALYZE -->|IMPLEMENTATION| CODE["CODE<br/>worker: RED → GREEN → REFACTOR"]
  ANALYZE -->|"DOCS_ONLY, or NO_CHANGE with docs warranted"| DOCS["DOCS<br/>documentation writer"]
  ANALYZE -->|NO_CHANGE_CONFIRMED| FINAL
  ANALYZE -->|runtime mismatch| CLASSIFY
  CODE --> VALIDATE["VALIDATE<br/>worker: checks + coverage"]
  VALIDATE --> AUDIT["AUDIT<br/>fresh read-only lanes ∥"]
  AUDIT --> STATE_CHECK{"STATE_CHECK"}
  STATE_CHECK -->|"LOOP_REQUIRED: YES, BLOCKED_DECISION: NO"| CODE
  STATE_CHECK -->|"BLOCKED_DECISION: YES"| ESCALATE
  STATE_CHECK -->|"LOOP_REQUIRED: NO, BLOCKED_DECISION: NO"| DOCS
  DOCS --> DOCS_CHECK{"DOCS_CHECK"}
  DOCS_CHECK -->|DOCS_DEFECT| DOCS
  DOCS_CHECK -->|DOCS_MISMATCH| CLASSIFY
  DOCS_CHECK -->|DOCS_OK| IMPROVE{"IMPROVE"}
  DOCS_CHECK -->|"DOCS_NO_CHANGE off the NO_CHANGE path"| IMPROVE
  DOCS_CHECK -->|"DOCS_NO_CHANGE on the NO_CHANGE path: record NO_CHANGE_CONFIRMED"| FINAL
  IMPROVE -->|"material finding, SCOPE_CHANGE: NO"| CLASSIFY
  IMPROVE -->|"SCOPE_CHANGE: YES or UNCLEAR"| ESCALATE
  IMPROVE -->|no actionable findings| FINAL{"FINAL<br/>pr-review + verifiers ∥"}
  FINAL -->|"FINAL_READY: NO, confirmed finding or rejected no-change rationale"| CLASSIFY
  FINAL -->|"INCOMPLETE or STALE, first time"| FINAL
  FINAL -->|"INCOMPLETE or STALE again"| ESCALATE
  FINAL -->|"FINAL_READY: YES"| READY(["READY for human review"])
  ESCALATE(["ESCALATE<br/>report blocked, ask the user"])
```

| Node | Role | Writes | Emits |
|---|---|---|---|
| CLASSIFY | Parent | Nothing | `IMPLEMENTATION`, `DOCS_ONLY`, or `NO_CHANGE` |
| ANALYZE | Fast scouts; a researcher only for external evidence | Artifacts | Bounded handoffs; on `NO_CHANGE`, `NO_CHANGE_CONFIRMED` or docs warranted |
| CODE | One capable worker, the sole coding writer | Code and tests | RED and GREEN evidence, changed paths |
| VALIDATE | The CODE worker | Artifacts | Commands, exit codes, coverage, artifact references |
| AUDIT | Strong fresh-context reviewers, preferably complementary to the writer; a production-readiness auditor and a red-team/white-hat breaker when applicable | Artifacts | A finding index per lane |
| STATE_CHECK | A separate fresh-context strong synthesis reviewer | Artifact | `LOOP_REQUIRED: YES\|NO`, `BLOCKED_DECISION: YES\|NO` |
| DOCS | A configured documentation specialist if executable, otherwise a worker restricted to documentation with a capable technical-writing profile | Documentation only | Documentation diff or an explicit no change |
| DOCS_CHECK | A dedicated documentation validator | Artifact | `DOCS_OK`, `DOCS_DEFECT`, `DOCS_MISMATCH`, or `DOCS_NO_CHANGE` |
| IMPROVE | A dedicated fresh-context improvement finder | Artifact | A finding index with `SCOPE_CHANGE: NO\|YES\|UNCLEAR`, or explicitly no actionable findings |
| FINAL | A fresh-context reviewer running pr-review, plus fresh verifiers the parent launches | Artifacts | `FINAL_READY: YES\|NO`, any `VERIFICATION INCOMPLETE` or `STALE` gap, and the report path |

Discover the available subagent types (built-in and configured custom agents) and their current models (see Harness mechanics), then match roles from the table. At any node, consult a deep oracle/advisor for material architecture ambiguity or decision drift. Do not automatically choose the strongest or cheapest profile for every role. Verify effective model/profile receipts in compact handoffs, and keep orchestration and final decisions in the parent.

## Nodes

### CLASSIFY
Define the acceptance and validation contract before mutation: current user need, required behavior, non-goals, security and compatibility boundaries, error paths, release prerequisites, operational requirements for production flows, including whether a new feature flag is needed (see `~/.agents/skills/pr-review/references/production-readiness.md`), required checks, and a meaningful changed-code coverage target. Challenge whether implementation is needed at all; an existing feature, configuration change, deletion, or documentation-only change may satisfy the request. Classify the work as `IMPLEMENTATION`, `DOCS_ONLY`, or `NO_CHANGE`; `NO_CHANGE` records its evidence and makes no mutation. Delegate issue/design and load-bearing source reading to ANALYZE. Re-entry from a later node starts a new iteration with the triggering finding IDs and artifact references.

Exit: classification, acceptance and non-goals, the no-change alternative, validation and coverage targets, role choices, and artifact/handoff routing are set before mutation.

### ANALYZE
For `IMPLEMENTATION`, run parallel read-only lanes with distinct scopes: implementation/data flow, API/security/authorization, and test/release/necessity, as appropriate. For `DOCS_ONLY` and `NO_CHANGE`, run only the analysis needed to validate the documentation or the no-change rationale; never create coding work to satisfy the workflow. Require source evidence, the smallest viable change, required decisions, and explicit examination of the no-change alternative. The parent resolves disagreements from the bounded evidence against user requirements; if evidence is insufficient, it dispatches a targeted scout rather than reading full source or transcripts. Majority vote is not evidence.

On `NO_CHANGE`, the parent validates the rationale and either records `NO_CHANGE_CONFIRMED` or, when documentation is warranted, routes to DOCS. A runtime mismatch found on a `DOCS_ONLY` or `NO_CHANGE` path returns to CLASSIFY as an implementation change.

### CODE
Use test-first RED → GREEN → REFACTOR: add the smallest meaningful failing behavioral test, run it and capture the expected failure, then implement the minimum root-cause fix. A missing dependency or syntax error is not the intended RED. Search sibling callers and cases. Re-run the test after implementation and simplification. Include integration and schema checks where required.

Cover changed behavior meaningfully: happy paths, boundaries, state transitions, failures, authorization/tenant isolation, persistence, and material integration seams. Choose cases with the same tables the final pr-review applies: "Choose cases from the changed flows" and "Implicit state machines" in `~/.agents/skills/pr-review/references/testing.md`, plus the boundary table in `~/.agents/skills/pr-review/references/security.md` when a trust boundary changes. When the change touches a production runtime flow, also build the applicable items of `~/.agents/skills/pr-review/references/production-readiness.md` test-first. Use only the categories that apply to the changed flows, write each case test-first, and give the worker these paths in its prompt. Do not inflate counts with duplicate or implementation-coupled tests, and do not weaken tests to make simplification pass.

Fix passes from STATE_CHECK: the parent sends only accepted finding IDs and artifact references to one fix worker. The worker reads the evidence, reproduces defects, adds or adjusts failing tests first, deletes or simplifies unnecessary code, and reruns all applicable red-team checks.

Exit: intended RED before implementation and GREEN after it, or an explicit justified test-first limitation.

### VALIDATE
After each CODE pass, run focused tests, affected suites, full tests, formatting/lint, type checks, migration/schema drift checks, and coverage as appropriate. Run independent checks concurrently when they share no mutable state such as ports, databases, or build caches. Measure coverage with the existing repository tools; follow project thresholds and target strong changed-branch coverage. Map acceptance scenarios to assertions and identify uncovered critical branches. Reproduce baseline failures separately from introduced failures. Return only commands, exit codes, concise results, changed paths, and artifact references.

Exit: focused and full tests pass, or remaining failures are independently verified baseline failures rather than waived or unexecuted; measured coverage and the acceptance-to-test mapping show high meaningful changed-branch coverage, including failure and security paths; changed-code formatting/lint, typing, schema/migration drift, and project-standard checks pass where applicable.

### AUDIT
Launch every applicable lane in one batch: correctness, test/TDD/coverage, security/data, production-readiness, a dedicated highly critical necessity/YAGNI lane, and red-team when applicable.
- **Production-readiness** audits the diff against `~/.agents/skills/pr-review/references/production-readiness.md` when the change touches a production runtime flow; otherwise it is recorded as not applicable with a reason. The necessity lane does not delete what that checklist requires.
- **Red-team/white-hat** applies when the change alters a security-relevant or externally reachable attack surface, or when explicitly requested. Give it a named disposable/local target and explicit time, CPU, memory, and I/O limits; it is authorized to attack only that target. It may run safe local tests or temporary proofs of concept in a gitignored `.work/` subdirectory inside the workspace, but may not modify durable source, tests, dependencies, or documentation, contact external systems, access real secrets or data, perform destructive actions, or leave artifacts outside `.work/`. It must aggressively attack authentication/authorization, tenant and data isolation, input validation and injection defenses, secret handling, unsafe defaults/configuration, error leakage, dependency and supply-chain boundaries, SSRF/path traversal, race/replay behavior, resource-exhaustion defenses, and realistic misuse paths, and explicitly report no actionable security findings when none exist.
- **The other lanes** inspect the proposed requirement and the actual diff, not just whether code matches the plan. Inspect every added or expanded abstraction, helper, model, field, dependency, config option, fallback, compatibility path, validation layer, and test against the unchanged baseline, existing code, stdlib/native facilities, and the smallest working alternative. The necessity lane requires concrete keep/delete/simplify dispositions for material additions; do not demand defects for a quota. Evidence-backed unnecessary behavior or machinery is a real finding even when all tests pass.

Each finding in the artifact carries severity, file/line, the specific user requirement or lack of one, demonstrated failure, reproducible exploit or concrete attack path where applicable, unnecessary cost, smallest safe fix or deletion, and the behavioral check protecting the change. Missing current need, dead paths, duplicated capabilities, speculative extensibility, unrequested scope, needless dependencies, and exploitable security gaps warrant removal or correction when evidence shows approved behavior is preserved. Subject tests to the same scrutiny while retaining high meaningful coverage. Separate substantive unnecessary complexity from cosmetic preferences; do not invent abstractions to remove harmless small duplication. Explicitly requested behavior, security, accessibility, and data safety cannot be silently removed. Escalate if challenging the requirement requires changing approved scope.

Exit: the necessity lane ran; production-readiness and red-team ran when applicable; the red-team report names its bounded local target and limits and contains reproducible evidence or explicitly no actionable security findings.

### STATE_CHECK
Runs after every applicable AUDIT lane, including red-team. It reads the source and audit artifacts itself and returns exactly `LOOP_REQUIRED: YES|NO` and `BLOCKED_DECISION: YES|NO`, followed by concise evidence and finding dispositions. Loop for reproducible defects, exploitable security vulnerabilities or credible attack paths, unresolved production-readiness gaps that the change introduces or carries in its new code (gaps already present in touched lines and gaps labeled `convention` are non-blocking follow-ups), unmet acceptance, introduced check failures, migration drift, materially missing regression coverage, or substantiated unnecessary scope/complexity with a smaller behavior-preserving alternative. Optional polish, unrelated baseline failures, and documented external release prerequisites alone do not justify a loop. Take the NO/NO edge only when parent validation corroborates it.

### DOCS
The sole documentation writer. Give it artifact references for the approved requirements, final diff or no-change evidence, accepted audit decisions, measured checks/coverage where applicable, known limitations, and the exact repository; do not paste full child reports into its prompt. Its task is to reconcile existing canonical docs with implemented behavior: user/admin usage, API/config changes, migration and rollout prerequisites, operational limits, and design/checklist status where relevant. Prefer small edits to existing docs; create a new document only for a real audience and need. If no lasting documentation change is warranted, report no change explicitly. Do not generate boilerplate, mirror source code, duplicate reports or design narratives, make speculative promises, or embed temporary agent logs. It may not change runtime code, tests, dependency files, or requirements to make the docs true, or weaken the documented contract to conceal a mismatch. Never claim deployments, approvals, coverage percentages, or guarantees not evidenced, and do not mark release gates complete merely because code is finished.

### DOCS_CHECK
Validates the documentation diff against code, tests, and actual command output, so the parent never inspects the full diff. Check links, snippets, examples, contracts, and documentation tooling where applicable. Return exactly one token, with evidence in an artifact:
- `DOCS_OK`: the documentation matches.
- `DOCS_NO_CHANGE`: no lasting change is warranted, with justification.
- `DOCS_DEFECT`: a documentation-only error; DOCS fixes it. Harmless wording never reopens coding.
- `DOCS_MISMATCH`: the documentation exposes a contract mismatch or runtime defect. Reclassify as an implementation change and complete CODE through STATE_CHECK again; refresh documentation only after that gate succeeds.

### IMPROVE
A dedicated read-only finder that inspects the implemented behavior or documentation, tests, relevant unchanged code, and measured validation for evidence-backed opportunities across performance/resource use, correctness and reliability best practices, meaningful test coverage, coding standards/style, maintainability, technical debt, security/accessibility/regression risk, and simpler existing or standard-library alternatives where relevant. Each finding includes category, severity, exact location, evidence or measurement, the current approved requirement or non-goal it preserves, concrete benefit, smallest safe improvement, the check that would protect it, and an explicit `SCOPE_CHANGE: NO|YES|UNCLEAR`. A `NO` must state the preserved requirement/non-goal and that no new user-visible behavior, dependency, or release commitment is proposed. It must explicitly report no actionable findings when none exist; it must not manufacture a quota, turn personal preferences into defects, demand speculative optimization, or write files.

A material, evidence-backed `SCOPE_CHANGE: NO` finding starts a new iteration at CLASSIFY; it is never downgraded to optional polish. A `YES` or `UNCLEAR` finding is never implemented or silently looped; escalate it for authorization. The parent may reject a claimed finding only when its evidence, materiality, or no-scope classification does not hold, and must record the reason. Genuinely optional polish, unrelated debt, and unmeasured ideas go in the final handoff without looping.

### FINAL
A fresh-context reviewer reads `~/.agents/skills/pr-review/SKILL.md` and runs it as the lead reviewer of the final combined change (implementation and documentation) against the launch baseline: HEAD plus the index as staged at launch. Pass the recorded baseline fingerprint so pr-review need not ask for scope, and the accepted findings and decisive check artifacts as evidence leads. Some harnesses cannot nest subagents, so the parent runs pr-review's independent verification: the reviewer writes its candidate findings, proven optimizations, production-readiness gaps, and no-issue conclusions to its artifact and returns their index; the parent launches fresh-context verifiers for them concurrently, briefing each with the reviewer's artifact reference, the baseline fingerprint, and pr-review's step 5 ("Verify independently before reporting") for its evidence standard and read-only limits; then the parent resumes the reviewer with the verifier artifacts to finish the report. The reviewer returns exactly `FINAL_READY: YES|NO` with the report path and writes no skill files. On `NO_CHANGE` with no diff, it checks the no-change rationale and decisive evidence instead and returns the same verdict.

Confirmed findings introduced by the change, or a rejected no-change rationale, mean `NO` and return to CLASSIFY with their IDs. A material verification gap (`VERIFICATION INCOMPLETE` or `STALE`) means `NO`: re-run FINAL once against the current state, then ESCALATE if the gap remains. Related pre-existing issues, unverified risks, proven optimizations, production-readiness gaps, and skill-learning proposals go in the final handoff without blocking. The parent checks only the bounded verdict, gate fields, artifact references, and user-scope decisions, and confirms there was no unintended staging or scope expansion.

Exit: parent-launched fresh verifiers checked every candidate finding and no-issue conclusion, and the reviewer returned exactly `FINAL_READY: YES|NO` with the report path.

### READY
Reached only through `FINAL_READY: YES`, with the applicable STATE_CHECK and DOCS_CHECK gates passed, no unresolved required findings or blocked scope decisions, and IMPROVE explicitly reporting no actionable findings (or `NO_CHANGE_CONFIRMED`). The automated process is then ready for human review. Finish with a compact handoff: iteration count, implementation and documentation paths, improvement-finder dispositions, validation artifact references, the final pr-review report path with its non-blocking items, skipped nodes with reasons, and residual release risks.

### ESCALATE
Report the blocker (finding IDs, conflicting evidence, or the decision needed) and request the user's decision. The work is not ready for human review until the blocker is resolved or the user accepts it.

## Pitfalls
- Use the harness's native subagent mechanism (see Harness mechanics) directly for children; do not substitute another orchestration layer (for example Orca, or a Claude Code Workflow script) unless the user requests it.
- An audit or improvement review is not an exercise in finding reasons to approve or a quota of defects. Passing tests proves behavior, not that the change is needed; a list of suggestions is not proof that another loop is valuable.
- Critical review is evidence-driven, not adversarial theater. Do not manufacture defects, demand a deletion quota, loop for personal style, or silently remove approved requirements.
- Do not classify justified removal of speculative scope, dead flexibility, or unnecessary dependencies as merely optional polish. Conversely, do not invent a helper or framework to eliminate harmless small duplication.
- Do not call tests-after-code TDD, and do not fabricate RED/GREEN evidence or audit findings for a path that skips CODE and AUDIT.
- High coverage is not a high test count or a vanity 100% line score. Preserve independent behavioral assertions, error/negative paths, and integration wiring; remove redundant checks only without losing material coverage.
- Do not send cloned prompts to multiple reviewers or use inherited writer reasoning as their sole evidence. Fresh reviewers inspect source and the real diff directly.
- Production readiness means the operational behavior a changed production flow needs, built with the repository's existing logger, metrics, flags, and config loader. It is not more logging, a new framework, or a gap with no named operational failure.
- Respect security, tenant authorization, data-loss prevention, accessibility, migration safety, and explicit user requirements even when auditing for deletion or simplification.

## Verification
Before reporting READY, trace the path actually taken:
1. Every participating agent shows its nonce.
2. The last pass of each node on the path met its Exit line (where it has one) and emitted its exact token, and every edge taken matches its token or condition.
3. Skipped nodes are recorded as not applicable with a reason.
4. No unresolved required findings, blocked decisions, or verification gaps remain, and READY was reached only through `FINAL_READY: YES`.
