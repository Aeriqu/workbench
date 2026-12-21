import assert from "node:assert/strict";
import test from "node:test";
import extension, { formatTimestamp } from "./index.ts";

interface FakePi {
	registerCommand(name: string, options: { handler: (args: string, ctx: any) => Promise<void> }): void;
	registerMarkdownTransformer(transformer: (markdown: string, context: any) => string): void;
	on(name: string, handler: (event: any, ctx: any) => void): void;
}

function setup(entries: unknown[] = []) {
	const handlers = new Map<string, (event: any, ctx: any) => void>();
	let transform: ((markdown: string, context: any) => string) | undefined;
	let command: ((args: string, ctx: any) => Promise<void>) | undefined;

	const pi: FakePi = {
		registerCommand(_name, options) {
			command = options.handler;
		},
		registerMarkdownTransformer(transformer) {
			transform = transformer;
		},
		on(name, handler) {
			handlers.set(name, handler);
		},
	};

	extension(pi);
	const context = {
		hasUI: false,
		ui: { notify() {}, setStatus() {} },
		sessionManager: { buildContextEntries: () => entries },
	};
	handlers.get("session_start")?.({ reason: "startup" }, context);

	assert.ok(transform);
	assert.ok(command);
	return { handlers, transform, command, context };
}

function transformMessage(transform: (markdown: string, context: any) => string, markdown: string, messageType: string, isStreaming = false): string {
	return transform(markdown, { messageType, isStreaming, availableWidth: 80 });
}

test("uses stored timestamps for restored user and assistant messages", () => {
	const userTimestamp = Date.UTC(2026, 0, 2, 3, 4, 5);
	const assistantTimestamp = Date.UTC(2026, 0, 2, 3, 4, 6);
	const { transform } = setup([
		{ type: "message", message: { role: "user", content: "hello", timestamp: userTimestamp } },
		{
			type: "message",
			message: { role: "assistant", content: [{ type: "text", text: "hi" }], timestamp: assistantTimestamp },
		},
	]);

	assert.equal(
		transformMessage(transform, "hello", "user"),
		`\`[${formatTimestamp(userTimestamp)}]\`\n\nhello`,
	);
	assert.equal(
		transformMessage(transform, "hi", "assistant"),
		`\`[${formatTimestamp(assistantTimestamp)}]\`\n\nhi`,
	);
});

test("uses the active assistant timestamp while streaming", () => {
	const timestamp = Date.UTC(2026, 0, 2, 3, 4, 5);
	const { handlers, transform } = setup();
	const event = { message: { role: "assistant", content: [], timestamp } };

	handlers.get("message_start")?.(event, {});
	assert.equal(
		transformMessage(transform, "partial answer", "assistant", true),
		`\`[${formatTimestamp(timestamp)}]\`\n\npartial answer`,
	);
});

test("does not guess when identical text has different timestamps", () => {
	const { transform } = setup([
		{ type: "message", message: { role: "user", content: "repeat", timestamp: 1 } },
		{ type: "message", message: { role: "user", content: "repeat", timestamp: 2 } },
	]);

	assert.equal(transformMessage(transform, "repeat", "user"), "repeat");
});

test("can be toggled for the current session", async () => {
	const timestamp = Date.UTC(2026, 0, 2, 3, 4, 5);
	const { command, transform } = setup([
		{ type: "message", message: { role: "user", content: "hello", timestamp } },
	]);
	const context = {
		hasUI: false,
		ui: { notify() {}, setStatus() {} },
	};

	await command("off", context);
	assert.equal(transformMessage(transform, "hello", "user"), "hello");
	await command("on", context);
	assert.equal(
		transformMessage(transform, "hello", "user"),
		`\`[${formatTimestamp(timestamp)}]\`\n\nhello`,
	);
});
