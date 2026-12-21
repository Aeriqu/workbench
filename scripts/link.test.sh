#!/usr/bin/env bash
# Run with: bash scripts/link.test.sh (requires GNU Stow).
set -euo pipefail

linker="$(cd "$(dirname "$0")" && pwd)/link.sh"
temp=$(mktemp -d /tmp/workbench-link-test.XXXXXX)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp/home"
package="$temp/package/home"
mkdir -p "$HOME"

for agent in .agents .claude; do
  mkdir -p "$package/$agent/skills/example/references"
  printf '# Example\n' > "$package/$agent/skills/example/SKILL.md"
  printf '# Testing\n' > "$package/$agent/skills/example/references/testing.md"
done
mkdir -p "$package/.agents/skills/agents-only" "$package/.agents/skills/conflict"
printf '# Agents only\n' > "$package/.agents/skills/agents-only/SKILL.md"
printf '# Conflict source\n' > "$package/.agents/skills/conflict/SKILL.md"
mkdir -p "$HOME/.claude/skills/conflict"
printf '# Local\n' > "$HOME/.claude/skills/conflict/SKILL.md"

"$linker" install "$package"
for agent in .agents .claude; do
  test -d "$HOME/$agent" && test ! -L "$HOME/$agent"
  test -d "$HOME/$agent/skills" && test ! -L "$HOME/$agent/skills"
  test -L "$HOME/$agent/skills/example"
  test "$(realpath "$HOME/$agent/skills/example")" = "$(realpath "$package/$agent/skills/example")"
  # New learned files must reach the source without another stow operation.
  printf '# Learned audit\n' > "$HOME/$agent/skills/example/references/learned.md"
  cmp "$HOME/$agent/skills/example/references/learned.md" "$package/$agent/skills/example/references/learned.md"
done

"$linker" install "$package" > "$temp/reinstall.txt"
test -z "$(grep -E 'skipped +~/\.claude/skills/agents-only' "$temp/reinstall.txt" || true)"
grep -Eq 'skipped +~/\.claude/skills/conflict' "$temp/reinstall.txt"
"$linker" status "$package" > "$temp/status.txt"
for agent in .agents .claude; do test -L "$HOME/$agent/skills/example"; done
test "$(readlink "$HOME/.claude/skills/agents-only")" = "../../.agents/skills/agents-only"
test "$(realpath "$HOME/.claude/skills/agents-only")" = "$(realpath "$package/.agents/skills/agents-only")"
test "$(cat "$HOME/.claude/skills/conflict/SKILL.md")" = '# Local'
grep -Eq 'ok +~/\.claude/skills/agents-only$' "$temp/status.txt"
grep -Eq 'CONFLICT +~/\.claude/skills/conflict' "$temp/status.txt"
test -z "$(grep -E 'CONFLICT +~/\.claude/skills/example' "$temp/status.txt" || true)"

"$linker" unlink "$package"
for agent in .agents .claude; do
  test ! -e "$HOME/$agent/skills/example" && test ! -L "$HOME/$agent/skills/example"
  test -f "$package/$agent/skills/example/references/learned.md"
done
test ! -L "$HOME/.claude/skills/agents-only"
test "$(cat "$HOME/.claude/skills/conflict/SKILL.md")" = '# Local'
"$linker" status "$package" > "$temp/status.txt"
grep -Eq 'missing +~/\.claude/skills/agents-only$' "$temp/status.txt"

# A symlinked ~/.claude must never be written through.
mkdir -p "$temp/linked" "$temp/outside" "$temp/other/.agents/skills/foo"
ln -s "$temp/outside" "$temp/linked/.claude"
HOME="$temp/linked" "$linker" install "$temp/other" > "$temp/linked.txt"
grep -Eq 'skipped +~/\.claude/skills/foo' "$temp/linked.txt"
test -z "$(ls -A "$temp/outside")"

# A package without .agents/skills must not mirror anything.
mkdir -p "$temp/plain"
"$linker" install "$temp/plain"
test ! -L "$HOME/.claude/skills/*"

# Test cross-mirroring and unit directories for gemini and pi.
harness_temp="$temp/harness"
harness_pkg="$harness_temp/package/home"
export HOME="$harness_temp/home"
mkdir -p "$HOME/.gemini" "$HOME/.pi"
mkdir -p "$harness_pkg/.agents/skills/shared-skill"
printf '# Shared skill\n' > "$harness_pkg/.agents/skills/shared-skill/SKILL.md"

"$linker" install "$harness_pkg"
test -L "$HOME/.agents/skills/shared-skill"
test -L "$HOME/.gemini/config/skills/shared-skill"
test "$(readlink "$HOME/.gemini/config/skills/shared-skill")" = "../../../.agents/skills/shared-skill"
test -L "$HOME/.pi/agent/skills/shared-skill"
test "$(readlink "$HOME/.pi/agent/skills/shared-skill")" = "../../../.agents/skills/shared-skill"

"$linker" unlink "$harness_pkg"
test ! -e "$HOME/.gemini/config/skills/shared-skill"
test ! -e "$HOME/.pi/agent/skills/shared-skill"
test ! -e "$HOME/.agents/skills/shared-skill"

# Finder's .DS_Store in a package must not block install or replace the live one.
export HOME="$temp/ds/home"
ds_pkg="$temp/ds/package/home"
mkdir -p "$HOME" "$ds_pkg"
printf 'local\n' > "$HOME/.DS_Store"
printf 'repo\n' > "$ds_pkg/.DS_Store"
printf 'rc\n' > "$ds_pkg/.toolrc"
"$linker" install "$ds_pkg"
test -L "$HOME/.toolrc"
test ! -L "$HOME/.DS_Store" && test "$(cat "$HOME/.DS_Store")" = 'local'

printf 'PASS: whole-skill links, real parent directories, source updates, restow, status, unlink, multi-harness mirroring, .DS_Store ignored\n'
