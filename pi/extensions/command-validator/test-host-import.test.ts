import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCommandValidatorModule, loadHostModule, resolvePiPackagePath } from "./test-host-import.ts";

function tempRoots(prefix: string): string[] {
	return readdirSync(tmpdir(), { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name.startsWith(prefix))
		.map((entry) => join(tmpdir(), entry.name));
}

test("resolves the active managed release when PI_PACKAGE_DIR is absent", () => {
	const managedRoot = mkdtempSync(join(tmpdir(), "pi-managed-root-test-"));
	writeFileSync(join(managedRoot, "current-version"), "1.0.2\n");
	try {
		assert.equal(
			resolvePiPackagePath({ PI_MANAGED_INSTALL_ROOT: managedRoot }),
			join(managedRoot, "releases", "1.0.2", "node_modules/@earendil-works/pi-coding-agent"),
		);
	} finally {
		rmSync(managedRoot, { recursive: true, force: true });
	}
});

test("resolves the documented default managed installation with no environment overrides", () => {
	const home = mkdtempSync(join(tmpdir(), "pi-home-test-"));
	const managedRoot = join(home, ".pi", "agent", "install");
	mkdirSync(managedRoot, { recursive: true });
	writeFileSync(join(managedRoot, "current-version"), "2.3.4\n");
	try {
		assert.equal(
			resolvePiPackagePath({}, home),
			join(managedRoot, "releases", "2.3.4", "node_modules/@earendil-works/pi-coding-agent"),
		);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("honors the documented agent-directory override for managed installs", () => {
	const home = mkdtempSync(join(tmpdir(), "pi-agent-dir-test-"));
	const agentDirectory = join(home, "custom-agent");
	const managedRoot = join(agentDirectory, "install");
	mkdirSync(managedRoot, { recursive: true });
	writeFileSync(join(managedRoot, "current-version"), "3.4.5\n");
	try {
		assert.equal(
			resolvePiPackagePath({ PI_CODING_AGENT_DIR: agentDirectory }, home),
			join(managedRoot, "releases", "3.4.5", "node_modules/@earendil-works/pi-coding-agent"),
		);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("returns no package path when the default managed selector is absent or invalid", () => {
	const home = mkdtempSync(join(tmpdir(), "pi-home-error-test-"));
	const selector = join(home, ".pi", "agent", "install", "current-version");
	mkdirSync(join(home, ".pi", "agent", "install"), { recursive: true });
	try {
		assert.equal(resolvePiPackagePath({}, home), undefined);
		writeFileSync(selector, "../escape\n");
		assert.equal(resolvePiPackagePath({}, home), undefined);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});

test("cleans the validator temp root when package setup fails", async () => {
	const prefix = `pi-custom-validator-failure-${randomUUID()}-`;
	assert.deepEqual(tempRoots(prefix), []);

	await assert.rejects(
		loadCommandValidatorModule({ packagePath: "", tempPrefix: prefix }),
		/Pi package path is unavailable/,
	);
	assert.deepEqual(tempRoots(prefix), []);
});

test("cleans the host temp root when package setup fails", async () => {
	const prefix = `pi-custom-host-failure-${randomUUID()}-`;
	assert.deepEqual(tempRoots(prefix), []);

	await assert.rejects(
		loadHostModule("gh", { packagePath: "", tempPrefix: prefix }),
		/Pi package path is unavailable/,
	);
	assert.deepEqual(tempRoots(prefix), []);
});

test("cleans the validator temp root when peer setup fails", async () => {
	const prefix = `pi-custom-validator-peer-failure-${randomUUID()}-`;
	assert.deepEqual(tempRoots(prefix), []);

	await assert.rejects(
		loadCommandValidatorModule({ packagePath: "\u0000", tempPrefix: prefix }),
		/ERR_INVALID_ARG_VALUE|null bytes/i,
	);
	assert.deepEqual(tempRoots(prefix), []);
});
