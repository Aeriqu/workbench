# Infrastructure-as-code, IAM, and cloud audit logs

Apply when the change touches declarative infrastructure (Terraform/OpenTofu/CloudFormation), IAM/KMS policies, or cloud audit logs, or when evidence is an IaC plan rather than an apply.

## IaC plans and apply ordering

- **Plan limits:** A green plan checks syntax, provider schema, and refresh reads only, not create/update API validations. List apply-time preconditions for new resources (account/region singleton limits, reserved names, create-time policy/key checks) and verify them with authorized read-only calls.
- **Drift attribution:** Separate plan actions caused by the diff from plan-time variables or pre-existing state. Without a base plan, say "not attributable to the diff", not "pre-existing drift".
- **Module evaluation:** Before citing a green plan for a changed module, confirm a planned root actually instantiates that module's source path. Otherwise evaluate changed pure expressions with `terraform console` in an empty directory (no init/providers needed), cite any dependent change's plan, and report the rest as a verification gap.
- **Optional + Computed / dropped inputs:** Omitting an Optional + Computed attribute keeps live state, so a "No changes" plan hides silently dropped config (including object type conversions). Diff base vs. head rendered plans with `terraform test -verbose`, `mock_provider` (Terraform >= 1.7), and `command = plan` in a scratch wrapper root, reusing an installed provider via `filesystem_mirror` (checked against the repo lockfile) and `mock_data` defaults for JSON/ARN fields. Limits: mocks bypass `CustomizeDiff`, replacement logic, and API checks.
- **Deferred data sources:** Check the plan for data sources "read during apply" and replacements of untouched resources. A module-level `depends_on` on a changing module defers every data source inside the dependent module and can force replacements; drop a `depends_on` that only ordered an initial apply and re-plan.
- **Destroy-before-update:** When a plan replaces resources downstream of a pending dependency change, a failing downstream destroy (such as a non-empty bucket without `force_destroy`) blocks the dependency update and leaves every rerun planning the same replacement.
- **Out-of-band and saved-plan ordering:** For manual pre-release applies, trace the actual release runbook entry point. Any out-of-band apply between building a saved plan and deploying makes the saved plan stale; state how to order or regenerate it. If the target branch auto-applies on merge, an unmerged pre-merge manual apply/import leaves live state ahead of the branch so any intervening merge plans a revert.
- **Staged `-target` applies:** `-target` always includes dependencies, so targeting a dependent resource in stage 1 pulls in stage-2 dependencies, while targeting only a leaf usually leaves the dependent unchanged. Trace the reference chain with `terraform graph` on a copy of the root; fix by splitting stages into separate changes or showing one apply is safe.
- **`moved` blocks:** While moves are pending, a `-target` run that omits them errors, so check for targeted applies scheduled before the full apply. Once applied, a plan from older code or a plain revert destroys and creates those resources; rollback needs reversed `moved` blocks.
- **Post-apply hostname checks:** Trace the hostname to the changed resource (weighted/failover records and weights, CDN/proxy, flag-disabled records) before accepting a hostname check; otherwise aim the check at the resource itself.

## IAM, encryption keys, and audit logs

- **Observe before narrowing:** When an outside-principal grant is live in a lower environment, check its audit log for actual calls before proposing a deny, condition, or removed action; keep the narrowing only if observed calls still pass. Note that management-event logs omit data-plane reads.
- **Unindexed reads:** An empty audit-log lookup by resource name does not prove zero reads; some services do not index read/pull calls by resource. Cross-check last-access metadata and query by event name around that timestamp.
- **IAM simulation:** Custom-policy simulation ignores SCPs, permission boundaries, and resource/key policies. For pre-apply identity-policy grants, run principal-based simulation twice (base, and head via additional-policy input) with real caller context (such as region), expecting implicit deny on base and allow on head. Include negative controls (actions a wildcard must not match), a positive control (already granted), and an SCP sensitivity control (known org-denied action), since SCP evaluation hides missing context. Validate action names with the provider's policy validator (the simulator allows misspelled actions matching a wildcard). Check trust, resource, and endpoint policies separately.
- **KMS decrypt scope:** When a role keeps decrypt on a key for one stated data class, find every code/config writer using that key ID to check whether any writes credentials/secrets, and inspect object encryption metadata headers for copies under default or other usable keys.

## Limits

Read-only plans, simulations, and metadata checks cannot prove apply-time success, provider wait behavior (such as rolling replacements), cached DNS resolvers, or unreadable deployed config. Report unexecuted apply-time behavior as a verification gap.
