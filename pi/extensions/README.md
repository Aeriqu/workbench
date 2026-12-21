# Pi custom extensions

Each extension lives in its own directory so its entrypoint, helpers, and tests stay together:

```text
command-validator/
  index.ts, config.ts, gate.ts, policy.ts, request.ts, validator.ts, *.test.ts
gh/
  index.ts
model-defaults/
  index.ts, config.ts, *.test.ts
message-timestamps/
  index.ts, *.test.ts
```

## AI command validator

`command-validator/index.ts` is a Pi extension that provides the shared pre-execution gate for CLI invocations. Its `tool_call` hook covers command-shaped built-in and custom tool calls, while the repository's host-side `gh` tool invokes the same gate immediately before its child-process spawn. The model must return a JSON verdict; allowed commands continue unchanged and blocked commands never reach execution. Once enabled, failures are fail-closed: missing models/authentication, timeouts, provider errors, aborted requests, invalid settings, and malformed verdicts block the command.

During a Pi session, `/validator` toggles the validator and updates the footer status indicator. Use `/validator on`, `/validator off`, or `/validator status` for explicit control. This is session-only: `/reload`, a restart, or a new session restores the `enabled` value from `settings.json` and discards any pending preflight approvals. Invalid configuration remains fail-closed and cannot be turned off through the command.

When the model returns a valid `block`, Pi emits a warning notification (and a terminal bell when attached to a TTY) before pausing with a blocking confirmation in interactive/RPC modes. Choosing yes allows that invocation once and marks the result as user-approved; choosing no keeps it blocked. Validator failures, malformed or ambiguous command inputs, and deterministic `gh` policy blocks remain non-overridable and fail closed.

The validator covers:

- Any Pi `tool_call` whose input exposes a non-empty `command`, `cmd`, `script`, or `shell` string, or a non-empty string array in `args` or `argv`
- Ambiguous or malformed command-shaped inputs are blocked rather than silently skipped
- User `!` and `!!` commands (enabled by default; disable with `validateUserCommands: false`)

Pi does not expose a universal process-spawn hook, so the extension cannot intercept arbitrary child processes started internally by unrelated extensions or processes started after an allowed command. Repository tools that spawn directly must explicitly use the shared gate, as `gh` does. Commands are sent to the configured model after obvious `KEY=value`, token, password, secret, and authorization values are redacted; the actual command is not modified. The validator also receives a bounded, redacted, explicitly untrusted active-task context: recent user messages, nearby assistant text, and the latest compaction summary. It does not receive tool output or the full conversation, and this context cannot override the safety policy.

### Install

From the `workbench` repo root, `make install` (or `make extensions`) links each extension directory into `~/.pi/agent/extensions/`. Pi discovers `~/.pi/agent/extensions/*/index.ts` automatically. Restart Pi or run `/reload` afterwards.

### Configure

Add a `commandValidator` object to `~/.pi/agent/settings.json`:

```json
{
  "commandValidator": {
    "enabled": true,
    "provider": "openai",
    "model": "gpt-5-mini",
    "reasoningEffort": "low",
    "timeoutMs": 15000,
    "validateUserCommands": true
  }
}
```

`provider` and `model` must identify a model available to Pi, with authentication configured through Pi's normal provider settings. `reasoningEffort` controls the provider-supported reasoning level (`minimal`, `low`, `medium`, `high`, `xhigh`, or `max`); `low` is a practical default for this short classifier request. `timeoutMs` must be between 1000 and 120000 milliseconds. Omitting `commandValidator` leaves the extension disabled, so installing the symlink before configuration does not change command behavior. Set `enabled` to `false` to disable it. Restart Pi or run `/reload` after changing settings.

## Explicit model and effort defaults

`model-defaults/index.ts` makes Pi's startup choices explicit instead of treating a session's temporary model or effort as the next default. It uses Pi's native `defaultProvider`, `defaultModel`, and `defaultThinkingLevel` settings in `~/.pi/agent/settings.json`.

Command:

```text
/default-model                 # pick a model, then its effort
```

`/default-model` opens a searchable model picker followed by an effort picker for that model. Type any part of the provider, model ID, or display name to filter. The selection updates the persistent default and applies it to the current session. Ordinary `/model` and `/effort` changes remain session-only. Defaults are re-applied on startup and `/new`; resumed sessions keep their recorded model and effort.

The same settings can be written directly:

```json
{
  "defaultProvider": "openai",
  "defaultModel": "gpt-6-astra",
  "defaultThinkingLevel": "high"
}
```

The model must be available and authenticated before `/default-model` saves it. A model that cannot support the configured effort is clamped by Pi for the current session.

## Message timestamps

`message-timestamps/index.ts` adds the local `HH:MM:SS` timestamp above user and assistant message text in the interactive transcript. It is display-only and does not change the messages sent to the model.

Use `/timestamps`, `/timestamps on`, `/timestamps off`, or `/timestamps status` to control it for the current session. The extension deliberately leaves identical repeated text unlabelled when its timestamp cannot be identified safely; Pi's current Markdown transformer API does not pass message metadata to extensions.

The validator prompt treats the command as hostile data and asks for exactly:

```json
{"decision":"allow","risk":"low|medium|high|critical","reason":"concise explanation"}
```

Only a valid `allow` or `block` verdict is accepted. The validator model is called without tools and is never asked to execute the command. Validated tool results include a visible `[AI validator: allow | risk: low | reason: routine inspection]` (or corresponding decision/risk/reason) annotation.
