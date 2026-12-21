import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { ValidationDecision, ValidationRisk, ValidatorConfig } from "./policy.ts";

const STATUS_KEY = "command-validator";
const USAGE = "Usage: /validator [on|off|status]";

export interface ValidatorDisplay {
	decision: ValidationDecision;
	risk: ValidationRisk;
	reason: string;
	userApproved?: boolean;
}

interface StoredValidatorDisplay extends ValidatorDisplay {
	timer?: ReturnType<typeof setTimeout>;
}

interface ValidatorRuntimeState {
	enabledOverride: boolean | undefined;
	generation: number;
	displayResults: Map<string, StoredValidatorDisplay>;
}

type RuntimeGlobal = typeof globalThis & Record<symbol, ValidatorRuntimeState | undefined>;
const runtimeGlobal = globalThis as RuntimeGlobal;
const stateKey = Symbol.for("pi-custom-extensions.command-validator.runtime");
const state =
	runtimeGlobal[stateKey] ??
	(runtimeGlobal[stateKey] = {
		enabledOverride: undefined,
		generation: 0,
		displayResults: new Map(),
	});
state.displayResults ??= new Map();

export function effectiveValidatorConfig(config: ValidatorConfig): ValidatorConfig {
	if (state.enabledOverride === undefined) return config;
	return { ...config, enabled: state.enabledOverride };
}

export function validatorIsActive(config: ValidatorConfig): boolean {
	return config.invalid || effectiveValidatorConfig(config).enabled;
}

export function validatorRuntimeGeneration(): number {
	return state.generation;
}

const DISPLAY_RESULT_TTL_MS = 5 * 60_000;

export function rememberValidatorDisplay(toolCallId: string, display: ValidatorDisplay): void {
	const previous = state.displayResults.get(toolCallId);
	if (previous?.timer) clearTimeout(previous.timer);

	const entry: StoredValidatorDisplay = { ...display };
	entry.timer = setTimeout(() => {
		if (state.displayResults.get(toolCallId) === entry) state.displayResults.delete(toolCallId);
	}, DISPLAY_RESULT_TTL_MS);
	state.displayResults.set(toolCallId, entry);
}

export function consumeValidatorDisplay(toolCallId: string): ValidatorDisplay | undefined {
	const entry = state.displayResults.get(toolCallId);
	if (!entry) return undefined;
	if (entry.timer) clearTimeout(entry.timer);
	state.displayResults.delete(toolCallId);
	return {
		decision: entry.decision,
		risk: entry.risk,
		reason: entry.reason,
		...(entry.userApproved ? { userApproved: true } : {}),
	};
}

export function setValidatorEnabled(enabled: boolean): void {
	if (state.enabledOverride === enabled) return;
	state.enabledOverride = enabled;
	state.generation++;
}

export function resetValidatorRuntime(): void {
	state.enabledOverride = undefined;
	for (const entry of state.displayResults.values()) {
		if (entry.timer) clearTimeout(entry.timer);
	}
	state.displayResults.clear();
	state.generation++;
}

export function statusText(config: ValidatorConfig): string {
	if (config.invalid) return "validator: ON (invalid configuration)";
	const effective = effectiveValidatorConfig(config);
	return `validator: ${effective.enabled ? "ON" : "OFF"}${state.enabledOverride === undefined ? "" : " (session override)"}`;
}

export function syncValidatorStatus(ctx: { ui: { setStatus?: (key: string, text: string | undefined) => void } }, config: ValidatorConfig): void {
	ctx.ui.setStatus?.(STATUS_KEY, statusText(config));
}

export function handleValidatorSessionStart(ctx: { ui: { setStatus?: (key: string, text: string | undefined) => void; notify: (message: string, type?: "info" | "warning" | "error") => void } }, config: ValidatorConfig): void {
	resetValidatorRuntime();
	syncValidatorStatus(ctx, config);
	if (config.invalid) {
		ctx.ui.notify("Command validator settings are invalid; CLI commands will be blocked.", "error");
	}
}

export function registerValidatorCommand(pi: Pick<ExtensionAPI, "registerCommand">, config: ValidatorConfig): void {
	pi.registerCommand("validator", {
		description: "Toggle the session-only AI command validator",
		handler: async (args, ctx) => {
			const action = args.trim();
			if (action !== "" && action !== "on" && action !== "off" && action !== "status") {
				ctx.ui.notify(USAGE, "error");
				return;
			}

			if (action === "status") {
				ctx.ui.notify(statusText(config), "info");
				syncValidatorStatus(ctx, config);
				return;
			}

			const effective = effectiveValidatorConfig(config).enabled;
			const desired = action === "on" ? true : action === "off" ? false : !effective;
			if (config.invalid || (desired && (!config.provider || !config.model))) {
				ctx.ui.notify("Command validator configuration is invalid; commands remain blocked.", "error");
				syncValidatorStatus(ctx, config);
				return;
			}

			setValidatorEnabled(desired);
			syncValidatorStatus(ctx, config);
			ctx.ui.notify(statusText(config), desired ? "info" : "warning");
		},
	});
}
