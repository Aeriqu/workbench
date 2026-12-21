#!/usr/bin/env bash
# Link stow packages into $HOME, moving conflicting live files aside first.
#
# Only "unit" directories (one skill, one project's memory dir, the Obsidian
# vaults folder) are linked as a
# whole, so new files written there land in the repo. Every other directory is
# created for real before stowing, so stow never folds e.g. ~/.pi or ~/.claude
# into the repo. A live unit directory is backed up so stow can link it; if it
# has local entries the repo lacks, it is left alone and reported.
#
# A path in a later package overrides the same path in an earlier one.
# Agent-only skills (.agents/skills/<name>) are also mirrored into ~/.claude/skills/<name>.
#
# Usage: link.sh install|status|unlink <package-dir>...
set -euo pipefail

BACKUP="$HOME/.workbench-backup/$(date +%Y%m%d-%H%M%S)"

is_unit() {
  [[ $1 =~ ^\.(claude|agents|gemini/config|pi/agent)/skills/[^/]+$ || $1 =~ ^\.claude/projects/[^/]+/memory$ || $1 == obsidian-vaults ]]
}

# Entries of a directory, one per line, excluding .DS_Store.
entries() {
  find "$1" -mindepth 1 -maxdepth 1 ! -name .DS_Store -exec basename {} \; | sort
}

points_into() { # target source
  [ -L "$1" ] && [ "$(realpath "$1")" = "$(realpath "$2")" ]
}

# True if every entry of target also exists in source.
subset_of() { # target source
  local e
  while IFS= read -r e; do [ -e "$2/$e" ] || return 1; done < <(entries "$1")
}

backup() { # target rel differs
  mkdir -p "$(dirname "$BACKUP/$2")"
  mv "$1" "$BACKUP/$2"
  echo "  backed up ~/$2 -> $BACKUP/$2${3:+  (differs from repo copy - reconcile from backup)}"
}

# True if a later package also provides rel (a file or unit dir); records it for stow --ignore.
overridden() { # rel
  local p
  for p in ${later[@]+"${later[@]}"}; do
    [ -e "$p/$1" ] && { ignore+=(--ignore="^$(printf '%s' "$1" | sed 's/[][\\.*^$+?(){}|]/\\&/g')\$"); return 0; }
  done
  return 1
}

prepare() { # pkg rel
  local name r source target
  while IFS= read -r name; do
    r="${2:+$2/}$name"; source="$1/$r"; target="$HOME/$r"
    if [ ! -d "$source" ] || is_unit "$r"; then overridden "$r" && { ! points_into "$target" "$source" || rm "$target"; continue; }; fi
    points_into "$target" "$source" && continue
    if [ -d "$source" ] && ! is_unit "$r"; then
      if [ -L "$target" ] || { [ -e "$target" ] && [ ! -d "$target" ]; }; then backup "$target" "$r" yes; fi
      mkdir -p "$target"
      prepare "$1" "$r"
    elif [ ! -e "$target" ] && [ ! -L "$target" ]; then
      continue
    elif is_unit "$r" && [ -d "$target" ] && [ ! -L "$target" ] && ! subset_of "$target" "$source"; then
      echo "  skipped  ~/$r (has local entries not in repo - make adopt or merge by hand)"
    else
      diff -rq -x .DS_Store "$source" "$target" >/dev/null 2>&1 && backup "$target" "$r" || backup "$target" "$r" yes
    fi
  done < <(entries "$1${2:+/$2}")
}

status() { # pkg rel
  local name r source target
  while IFS= read -r name; do
    r="${2:+$2/}$name"; source="$1/$r"; target="$HOME/$r"
    if [ ! -d "$source" ] || is_unit "$r"; then overridden "$r" && continue; fi
    if points_into "$target" "$source"; then echo "  ok       ~/$r"
    elif [ ! -e "$target" ] && [ ! -L "$target" ]; then echo "  missing  ~/$r"
    elif [ -d "$source" ] && [ -d "$target" ] && [ ! -L "$target" ]; then status "$1" "$r"
    else echo "  CONFLICT ~/$r (not linked to repo)"
    fi
  done < <(entries "$1${2:+/$2}")
}

stow_pkg() { # pkg flags...
  local pkg=$1; shift
  stow "$@" --ignore='\.DS_Store' --dir "$(dirname "$pkg")" --target "$HOME" "$(basename "$pkg")"
}

# Harness configurations for cross-agent skill mirroring:
# name:base_dir:skill_rel:rel_to_agents
HARNESS_MIRRORS=(
  "claude:.claude:.claude/skills:../../.agents/skills"
  "gemini:.gemini:.gemini/config/skills:../../../.agents/skills"
  "pi:.pi:.pi/agent/skills:../../../.agents/skills"
)

skills_in_pkg() { # pkg
  local d
  for d in "$1"/.agents/skills/*/; do
    [ -d "$d" ] || continue
    basename "$d"
  done
}

mirror_ours() { # dest_link rel_target
  [ -L "$1" ] && [ "$(readlink "$1")" = "$2" ]
}

mirror_install() { # pkg
  [ -d "$1/.agents/skills" ] || return 0
  local n h base sdir rel m exp
  while IFS= read -r n; do
    for h in "${HARNESS_MIRRORS[@]}"; do
      IFS=: read -r _ base sdir rel <<< "$h"
      [ -d "$HOME/$base" ] || [ -d "$1/$base" ] || continue
      [ -d "$1/$sdir/$n" ] && continue
      m="$HOME/$sdir/$n"
      exp="$rel/$n"
      mirror_ours "$m" "$exp" && continue
      if [ -e "$m" ] || [ -L "$m" ]; then
        echo "  skipped  ~/$sdir/$n (exists and is not our link)"
        continue
      fi
      if [ -L "$HOME/$base" ] || [ -L "$HOME/$sdir" ]; then
        echo "  skipped  ~/$sdir/$n (~/$base or ~/$sdir is a symlink)"
        continue
      fi
      mkdir -p "$HOME/$sdir"
      ln -s "$exp" "$m"
    done
  done < <(skills_in_pkg "$1")
}

mirror_status() { # pkg
  [ -d "$1/.agents/skills" ] || return 0
  local n h base sdir rel m exp
  while IFS= read -r n; do
    for h in "${HARNESS_MIRRORS[@]}"; do
      IFS=: read -r _ base sdir rel <<< "$h"
      [ -d "$HOME/$base" ] || [ -d "$1/$base" ] || continue
      [ -d "$1/$sdir/$n" ] && continue
      m="$HOME/$sdir/$n"
      exp="$rel/$n"
      if mirror_ours "$m" "$exp"; then
        if [ -e "$m" ]; then echo "  ok       ~/$sdir/$n"; else echo "  missing  ~/$sdir/$n"; fi
      elif [ -e "$m" ] || [ -L "$m" ]; then
        echo "  CONFLICT ~/$sdir/$n (not linked to repo)"
      else
        echo "  missing  ~/$sdir/$n"
      fi
    done
  done < <(skills_in_pkg "$1")
}

mirror_unlink() { # pkg
  [ -d "$1/.agents/skills" ] || return 0
  local n h base sdir rel m exp
  while IFS= read -r n; do
    for h in "${HARNESS_MIRRORS[@]}"; do
      IFS=: read -r _ base sdir rel <<< "$h"
      m="$HOME/$sdir/$n"
      exp="$rel/$n"
      if mirror_ours "$m" "$exp"; then rm "$m"; fi
    done
  done < <(skills_in_pkg "$1")
}

action=$1; shift
for pkg in "$@"; do
  shift; later=("$@"); ignore=()
  echo "$action: $pkg"
  pkg=$(realpath "$pkg")
  case $action in
    install) prepare "$pkg" ""; stow_pkg "$pkg" ${ignore[@]+"${ignore[@]}"} --restow; mirror_install "$pkg" ;;
    status)  status "$pkg" ""; mirror_status "$pkg" ;;
    unlink)  stow_pkg "$pkg" --delete; mirror_unlink "$pkg" ;;
    *) echo "unknown action: $action" >&2; exit 2 ;;
  esac
done
