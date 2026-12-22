# Agent config: Claude Code + pi, stowed from this repo into $HOME.
# Company packages live in company/<group>/ (separate repos) and are picked up automatically under PROFILE=work.

SHELL    := /bin/bash
# Machine profile (home|work), saved locally on first install. Company packages are linked only under work.
PROFILE_FILE := .workbench-profile
# Keep lazy (not :=) so recipes in the same run see a profile the prompt just saved.
PROFILE  ?= $(shell cat $(PROFILE_FILE) 2>/dev/null)
COMPANY_PACKAGES := $(wildcard company/*/*/home)
PACKAGES  = $(wildcard */home) $(if $(filter work,$(PROFILE)),$(COMPANY_PACKAGES))
SETTINGS := $(HOME)/.claude/settings.json
BASE     := claude/settings.base.json
# Keys Orca writes into ~/.claude/settings.json; kept local, never committed.
LOCAL_KEYS := hooks, statusLine
LOCAL_DEL  := .hooks, .statusLine
SANDBOX  := $(HOME)/.pi/agent/sandbox.json
SANDBOX_PARTS = pi/sandbox.base.json $(if $(filter work,$(PROFILE)),$(wildcard company/*/pi/sandbox.json))
SKILL_LISTS = common/skills.txt $(if $(filter work,$(PROFILE)),$(wildcard company/*/common/skills.txt))
# Layered like pi-sandbox's global/project merge: objects merge, arrays are unioned, later values win.
SANDBOX_JQ := def m($$a; $$b): if ($$a|type) == "object" and ($$b|type) == "object" then reduce ($$b|keys_unsorted[]) as $$k ($$a; .[$$k] = (if has($$k) then m(.[$$k]; $$b[$$k]) else $$b[$$k] end)) elif ($$a|type) == "array" and ($$b|type) == "array" then $$a + ($$b - $$a) else $$b end; reduce .[] as $$p ({}; m(.; $$p))
EXT_DIR  := $(HOME)/.pi/agent/extensions
EXTENSIONS := $(patsubst pi/extensions/%/index.ts,%,$(wildcard pi/extensions/*/index.ts))

.PHONY: help profile install update status unlink settings sandbox sync adopt extensions skills plugins check

help:
	@echo "make install     link everything (backs up live files to ~/.workbench-backup/); PROFILE=home or PROFILE=work on first run"
	@echo "make update      fast-forward pull any git repos cloned under company/*/"
	@echo "make status      show link state, unmanaged skills, settings/sandbox drift"
	@echo "make sync        copy live ~/.claude/settings.json (minus Orca keys) back into the repo"
	@echo "make adopt       move unmanaged skills into the repo (TO=<package>, default common/home, or company/<group>/common/home under work)"
	@echo "make skills      (re)install third-party skills from common/skills.txt (plus company/*/common/skills.txt under work) via npx skills"
	@echo "make plugins     install Claude Code plugins from claude/plugins.txt and pstack for Gemini/Antigravity"
	@echo "make unlink      remove all links"
	@echo "make check       run linker and pi extension tests and scan the repo for secrets"

profile:
	@p='$(PROFILE)'; \
	  if [ -z "$$p" ] && [ -t 0 ]; then read -rp "profile for this machine (home|work): " p; fi; \
	  case "$$p" in home|work) ;; *) echo "PROFILE must be home or work (got '$$p'); run make install PROFILE=home or make install PROFILE=work"; exit 1 ;; esac; \
	  [ "$$p" = "$$(cat $(PROFILE_FILE) 2>/dev/null)" ] || { echo "$$p" > $(PROFILE_FILE); echo "profile: saved $$p to $(PROFILE_FILE)"; }

install: profile extensions
	@$(if $(filter work,$(PROFILE)),,$(if $(COMPANY_PACKAGES),scripts/link.sh unlink $(COMPANY_PACKAGES)))
	@scripts/link.sh install $(PACKAGES)
	@$(MAKE) --no-print-directory settings sandbox

update:
	@found=0; rc=0; \
	  for d in company/*/; do \
	    d=$${d%/}; [ -e "$$d/.git" ] || continue; \
	    found=1; echo "update: $$d"; git -C "$$d" pull --ff-only --no-rebase || rc=1; \
	  done; \
	  [ "$$found" = 1 ] || echo "update: no company repos found under company/*/"; \
	  exit $$rc

# Merge the committed base into the live settings file, preserving existing live settings and backing up first.
settings:
	@[ ! -L $(SETTINGS) ] || { echo "$(SETTINGS) must be a real file, not a link"; exit 1; }
	@mkdir -p $(dir $(SETTINGS))
	@live=$$( [ -f $(SETTINGS) ] && cat $(SETTINGS) || echo '{}' ); \
	  jq -s '.[0] * .[1]' $(BASE) <(echo "$$live") > $(SETTINGS).tmp && \
	  if [ -f $(SETTINGS) ] && ! cmp -s $(SETTINGS) $(SETTINGS).tmp; then b="$(HOME)/.workbench-backup/$$(date +%Y%m%d-%H%M%S)/.claude"; \
	    mkdir -p "$$b" && cp $(SETTINGS) "$$b/" && echo "  backed up $(SETTINGS) -> $$b/settings.json"; fi && \
	  mv $(SETTINGS).tmp $(SETTINGS) && echo "settings: merged $(BASE) into $(SETTINGS)"

# Merge the personal base and each company's fragment into pi's global sandbox file.
sandbox: profile
	@mkdir -p $(dir $(SANDBOX))
	@jq -s '$(SANDBOX_JQ)' $(SANDBOX_PARTS) > $(SANDBOX).tmp && \
	  if [ -f $(SANDBOX) ] && ! cmp -s $(SANDBOX) $(SANDBOX).tmp; then b="$(HOME)/.workbench-backup/$$(date +%Y%m%d-%H%M%S)/.pi/agent"; \
	    mkdir -p "$$b" && cp $(SANDBOX) "$$b/" && echo "  backed up $(SANDBOX) -> $$b/sandbox.json"; fi && \
	  mv $(SANDBOX).tmp $(SANDBOX) && echo "sandbox: merged $(SANDBOX_PARTS) into $(SANDBOX)"

sync:
	@jq 'del($(LOCAL_DEL))' $(SETTINGS) > $(BASE).tmp && mv $(BASE).tmp $(BASE)
	@git --no-pager diff --stat -- $(BASE) 2>/dev/null || true


extensions:
	@mkdir -p $(EXT_DIR)
	@for e in $(EXTENSIONS); do \
	  t="$(EXT_DIR)/$$e"; \
	  if [ -e "$$t" ] && [ ! -L "$$t" ]; then b="$(HOME)/.workbench-backup/extensions-$$(date +%Y%m%d-%H%M%S)"; mkdir -p "$$b"; mv "$$t" "$$b/"; echo "  backed up $$t -> $$b"; fi; \
	  ln -sfn "$(CURDIR)/pi/extensions/$$e" "$$t"; echo "  linked ~/.pi/agent/extensions/$$e"; \
	done

status: profile
	@scripts/link.sh status $(PACKAGES)
	@echo "extensions:"; for e in $(EXTENSIONS); do \
	  [ "$$(readlink $(EXT_DIR)/$$e)" = "$(CURDIR)/pi/extensions/$$e" ] && echo "  ok       $$e" || echo "  NOT LINKED $$e"; done
	@echo "unmanaged (make adopt):"; \
	  for d in $(HOME)/.claude/skills/*/; do [ -d "$$d" ] || continue; d=$${d%/}; [ -L "$$d" ] || [ "$${d##*/}" = synced ] || echo "  skill (claude) $$d"; done; \
	  for d in $(HOME)/.gemini/config/skills/*/; do [ -d "$$d" ] || continue; d=$${d%/}; [ -L "$$d" ] || echo "  skill (gemini) $$d"; done
	@echo "settings drift (live vs base, ignoring Orca keys):"; \
	  if [ -f $(SETTINGS) ]; then \
	    diff <(jq -S 'del($(LOCAL_DEL))' $(SETTINGS)) <(jq -S . $(BASE)) >/dev/null && echo "  none" || echo "  differs (make sync to keep, make settings to discard)"; \
	  else echo "  $(SETTINGS) does not exist"; fi
	@echo "sandbox drift (live vs merged base + company fragments):"; \
	  if [ -f $(SANDBOX) ]; then \
	    diff <(jq -S . $(SANDBOX)) <(jq -s -S '$(SANDBOX_JQ)' $(SANDBOX_PARTS)) >/dev/null && echo "  none" || echo "  differs (copy wanted entries into pi/sandbox.base.json or company/<group>/pi/sandbox.json, then make sandbox)"; \
	  else echo "  $(SANDBOX) does not exist"; fi

TO ?= $(if $(filter work,$(PROFILE)),$(firstword $(wildcard company/*/common/home)),common/home)
adopt: profile
	@if [ -z "$(TO)" ]; then \
	  if [ "$(PROFILE)" = work ] && [ -z "$(wildcard company/*/common/home)" ]; then echo "no company/*/common/home found under the work profile; clone a company repo or pass TO=common/home"; \
	  else echo "TO is empty; pick one of: $(PACKAGES)"; fi; exit 1; fi
	@[ "$(words $(TO))" = 1 ] && [ "$(filter $(PACKAGES),$(TO))" = "$(TO)" ] || { echo "TO=$(TO) isn't linked under the $(PROFILE) profile; pick one of: $(PACKAGES)"; exit 1; }
	@for d in $(HOME)/.claude/skills/*/; do [ -d "$$d" ] || continue; d=$${d%/}; n=$${d##*/}; \
	  if [ ! -L "$$d" ] && [ "$$n" != synced ]; then mkdir -p $(TO)/.agents/skills && mv "$$d" $(TO)/.agents/skills/ && echo "  adopted skill $$n -> $(TO)"; fi; done
	@scripts/link.sh install $(PACKAGES)

skills: profile
	@grep -hv '^\s*\(#\|$$\)' $(SKILL_LISTS) | while read -r src skills; do \
	  npx -y skills add "$$src" --global --yes --agent claude-code pi antigravity --skill $$skills </dev/null; done

plugins:
	@if command -v claude >/dev/null; then \
	  grep -v '^\s*\(#\|$$\)' claude/plugins.txt | while read -r market plugin; do \
	    claude plugin marketplace add "$$market" >/dev/null 2>&1 || true; claude plugin install "$$plugin"; done; \
	else echo "plugins (claude): skipped (claude not installed)"; fi
	@if command -v agy >/dev/null; then \
	  bash scripts/install-gemini-pstack.sh; \
	else echo "plugins (gemini): skipped (agy not installed)"; fi

unlink: profile
	@scripts/link.sh unlink $(PACKAGES)
	@for e in $(EXTENSIONS); do [ -L $(EXT_DIR)/$$e ] && rm $(EXT_DIR)/$$e && echo "  unlinked $$e"; done; true

check:
	@bash scripts/link.test.sh
	@cd pi/extensions && npm test --silent && npm run check --silent
	@if command -v gitleaks >/dev/null; then gitleaks dir . --no-banner; else echo "gitleaks not installed (brew install gitleaks)"; fi
