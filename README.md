# workbench

My personal config and tooling (Claude Code, Gemini / Antigravity, pi, scripts, …), kept in git and linked into `$HOME` with GNU Stow.

## Layout

Each tool has its own top-level folder; its `home/` subfolder is the stow package that mirrors `$HOME`. `make` picks up every `*/home` (and `company/<group>/*/home` under the `work` profile) automatically, so adding a tool is just adding a folder, e.g. `bin/home/.local/bin/` for scripts.

| Path | Goes to | Notes |
|---|---|---|
| `common/home/.agents/AGENTS.md` | linked into `~/.agents/AGENTS.md` | general rules every agent reads: imported by `CLAUDE.md`, linked as `~/.pi/agent/AGENTS.md`, `~/.gemini/AGENTS.md`, and `~/.codex/AGENTS.md` |
| `company/<group>/common/home/.agents/AGENTS.work.md` | linked into `~/.agents/AGENTS.work.md` (work profile) | work-only context and company facts: imported by `CLAUDE.md`, linked as pi's `~/.pi/agent/APPEND_SYSTEM.md`; Codex and Gemini don't read it |
| `codex/home/.codex/` | linked into `~/.codex/` | `AGENTS.md` link to the general rules (Codex reads `~/.agents/skills` directly) |
| `gemini/home/.gemini/` | linked into `~/.gemini/` | `GEMINI.md` Gemini-only rules |
| `claude/home/.claude/` | linked into `~/.claude/` | `CLAUDE.md` Claude-only rules |
| `claude/settings.base.json` | merged into `~/.claude/settings.json` | not linked: Orca writes machine-specific `hooks`/`statusLine` there |
| `claude/plugins.txt` | `make plugins` | Claude Code plugins to install (`make plugins` also installs `pstack` for Gemini / Antigravity when `agy` is available) |
| `pi/home/.pi/` | linked into `~/.pi/` | pi settings, web search |
| `pi/sandbox.base.json` | merged with `company/<group>/pi/sandbox.json` (under `work`) into `~/.pi/agent/sandbox.json` | not linked, so company domains stay in the company repo |
| `pi/extensions/` | each dir linked to `~/.pi/agent/extensions/<name>` | pi extensions (formerly `pi-custom-extensions`) |
| `common/home/.agents/skills/` | linked into `~/.agents/skills/`, and mirrored into `~/.claude/skills/<name>`, `~/.gemini/config/skills/<name>`, and `~/.pi/agent/skills/<name>` | all own skills, shared by every harness (company ones in `company/<group>/common/home/.agents/skills/`); whole skill folders are linked so learned guidance stays in the repo |
| `common/skills.txt` | `make skills` | third-party skills installed via `npx skills` across harnesses; under `work`, `company/<group>/common/skills.txt` is read too |
| `company/<group>/` | same shape as the root (`claude/home/…`, `bin/home/…`, …) | one repo per company holding company-specific config and tools, cloned locally (gitignored) |

Requirements: `stow`, `jq`, and `npx` (for `make skills`).

Only individual files, one skill folder, or a configured unit directory (such as `obsidian-vaults`) are linked as a whole. Every other directory (`~/.claude`, `~/.gemini`, `~/.pi/agent`, `~/.pi/agent/extensions`, …) stays a real folder, because the tools write machine state there.

## Setup

```sh
git clone git@github.com:Aeriqu/workbench.git
# Optional, for PROFILE=work: clone each private company repo into company/<group>/ (gitignored)
# git clone <company-repo-url> company/<group>
make install PROFILE=home   # or PROFILE=work; link everything; live files are moved to ~/.workbench-backup/<timestamp>/
make plugins skills
```

The first run asks for a profile (or reads `PROFILE=`) and saves it to the untracked `.workbench-profile`. Later runs reuse it, and passing `PROFILE=` again switches it. The `home` profile links no company packages or sandbox fragments. The `work` profile links personal packages and then company packages, and when both provide the same path, the company copy wins. Switching to `home` and running `make install` unlinks the company packages.

## Day to day

- `make update`: fast-forward pull any git repos cloned under `company/*/`.
- `make status`: link state, skills created outside the repo, settings drift, and sandbox drift.
- `make sync`: copy `~/.claude/settings.json` (minus Orca's keys) back into the repo after `/model` or plugin changes.
- `make adopt [TO=<package>]`: move skills created outside the repo into `common/home/.agents/skills/` under `home`, or `company/<group>/common/home/.agents/skills/` under `work` (fails under `work` if no company `common/home` exists unless `TO=common/home` is passed).
- `make check`: linker and extension tests, plus a secret scan if `gitleaks` is installed.
- `make unlink`: remove all links (the backups stay in `~/.workbench-backup/`).

## Never commit

Secrets and per-machine setup stay local: pi's `auth.json`, `models.json` (provider API keys), and `mcp.json` (OAuth clients), plus Claude's `~/.claude.json`. Also never commit session transcripts, caches, pi-hermes-memory's live SQLite files, or Claude project memory folders (`~/.claude/projects/*/memory`), which are keyed by machine-specific absolute paths.
