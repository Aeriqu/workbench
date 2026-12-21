import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface TestImportOptions {
	packagePath?: string;
	tempPrefix?: string;
}

function expandHomePath(path: string, homeDirectory: string): string {
	if (path === "~") return homeDirectory;
	if (path.startsWith("~/")) return join(homeDirectory, path.slice(2));
	return path;
}

function defaultManagedInstallRoot(environment: NodeJS.ProcessEnv, homeDirectory: string): string {
	const agentDirectory = environment.PI_CODING_AGENT_DIR?.trim();
	return join(agentDirectory ? expandHomePath(agentDirectory, homeDirectory) : join(homeDirectory, ".pi", "agent"), "install");
}

function managedPiPackagePath(managedRoot: string | undefined): string | undefined {
	const root = managedRoot?.trim();
	if (!root) return undefined;

	try {
		const version = readFileSync(join(root, "current-version"), "utf8").trim();
		if (!version || version === "." || version === ".." || !/^[0-9A-Za-z._+-]+$/.test(version)) return undefined;
		return join(root, "releases", version, "node_modules/@earendil-works/pi-coding-agent");
	} catch {
		return undefined;
	}
}

export function resolvePiPackagePath(
	environment: NodeJS.ProcessEnv = process.env,
	homeDirectory: string = homedir(),
): string | undefined {
	if (environment.PI_PACKAGE_DIR) return environment.PI_PACKAGE_DIR;
	const managedRoot = environment.PI_MANAGED_INSTALL_ROOT?.trim() || defaultManagedInstallRoot(environment, homeDirectory);
	return managedPiPackagePath(expandHomePath(managedRoot, homeDirectory));
}

function piPackagePath(explicitPath?: string): string {
	const packagePath = explicitPath ?? resolvePiPackagePath();
	if (!packagePath) {
		throw new Error("Pi package path is unavailable; run tests through Pi or set PI_PACKAGE_DIR");
	}
	return packagePath;
}

function piPeerPackagePath(piPath: string, packageName: string): string {
	return join(dirname(dirname(piPath)), packageName);
}

async function withTempRoot<T>(prefix: string, load: (tempRoot: string) => Promise<T>): Promise<T> {
	let tempRoot: string | undefined;
	try {
		tempRoot = mkdtempSync(join(tmpdir(), prefix));
		return await load(tempRoot);
	} finally {
		if (tempRoot) rmSync(tempRoot, { recursive: true, force: true });
	}
}

export async function loadCommandValidatorModule(options: TestImportOptions = {}): Promise<any> {
	const repositoryRoot = dirname(dirname(fileURLToPath(import.meta.url)));
	return withTempRoot(options.tempPrefix ?? "pi-custom-validator-test-", async (tempRoot) => {
		const validatorRoot = join(tempRoot, "command-validator");
		const nodeModules = join(tempRoot, "node_modules");
		const scopedModules = join(nodeModules, "@earendil-works");
		mkdirSync(validatorRoot, { recursive: true });
		mkdirSync(scopedModules, { recursive: true });
		for (const file of readdirSync(join(repositoryRoot, "command-validator"))) {
			if (file.endsWith(".ts")) copyFileSync(join(repositoryRoot, "command-validator", file), join(validatorRoot, file));
		}

		const piPath = piPackagePath(options.packagePath);
		symlinkSync(piPath, join(scopedModules, "pi-coding-agent"), "dir");
		symlinkSync(piPeerPackagePath(piPath, "typebox"), join(nodeModules, "typebox"), "dir");

		return import(pathToFileURL(join(validatorRoot, "index.ts")).href);
	});
}

export async function loadHostModule(name: "gh", options: TestImportOptions = {}): Promise<any> {
	const repositoryRoot = dirname(dirname(fileURLToPath(import.meta.url)));
	return withTempRoot(options.tempPrefix ?? "pi-custom-host-test-", async (tempRoot) => {
		const hostRoot = join(tempRoot, name);
		const nodeModules = join(tempRoot, "node_modules");
		const scopedModules = join(nodeModules, "@earendil-works");
		mkdirSync(hostRoot, { recursive: true });
		mkdirSync(scopedModules, { recursive: true });
		copyFileSync(join(repositoryRoot, name, "index.ts"), join(hostRoot, "index.ts"));
		const validatorRoot = join(tempRoot, "command-validator");
		mkdirSync(validatorRoot, { recursive: true });
		for (const file of readdirSync(join(repositoryRoot, "command-validator"))) {
			if (file.endsWith(".ts")) copyFileSync(join(repositoryRoot, "command-validator", file), join(validatorRoot, file));
		}

		const piPath = piPackagePath(options.packagePath);
		symlinkSync(piPath, join(scopedModules, "pi-coding-agent"), "dir");
		symlinkSync(piPeerPackagePath(piPath, "typebox"), join(nodeModules, "typebox"), "dir");

		const host = await import(pathToFileURL(join(hostRoot, "index.ts")).href);
		const validator = await import(pathToFileURL(join(validatorRoot, "validator.ts")).href);
		return { ...host, ...validator };
	});
}
