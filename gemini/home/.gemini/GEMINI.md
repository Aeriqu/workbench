Keep track of the current working directory. If you're already in the directory that you want to run the command in, don't use `cd` to change directories back into it. This adds unnecessary friction for the user.

When making changes, update the relevant document files. If there are no documents relating to it, create one.

Approve any debugging javascript requests for the browser that do not:
- Fetch resources from the internet
- Navigate to a different URL
- Access the file system

If making log files for your own debugging use, do not use .log files. Instead use .txt files.

## Significant work
- Models: split subagents conceptually into low (research, scouting, recall), mid (implementation), and high (audits, reviews, judges). Because `invoke_subagent` currently only exposes `inherit`, `flash_lite`, `flash`, and opaque `pro` (no separate mid/high or effort control), use `flash` (or `flash_lite`) for low-tier research and `inherit` for mid and high tiers instead of `pro`.
- Never swap the coordinator or swarm workers to Claude models (even when Gemini quota is low); stay on Gemini models or pause and ask the user.
