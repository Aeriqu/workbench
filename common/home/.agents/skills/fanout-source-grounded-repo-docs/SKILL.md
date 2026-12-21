---
name: fanout-source-grounded-repo-docs
description: Create tiered, source-grounded Obsidian/Markdown documentation for a large repository using read-only module scout agents, one writer, and independent validation. Use when the user wants a large repo explained for newcomers in a vault, especially when asking agents to fan out by module and roll up results.
---
## When to Use
Use when a user wants a large repository explained for newcomers in a Markdown/Obsidian vault, especially when they request agents to fan out by module and roll up the results.

## Procedure
1. Confirm the exact source repository and the existing destination folder before creating anything; never create a parallel destination when a similarly named folder already exists.
2. Inventory top-level and nested source packages and existing documentation first. Define the module boundary explicitly: package-level pages, subsystem rollups, or every directory.
3. Launch a fresh-context read-only scout fanout with distinct domain lanes: read-only scout subagents launched in parallel. Give each lane the explicit source cwd, assigned package list, authority boundary, source-evidence requirement, and a durable report path (an absolute file path under a session scratch directory, outside source and vault). If the scouts cannot write files, either save each returned report to its path yourself, or use write-capable subagents instructed to write only their report file.
4. Synthesize through one writer only (a single write-capable subagent in the main tree). Have the writer read every scout report, verify load-bearing flows directly in source, create a numbered Start Here path, subsystem rollups, package/index pages, a coverage index, and explicit unknowns instead of guesses.
5. Run fresh-context newcomer, source-accuracy, and knowledge-base navigation reviews (parallel read-only agents) against the generated docs. Apply accepted findings through one writer, not parallel writers.
6. Run final static checks: destination exists at the intended path, forbidden parallel folders and stale references are absent, required pages exist, every wiki link resolves, immediate source-package coverage matches inventory, and source git status is unchanged.
7. Report the resulting tree, coverage counts, validation evidence, and external unknowns concisely; do not claim package-page existence equals behavioral completeness.

## Pitfalls
- Parallel writers in one vault can overwrite or produce inconsistent indexes; use read-only scouts plus one writer unless isolated worktrees are intentional.
- A package inventory can be complete while major pages remain boilerplate; review the pages linked from the newcomer path for behavior, side effects, retries, and security boundaries.
- Do not infer production topology, IAM, retention, provider contracts, or unfinished behavior from source alone; label deployment/private-doc gaps explicitly.
- Operational command notes must be source-verified and include approval/wrapper safety boundaries; never copy credentials or live customer/resource data.
- After a user corrects a destination path or naming convention, move/remove the mistaken output and save the convention to memory for future work.

## Verification
1. Every required orientation and rollup page exists under the user-selected existing destination.
2. The coverage index includes every immediate source package and distinguishes package/index coverage from behavioral completeness.
3. A static wiki-link resolver reports zero broken internal links.
4. Independent fresh-context reviewers find no high-severity newcomer or source-accuracy blockers.
5. The source repository has no unintended changes and no live service or mutating operational commands were run.
