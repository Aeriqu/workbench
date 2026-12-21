import assert from "node:assert/strict";
import { chmodSync, lstatSync, mkdtempSync, readFileSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
	configuredEffort,
	configuredModel,
	parseEffort,
	readSettingsObject,
	updateSettingsFile,
} from "./config.ts";

test("normalizes effort aliases and rejects unknown values", () => {
	assert.equal(parseEffort("min"), "minimal");
	assert.equal(parseEffort(" HIGH "), "high");
	assert.equal(parseEffort("max"), "max");
	assert.equal(parseEffort("extreme"), undefined);
});

test("reads native Pi defaults without losing partial settings", () => {
	const settings = {
		defaultProvider: "openai",
		defaultModel: "gpt-6-astra",
		defaultThinkingLevel: "max",
		otherSetting: true,
	};
	assert.deepEqual(configuredModel(settings), { provider: "openai", model: "gpt-6-astra" });
	assert.equal(configuredEffort(settings), "max");
	assert.equal(configuredModel({ defaultModel: "gpt-6-astra" }), undefined);
	assert.equal(configuredEffort({ defaultThinkingLevel: "unknown" }), undefined);
});

test("updates settings atomically while preserving unrelated values", () => {
	const directory = mkdtempSync(join(tmpdir(), "pi-model-defaults-test-"));
	const path = join(directory, "settings.json");
	writeFileSync(path, JSON.stringify({ theme: "dark", defaultModel: "old" }));

	updateSettingsFile(path, (settings) => {
		settings.defaultProvider = "openai";
		settings.defaultModel = "new";
	});

	assert.deepEqual(JSON.parse(readFileSync(path, "utf8")), {
		theme: "dark",
		defaultModel: "new",
		defaultProvider: "openai",
	});
	assert.deepEqual(readSettingsObject(path), JSON.parse(readFileSync(path, "utf8")));
});

test("keeps the target's mode when settings is a symlink", () => {
	const directory = mkdtempSync(join(tmpdir(), "pi-model-defaults-test-"));
	const target = join(directory, "repo-settings.json");
	const link = join(directory, "settings.json");
	writeFileSync(target, JSON.stringify({ theme: "dark" }));
	chmodSync(target, 0o644);
	symlinkSync(target, link);

	updateSettingsFile(link, (settings) => {
		settings.defaultModel = "new";
	});

	assert.ok(lstatSync(link).isSymbolicLink());
	assert.equal(statSync(target).mode & 0o777, 0o644);
	assert.equal(readSettingsObject(link).defaultModel, "new");
});
