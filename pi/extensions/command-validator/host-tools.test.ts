import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadHostModule } from "./test-host-import.ts";
import type { ValidatorConfig } from "./policy.ts";
import { resetValidatorRuntime, setValidatorEnabled } from "./runtime.ts";

const { createGhTool, registerValidatorHandlers: registerGhValidatorHandlers } = await loadHostModule("gh");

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

function context(
	text: string,
	onComplete?: (prompt: string) => void,
	intent?: string,
	confirm?: (title: string, message: string, options?: { signal?: AbortSignal }) => Promise<boolean>,
) {
	return {
		cwd: "/repo",
		sessionManager: intent
			? {
					getBranch: () => [{ type: "message", message: { role: "user", content: intent } }],
				}
			: undefined,
		ui: confirm ? { confirm } : undefined,
		modelRegistry: {
			find: () => ({}),
			hasConfiguredAuth: () => true,
			complete: async (_model: unknown, params: { messages: Array<{ content: Array<{ text: string }> }> }) => {
				onComplete?.(params.messages[0].content[0].text);
				return {
					stopReason: "stop",
					content: [{ type: "text", text }],
				};
			},
		},
	};
}

const hostResult = { stdout: "should not run", stderr: "", exitCode: 0, killed: false };

function fakeSpawn(calls: Array<{ file: string; args: string[]; options: Record<string, unknown> }>) {
	return ((file: string, args: string[], options: Record<string, unknown>) => {
		calls.push({ file, args, options });
		const child = new EventEmitter() as EventEmitter & {
			stdout: EventEmitter;
			stderr: EventEmitter;
			kill: (signal: string) => boolean;
		};
		child.stdout = new EventEmitter();
		child.stderr = new EventEmitter();
		child.kill = () => true;
		queueMicrotask(() => {
			child.stdout.emit("data", Buffer.from("fake stdout\n"));
			child.stderr.emit("data", Buffer.from("fake stderr\n"));
			child.emit("close", 0);
		});
		return child;
	}) as any;
}

function allowedContext(onComplete?: () => void) {
	return context('{"decision":"allow","risk":"low","reason":"safe"}', onComplete) as any;
}

test("gh registered execution gates before its runner and preserves argv", async () => {
	let calls = 0;
	let received: string[] | undefined;
	const tool = createGhTool({
		config,
		execute: async (args: string[]) => {
			calls++;
			received = args;
			return hostResult;
		},
	});

	const result = await tool.execute("gh-call", { args: ["issue", "list"] }, undefined, undefined, context('{"decision":"block","risk":"high","reason":"unsafe"}'));
	assert.equal(calls, 0);
	assert.deepEqual(received, undefined);
	assert.match(result.content[0].text, /AI command validator blocked gh/);
});

test("host runner passes the latest user intent to the validator", async () => {
	let prompt = "";
	const tool = createGhTool({
		config,
		execute: async () => hostResult,
	});

	await tool.execute(
		"gh-intent",
		{ args: ["issue", "list"] },
		undefined,
		undefined,
		context('{"decision":"allow","risk":"low","reason":"safe"}', (value) => {
			prompt = value;
		}, "Please list the open issues for the release.") as any,
	);

	assert.match(prompt, /Please list the open issues for the release/);
});

test("host runner can execute after the user overrides a classifier block", async () => {
	let executions = 0;
	let confirmationMessage = "";
	const tool = createGhTool({
		config,
		execute: async () => {
			executions++;
			return hostResult;
		},
	});

	const result = await tool.execute(
		"gh-confirm",
		{ args: ["issue", "list"] },
		undefined,
		undefined,
		context(
			'{"decision":"block","risk":"high","reason":"unsafe"}',
			undefined,
			undefined,
			async (_title, message) => {
				confirmationMessage = message;
				return true;
			},
		) as any,
	);

	assert.equal(executions, 1);
	assert.match(confirmationMessage, /high risk/);
	assert.equal(result.details.exitCode, 0);
});

test("gh production runner does not spawn when the shared gate blocks", async () => {
	let spawns = 0;
	const tool = createGhTool({
		config,
		spawnProcess: (() => {
			spawns++;
			throw new Error("spawn must not be called");
		}) as any,
	});

	const result = await tool.execute("gh-production-block", { args: ["issue", "list"] }, undefined, undefined, context('{"decision":"block","risk":"high","reason":"unsafe"}') as any);
	assert.equal(spawns, 0);
	assert.match(String(result.content[0].text), /AI command validator blocked gh/);
});

test("production runners execute allowed argv with sanitized process options", async () => {
	for (const [name, create] of [["gh", createGhTool]] as const) {
		const calls: Array<{ file: string; args: string[]; options: Record<string, unknown> }> = [];
		const args = ["issue", "list"];
		const tool = create({ config, spawnProcess: fakeSpawn(calls) });
		const result = await tool.execute(`${name}-allowed`, { args }, undefined, undefined, allowedContext());

		assert.equal(calls.length, 1);
		assert.ok(calls[0].file === name || calls[0].file.endsWith(`/${name}`));
		assert.deepEqual(calls[0].args, args);
		assert.equal(calls[0].options.cwd, "/repo");
		assert.equal(calls[0].options.shell, false);
		const environment = calls[0].options.env as Record<string, string | undefined>;
		assert.equal(environment.GIT_CONFIG_GLOBAL, undefined);
		assert.equal(environment.GIT_SSH, undefined);
		assert.equal(environment.GIT_SSH_COMMAND, undefined);
		assert.equal(result.details.exitCode, 0);
		assert.match(result.content[0].text, /fake stdout/);
	}
});

test("production preflight is consumed once before the host runner spawns", async () => {
	for (const [name, create, register] of [
		["gh", createGhTool, registerGhValidatorHandlers],
	] as const) {
		let modelCalls = 0;
		const calls: Array<{ file: string; args: string[]; options: Record<string, unknown> }> = [];
		const tool = create({ config, spawnProcess: fakeSpawn(calls) });
		let toolCall: ((event: any, ctx: any) => Promise<unknown>) | undefined;
		register(
			{
				on(event: string, handler: (event: any, ctx: any) => Promise<unknown>) {
					if (event === "tool_call") toolCall = handler;
				},
			} as any,
			config,
		);
		const toolContext = context('{"decision":"allow","risk":"low","reason":"safe"}', () => modelCalls++);
		const args = ["issue", "list"];
		const toolCallId = `${name}-preflight`;
		assert.ok(toolCall);
		assert.equal(await toolCall!({ toolCallId, toolName: name, input: { args } }, toolContext), undefined);
		const result = await tool.execute(toolCallId, { args }, undefined, undefined, toolContext as any);

		assert.equal(modelCalls, 1);
		assert.equal(calls.length, 1);
		assert.equal(result.details.exitCode, 0);
	}
});

test("runtime toggle reaches the separately loaded gh tool", async () => {
	for (const [name, create] of [["gh", createGhTool]] as const) {
		let executions = 0;
		const args = ["issue", "list"];
		const tool = create({
			config,
			execute: async () => {
				executions++;
				return hostResult;
			},
		});

		setValidatorEnabled(false);
		await tool.execute(`${name}-off`, { args }, undefined, undefined, context('{"decision":"block","risk":"high","reason":"unsafe"}') as any);
		assert.equal(executions, 1);

		setValidatorEnabled(true);
		await tool.execute(`${name}-on`, { args }, undefined, undefined, context('{"decision":"block","risk":"high","reason":"unsafe"}') as any);
		assert.equal(executions, 1);
	}
});

test("host runners use the original argv after validation", async () => {
	for (const [name, create] of [["gh", createGhTool]] as const) {
		let received: string[] | undefined;
		const params = { args: ["issue", "list"] };
		const tool = create({
			config,
			execute: async (args: string[]) => {
				received = args;
				return hostResult;
			},
		});
		const expected = [...params.args];
		const result = await tool.execute(
			`${name}-snapshot-call`,
			params,
			undefined,
			undefined,
			context('{"decision":"allow","risk":"low","reason":"safe"}', () => {
				params.args[0] = "tampered";
			}) as any,
		);
		assert.equal(result.details.exitCode, 0);
		assert.deepEqual(received, expected);
	}
});

test("gh does not forward executable SSH helper variables", () => {
	const source = readFileSync(fileURLToPath(new URL("../gh/index.ts", import.meta.url)), "utf8");
	assert.doesNotMatch(source, /\bGIT_SSH(?:_COMMAND)?\b/);
});
