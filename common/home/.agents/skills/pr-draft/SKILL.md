---
name: pr-draft
description: Draft a short, condensed pull request title and description from the current branch, with screenshots when the diff changes UI. Use when the user asks for a PR title, PR description, PR body, or PR text, or asks to open, write up, or describe a PR. Produces a local draft only; never creates or edits the PR.
---
## When to Use
The user wants PR text for the current branch or a given diff. This skill only drafts. It never runs `gh pr create`, `gh pr edit`, or anything else that writes to the PR. The user runs that themselves.

## Procedure
1. Read the full diff against the base branch (`git diff <base>...HEAD`, plus uncommitted work if the user wants it included), the commit log, and the linked issue or review thread if there is one. Understand the change before you write about it. For an existing PR, start from the live body (`gh pr view <n> --json body`), read all of it, and change only what was asked. A local draft may be stale.
2. Find the repo's PR template (`.github/pull_request_template.md`, `.github/PULL_REQUEST_TEMPLATE/`, `docs/`, or the repo root). If one exists, keep its headings and checklist exactly, fill them in, and tick only the boxes that are true. Leave the rest unticked. If there is no template, use the Shape below for headings. The Rules apply either way.
3. Read the Changes and Testing sections of 2–3 recent sibling PRs (same area or stack) and match their length and shape.
4. Find the labels and milestone the repo requires: label-check workflows under `.github/workflows/`, release-drafter categories, and the template's checklist. Confirm each label exists (`gh label list`), because a checker can name labels the repo doesn't have. Use the labels recent sibling PRs of the same kind carry.
5. Write the draft (rules below).
6. If the diff changes anything a user sees, add screenshots (see Pictures).
7. Write the body to `.work/pr/pr-body.md` in the workspace (kept out of git), with the screenshots next to it. Show the title and body to the user, and give them the command to use it:
   `gh pr create --title '<title>' --body-file .work/pr/pr-body.md --label <label> --milestone <milestone> --attach .work/pr/<shot>.png ...`
   (or `gh pr edit <n> --body-file ... --attach ...` for an existing PR). For an existing PR, diff the new body against the live one and name every section that changes beyond the request.

## Shape
```markdown
Closes #<issue>

## Description
<summary>

![<what this shows>](./<shot>.png)

## Changes
- <behavior>

## Testing
- `<command run>`
- <observed result>
```
Drop the link line, image, or Testing section when there is nothing to put in it.

## Rules
- Title: Conventional Commits, lowercase, a few words, no trailing period (`fix: retry failed batch sends`).
- Link line first: `Closes #N`, `Part of #N`, or `Per [review](<link>): <one line>`.
- Description: 1–2 sentences on what changes and what that means for users or prod. Say "No behavior change" when that's true. Optionally add a short list of the affected things (flags, endpoints, settings), names only.
- Condense. Target well under half of what a first draft would be. Cut on sight:
  - tables, per-file changelogs for large diffs, and restating the diff line by line;
  - rollout essays, failure-mode analysis, follow-up task lists, and "known limitations" lists. If one of these is critical (a migration gate, a manual deploy step), keep it as one line;
  - test file inventories. "Unit tests pass" plus the commands is enough;
  - hype, hedging, and "this PR" preambles.
- Tradeoffs a reviewer must weigh stay, as one-line bullets under a short "Tradeoffs:" lead-in. With a template, put them at the end of the Description.
- Changes: group by behavior, not by file, with a handful of bullets at most. For example, 36 files can become 4 bullets. Name files (`path`: what changed) only when the PR touches 1–3 files.
- Testing: list the commands actually run and what you saw, one line each. Never claim a check that didn't run.
- No jargon: no regexes, internal function names, coverage numbers, or long test commands. Say what changes in plain words.
- Plain American English, present tense, no emoji.

## Pictures
Use them only when the diff changes rendered UI, such as templates, components, styles, or admin views.
- Run the app locally with seed or fixture data, never real customer data. Capture each changed screen or state with chrome-headless-shell (Playwright default headless, or Puppeteer `headless: 'shell'`), at desktop width (~1280–1440px). Add a narrow-width shot only when the change is about layout at that width.
- Take one shot per distinct screen or state: new view, edited form, error state, empty state. Add a before shot only when the change is a visual tweak to an existing screen.
- Crop or hide tokens, emails, internal hostnames, and anything else you wouldn't paste in public.
- Put the images right after the Description as relative refs (`![The new settings tab](./settings-tab.png)`). `gh --attach` uploads them and rewrites the refs. Older `gh` without `--attach`: the user drags the files into the PR editor.
- Never commit screenshots to the repo or upload them to third-party hosts.
