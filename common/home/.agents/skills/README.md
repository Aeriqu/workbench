# Shared Harness-Neutral Skills

These skills are managed by `workbench` and linked into `~/.agents/skills/`, then mirrored via `scripts/link.sh` into each agent harness:
- `~/.claude/skills/<name>`
- `~/.gemini/config/skills/<name>`
- `~/.pi/agent/skills/<name>`

Codex reads `~/.agents/skills/` directly, so it needs no mirror.

## Managed Skills

| Skill | Purpose |
|---|---|
| `multi-agent-tdd-loop` | Autonomous multi-agent refinement loop (Auditor, TDD Developer, Verifier, Gatekeeper, Docs, Improvement Finder). Replaces earlier brittle `agentic-tdd-loop`. |
| `pr-review` | Thorough, adversarial-but-reasonable review of PRs, branches, and diffs with executable evidence in a gitignored `.work/` directory. |
| `solo-property-analyst` | Alpha-focused property asset strategist for solo primary residence wealth building (evolution of the property analyst concept). |
| `daily-journal-fill-and-rollup` | Fill daily journal notes from GitHub, Slack, and Calendar activity, then roll up closed periods. |
| `fanout-source-grounded-repo-docs` | Tiered, source-grounded Obsidian/Markdown docs for a large repo via module scouts, one writer, and validation. |
| `remember-globally` | Save durable cross-project rules or preferences to the global instructions file. |
| `pr-draft` | Draft a short, condensed PR title and description locally, with screenshots for UI changes. |
| `macos` | Shell and tooling gotchas on macOS: zsh, the BSD/Apple userland, `/tmp` cleanup, browser checks, and Go toolchain drift. |
| `aeriq-mode` | Personal routing mode: pstack's Feature and Bug-fix playbooks plus own review and PR skills, with a lockdown (stricter in work repos) to relax toward poteto-mode autonomy. On by default for main sessions through `AGENTS.md`. |

Company skills live in `company/<group>/common/home/.agents/skills/` and are linked the same way under the `work` profile.

Third-party skills (`frontend-design`, `skill-creator`, `frontend-slides`, etc.) are installed via `make skills` and configured in `common/skills.txt`.
