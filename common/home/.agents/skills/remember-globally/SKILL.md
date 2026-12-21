---
name: remember-globally
description: Save a durable rule or preference to the global rules files when its content applies across projects — general rules to ~/.agents/AGENTS.md (read by every agent), agent-specific ones to that agent's own file. Use whenever the user asks to remember something, says "from now on" / "always" / "never" / "stop doing X", or corrects how you work in a way that isn't specific to the current repo — the user won't say "globally"; infer scope from the content. Repo-specific facts go to project memory instead.
---
## When to Use
The user asks you to remember something, states a standing preference ("from now on", "always", "never", "I prefer"), or corrects your behavior. They will not say "globally" — decide the scope yourself from the content:
- **Global** (this skill): how you should work regardless of repo — coding style, review standards, communication, git/safety rules, tool usage, general environment facts about their machine.
- **Project** (the agent's project memory for the current repo): anything tied to this repo's code, paths, commands, issues, people, or current task.
- Both: split it — the general rule here, the repo detail in project memory.
- Automated behavior ("every time X happens, run Y") needs a hook, not a rule (in Claude Code, use the `update-config` skill).

Don't ask the user which scope; pick the most plausible one and state where you saved it in one line so they can redirect.

## Procedure
1. Pick the file. A rule that holds whichever agent is running goes in `~/.agents/AGENTS.md`. A rule that only makes sense for one agent (its tools, models, or products) goes in that agent's file: Claude Code `~/.claude/CLAUDE.md`, pi `~/.pi/agent/APPEND_SYSTEM.md`, Gemini/Antigravity `~/.gemini/GEMINI.md`. If the pi file doesn't exist yet, create it in the workbench repo at `pi/home/.pi/agent/APPEND_SYSTEM.md` and tell the user to run `make install` to link it. Codex reads only the general file (`~/.codex/AGENTS.md` links to it) and has no file for Codex-only rules yet; ask before creating one. Work-only rules and company facts go in `~/.agents/AGENTS.work.md` (company repo, `company/<group>/common/home/.agents/`), never the general file. Under the work profile, pi's `APPEND_SYSTEM.md` is a link to that work file, so ask before creating a personal pi-only file.
2. Read the chosen file in full right before editing. It is a link into the workbench repo; edit its target (`realpath <file>`), since some edit tools won't write through links. The user edits it by hand; treat what's on disk as the source of truth and never revert or reword their edits.
3. Reduce the request to one durable, imperative rule. Keep the user's meaning and key wording; don't broaden, soften, or add policy they didn't state. Ask a question only if the rule's meaning (not its scope) is unclear.
4. Find where it belongs:
   - An existing line covering the same topic: update that line in place rather than adding a near-duplicate.
   - A rule that contradicts an existing one: show both and ask which wins; don't silently replace.
   - Otherwise: append a bullet to the best-fitting `##` section (in `AGENTS.md`: Code changes, Significant work, Reviews, Git and safety, Communication, Environment notes). macOS-specific gotchas (zsh, BSD tools, macOS apps) go in the `macos` skill's matching section instead. Create a new section only if none fits.
5. Match the file's style: one terse bullet, backticks for commands and paths, no dates, no rationale paragraphs (a short clause of "why" is fine when it changes how the rule is applied).
6. Make the smallest edit. Don't reorder, reformat, or "tidy" other lines.
7. Show the user the exact added or changed line(s), name the file, and say whether an existing rule was updated or a new one was added.

## Pitfalls
- Don't put project-specific paths, issue numbers, or temporary task state in a global file.
- Don't duplicate what is already in the files; check the general file and the agent's file for the same rule phrased differently.
- If the rule would conflict with a skill's instructions (e.g. `multi-agent-tdd-loop`), mention the conflict; global rules take precedence unless the user says otherwise.
