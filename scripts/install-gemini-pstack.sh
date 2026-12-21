#!/usr/bin/env bash
# Install or update pstack from cursor/plugins for Gemini/Antigravity.
# Removes agents/poteto-agent.md before installing because its Cursor model slug
# fails agy plugin validation and aeriq-mode forbids spawning poteto-agent.
set -euo pipefail

REPO_URL="${PSTACK_REPO_URL:-https://github.com/cursor/plugins.git}"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

git clone --quiet --depth 1 --filter=blob:none --sparse "$REPO_URL" "$tmp/cursor-plugins"
git -C "$tmp/cursor-plugins" sparse-checkout set pstack
rm -f "$tmp/cursor-plugins/pstack/agents/poteto-agent.md"

agy plugin validate "$tmp/cursor-plugins/pstack" --json >/dev/null

if agy plugin list --json | jq -e '.[] | select(.name == "pstack")' >/dev/null 2>&1; then
  agy plugin uninstall pstack >/dev/null
fi

agy plugin install "$tmp/cursor-plugins/pstack"
