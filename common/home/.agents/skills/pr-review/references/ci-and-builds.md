# CI runs, container builds, and dependency bots

Apply when citing CI runs as evidence, or when the change edits CI workflows, Dockerfiles/base images, or dependency-bot configs.

## CI runs and status checks

- **Latest run and staleness:** Check the latest run of each workflow for the exact head commit; rollups often show cancelled/superseded runs beside a newer pass. Bot-edited plan/report comments keep their creation timestamp, so match their last-updated time or workflow commit SHA to head.
- **Required vs. non-required:** Before calling a red check a merge blocker, verify target-branch required status checks (rulesets and branch protection) and whether merged PRs failed it; non-required failures are gaps, not blockers.
- **Merge-ref base drift vs. flake:** When a previously passing PR check fails after a push on a merge ref, check the merged base SHA in checkout logs/image tags and compare target-branch runs of the same job at that base. Trace the failing assertion to where the flow stalled; call it a flake only when the stall is outside both the diff and base delta.
- **Floating artifacts:** A green CI run proves only the artifacts it actually pulled. If the change edits an image or package that CI consumes via a floating tag rebuilt post-merge, the PR ran the old build; name a test-build run or the first post-merge run as the real check.
- **Floating base-image package removals:** If a Dockerfile built `FROM` a floating tag removes packages, compare the base digest from the PR build log against the newest target-branch build. If the base moved, diff newly-installed packages between target-branch runs on the old and new base to spot packages only the removed packages kept present, and name a rebuild on the current base as the merge check. (Install logs show presence, not runtime use.)

## Dependency-bot configuration

- **Resolution check:** A rule matching a package does not prove the bot can resolve it; check the dependency dashboard (in this repo or a sibling using the same rule) for lookup failures.
- **Effective versioning:** Before predicting proposed updates, resolve the package's effective versioning at the bot version that actually runs (often shown in PR metadata), reading every extended preset in order because later rules (including current-value matchers) override earlier schemes.
