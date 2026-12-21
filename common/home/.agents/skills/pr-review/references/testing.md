# Testing and executable evidence

## Purpose

Find relevant failure modes, exercise the actual reviewed code, and back findings with reproducible checks where feasible. Passing tests do not prove the absence of defects.

## Choose cases from the changed flows

Make a compact risk/coverage matrix in `.work/`: flow or contract, plausible failure mode, existing coverage, custom check needed, result, and remaining gap. Inspect assertions and fixtures, not just test names or coverage percentages. For pass-through or fallback logic, include a case whose optional inputs are truly absent (shared helpers often always set them) and whose fallback source is non-empty; a zero-valued source makes falling back and passing through indistinguishable, so fallback mutants survive.

Use applicable categories; do not force every category onto every patch:

| Area | Cases to consider |
| --- | --- |
| Input boundaries | Empty/missing/null vs. zero/false; min/max and just outside; malformed, duplicate, truncated, oversized, or unknown fields; overflow and precision. |
| Text and representations | Unicode, normalization, encoding/decoding, escaping, binary data, canonicalization, path separators, locale/timezone, DST boundaries. |
| State and persistence | Valid/invalid transitions; create/update/delete; repeated operations; stale or partial writes; rollback; migration forward/backward compatibility; durable state after restart. |
| Failure and recovery | Exceptions/error returns; timeouts/cancellation; partial success; retries/backoff limits; cleanup after interruption; duplicate delivery and idempotency. Measure wait/settle loops against a controllable fake vs. real retry/redelivery timing. |
| Concurrency and lifecycle | Interleavings, lock/transaction boundaries, races, lost updates, isolation, resource ownership, shutdown/restart, use-after-close, leaks. |
| Interfaces and compatibility | Callers of shared changes; old/new clients and data; ordering/pagination; schema/API/config defaults; pinned dependency behavior; platform differences. |
| Limits and performance | Bounded memory, CPU, storage, queues, recursion, connections; worst-case valid inputs; DoS controls; latency/throughput under representative load. |
| Security and access | Use [Security and execution safety](security.md) for trust boundaries and abuse cases. |

Compatibility checks that often slip past unit tests:
- **Removed/renamed symbols:** Type-check every package, test files included, across the whole repository; package-scoped builds and text searches miss stale test packages.
- **Override env vars:** Pass sentinel values through the exact documented entry point (wrapper, task runner, env loader); loaders often re-export them unconditionally.
- **Removed env/config/flag fixtures:** Verify which binary each service runs (prebuilt image vs. workspace build) before calling an entry dead; removing entries from file-based flag fixtures changes how older binaries evaluate them (unknown flags fall back to defaults).
- **External tool flags/commands:** Check the oldest tool version the project supports (source or changelog), not just the installed copy.

Distinguish "covered by an assertion" from "code path happens to execute." Test unhappy paths and recovery effects, not only returned errors.

**Deleted-test coverage loss:** When a change deletes tests with a removed condition (flag, mode, option), check whether a deleted test was the sole assertion on a downstream branch other inputs still reach. Confirm by disabling or inverting that branch in a temporary variant: if base fails only in a deleted test while head passes, coverage was lost. Verify any suggested replacement assertion passes unmodified and fails under the same variant.

### Implicit state machines

Apply when a changed flow spreads lifecycle state across booleans, nullable timestamps, status strings, counters, or an enum paired with flags instead of one declared state field.

1. Find every writer of each field (app code, SQL/migrations, background jobs, admin paths, fixtures, triggers/other services) and record how you searched.
2. Build a transition table in `.work/`: field combinations, each writer's guard and resulting combination, and readers that branch on it.
3. Look for reachable unhandled combinations, missing or racy guards (check-then-write without a lock or conditional update), dead-end or unreachable states, and unsafe retries/redelivery.
4. Report a defect only when a probe or source trace reaches the bad combination. Suggest an explicit state field only as the fix direction for a confirmed defect. New lifecycle state added by the change follows [Production readiness](production-readiness.md).

Name the writer search in the evidence ledger. A small invariant over the table can be proven with [Lean proofs](lean-proofs.md).

### Redundancy left by the change

Apply when a change adds, moves, replaces, or removes code, config, or tests.

1. **Find candidates** created or orphaned by the diff: unused symbols, parameters, config/env keys, flags, routes, files, fixtures, or tests; code duplicating existing helpers/stdlib; old paths left beside replacements; unreachable/always-true guards; dead shims; or indirections (wrappers, factories, lookup tables) that now always return one value.
2. **Trace backward from deletions/replacements:** List every input read by removed or collapsed code (params, fields, injected deps, config/env, secrets) and check if anything still reads it, including shared-contract implementations and test doubles. Repeat on newly orphaned layers; note that compilers/linters often ignore unused interface parameters.
3. **Search the whole repo** (tests, generated inputs, reflection, templates, serialization names, config/env lookups, DI, build tags) and rule out outside readers (public API, other services, older deployed binaries, cron jobs, runtime fixtures).
4. **Prove removal:** Delete or merge the candidate in a disposable copy and run build, type-check, and affected tests.

Report as a confirmed finding only when search is complete, no outside reader remains, and the variant passes; put unsearchable string/external readers under unverified risks. Report pre-existing redundancy only under related issues when it sits in the changed flow. Ignore harmless small duplication that would need a new abstraction.

**Redundant tests:** Build mutants from plausible rewrites (different parsing/normalization, regex flags, relaxed bounds), not just tweaks to today's code; call a case redundant only if no plausible rewrite fails it alone, and name the mutant set in the ledger. For randomized or concurrent suites, rerun surviving mutants repeatedly (e.g. `-count=200`) and report the kill rate; a partial kill signals a weak dedicated test and intermittent CI failure risk.

## Build temporary tests without changing the repository

1. Create a unique directory under gitignored `.work/` (e.g. `mkdir -p .work && mktemp -d .work/review.XXXXXX`). Keep probes, snapshots, sanitized logs, and reproduction notes together with restrictive permissions if sensitive.
2. Reuse the project's installed runner and fixtures. If the runner cannot discover tests under `.work/`, use a disposable copy of the exact reviewed state (excluding `.work`). Because copies nested inside the checkout still resolve Git to the parent repo (making `git ls-files` tools see an empty tree), put copies for Git-aware tools outside any repo (a temp dir), keep logs in `.work/`, and verify discovered file count matches the tree.
3. Redirect caches/build outputs or run in the copy; never edit repo files to enable a probe.
   - **Go:** `go test -overlay <map.json>` adds a probe `_test.go` or swaps a source file from `.work/` without editing the tree; confirm with `-v` and a failing control mutant.
   - **Vitest:** Use a probe config under `.work/` (`--config`) with `root` set to the project, `resolve.alias` regexes pointing at `.work/` mutant copies, `resolve.dedupe` for bare imports, and a failing sentinel control.
4. Exercise actual code/binaries/handlers from the snapshot and verify import/build origins. For differential tests or benchmarks, run the "original" from a separate pristine copy (not a copied function inside a patched tree that calls patched helpers) and include a control that fails if both sides are identical by construction.
5. Mock only irrelevant boundaries; keep the mechanism under review real and label what mocks leave unverified.
6. Prefer deterministic fixtures, seeded randomness, controllable clocks, barriers, and fault injection over arbitrary sleeps. Bound runtime/resources and register cleanup before starting services.
7. Record exact commands, versions, nonsecret config, snapshot identity, expected/actual results, and exit status.
8. **Hermeticity:** Before recommending a new test, rerun it with sentinel values set for ambient env vars the code reads (profiles, credentials, tokens, proxies) and blank any that affect the run.

Do not install a new framework for a small probe. If a required runtime or dependency is unavailable, ask for approval or mark the check blocked instead of building a toy model.

## Evidence must survive falsification

Before accepting any finding (from a probe, source trace, CI, or PR discussion), check:

- **Oracle:** Which requirement, invariant, repo rule, or API contract sets the expected result? Clarify ambiguity rather than inventing a contract.
- **Target:** Does the check run the actual reviewed state and real failure path? If a test harness replaces auth or validation with a pass-through double, re-run one case through production wiring before claiming rejection ordering or status codes.
- **Mechanism:** Did the defect cause the failure (not an import/setup error, missing service, bad credential, or malformed fixture)?
- **Mitigation:** Does an upstream validator, permission boundary, caller invariant, transaction, or error handler prevent the issue?
- **Sensitivity:** Does the check pass for valid cases and fail for violating ones? Use negative controls/baselines; a probe that only logs behavior proves nothing until asserted or inspected.
- **Attribution:** Compare with base when asserting a regression; never fabricate fail-head/pass-base for new features. When base or siblings behave identically, check merged PRs, ADRs, and comments before calling it a pre-existing bug: uniform documented sibling behavior is a convention (shared response/request schemas often describe responses rather than enforced validation).
- **Repeatability:** Declare prerequisites. For concurrency/random probes, report seeds, repetitions, and observed frequency.

Keep the minimal reliable reproduction and check sibling callers before scoping a fix to one call site.

## Nonfunctional evidence

- **Compiler/type/lint:** Use actual repo config or established language/API rules on the reviewed state; reviewer-invented rules are not defects.
- **Performance/resource use:** Use a controlled benchmark/probe with comparable environments, warm-up/repetitions, and bounded load showing a regression, contract breach, or resource failure.
- **Security:** Demonstrate control failure and impact safely per [Security and execution safety](security.md).
- **Maintainability:** Report only concrete, evidence-backed consequences; convention gaps follow [Conventions](conventions.md).

## Interpret and retain results honestly

Classify every check as **pass**, **demonstrated product failure**, **setup failure**, **blocked**, or **not run**. Skipped tests, timeouts, and broken harnesses do not validate behavior. When citing CI runs or build/dependency-bot behavior, follow [CI runs, container builds, and dependency bots](ci-and-builds.md).

Retain passing and failing sanitized probes in `.work/`, recheck state before reporting, and tell the user where probes live and how to rerun them without claiming they were added to the repository.
