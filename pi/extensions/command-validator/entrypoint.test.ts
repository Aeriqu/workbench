import assert from "node:assert/strict";
import test from "node:test";
import { loadCommandValidatorModule } from "./test-host-import.ts";
import { rememberValidatorDisplay, resetValidatorRuntime } from "./runtime.ts";

const extension = await loadCommandValidatorModule();

test.afterEach(() => resetValidatorRuntime());

test("registers the validator command, status lifecycle, execution hooks, and result annotation", () => {
	const events: string[] = [];
	const commands: string[] = [];
	const handlers: Record<string, (event: unknown, ctx: unknown) => unknown> = {};
	const pi = {
		on(event: string, handler: (event: unknown, ctx: unknown) => unknown) {
			events.push(event);
			handlers[event] = handler;
		},
		registerCommand(name: string) {
			commands.push(name);
		},
	};

	extension.default(pi as never);

	assert.deepEqual(events.sort(), ["session_start", "tool_call", "tool_result", "user_bash"]);
	assert.deepEqual(commands, ["validator"]);

	rememberValidatorDisplay("ranked-call", { decision: "allow", risk: "low", reason: "routine\ninspection" });
	assert.deepEqual(
		handlers.tool_result?.(
			{
				toolCallId: "ranked-call",
				content: [{ type: "text", text: "command output" }],
				isError: false,
			},
			{},
		),
		{ content: [{ type: "text", text: "command output\n[AI validator: allow | risk: low | reason: routine inspection]" }] },
	);

	rememberValidatorDisplay("override-call", {
		decision: "block",
		risk: "high",
		reason: "network mutation",
		userApproved: true,
	});
	assert.deepEqual(
		handlers.tool_result?.(
			{
				toolCallId: "override-call",
				content: [{ type: "text", text: "command output" }],
				isError: false,
			},
			{},
		),
		{
			content: [
				{
					type: "text",
					text: "command output\n[AI validator: block | risk: high | reason: network mutation | user approved]",
				},
			],
		},
	);
});
