/**
 * Host-side GitHub CLI tool.
 *
 * This is intentionally separate from pi-sandbox: macOS keychain-backed
 * gh authentication cannot be used from a Seatbelt sandbox. The tool accepts
 * argv only (never shell text), keeps credentials out of the child
 * environment, and refuses commands whose purpose is to print credentials.
 */

import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import type { ExtensionAPI, AgentToolResult, ToolDefinition } from "@earendil-works/pi-coding-agent";
import {
	DEFAULT_MAX_BYTES,
	DEFAULT_MAX_LINES,
	formatSize,
	truncateHead,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { loadValidatorConfig } from "../command-validator/config.ts";
import {
	executeWithValidation,
	formatBlockReason,
	validationAllowsExecution,
	type ValidationContext,
} from "../command-validator/gate.ts";
import type { ValidatorConfig } from "../command-validator/policy.ts";
import { commandFromArgv } from "../command-validator/policy.ts";

const GhParams = Type.Object({
	args: Type.Array(Type.String(), {
		minItems: 1,
		description: "Individual gh arguments, excluding the leading `gh` (for example [\"api\", \"user\"]).",
	}),
});

const GH_TIMEOUT_MS = 120_000;
const VALIDATOR_CONFIG = loadValidatorConfig();

export interface GhCommandResult {
	stdout: string;
	stderr: string;
	exitCode: number;
	killed: boolean;
}

export interface GhDetails {
	args: string[];
	exitCode: number;
	killed: boolean;
	truncated: boolean;
}

export interface GhToolOptions {
	config?: ValidatorConfig;
	execute?: (args: string[], cwd: string, signal: AbortSignal | undefined) => Promise<GhCommandResult>;
	spawnProcess?: typeof spawn;
}

// GIT_CONFIG_GLOBAL is intentionally omitted: an arbitrary Git config can select executable helpers such as core.sshCommand.
const SAFE_ENVIRONMENT_KEYS = [
	"HOME",
	"USER",
	"LOGNAME",
	"TMPDIR",
	"LANG",
	"LC_ALL",
	"LC_CTYPE",
	"TERM",
	"SSH_AUTH_SOCK",
	"GH_CONFIG_DIR",
	"GH_HOST",
	"GH_REPO",
	"XDG_CONFIG_HOME",
	"XDG_DATA_HOME",
	"GIT_CONFIG_NOSYSTEM",
] as const;

function findGhBinary(): string {
	for (const candidate of ["/opt/homebrew/bin/gh", "/usr/local/bin/gh", "/usr/bin/gh"]) {
		if (existsSync(candidate)) return candidate;
	}
	return "gh";
}

function buildChildEnvironment(): NodeJS.ProcessEnv {
	const environment: NodeJS.ProcessEnv = {
		// Keep command lookup deterministic and exclude project-controlled PATH
		// entries where possible. The fallback binary still works on other hosts.
		PATH: "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
		GH_PAGER: "cat",
		PAGER: "cat",
		GIT_PAGER: "cat",
		GIT_TERMINAL_PROMPT: "0",
		GH_PROMPT_DISABLED: "1",
	};

	for (const key of SAFE_ENVIRONMENT_KEYS) {
		const value = process.env[key];
		if (value !== undefined) environment[key] = value;
	}

	return environment;
}

function blockedCredentialCommand(args: string[]): string | undefined {
	const authIndex = args.indexOf("auth");
	if (authIndex >= 0 && args[authIndex + 1] === "token") {
		return "gh auth token is blocked because it would expose the GitHub credential to the agent";
	}

	if (
		authIndex >= 0 &&
		args[authIndex + 1] === "status" &&
		args
			.slice(authIndex + 2)
			.some(
				(arg) =>
					arg === "-t" ||
					arg.startsWith("-t=") ||
					arg === "--show-token" ||
					arg.startsWith("--show-token="),
			)
	) {
		return "gh auth status --show-token is blocked because it would expose the GitHub credential to the agent";
	}

	if (args.some((arg) => arg === "--with-token" || arg.startsWith("--with-token="))) {
		return "gh commands that accept a raw credential via --with-token are blocked";
	}

	return undefined;
}

async function executeGh(
	args: string[],
	cwd: string,
	signal: AbortSignal | undefined,
	spawnProcess: typeof spawn = spawn,
): Promise<GhCommandResult> {
	return new Promise((resolve, reject) => {
		const child = spawnProcess(findGhBinary(), args, {
			cwd,
			env: buildChildEnvironment(),
			shell: false,
			stdio: ["ignore", "pipe", "pipe"],
		});

		let stdout = "";
		let stderr = "";
		let killed = false;

		const kill = () => {
			if (killed) return;
			killed = true;
			child.kill("SIGTERM");
		};
		const timeout = setTimeout(() => kill(), GH_TIMEOUT_MS);

		if (signal?.aborted) kill();
		else signal?.addEventListener("abort", kill, { once: true });

		child.stdout?.on("data", (chunk: Buffer) => {
			stdout += chunk.toString();
		});
		child.stderr?.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.once("error", (error) => {
			clearTimeout(timeout);
			reject(error);
		});
		child.once("close", (code) => {
			clearTimeout(timeout);
			signal?.removeEventListener("abort", kill);
			resolve({ stdout, stderr, exitCode: code ?? 1, killed });
		});
	});
}

function makeResult(
	args: string[],
	stdout: string,
	stderr: string,
	exitCode: number,
	killed: boolean,
): AgentToolResult<GhDetails> {
	const sections = [stdout.trimEnd(), stderr.trimEnd()].filter(Boolean);
	const combined = sections.join("\n");
	const truncation = truncateHead(combined || "(no output)", {
		maxBytes: DEFAULT_MAX_BYTES,
		maxLines: DEFAULT_MAX_LINES,
	});

	let text = truncation.content || "(no output)";
	if (truncation.truncated) {
		text += `\n\n[Output truncated at ${formatSize(DEFAULT_MAX_BYTES)} or ${DEFAULT_MAX_LINES} lines.]`;
	}

	return {
		content: [{ type: "text", text }],
		details: { args, exitCode, killed, truncated: truncation.truncated },
	};
}

export function createGhTool(options: GhToolOptions = {}): ToolDefinition<typeof GhParams, GhDetails> {
	const config = options.config ?? VALIDATOR_CONFIG;
	const execute = options.execute ?? ((args, cwd, signal) => executeGh(args, cwd, signal, options.spawnProcess));

	return {
		name: "gh",
		label: "GitHub CLI",
		description:
			"Run a GitHub CLI command on the host using individual argv elements. Use this for GitHub operations that need the user's host authentication, including macOS keychain-backed auth. This is not run through pi-sandbox; the separate command reviewer remains the approval boundary. Never use gh auth token or --show-token: credential-printing commands are blocked.",
		promptSnippet: "Run an authenticated GitHub CLI command with argv-only execution",
		promptGuidelines: [
			"Use gh for GitHub operations that need host-side authentication instead of putting shell syntax in bash.",
			"Pass gh arguments as an array of separate strings; do not include the leading gh or shell operators.",
			"Do not use gh auth token, --show-token, or --with-token; credential-printing/input commands are blocked.",
		],
		parameters: GhParams,
		executionMode: "sequential",
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const args = [...params.args];
			const blocked = blockedCredentialCommand(args);
			if (blocked) {
				return {
					content: [{ type: "text", text: `Blocked: ${blocked}` }],
					details: { args, exitCode: 2, killed: false, truncated: false },
				};
			}

			const command = commandFromArgv("gh", args);
			try {
				const gated = await executeWithValidation(
					_toolCallId,
					command,
					ctx.cwd,
					config,
					{ cwd: ctx.cwd, signal, modelRegistry: ctx.modelRegistry, sessionManager: ctx.sessionManager, ui: ctx.ui } as ValidationContext,
					async () => execute(args, ctx.cwd, signal),
				);
				if (!validationAllowsExecution(gated.validation)) {
					return {
						content: [{ type: "text", text: formatBlockReason(gated.validation.verdict, gated.validation.failure, command.tool) }],
						details: { args, exitCode: 126, killed: false, truncated: false },
					};
				}

				const result = gated.value!;
				return makeResult(
					args,
					result.stdout,
					result.stderr,
					result.exitCode,
					result.killed,
				);
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				return {
					content: [{ type: "text", text: `gh failed to start: ${message}` }],
					details: { args, exitCode: 1, killed: false, truncated: false }
				};
			}
		},
	};
}

export default function (pi: ExtensionAPI) {
	pi.registerTool(createGhTool());
}
