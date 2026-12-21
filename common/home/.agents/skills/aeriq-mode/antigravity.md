# pstack in Gemini / Antigravity

pstack skills use Cursor names. In Gemini / Antigravity, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the installed plugin folder (`~/.gemini/config/plugins/pstack`, verified via `read_file` on `<pstack>/plugin.json`, since `agy plugin list --json` can be blocked by the terminal sandbox on `~/.gemini/config/import_manifest.json`). If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent` |
| `AskQuestion` | `ask_question` |
| Open a todolist, or copy steps into the todolist tool | `update_steps` (capped at 12 short imperative titles). When a playbook has more than 12 steps or requires verbatim step text, keep the full verbatim list in your reply or `.work/` and track phases in `update_steps`. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` on `<pstack>/skills/<name>/SKILL.md` and follow it. |
| `/loop` | `schedule` tool (or `automation` skill for standing jobs). |
| `Grep`, `Glob` | `run_command` with `rg` / `find`. |

## Subagent fields

| Cursor | Antigravity |
| --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"` |
| `comment-sicko` | `TypeName: "comment-sicko"` (if unavailable in the session's agent list, use `define_subagent` from `<pstack>/agents/comment-sicko.md` and invoke it) |
| `poteto-agent` | Never spawn (forbidden by `aeriq-mode` and stripped at install time). |
| `readonly: true` | `TypeName: "research"` for pure read-only lookups whose entire handoff is the returned message (`how`, `why`, quick scouts). Use `TypeName: "self"` (with an explicit "do not edit repo files; write only to `<artifact or .work/ path>`" instruction) whenever a read-only role must write an artifact or run probes in `.work/` (`interrogate` adversaries, `pr-review` verifiers, audits). |
| `readonly: false` | `TypeName: "self"` |
| `environment: "cloud"` | `Workspace: "branch"` in personal repos; in work repos, follow `aeriq-mode`'s Lockdown row and use the main checkout with candidates under `.work/`. |
| `environment: "local"` | `Workspace: "inherit"` (default). |
| `cloud_base_branch: <b>` | Tell the worker to check out `<b>` first. |
| `run_in_background: true` | Omit. `invoke_subagent` runs in the background by default and notifies on completion. |
| `resume` | `send_message` to the existing subagent `conversationId` when continuing stateful work; otherwise spawn a fresh `invoke_subagent` with prior results in `Prompt`. |
| `file_attachments` | List the paths in `Prompt`. |

## Models

Use `GEMINI.md`'s low / mid / high tier policy, not pstack's model slugs or `pstack-models.mdc`. Never write `~/.claude/rules/pstack-models.md`.

`invoke_subagent` currently accepts only `"inherit"`, `"flash_lite"`, `"flash"`, and opaque `"pro"`, with no separate mid-versus-high or reasoning-effort control. Do not use `"pro"`.

| Tier | Roles | Current Antigravity `Model` |
| --- | --- | --- |
| Low | Fast research, scouting, transcript mining (`recall`) | `"flash"` (or `"flash_lite"` for trivial volume) |
| Mid | Implementation, feature, bug-fix, `arena` / `architect` runners | `"inherit"` |
| High | Audits, reviews, `interrogate` adversaries, `arena` / `architect` judge | `"inherit"` (until `invoke_subagent` exposes explicit high/mid or model-ID selection) |

Whenever spawning a subagent, state its role, conceptual tier (low, mid, or high), and exact `Model` value (plus the active session model when passing `"inherit"`).

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/`, `~/.gemini/config/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/`, `plugin.json` |
| `.cursor/rules/*.mdc`, always-applied rules | `GEMINI.md` or `AGENTS.md` |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists. Read the local copy and never fetch it. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | `~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/transcript.jsonl` (use `transcript_full.jsonl` only for lines with `truncated_fields`). Use the `conversations` skill to list recent chats for `recall`. |

## Cursor-only features

Antigravity has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Antigravity: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry.

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations (`update_state`, webhooks, routine wakes, `SendToUser`) | Skip with the line. |
| Bugbot | Triage existing Bugbot PR comments via `gh`. Skip starting, waiting for, or configuring Bugbot when none exist. |
| Cursor cloud agents | Map `environment: "cloud"` per Subagent fields; skip cloud-dashboard steps. |
| A built-in PR tool | Follow `aeriq-mode`'s Lockdown row (stop at `pr-draft`; only run `gh` when asked). |
