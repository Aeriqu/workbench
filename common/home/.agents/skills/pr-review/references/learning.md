# Curating reusable audit guidance

Maintain a small, high-signal set of portable review techniques, not a growing archive of incidents. Memory is optional and harness-dependent; never depend on memory to find skill guidance, and never copy repo facts or secrets into skill files.

## Qualification gate

Draft an update only when a discovery passes **all** gates:

1. **Evidence-backed:** Validated by an executable check or verified process trace (not suspicion, reviewer consensus, or unexplained setup failure).
2. **Repeatable and non-obvious:** A strong frontier reviewer would repeatedly miss it across projects (~10%+ of relevant reviews). Reject 1-in-500-PR edge cases, model trivia (e.g., standard CLI defaults), and single-project conventions.
3. **Project-independent:** Expressible with zero project names, repo paths, PR links, internal URLs, credentials, or incident narratives.
4. **Net-new or corrective:** Missing from or demonstrably wrong in existing guidance. When evidence disproves a rule, replace or remove it rather than stacking a note beside it.

## Size and structure budgets

- **Entry limit:** 1–3 sentences (**<= 50 words**). Never expand a Markdown table cell into a multi-sentence paragraph.
- **Keep `SKILL.md` lean:** Workflow, authority, reporting, and routing triggers only. Put techniques in `references/`.
- **Word budgets for always-loaded files:** `SKILL.md <= 1,800W`, `testing.md <= 1,800W`, `security.md <= 1,100W`, `conventions.md <= 350W`. Route rare-domain lessons to conditional references (`iac-and-iam.md`, `ci-and-builds.md`, or a new topic only when genuinely distinct and linked from `SKILL.md`). If an eager file is at budget, compact or prune lower-value text in the same diff.

## Audit-gated update procedure

One lead reviewer owns updates. **Never edit skill files** when the skill's own repo (`workbench`) is under review, when the target file already has unrelated uncommitted edits, or when an orchestrator requires read-only output (such as `multi-agent-tdd-loop` `FINAL`: put any candidate diff in Section 11 instead).

1. Resolve the installed skill symlink to its maintained source and inspect `SKILL.md` and the target reference. Keep all writes inside that folder.
2. Draft the smallest diff (updating an existing bullet before adding a new one). If adding/renaming a reference, update `SKILL.md`'s link table and trigger in the same diff.
3. **Pre-write checks:** Verify relative links, portable frontmatter (`name <= 64` chars lowercase/hyphenated, `description <= 1024` chars nonempty), zero project fingerprints/secrets, and word budgets.
4. **Fresh-context audit subagent (required):** No user confirmation is needed, but spin up a read-only, strong (Opus-tier) subagent given **only** the proposed diff, `SKILL.md`, the target reference, and these qualification/budget rules (omit persuasive incident stories). It checks that the change is minimal while getting the point across, and valid amongst existing items (no duplication, contradiction, stale stacking, bloat, or wrong file/section).
5. **Apply only on PASS:** Write the edit only if the subagent passes it (or passes a tighter revision). If it rejects the change, or if no subagent can be run, **do not add it**.
6. Summarize changed paths and generic rationale (or why an audit rejected/skipped a candidate) in Section 11. Never stage or commit.
