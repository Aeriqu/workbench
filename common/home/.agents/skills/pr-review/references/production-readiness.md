# Production readiness

## Purpose

Check that changed or audited flows running in production (services, workers, scheduled jobs, operator CLIs, migrations) can be operated: failures are diagnosable, lifecycle state is explicit, outbound work is bounded, and changes roll out and back safely. Tooling, tests, docs, and one-off scripts are out of scope (convention checks live in [Conventions](conventions.md)).

Judge against the repository's existing mechanisms (logger, metrics, feature flags, config loader, migration tool); never propose a new dependency or framework. Each gap names its location, the operational failure it causes, the existing mechanism that closes it, and the check protecting it. "Add more logging" or "consider a metric" without a named failure is not a gap.

## Observability

- Every handled failure (caught, retried, dropped, or defaulted) leaves an actionable log entry naming the operation, standard repo identifiers (tenant, request, job, correlation ID), and cause. No silent catches.
- Log once per failure outcome, not per retry or per layer.
- Match log levels to actionability (error = action required, warn = degraded/handled, info = lifecycle/state), use structured fields where the repo does, and keep secrets/personal data out.
- New page-worthy failure modes emit the metric/alert signal comparable flows use; new background work exposes progress/health like its siblings.
- No per-item info logging inside loops over unbounded input.
- **Call-site log downgrades:** Before downgrading a log level to quiet tracker noise, sample the tracker issue's events by message text (stack-trace grouping mixes expected errors with actionable bugs) and check open bug tickets naming that call site so active bug signals are not silenced.
- **Streaming writes replacing buffered writes:** Trace where newly returned write errors are logged. Client disconnects and write timeouts start hitting error trackers, and HTTP servers that cancel request context on failed writes make context-cancellation filters hide write timeouts; classify disconnect errors (`EPIPE`/`ECONNRESET`) separately and verify with the connection-drop probes below plus a short write timeout.
- **Connection-drop probes:** On Linux, a reset or close with unread data first gives `ECONNRESET`. After a clean close, reads get EOF and a small write succeeds, but later writes, or one exceeding the socket send buffer, get `EPIPE`. macOS reports different errnos; probe each case on the deployment OS.

## Explicit state machines

- Any new lifecycle state (including lifecycle state added beside existing implicit flags) uses one declared state field with a closed value set (enum, constants, or DB check constraint), documented allowed transitions, and guarded transitions (conditional update `UPDATE ... WHERE state = :from` or lock where writers race). Migrate or derive legacy implicit flags in a prior stacked PR rather than leaving both side by side.
- Every state has a way in and out, or is terminal; stallable states have a timeout, reaper, or visible signal.
- Transitions are idempotent under retries and redelivery.
- Tests cover each allowed transition and at least one rejected transition per guard. For pre-existing implicit state, see "Implicit state machines" in [Testing and executable evidence](testing.md).

## Failure handling

- Every outbound call (network, DB, queue, subprocess) has an explicit or verified client-default timeout/deadline and honors cancellation.
- Retries run only on retryable errors with bounded attempts and repo backoff; never retry non-idempotent operations without an idempotency key.
- At-least-once handlers are idempotent.
- Partial failures leave recoverable state (transaction, compensating action, or resumable state).
- Long-running work handles shutdown signals, drains or checkpoints in-flight work, and releases resources.
- Queues, batches, concurrency, and payload sizes are bounded.
- Returned errors preserve their cause and add context.

## Safe rollout

- New config, env vars, and secrets validate at startup with safe defaults and clear fail-fast messages.
- Risky or user-visible changes ship behind the repo's flag mechanism when comparable changes do, defaulting safely with both states tested. If a required new flag is missing, escalate rather than creating it.
- **Client-side SDK flags:** Verify read-only (flag service or config-as-code) that browser/mobile flags are exposed to client-side SDKs, comparing against an existing client flag; server defaults, local overrides, and mocks hide missing client exposure.
- Migrations stay backward-compatible during deploys (expand, then contract), stay reversible (or state the forward rollback), and batch/run online for locking operations per repo convention.
- Rollback path is stated (old version reads new data, or incompatibility is noted as a release prerequisite), and release prerequisites (config, migration order, flags) are recorded where the repo records them.
- **Release-timed merges:** When a PR must ship in a later release (re-landed revert, release prerequisite), trace what enforces that: milestones rarely block merges, so an early merge can ship in the current release and drop off milestone-filtered prerequisite checklists.
- **Pinned versions in new files:** Compare exact tool/runtime/provider pins against siblings on the current target branch (`git show <target>:<sibling>`), not the branch base, since target pins drift while stacked branches stay green.

## Using the results

- **pr-review:** Report gaps under "Production-readiness gaps", non-blocking, independently verified, and marked as introduced or pre-existing. When a probe shows a gap causes a defect (e.g., request hangs with no timeout), report it as a confirmed finding instead.
- **multi-agent-tdd-loop:** Build applicable items test-first; AUDIT checks them here; STATE_CHECK loops on unresolved gaps introduced or carried in new code (pre-existing touched-line gaps go to the final handoff). Assert logs/metrics in tests only when an alert or operator depends on them.
