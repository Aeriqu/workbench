import assert from "node:assert/strict";
import test from "node:test";
import {
	effectiveValidatorConfig,
	handleValidatorSessionStart,
	registerValidatorCommand,
	resetValidatorRuntime,
	setValidatorEnabled,
	statusText,
} from "./runtime.ts";
import type { ValidatorConfig } from "./policy.ts";

const baseConfig: ValidatorConfig = {
	enabled: true,
	provider: "test-provider",
	model: "test-model",
	reasoningEffort: "low",
	timeoutMs: 1000,
	validateUserCommands: true,
	invalid: false,
};

function setup() {
	const statuses: Array<string | undefined> = [];
	const notices: string[] = [];
	let commandHandler: ((args: string, ctx: any) => Promise<void>) | undefined;
	const pi = {
		registerCommand(_name: string, options: { handler: (args: string, ctx: any) => Promise<void> }) {
			commandHandler = options.handler;
		},
	};
	const ctx = {
		ui: {
			setStatus(_key: string, value: string | undefined) {
				statuses.push(value);
			},
			notify(message: string) {
				notices.push(message);
			},
		},
	};
	return { ctx, notices, pi, statuses, get commandHandler() { return commandHandler; } };
}

test.afterEach(() => resetValidatorRuntime());

test("session override changes effective state without changing the configured object", () => {
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, true);
	setValidatorEnabled(false);
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, false);
	assert.equal(baseConfig.enabled, true);
	resetValidatorRuntime();
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, true);
});

test("validator command toggles, reports status, and rejects extra arguments", async () => {
	const harness = setup();
	const { registerValidatorCommand } = await import("./runtime.ts");
	registerValidatorCommand(harness.pi as any, baseConfig);
	assert.ok(harness.commandHandler);

	await harness.commandHandler!("", harness.ctx);
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, false);
	assert.equal(harness.statuses.at(-1), "validator: OFF (session override)");

	await harness.commandHandler!("status", harness.ctx);
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, false);
	assert.match(harness.notices.at(-1) ?? "", /OFF/);

	await harness.commandHandler!("on", harness.ctx);
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, true);
	assert.equal(harness.statuses.at(-1), "validator: ON (session override)");

	await harness.commandHandler!("off now", harness.ctx);
	assert.equal(effectiveValidatorConfig(baseConfig).enabled, true);
	assert.match(harness.notices.at(-1) ?? "", /Usage/);
});

test("session reset restores the configured state and invalid configuration remains active", async () => {
	const harness = setup();
	const { registerValidatorCommand } = await import("./runtime.ts");
	registerValidatorCommand(harness.pi as any, baseConfig);
	await harness.commandHandler!("off", harness.ctx);
	assert.equal(statusText(baseConfig), "validator: OFF (session override)");

	resetValidatorRuntime();
	assert.equal(statusText(baseConfig), "validator: ON");

	const invalid = { ...baseConfig, enabled: false, invalid: true };
	registerValidatorCommand(harness.pi as any, invalid);
	await harness.commandHandler!("off", harness.ctx);
	assert.equal(effectiveValidatorConfig(invalid).enabled, false);
	assert.equal(statusText(invalid), "validator: ON (invalid configuration)");
	assert.match(harness.notices.at(-1) ?? "", /invalid/i);
});

test("session start resets the override and updates the footer status", () => {
	const statuses: Array<string | undefined> = [];
	const config = { ...baseConfig };
	setValidatorEnabled(false);
	handleValidatorSessionStart(
		{ ui: { setStatus: (_key: string, value: string | undefined) => statuses.push(value), notify() {} } },
		config,
	);
	assert.equal(effectiveValidatorConfig(config).enabled, true);
	assert.equal(statuses.at(-1), "validator: ON");
});
