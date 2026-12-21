import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const USAGE = "Usage: /timestamps [on|off|status]";

type MessageRole = "user" | "assistant";
type IndexedTimestamp = number | null;
// ponytail: the public transformer lacks message IDs, so content matching is best-effort; use a timestamp-aware Pi renderer API for exact duplicates.
type TimestampIndex = Map<string, IndexedTimestamp>;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function textBlock(value: unknown): string | undefined {
	if (!isRecord(value) || value.type !== "text" || typeof value.text !== "string") return undefined;
	return value.text;
}

function messageTexts(message: unknown): { role: MessageRole; texts: string[]; timestamp: number } | undefined {
	if (!isRecord(message) || (message.role !== "user" && message.role !== "assistant")) return undefined;
	if (typeof message.timestamp !== "number" || !Number.isFinite(message.timestamp)) return undefined;

	if (message.role === "user") {
		const content = message.content;
		const text = typeof content === "string"
			? content
			: Array.isArray(content)
				? content.map(textBlock).filter((value): value is string => value !== undefined).join("")
				: "";
		return { role: "user", texts: text ? [text] : [], timestamp: message.timestamp };
	}

	const texts = Array.isArray(message.content)
		? message.content
				.map(textBlock)
				.filter((value): value is string => value !== undefined)
				.map((value) => value.trim())
				.filter(Boolean)
		: [];
	return { role: "assistant", texts, timestamp: message.timestamp };
}

function indexKey(role: MessageRole, text: string): string {
	return `${role}\u0000${text}`;
}

function remember(index: TimestampIndex, role: MessageRole, text: string, timestamp: number): void {
	const key = indexKey(role, text);
	const existing = index.get(key);
	if (existing === undefined) {
		index.set(key, timestamp);
	} else if (existing !== timestamp) {
		// Do not guess when identical text occurred at different times.
		index.set(key, null);
	}
}

function rememberMessage(index: TimestampIndex, message: unknown): void {
	const details = messageTexts(message);
	if (!details) return;
	for (const text of details.texts) remember(index, details.role, text, details.timestamp);
}

function seedFromEntries(index: TimestampIndex, entries: readonly unknown[]): void {
	for (const entry of entries) {
		if (!isRecord(entry)) continue;
		if (entry.type === "message") rememberMessage(index, entry.message);
		if (entry.type === "compaction" && Array.isArray(entry.retainedTail)) {
			for (const message of entry.retainedTail) rememberMessage(index, message);
		}
	}
}

export function formatTimestamp(timestamp: number): string {
	const date = new Date(timestamp);
	return [date.getHours(), date.getMinutes(), date.getSeconds()]
		.map((value) => String(value).padStart(2, "0"))
		.join(":");
}

export function timestampedMarkdown(markdown: string, timestamp: number): string {
	return `\`[${formatTimestamp(timestamp)}]\`\n\n${markdown}`;
}

function lookup(index: TimestampIndex, role: MessageRole, markdown: string): number | undefined {
	const timestamp = index.get(indexKey(role, markdown));
	return typeof timestamp === "number" ? timestamp : undefined;
}

export default function messageTimestampsExtension(pi: ExtensionAPI): void {
	const index: TimestampIndex = new Map();
	let enabled = true;
	let activeAssistantTimestamp: number | undefined;

	pi.registerCommand("timestamps", {
		description: "Toggle timestamps on user and assistant messages",
		handler: async (args, ctx) => {
			const value = args.trim().toLowerCase();
			if (value === "status") {
				ctx.ui.notify(`Message timestamps are ${enabled ? "on" : "off"}.`, "info");
				return;
			}
			if (value && value !== "on" && value !== "off") {
				ctx.ui.notify(USAGE, "error");
				return;
			}

			enabled = value ? value === "on" : !enabled;
			ctx.ui.notify(`Message timestamps ${enabled ? "enabled" : "disabled"}.`, "info");
		},
	});

	pi.on("session_start", (_event, ctx) => {
		index.clear();
		activeAssistantTimestamp = undefined;
		seedFromEntries(index, ctx.sessionManager.buildContextEntries());
	});

	pi.on("message_start", (event) => {
		if (event.message.role === "assistant") {
			activeAssistantTimestamp = event.message.timestamp;
			return;
		}
		if (event.message.role === "user") rememberMessage(index, event.message);
	});

	pi.on("message_update", (event) => {
		if (event.message.role === "assistant") activeAssistantTimestamp = event.message.timestamp;
	});

	pi.on("message_end", (event) => {
		if (event.message.role === "assistant") {
			rememberMessage(index, event.message);
			activeAssistantTimestamp = undefined;
		} else if (event.message.role === "user") {
			rememberMessage(index, event.message);
		}
	});

	pi.registerMarkdownTransformer((markdown, context) => {
		if (!enabled || !markdown.trim() || context.messageType === "assistant-thinking") return markdown;

		const role = context.messageType as MessageRole;
		const timestamp = context.isStreaming && role === "assistant"
			? activeAssistantTimestamp
			: lookup(index, role, markdown);
		return timestamp === undefined ? markdown : timestampedMarkdown(markdown, timestamp);
	});
}
