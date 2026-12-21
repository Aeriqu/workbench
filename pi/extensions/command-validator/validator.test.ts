import assert from "node:assert/strict";
import test from "node:test";
import {
	registerValidatorHandlers,
	type ModelCompletionResponse,
	type ValidatorExtensionAPI,
	type ValidatorEventHandlers,
	type ValidatorModelRegistry,
} from "./validator.ts";
import {
	consumePreflight,
	type ValidationContext as ValidatorContext,
	type ValidatorConfig,
} from "./gate.ts";
import { consumeValidatorDisplay, resetValidatorRuntime, setValidatorEnabled } from "./runtime.ts";

test.afterEach(() => resetValidatorRuntime());

const config: ValidatorConfig = {
	enabled: true,
	provider: "test-provider",
	model: "test-model",
	reasoningEffort: "low",
	timeoutMs: 1000,
	validateUserCommands: true,
	invalid: false,
};

function response(text: string): ModelCompletionResponse {
	return { stopReason: "stop", content: [{ type: "text", text }] };
}

function setup(
	completion: ModelCompletionResponse | Promise<ModelCompletionResponse>,
	registryOverrides: Partial<ValidatorModelRegistry> = {},
): {
	handlers: ValidatorEventHandlers;
	context: ValidatorContext;
} {
	const handlers: ValidatorEventHandlers = {};
	const pi: ValidatorExtensionAPI = {
		on(event, handler) {
			if (event === "tool_call") {
				handlers.tool_call = handler as NonNullable<ValidatorEventHandlers["tool_call"]>;
			} else {
				handlers.user_bash = handler as NonNullable<ValidatorEventHandlers["user_bash"]>;
			}
		},
	};
	const model = {};
	registerValidatorHandlers(pi, config);
	const context: ValidatorContext = {
		cwd: "/repo",
		modelRegistry: {
			find: () => model,
			hasConfiguredAuth: () => true,
			complete: async () => await completion,
			...registryOverrides,
		},
	};
	return { handlers, context };
}

async function callTool(
	completion: ModelCompletionResponse | Promise<ModelCompletionResponse>,
): Promise<unknown> {
	const { handlers, context } = setup(completion);
	return handlers.tool_call?.({ toolName: "bash", input: { command: "printf ok" } }, context);
}

test("validates arbitrary command-shaped tool calls and preserves command text", async () => {
	const prompts: string[] = [];
	const { handlers, context } = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), {
		complete: async (_model, params) => {
			prompts.push(params.messages[0].content[0].text);
			return response('{"decision":"allow","risk":"low","reason":"safe"}');
		},
	});

	for (const input of [
		{ command: "  printf 'unchanged'  " },
		{ args: ["status", "file name"] },
		{ argv: ["--json", "file name"] },
	]) {
		assert.equal(await handlers.tool_call?.({ toolName: "custom-runner", input }, context), undefined);
	}

	assert.equal(prompts.length, 3);
	assert.match(prompts[0], /  printf 'unchanged'  /);
	assert.ok(prompts[1].includes(JSON.stringify("custom-runner status \"file name\"")));
	assert.ok(prompts[2].includes(JSON.stringify("custom-runner --json \"file name\"")));
});

test("passes the latest user intent to the validator model", async () => {
	let prompt = "";
	const { handlers, context } = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), {
		complete: async (_model, params) => {
			prompt = params.messages[0].content[0].text;
			return response('{"decision":"allow","risk":"low","reason":"safe"}');
		},
	});
	context.sessionManager = {
		getBranch: () => [
			{ type: "message", message: { role: "user", content: "Please inspect the repository and run the tests." } },
		],
	};

	assert.equal(await handlers.tool_call?.({ toolName: "bash", input: { command: "npm test" } }, context), undefined);
	assert.match(prompt, /Please inspect the repository and run the tests/);
});

test("passes the configured reasoning effort and an adequate completion budget to the validator model", async () => {
	const requests: Array<{ maxTokens: number; reasoningEffort: string }> = [];
	const { handlers, context } = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), {
		complete: async (_model, _params, options) => {
			requests.push({ maxTokens: options.maxTokens, reasoningEffort: options.reasoningEffort });
			return response('{"decision":"allow","risk":"low","reason":"safe"}');
		},
	});

	assert.equal(await handlers.tool_call?.({ toolName: "bash", input: { command: "printf ok" } }, context), undefined);
	assert.deepEqual(requests, [{ maxTokens: 4096, reasoningEffort: "low" }]);
});

test("retains the classifier rank for the following tool result", async () => {
	const { handlers, context } = setup(response('{"decision":"allow","risk":"medium","reason":"reviewed"}'));

	assert.equal(
		await handlers.tool_call?.(
			{ toolCallId: "ranked-tool", toolName: "bash", input: { command: "printf ok" } },
			context,
		),
		undefined,
	);
	assert.deepEqual(consumeValidatorDisplay("ranked-tool"), {
		decision: "allow",
		risk: "medium",
		reason: "reviewed",
	});
});

test("lets the user override a classifier block before a tool executes", async () => {
	let confirmationMessage = "";
	const { handlers, context } = setup(response('{"decision":"block","risk":"high","reason":"network mutation"}'));
	context.ui = {
		confirm: async (_title, message) => {
			confirmationMessage = message;
			return true;
		},
	};

	assert.equal(
		await handlers.tool_call?.(
			{ toolCallId: "user-approved-tool", toolName: "bash", input: { command: "git push origin main" } },
			context,
		),
		undefined,
	);
	assert.match(confirmationMessage, /network mutation/);
	assert.deepEqual(consumePreflight("user-approved-tool", { tool: "bash", command: "git push origin main" }, "/repo"), {
		verdict: { decision: "block", risk: "high", reason: "network mutation" },
		userApproved: true,
	});
});

test("lets the user override a classifier block for a user command", async () => {
	const { handlers, context } = setup(response('{"decision":"block","risk":"high","reason":"destructive"}'));
	context.ui = { confirm: async () => true };

	assert.equal(await handlers.user_bash?.({ command: "rm -rf build", cwd: "/repo" }, context), undefined);
});

test("blocks ambiguous command-shaped inputs instead of bypassing validation", async () => {
	let completions = 0;
	const { handlers, context } = setup(response('{"decision":"allow","risk":"low","reason":"must not call"}'), {
		complete: async () => {
			completions++;
			return response('{"decision":"allow","risk":"low","reason":"must not call"}');
		},
	});

	const result = await handlers.tool_call?.(
		{ toolName: "runner", input: { command: "npm test", args: ["--watch"] } },
		context,
	);
	assert.deepEqual(result, {
		block: true,
		reason: "AI command validator blocked runner: command input has both shell text and argv fields",
	});
	assert.equal(completions, 0);
});

test("ignores ordinary non-command tool inputs", async () => {
	let completions = 0;
	const { handlers, context } = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), {
		complete: async () => {
			completions++;
			return response('{"decision":"allow","risk":"low","reason":"safe"}');
		},
	});

	assert.equal(await handlers.tool_call?.({ toolName: "read-file", input: { path: "README.md" } }, context), undefined);
	assert.equal(completions, 0);
});

test("runtime toggle controls tool and user command handlers without calling the model while off", async () => {
	let completions = 0;
	const { handlers, context } = setup(response('{"decision":"block","risk":"high","reason":"unsafe"}'), {
		complete: async () => {
			completions++;
			return response('{"decision":"block","risk":"high","reason":"unsafe"}');
		},
	});

	setValidatorEnabled(false);
	assert.equal(await handlers.tool_call?.({ toolName: "bash", input: { command: "rm -rf build" } }, context), undefined);
	assert.equal(await handlers.user_bash?.({ command: "rm -rf build", cwd: "/repo" }, context), undefined);
	assert.equal(completions, 0);

	setValidatorEnabled(true);
	assert.deepEqual(
		await handlers.tool_call?.({ toolName: "bash", input: { command: "rm -rf build" } }, context),
		{ block: true, reason: "AI command validator blocked bash (high risk): unsafe" },
	);
	assert.equal(completions, 1);
});

test("allows a tool call when the model allows it", async () => {
	assert.equal(await callTool(response('{"decision":"allow","risk":"low","reason":"safe"}')), undefined);
});

test("blocks a tool call when the model blocks it", async () => {
	const result = await callTool(response('{"decision":"block","risk":"high","reason":"unsafe"}'));
	assert.deepEqual(result, {
		block: true,
		reason: "AI command validator blocked bash (high risk): unsafe",
	});
});

test("returns a nonzero full result when a user command is blocked", async () => {
	const { handlers, context } = setup(response('{"decision":"block","risk":"medium","reason":"not allowed"}'));
	const result = await handlers.user_bash?.({ command: "rm -rf build", cwd: "/repo" }, context);
	assert.deepEqual(result, {
		result: {
			output: "AI command validator blocked user_bash (medium risk): not allowed",
			exitCode: 126,
			cancelled: false,
			truncated: false,
		},
	});
});

test("blocks when model lookup or authentication throws", async () => {
	for (const registryOverrides of [
		{ find: () => { throw new Error("lookup failed"); } },
		{ hasConfiguredAuth: () => { throw new Error("auth failed"); } },
	]) {
		const user = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), registryOverrides);
		const userResult = await user.handlers.user_bash?.({ command: "printf ok", cwd: "/repo" }, user.context);
		assert.equal(userResult?.result.exitCode, 126);
		assert.match(userResult?.result.output ?? "", /validator provider request failed/);

		const tool = setup(response('{"decision":"allow","risk":"low","reason":"safe"}'), registryOverrides);
		const toolResult = await tool.handlers.tool_call?.(
			{ toolName: "bash", input: { command: "printf ok" } },
			tool.context,
		);
		assert.deepEqual(toolResult, {
			block: true,
			reason: "AI command validator blocked bash: validator provider request failed",
		});
	}
});

test("blocks when the provider fails or returns malformed output", async () => {
	const providerFailure = setup(Promise.reject(new Error("provider down")));
	const providerResult = await providerFailure.handlers.tool_call?.(
		{ toolName: "bash", input: { command: "printf ok" } },
		providerFailure.context,
	);
	assert.deepEqual(providerResult, {
		block: true,
		reason: "AI command validator blocked bash: validator provider request failed",
	});

	const malformed = await callTool(response('{"decision":"allow","risk":"low","reason":"ok","extra":true}'));
	assert.deepEqual(malformed, {
		block: true,
		reason: "AI command validator blocked bash: validator returned no valid JSON verdict",
	});
});
