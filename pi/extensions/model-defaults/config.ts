import { randomUUID } from "node:crypto";
import {
	chmodSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	statSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

export const THINKING_LEVELS = ["off", "minimal", "low", "medium", "high", "xhigh", "max"] as const;

export type DefaultEffort = (typeof THINKING_LEVELS)[number];
export type ModelReference = { provider: string; model: string };
export type SettingsObject = Record<string, unknown>;

export function parseEffort(value: string): DefaultEffort | undefined {
	const normalized = value.trim().toLowerCase();
	if (normalized === "min") return "minimal";
	return (THINKING_LEVELS as readonly string[]).includes(normalized)
		? (normalized as DefaultEffort)
		: undefined;
}

export function readSettingsObject(settingsPath: string): SettingsObject {
	try {
		const raw = readFileSync(settingsPath, "utf8").trim();
		if (!raw) return {};
		const parsed: unknown = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			return parsed as SettingsObject;
		}
		throw new Error("settings.json must contain a JSON object");
	} catch (error) {
		if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return {};
		throw error;
	}
}

export function configuredModel(settings: SettingsObject): ModelReference | undefined {
	const provider = typeof settings.defaultProvider === "string" ? settings.defaultProvider.trim() : "";
	const model = typeof settings.defaultModel === "string" ? settings.defaultModel.trim() : "";
	return provider && model ? { provider, model } : undefined;
}

export function configuredEffort(settings: SettingsObject): DefaultEffort | undefined {
	const value = typeof settings.defaultThinkingLevel === "string" ? settings.defaultThinkingLevel : "";
	return parseEffort(value);
}

export function updateSettingsFile(settingsPath: string, update: (settings: SettingsObject) => void): void {
	const settings = readSettingsObject(settingsPath);
	update(settings);
	writeSettingsObject(settingsPath, settings);
}

function writeSettingsObject(settingsPath: string, settings: SettingsObject): void {
	const content = `${JSON.stringify(settings, null, 2)}\n`;
	let targetPath = settingsPath;
	let mode: number | undefined;

	try {
		const stat = lstatSync(settingsPath);
		mode = statSync(settingsPath).mode;
		if (stat.isSymbolicLink()) targetPath = realpathSync(settingsPath);
	} catch (error) {
		if (!(error && typeof error === "object" && "code" in error && error.code === "ENOENT")) throw error;
	}

	const directory = dirname(targetPath);
	mkdirSync(directory, { recursive: true });
	const temporaryPath = join(directory, `.settings.json.tmp.${process.pid}.${randomUUID()}`);

	try {
		writeFileSync(temporaryPath, content, "utf8");
		if (mode !== undefined) chmodSync(temporaryPath, mode);
		renameSync(temporaryPath, targetPath);
	} catch (error) {
		try {
			unlinkSync(temporaryPath);
		} catch {
			// Preserve the original write error.
		}
		throw error;
	}
}
