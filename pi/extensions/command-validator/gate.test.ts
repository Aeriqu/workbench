import assert from "node:assert/strict";
import test from "node:test";
import {
	consumePreflight,
	executeWithValidation,
	rememberPreflight,
	type ModelCompletionResponse,
	type ValidationContext,
	type ValidationResult,
} from "./gate.ts";
import { registerValidatorHandlers, type ValidatorExtensionAPI } from "./validator.ts";
import { consumeValidatorDisplay, resetValidatorRuntime } from "./runtime.ts";
import { commandFromArgv, type ValidatorConfig } from "./policy.ts";

const config: ValidatorConfig = {
	enabled: true,
	provider: "test-provider",
	model: "test-model",
	reasoningEffort: "low",
	timeoutMs: 1000,
	validateUserCommands: true,
	invalid: false,
};

test.afterEach(() => resetValidatorRuntime());

function response(text: string) {
	return { stopReason: "stop", content: [{ type: "text", text }] };
}

function context(
	completion: ModelCompletionResponse | PromiseLike<ModelCompletionResponse>,
	signal?: AbortSignal,
	ui?: ValidationContext["ui"],
): ValidationContext {
	return {
		cwd: "/repo",
		signal,
		ui,
		modelRegistry: {
			find: () => ({}),
			hasConfiguredAuth: () => true,
			complete: async () => await completion,
		},
	};
}

function allowed(): ValidationResult {
	return { verdict: { decision: "allow", risk: "low", reason: "safe" } };
}

function blocked(): ValidationResult {
	return { verdict: { decision: "block", risk: "high", reason: "unsafe" } };
}

test("executes only after the shared gate allows and preserves the original command", async () => {
	let executed = false;
	const command = { command: "  printf 'unchanged'  ", tool: "custom" };
	const allowedRun = await executeWithValidation(
		"allow-call",
		command,
		"/repo",
		config,
		context(response('{"decision":"allow","risk":"low","reason":"safe"}')),
		async () => {
			executed = true;
			return command.command;
		},
	);

	assert.equal(executed, true);
	assert.equal(allowedRun.value, command.command);

	executed = false;
	const blockedRun = await executeWithValidation(
		"block-call",
		command,
		"/repo",
		config,
		context(response('{"decision":"block","risk":"high","reason":"unsafe"}')),
		async () => {
			executed = true;
			return command.command;
		},
	);

	assert.equal(executed, false);
	assert.deepEqual(blockedRun.validation, blocked());
});

test("offers a blocking confirmation for a classifier block and honors approval", async () => {
	let executed = false;
	let confirmationMessage = "";
	let notification = "";
	const result = await executeWithValidation(
		"confirmed-call",
		{ command: "git push origin main", tool: "bash" },
		"/repo",
		config,
		context(
			response('{"decision":"block","risk":"high","reason":"network mutation"}'),
			undefined,
			{
				notify: (message) => {
					notification = message;
				},
				confirm: async (_title, message) => {
					confirmationMessage = message;
					return true;
				},
			},
		),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, true);
	assert.match(notification, /Awaiting approval/);
	assert.match(confirmationMessage, /high risk/);
	assert.match(confirmationMessage, /network mutation/);
	assert.deepEqual(result.validation, {
		verdict: { decision: "block", risk: "high", reason: "network mutation" },
		userApproved: true,
	});
	assert.deepEqual(consumeValidatorDisplay("confirmed-call"), {
		decision: "block",
		risk: "high",
		reason: "network mutation",
		userApproved: true,
	});
});

test("rejects user approval if validator state changes during confirmation", async () => {
	let resolveConfirmation!: (confirmed: boolean) => void;
	let confirmationStarted!: () => void;
	const started = new Promise<void>((resolve) => {
		confirmationStarted = resolve;
	});
	let executed = false;
	const pending = executeWithValidation(
		"stale-confirmation",
		{ command: "git push origin main", tool: "bash" },
		"/repo",
		config,
		context(
			response('{"decision":"block","risk":"high","reason":"network mutation"}'),
			undefined,
			{
				confirm: async () => {
					confirmationStarted();
					return new Promise<boolean>((resolve) => {
						resolveConfirmation = resolve;
					});
				},
			},
		),
		async () => {
			executed = true;
		},
	);

	await started;
	resetValidatorRuntime();
	resolveConfirmation(true);
	const result = await pending;

	assert.equal(executed, false);
	assert.equal(result.validation.failure, "validator state changed during request");
});

test("keeps a classifier block when the user declines confirmation", async () => {
	let executed = false;
	let confirmations = 0;
	const result = await executeWithValidation(
		"declined-call",
		{ command: "git push origin main", tool: "bash" },
		"/repo",
		config,
		context(
			response('{"decision":"block","risk":"high","reason":"network mutation"}'),
			undefined,
			{
				confirm: async () => {
					confirmations++;
					return false;
				},
			},
		),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, false);
	assert.equal(confirmations, 1);
	assert.deepEqual(result.validation, {
		verdict: { decision: "block", risk: "high", reason: "network mutation" },
	});
});

test("does not offer confirmation for validator failures", async () => {
	let confirmations = 0;
	const result = await executeWithValidation(
		"failed-validation",
		{ command: "printf ok", tool: "bash" },
		"/repo",
		config,
		{
			...context(Promise.reject(new Error("provider down"))),
			ui: { confirm: async () => { confirmations++; return true; } },
		},
		async () => "must not run",
	);

	assert.equal(confirmations, 0);
	assert.equal(result.validation.failure, "validator provider request failed");
	assert.equal(result.value, undefined);
});

test("blocks host argv executors before spawn for gh and gws", async () => {
	for (const tool of ["gh", "gws"]) {
		let executed = false;
		const result = await executeWithValidation(
			undefined,
			commandFromArgv(tool, ["status"]),
			"/repo",
			config,
			context(response('{"decision":"block","risk":"high","reason":"unsafe"}')),
			async () => {
				executed = true;
			},
		);

		assert.equal(executed, false);
		assert.equal(result.validation.verdict?.decision, "block");
	}
});

test("rejects a stale tool-call allow after the runtime generation changes", async () => {
	let resolveCompletion!: (value: ModelCompletionResponse) => void;
	const completion = new Promise<ModelCompletionResponse>((resolve) => {
		resolveCompletion = resolve;
	});
	const handlers: { tool_call?: (event: any, ctx: ValidationContext) => Promise<unknown> } = {};
	const pi: ValidatorExtensionAPI = {
		on(event, handler) {
			if (event === "tool_call") handlers.tool_call = handler;
		},
	};
	registerValidatorHandlers(pi, config);
	const pending = handlers.tool_call?.(
		{ toolCallId: "stale-preflight", toolName: "gh", input: { args: ["issue", "list"] } },
		context(completion),
	);

	resetValidatorRuntime();
	resolveCompletion({
		stopReason: "stop",
		content: [{ type: "text", text: '{"decision":"allow","risk":"low","reason":"safe"}' }],
	});

	assert.deepEqual(await pending, {
		block: true,
		reason: "AI command validator blocked gh: validator state changed during request",
	});
	assert.equal(consumePreflight("stale-preflight", commandFromArgv("gh", ["issue", "list"]), "/repo"), undefined);
});

test("rejects a stale direct host allow before executing", async () => {
	let resolveCompletion!: (value: ModelCompletionResponse) => void;
	const completion = new Promise<ModelCompletionResponse>((resolve) => {
		resolveCompletion = resolve;
	});
	let executed = false;
	const pending = executeWithValidation(
		undefined,
		commandFromArgv("gws", ["drive", "files", "list"]),
		"/repo",
		config,
		context(completion),
		async () => {
			executed = true;
		},
	);

	resetValidatorRuntime();
	resolveCompletion({
		stopReason: "stop",
		content: [{ type: "text", text: '{"decision":"allow","risk":"low","reason":"safe"}' }],
	});

	const result = await pending;
	assert.equal(executed, false);
	assert.equal(result.validation.failure, "validator state changed during request");
});

test("fails closed without invoking the executor when the provider fails", async () => {
	let executed = false;
	const result = await executeWithValidation(
		"failure-call",
		{ command: "printf ok", tool: "custom" },
		"/repo",
		config,
		context(Promise.reject(new Error("provider down"))),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, false);
	assert.match(result.validation.failure ?? "", /provider request failed/);
});

test("fails closed for any non-stop validator response", async () => {
	let executed = false;
	const result = await executeWithValidation(
		"unknown-stop-call",
		{ command: "printf ok", tool: "custom" },
		"/repo",
		config,
		context({ stopReason: "unknown", content: [{ type: "text", text: '{"decision":"allow","risk":"low","reason":"safe"}' }] }),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, false);
	assert.match(result.validation.failure ?? "", /provider returned an incomplete response/);
});

test("labels a length stop without exposing partial validator output", async () => {
	const partialOutput = '{"decision":"allow","risk":"low","reason":"partial"}';
	const result = await executeWithValidation(
		"length-stop-call",
		{ command: "printf ok", tool: "custom" },
		"/repo",
		config,
		context({ stopReason: "length", content: [{ type: "text", text: partialOutput }] }),
		async () => "must not run",
	);

	assert.equal(result.validation.failure, "validator provider returned an incomplete response (length)");
	assert.doesNotMatch(result.validation.failure ?? "", /partial/);
});

test("fails closed when a parent aborts or the validator times out", async () => {
	for (const [signal, completion, timeoutMs] of [
		(() => {
			const controller = new AbortController();
			const completion = new Promise<never>(() => {});
			controller.abort(new Error("cancelled"));
			return [controller.signal, completion, 1000] as const;
		})(),
		[undefined, new Promise<never>(() => {}), 5] as const,
	]) {
		let executed = false;
		const result = await executeWithValidation(
			"abort-or-timeout-call",
			{ command: "printf ok", tool: "custom" },
			"/repo",
			{ ...config, timeoutMs },
			context(completion, signal),
			async () => {
				executed = true;
			},
		);

		assert.equal(executed, false);
		assert.ok(result.validation.failure);
	}
});

test("consumes a matching preflight exactly once and rejects missing or mismatched entries", () => {
	const command = { command: "gh issue list", tool: "gh" };
	rememberPreflight("call-1", command, "/repo", allowed());
	assert.deepEqual(consumePreflight("call-1", command, "/repo"), allowed());
	assert.equal(consumePreflight("call-1", command, "/repo"), undefined);

	rememberPreflight("call-2", command, "/repo", allowed());
	assert.equal(consumePreflight("call-2", { ...command, command: "gh issue view 1" }, "/repo"), undefined);
	assert.equal(consumePreflight("call-2", { ...command, tool: "gws" }, "/repo"), undefined);
	assert.equal(consumePreflight("call-2", command, "/repo"), undefined);

	rememberPreflight("call-3", command, "/repo", allowed());
	assert.equal(consumePreflight("call-3", command, "/other"), undefined);
	assert.equal(consumePreflight("missing", command, "/repo"), undefined);
});

test("does not consume or execute an allowed preflight after abort", async () => {
	const command = { command: "gh issue list", tool: "gh" };
	rememberPreflight("aborted-call", command, "/repo", allowed());
	const controller = new AbortController();
	controller.abort(new Error("aborted"));
	let executed = false;
	const result = await executeWithValidation(
		"aborted-call",
		command,
		"/repo",
		config,
		context(response('{"decision":"allow","risk":"low","reason":"unused"}'), controller.signal),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, false);
	assert.equal(result.validation.failure, "validator request was aborted");
	assert.deepEqual(consumePreflight("aborted-call", command, "/repo"), allowed());
});

test("checks for abort again after consuming an allowed preflight", async () => {
	const command = { command: "gh issue list", tool: "gh" };
	rememberPreflight("late-abort-call", command, "/repo", allowed());
	let reads = 0;
	const signal = {
		get aborted() {
			reads++;
			return reads > 1;
		},
		addEventListener() {},
		removeEventListener() {},
	} as unknown as AbortSignal;
	let executed = false;
	const result = await executeWithValidation(
		"late-abort-call",
		command,
		"/repo",
		config,
		context(response('{"decision":"allow","risk":"low","reason":"unused"}'), signal),
		async () => {
			executed = true;
		},
	);

	assert.equal(executed, false);
	assert.equal(result.validation.failure, "validator request was aborted");
});

test("production tool-call preflight is consumed without a second model call", async () => {
	let calls = 0;
	const handlers: { tool_call?: (event: any, ctx: ValidationContext) => Promise<unknown> } = {};
	const pi: ValidatorExtensionAPI = {
		on(event, handler) {
			if (event === "tool_call") handlers.tool_call = handler;
		},
	};
	const validationContext = context({
		stopReason: "stop",
		content: [{ type: "text", text: '{"decision":"allow","risk":"low","reason":"safe"}' }],
	});
	validationContext.modelRegistry.complete = async () => {
		calls++;
		return {
			stopReason: "stop",
			content: [{ type: "text", text: '{"decision":"allow","risk":"low","reason":"safe"}' }],
		};
	};
	registerValidatorHandlers(pi, config);

	assert.ok(handlers.tool_call);
	assert.equal(
		await handlers.tool_call(
			{ toolCallId: "production-call", toolName: "gh", input: { args: ["issue", "list"] } },
			validationContext,
		),
		undefined,
	);
	assert.equal(calls, 1);

	let executed = false;
	const result = await executeWithValidation(
		"production-call",
		commandFromArgv("gh", ["issue", "list"]),
		"/repo",
		config,
		validationContext,
		async () => {
			executed = true;
		},
	);
	assert.equal(executed, true);
	assert.equal(calls, 1);
});

test("a matching preflight avoids a second model call", async () => {
	let calls = 0;
	const command = { command: "gws drive files list", tool: "gws" };
	rememberPreflight("call-3", command, "/repo", allowed());
	const result = await executeWithValidation(
		"call-3",
		command,
		"/repo",
		config,
		{
			...context(response('{"decision":"block","risk":"high","reason":"must not call"}')),
			modelRegistry: {
				...context(response("unused")).modelRegistry,
				complete: async () => {
					calls++;
					return response('{"decision":"block","risk":"high","reason":"must not call"}');
				},
			},
		},
		async () => "executed",
	);

	assert.equal(calls, 0);
	assert.equal(result.value, "executed");
});

test("disables mid-conversation effort updates and uses streamSimple when available", async () => {
	const catalogModel = {
		id: "gpt-6-luna",
		provider: "openai",
		api: "openai-responses",
		compat: { supportsStrictMode: true, supportsMidConvoEffort: true },
	};
	let seenModel: unknown;
	let seenOptions: unknown;
	const result = await executeWithValidation(
		"stream-simple-call",
		{ command: "printf ok", tool: "bash" },
		"/repo",
		config,
		{
			cwd: "/repo",
			modelRegistry: {
				find: () => catalogModel,
				hasConfiguredAuth: () => true,
				streamSimple: (model, _params, options) => {
					seenModel = model;
					seenOptions = options;
					return {
						result: async () => response('{"decision":"allow","risk":"low","reason":"safe"}'),
					};
				},
				complete: async () => {
					throw new Error("complete should not be called when streamSimple is available");
				},
			},
		},
		async () => "ok",
	);

	assert.equal(result.value, "ok");
	assert.equal(catalogModel.compat.supportsMidConvoEffort, true);
	assert.deepEqual(seenModel, {
		...catalogModel,
		compat: { supportsStrictMode: true, supportsMidConvoEffort: false },
	});
	assert.deepEqual(seenOptions && { ...(seenOptions as Record<string, unknown>), signal: undefined }, {
		maxTokens: 4096,
		cacheRetention: "none",
		reasoning: "low",
		signal: undefined,
	});
});

test("includes redacted provider error details only on error stops", async () => {
	const errorStop = await executeWithValidation(
		"provider-error-detail",
		{ command: "printf ok", tool: "bash" },
		"/repo",
		config,
		context({
			stopReason: "error",
			errorMessage: "OpenAI API error (400): Authorization: Bearer sk-secret123456\nUnknown input item: configuration_update",
			content: [],
		}),
		async () => "must not run",
	);

	assert.equal(
		errorStop.validation.failure,
		"validator provider returned an incomplete response (provider error: OpenAI API error (400): Authorization: Bearer [REDACTED] Unknown input item: configuration_update)",
	);
});

