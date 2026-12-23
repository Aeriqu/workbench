# Claude Code preferences

General rules shared by every agent: @~/.agents/AGENTS.md

Work context (work profile only; absent otherwise): @~/.agents/AGENTS.work.md

## Significant work
- Models: use Sonnet 5.5 (`model: "sonnet"`) for subagents, except audits and reviews, which use Opus 5.5 (`model: "opus"`), and the large-work orchestrator, which runs on the main agent's model; Opus 5.5 as the advisor. Break tasks into pieces small enough for Sonnet agents to handle.

## Git and safety
- Never publish artifacts (claude.ai Artifact pages) unless I explicitly allow it; build the file locally and ask first.
