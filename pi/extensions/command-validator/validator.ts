import { commandForTool, type CliCommand, type ValidatorConfig } from "./policy.ts";
import {
	effectiveValidatorConfig,
	rememberValidatorDisplay,
	validatorIsActive,
	validatorRuntimeGeneration,
} from "./runtime.ts";
import {
	confirmBlockedCommand,
	formatBlockReason,
	rememberPreflight,
	validateCommand,
	type ModelCompletionResponse,
	type ValidationContext,
	type ValidationResult,
	type ValidatorModelRegistry,
} from "./gate.ts";

export type { ModelCompletionResponse, ValidationContext, ValidatorModelRegistry } from "./gate.ts";
export type { ValidatorConfig } from "./policy.ts";

export interface ToolCallEvent {
	toolCallId?: string;
	toolName: string;
	input: unknown;
}

export interface UserBashEvent {
	command: string;
	cwd: string;
}

export interface ToolCallBlock {
	block: true;
	reason: string;
}

export interface UserBashBlock {
	result: {
		output: string;
		exitCode: number;
		cancelled: false;
		truncated: false;
	};
}

export type ToolCallHandler = (
	event: ToolCallEvent,
	ctx: ValidationContext,
) => Promise<ToolCallBlock | undefined>;
export type UserBashHandler = (
	event: UserBashEvent,
	ctx: ValidationContext,
) => Promise<UserBashBlock | undefined>;

export interface ValidatorExtensionAPI {
	on(event: "tool_call", handler: ToolCallHandler): void;
	on(event: "user_bash", handler: UserBashHandler): void;
}

export interface ValidatorEventHandlers {
	tool_call?: ToolCallHandler;
	user_bash?: UserBashHandler;
}

const DENIED_EXIT_CODE = 126;

export function registerValidatorHandlers(pi: ValidatorExtensionAPI, config: ValidatorConfig): void {
	pi.on("tool_call", async (event, ctx) => {
		if (!validatorIsActive(config)) return undefined;

		const command = commandForTool(event.toolName, event.input);
		if (!command) return undefined;
		if ("failure" in command) {
			return {
				block: true,
				reason: formatBlockReason(undefined, command.failure, command.tool),
			};
		}

		const generation = validatorRuntimeGeneration();
		const result = await validateCommand(command, ctx.cwd, effectiveValidatorConfig(config), ctx);
		if (generation !== validatorRuntimeGeneration()) {
			return {
				block: true,
				reason: formatBlockReason(undefined, "validator state changed during request", command.tool),
			};
		}
		if (result.verdict?.decision === "allow") {
			if (event.toolCallId) {
				rememberValidatorDisplay(event.toolCallId, result.verdict);
				rememberPreflight(event.toolCallId, command, ctx.cwd, result, generation);
			}
			return undefined;
		}

		if (await confirmBlockedCommand(command, result, ctx)) {
			if (generation !== validatorRuntimeGeneration()) {
				return {
					block: true,
					reason: formatBlockReason(undefined, "validator state changed during request", command.tool),
				};
			}
			const approved = { ...result, userApproved: true };
			if (event.toolCallId) {
				rememberValidatorDisplay(event.toolCallId, { ...result.verdict!, userApproved: true });
				rememberPreflight(event.toolCallId, command, ctx.cwd, approved, generation);
			}
			return undefined;
		}

		if (event.toolCallId && result.verdict) rememberValidatorDisplay(event.toolCallId, result.verdict);
		return {
			block: true,
			reason: formatBlockReason(result.verdict, result.failure, command.tool),
		};
	});

	pi.on("user_bash", async (event, ctx) => {
		if ((!validatorIsActive(config) || !config.validateUserCommands) && !config.invalid) return undefined;

		const command: CliCommand = { command: event.command, tool: "user_bash" };
		const generation = validatorRuntimeGeneration();
		const result = await validateCommand(command, event.cwd, config, ctx);
		if (generation !== validatorRuntimeGeneration()) {
			return {
				result: {
					output: formatBlockReason(undefined, "validator state changed during request", command.tool),
					exitCode: DENIED_EXIT_CODE,
					cancelled: false,
					truncated: false,
				},
			};
		}
		if (result.verdict?.decision === "allow") return undefined;
		if (await confirmBlockedCommand(command, result, ctx)) {
			if (generation !== validatorRuntimeGeneration()) {
				return {
					result: {
						output: formatBlockReason(undefined, "validator state changed during request", command.tool),
						exitCode: DENIED_EXIT_CODE,
						cancelled: false,
						truncated: false,
					},
				};
			}
			return undefined;
		}

		return {
			result: {
				output: formatBlockReason(result.verdict, result.failure, command.tool),
				exitCode: DENIED_EXIT_CODE,
				cancelled: false,
				truncated: false,
			},
		};
	});
}

export type { ValidationResult };
