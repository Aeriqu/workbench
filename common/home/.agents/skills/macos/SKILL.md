---
name: macos
description: Shell and tooling gotchas on the user's macOS machines. The agent shell is zsh and the userland is BSD/Apple, not GNU, which silently breaks common commands. Also covers macOS clearing old /tmp files, browser checks that must not take the user's focus, and Go toolchain drift. Load at the start of any session on macOS (Darwin), before writing shell commands, greps, browser or UI checks, or Go builds, and before relying on /tmp or scratchpad files across days.
---

## Shell: zsh, not bash
The agent's shell is zsh, so bash habits fail, often silently:
- **No word splitting.** With `P="-n x"`, `cmd $P` passes one argument. Use an array (`P=(-n x)`) or write the flags out.
- **Unmatched globs abort the whole command** with `no matches found`, e.g. a git ref pattern like `refs/heads/feat/*`. Quote the pattern.
- **`$var:` followed by a letter is a history modifier.** For example, `"$b:refs/…"` applies `:r`, and `"$T:src/…"` fails with `bad substitution`. Write `${b}:refs/…`.
- **No `PIPESTATUS`.** zsh's array is `$pipestatus`, indexed from 1.
- For anything longer that needs bash semantics, write the script to a file and run it with `bash <file>`.

## BSD and Apple userland
- There's no `timeout` command.
- `head -n -1` fails with "illegal line count". Use `sed '$d'`.
- `sed -i` needs a suffix argument: `sed -i '' …`.
- `git grep -E` silently ignores `\b`, so `'\bName\b'` matches nothing. Use `git grep -w` or `-P`. Before trusting a zero-hit search, run the same pattern where a hit is known.

## Temp files
macOS deletes files under `/private/tmp`, including agent scratchpads, after about 3 days without access. Keep anything needed across days somewhere durable.

## Browser checks
Browser checks, including "real browser" UI validation, use `chrome-headless-shell`:
- With Playwright, use its default headless mode and set no `channel`.
- With Puppeteer, use `headless: 'shell'`.
- For your own CDP scripts, use the path printed by `npx @puppeteer/browsers install chrome-headless-shell@stable --path ~/.cache/puppeteer`.

Never launch `Google Chrome.app` or Chrome for Testing for checks, even with `--headless=new`. They register as macOS apps and take the user's focus.

## Go and tool versions
- Unset a mismatched `GOROOT` (`env -u GOROOT`), and refresh `GOCACHE` after version changes.
- Homebrew and mise can both provide a tool. When a project pins a version, run that version's mise copy by full path rather than whichever comes first on `PATH`.
