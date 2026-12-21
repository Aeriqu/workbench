import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { invalidValidatorConfig, parseSettingsConfig, type ValidatorConfig } from "./policy.ts";

const SETTINGS_FILE = join(getAgentDir(), "settings.json");

export function loadValidatorConfig(): ValidatorConfig {
	try {
		return parseSettingsConfig(readFileSync(SETTINGS_FILE, "utf8"));
	} catch (error) {
		if (isMissingFileError(error)) return parseSettingsConfig(undefined);
		return invalidValidatorConfig();
	}
}

function isMissingFileError(error: unknown): boolean {
	return error instanceof Error && "code" in error && error.code === "ENOENT";
}
