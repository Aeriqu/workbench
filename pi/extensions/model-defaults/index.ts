import { join } from "node:path";
import { getSupportedThinkingLevels } from "@earendil-works/pi-ai";
import type { ThinkingLevel } from "@earendil-works/pi-ai";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { searchableSelect, type PickerItem } from "./picker.ts";
import {
	configuredEffort,
	configuredModel,
	readSettingsObject,
	THINKING_LEVELS,
	updateSettingsFile,
	type DefaultEffort,
	type ModelReference,
} from "./config.ts";

const SETTINGS_PATH = join(getAgentDir(), "settings.json");
const PICKER_USAGE = "Usage: /default-model";

interface DefaultState {
	model?: ModelReference;
	effort?: DefaultEffort;
}

function loadState(): DefaultState {
	const settings = readSettingsObject(SETTINGS_PATH);
	return {
		model: configuredModel(settings),
		effort: configuredEffort(settings),
	};
}

function notifySettingsError(ctx: ExtensionContext, error: unknown): void {
	ctx.ui.notify(`Unable to read or write Pi settings: ${error instanceof Error ? error.message : String(error)}`, "error");
}

function modelKey(model: { provider: string; id: string }): string {
	return `${model.provider}/${model.id}`;
}

function modelLabel(model: { provider: string; id: string; name?: string }): string {
	const key = modelKey(model);
	return model.name && model.name !== model.id ? `${key} — ${model.name}` : key;
}

function availableEfforts(model: Parameters<typeof getSupportedThinkingLevels>[0]): DefaultEffort[] {
	const levels = getSupportedThinkingLevels(model).filter((level): level is DefaultEffort =>
		(THINKING_LEVELS as readonly string[]).includes(level),
	);
	return levels.length > 0 ? levels : ["off"];
}

async function pickDefaults(pi: ExtensionAPI, ctx: ExtensionContext): Promise<void> {
	if (!ctx.hasUI) {
		ctx.ui.notify("The default-model picker requires interactive UI.", "error");
		return;
	}

	const models = [...ctx.modelRegistry.getAvailable()];
	if (models.length === 0) {
		ctx.ui.notify("No authenticated models are available.", "error");
		return;
	}

	let state: DefaultState = {};
	try {
		state = loadState();
	} catch {
		// A malformed settings file is reported when the selected values are saved.
	}

	const currentDefault = state.model ? `${state.model.provider}/${state.model.model}` : undefined;
	models.sort((a, b) => {
		const aIsDefault = modelKey(a) === currentDefault;
		const bIsDefault = modelKey(b) === currentDefault;
		if (aIsDefault !== bIsDefault) return aIsDefault ? -1 : 1;
		return modelLabel(a).localeCompare(modelLabel(b));
	});

	const modelItems: PickerItem[] = models.map((model) => ({
		value: modelKey(model),
		label: modelKey(model),
		description: model.name !== model.id ? model.name : undefined,
		searchText: model.name,
	}));
	const selectedModelKey = await searchableSelect(ctx, "Choose default model", modelItems);
	if (!selectedModelKey) {
		ctx.ui.notify("Default selection cancelled.", "info");
		return;
	}
	const selectedModel = models.find((model) => modelKey(model) === selectedModelKey);
	if (!selectedModel) return;

	const efforts = availableEfforts(selectedModel);
	const currentEffort = state.effort && efforts.includes(state.effort) ? state.effort : undefined;
	const effortOptions = currentEffort
		? [currentEffort, ...efforts.filter((effort) => effort !== currentEffort)]
		: efforts;
	const selectedEffort = await searchableSelect(
		ctx,
		`Choose effort for ${modelKey(selectedModel)}`,
		effortOptions.map((effort) => ({ value: effort, label: effort })),
	);
	if (!selectedEffort) {
		ctx.ui.notify("Default selection cancelled.", "info");
		return;
	}

	try {
		if (!(await pi.setModel(selectedModel))) {
			ctx.ui.notify(`No configured authentication for ${modelKey(selectedModel)}`, "error");
			return;
		}
		updateSettingsFile(SETTINGS_PATH, (settings) => {
			settings.defaultProvider = selectedModel.provider;
			settings.defaultModel = selectedModel.id;
			settings.defaultThinkingLevel = selectedEffort;
		});
		pi.setThinkingLevel(selectedEffort as ThinkingLevel);
		ctx.ui.notify(`Defaults set: ${modelKey(selectedModel)} / ${selectedEffort}`, "info");
	} catch (error) {
		notifySettingsError(ctx, error);
	}
}

export default function modelDefaultsExtension(pi: ExtensionAPI): void {
	pi.registerCommand("default-model", {
		description: "Pick Pi's persistent default model and effort",
		handler: async (args, ctx) => {
			if (args.trim()) {
				ctx.ui.notify(PICKER_USAGE, "error");
				return;
			}
			await pickDefaults(pi, ctx);
		},
	});

	pi.on("session_start", async (event, ctx) => {
		if (event.reason !== "startup" && event.reason !== "new") return;

		let state: DefaultState;
		try {
			state = loadState();
		} catch (error) {
			notifySettingsError(ctx, error);
			return;
		}

		if (state.model) {
			const model = ctx.modelRegistry.find(state.model.provider, state.model.model);
			if (!model) {
				ctx.ui.notify(`Configured default model is unavailable: ${state.model.provider}/${state.model.model}`, "warning");
			} else if (!(await pi.setModel(model))) {
				ctx.ui.notify(`Configured default model has no authentication: ${state.model.provider}/${state.model.model}`, "warning");
			}
		}

		if (state.effort) pi.setThinkingLevel(state.effort as ThinkingLevel);
	});
}
