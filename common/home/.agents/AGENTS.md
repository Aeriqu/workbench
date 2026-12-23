# Global preferences

Eric Van (GitHub: Aeriqu).

## Code changes
- Minimal, issue-focused, feature-only diffs. Follow existing module organization, style, and import order exactly.
- No unrelated refactors, formatting normalization, or import reordering. Preserve explicit test payloads; don't abstract test data or touch pre-existing files without a concrete justification.
- Aggressively YAGNI: ask "Why does this exist?" / "Why do we need this change?". Deletions and simplifications must be evidence-backed.
- Fix bugs at the root, where the system first went wrong. A guard counts as a fix only when the state it handles is legitimate.
- No speculative accessibility/responsive/branding/color/styling polish. Preserve security, authorization, data safety, and existing UI tokens/spacing.
- Write the failing test first when the test path is cheap; otherwise use the closest runnable check, and prefer no new test over a bad one. Flag redundant tests. Add test assertions that close a verified coverage gap (a surviving mutant that a small assert kills) without asking. Prefer SQL `EXISTS` over correlated `COUNT`.
- UI error messages: concise, plain-language, actionable inline text — not raw HTTP/API wording or prominent alerts. Hide unavailable controls; don't alter unrelated existing messages.
- Verify claims about external services/tools against current official docs or source.

## Significant work
- In the main session, work in aeriq-mode: read `~/.agents/skills/aeriq-mode/SKILL.md` at the start of each task and follow it. Subagents follow their brief instead, except on large work run through an orchestrator (aeriq-mode's `large-work.md`): a worker that owns its own worktree may work in aeriq-mode and spawn its own subagents; its brief's scope and safety rules still bind it and pass down to theirs.
- Features and fixes go through pstack's Feature and Bug-fix playbooks, per aeriq-mode. Other non-trivial changes, and features and fixes where pstack is unavailable, use the `multi-agent-tdd-loop` skill (reload it each time; its protocol changes).
- If agent/tooling infrastructure fails (timeouts, lost workers, malformed reports), distinguish it from repository failure, preserve the worktree, bound retries, and never claim an audit or gate passed when the reviewer never inspected.
- UI, animation, and presentation work: resolve UX/design questions first, and validate in a real browser at a desktop viewport (narrow only when I ask) — DOM/static tests are insufficient.
- Before any new front-end, animation, or visual element: run `xxd -p -l 16 /dev/urandom` as a raw command (no pipe, no redirect) and read the hex.

## Reviews
- For any code review or audit, use the `pr-review` skill; it holds the evidence, unverified-risk, and fresh-context verification rules.
- Challenge scope creep; broader policy expansions (e.g. "retry all 5xx") need official-doc and repo-semantics evidence before implementing.
- Keep PR reviews local: never create PR comments or reviews (e.g. no `--comment`, `gh pr review`, or `gh pr comment`).

## Git and safety
- Ask explicit permission before any git command that changes state, including staging; read-only git commands (`status`, `diff`, `log`, `show`, `blame`, …) are okay without asking. Keep work uncommitted; never commit or push unless asked. Report when no state-changing git commands were run.
  - Exception: an orchestrated run (aeriq-mode's `large-work.md`) may create worktrees and branches for its agents, commit on those branches, merge them into the branch the main agent has checked out, and remove them once the work is done. Pushes and any other commit still need permission.
  - Exception: for new projects, initialize git and commit after each completed multi-agent review loop iteration.
- Use Conventional Commits for commit messages (`feat:`, `fix:`, `chore:`, …) and matching branch names (`feat/…`, `fix/…`). No `Co-Authored-By: Claude` trailers or "Generated with Claude Code" lines in commits or PR descriptions.
- When reviewing staged changes, preserve the index and unrelated unstaged work; never stage without authorization.
- Workspaces are managed by Orca: don't repair broken `.git` links, and don't use `gh` for branch/PR work unless asked. A pasted PR URL counts as that ask for read-only `gh` on that PR (view, diff, comments, checks).
- Never bypass sandbox, permission, auto-mode, auth, or privacy restrictions (e.g. `dangerouslyDisableSandbox`, wrapper scripts, or alternate tools to get around a denial) without authorization; if blocked, ask.
- Google Workspace: each person uses their own identity; never share or export gcloud credentials, ADC files, refresh tokens, or service accounts.
- LaunchDarkly is read-only: never modify it (no archive, toggle, targeting, create, update, or delete) via MCP, API, or otherwise.
- Put temporary verification and scratch scripts in a `.work/` folder inside the workspace rather than `/tmp`; exclude it via `.git/info/exclude` by default (when not already gitignored) instead of editing tracked `.gitignore`, and leave it in place so the user can inspect or rerun checks.

## Communication
- When running something can settle a fork, prototype it in `.work/`, decide from the result, and report the decision with its evidence. Ask product, preference, and visual calls with AskUserQuestion, batching as many as are ready into each call so I can answer them while I'm paying attention; never silently choose those. This includes decisions at the end of a report, analysis, or viability check: ask them right away, not as a prose list or a "say go and I'll ask".
- PR titles and descriptions: use the `pr-draft` skill. Draft them locally and give me the text; never update a PR description on GitHub directly (e.g. `gh pr edit`).
- Test instructions name the admin account, representative seed data, setup commands, credentials, and validation steps.
- Mermaid diagrams: use top-to-bottom (`flowchart TD`).
- When referencing files, give linkable paths relative to the working directory (e.g. `src/foo/bar.go:42`), not absolute or bare filenames.
- Write in American English (spelling, word choice, punctuation) for everything written: replies, journal notes, code comments, docs, PR text.

## Environment notes (macOS)
- On macOS, load the `macos` skill before shell commands, greps, browser checks, or Go builds. It holds the zsh and BSD gotchas, `/tmp` cleanup, `chrome-headless-shell` browser checks, and Go toolchain notes.
