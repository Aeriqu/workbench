import assert from "node:assert/strict";
import test from "node:test";
import {
	buildValidationPrompt,
	commandForTool,
	recentUserContext,
	parseSettingsConfig,
	parseValidatorConfig,
	parseVerdict,
	redactCommand,
} from "./policy.ts";
import { raceWithAbort } from "./request.ts";

test("parses the exact JSON verdict", () => {
	assert.deepEqual(parseVerdict('{"decision":"allow","risk":"low","reason":"read-only"}'), {
		decision: "allow",
		risk: "low",
		reason: "read-only",
	});
});

test("accepts a JSON fenced verdict but rejects prose and invalid decisions", () => {
	assert.deepEqual(parseVerdict('```json\n{"decision":"block","risk":"high","reason":"destructive"}\n```'), {
		decision: "block",
		risk: "high",
		reason: "destructive",
	});
	assert.equal(parseVerdict('Here is the verdict: {"decision":"allow","risk":"low","reason":"ok"}'), undefined);
	assert.equal(parseVerdict('{"decision":"maybe","risk":"low","reason":"unclear"}'), undefined);
	assert.equal(parseVerdict('{"decision":"allow","risk":"low"}'), undefined);
});

test("rejects verdict objects with keys beyond the required three", () => {
	assert.equal(
		parseVerdict('{"decision":"allow","risk":"low","reason":"ok","metadata":"ignored"}'),
		undefined,
	);
});

test("redacts obvious secrets without changing the command used for execution", () => {
	const command = "curl -H Authorization: Bearer-secret API_KEY=top-secret";
	assert.equal(redactCommand(command), "curl -H Authorization: [REDACTED] API_KEY=[REDACTED]");
	assert.equal(command, "curl -H Authorization: Bearer-secret API_KEY=top-secret");
	assert.equal(redactCommand("curl -H 'Authorization: Bearer top-secret'"), "curl -H 'Authorization: Bearer [REDACTED]'");
});

test("redacts compound assignment secrets without matching ordinary names", () => {
	const command = [
		"GITHUB_TOKEN=ghp_secret_suffix",
		"OPENAI_API_KEY=openai_secret_suffix",
		"AWS_SECRET_ACCESS_KEY=aws_secret_suffix",
		"DATABASE_PASSWORD=db_password_suffix",
		"SERVICE-API-KEY=hyphen_secret_suffix",
		"SECRETARY=secretary_value",
	].join(" ");
	const redacted = redactCommand(command);

	assert.doesNotMatch(redacted, /ghp_secret_suffix|openai_secret_suffix|aws_secret_suffix|db_password_suffix|hyphen_secret_suffix/);
	assert.match(redacted, /SECRETARY=secretary_value/);
});

test("redacts the whole escaped quoted secret value", () => {
	assert.equal(redactCommand(String.raw`TOKEN="abc\"def"`), "TOKEN=[REDACTED]");
});

test("redacts separate sensitive flag values and escaped assignment values", () => {
	const redacted = redactCommand(String.raw`tool --token TOP_SECRET --api-key "API SECRET" --access-token ACCESS_SECRET --password pass TOKEN=abc\ def`);
	assert.equal(redacted, "tool --token [REDACTED] --api-key [REDACTED] --access-token [REDACTED] --password [REDACTED] TOKEN=[REDACTED]");
	assert.doesNotMatch(redacted, /TOP_SECRET|API SECRET|ACCESS_SECRET|=pass(?:\s|$)|abc\\ def/);
});

test("redacts equals-form sensitive flags from the validation prompt", () => {
	const command = "gws --credentials=TOP_SECRET --token=TOKEN_SECRET --password=PASSWORD_SECRET";
	const redacted = redactCommand(command);
	assert.equal(redacted, "gws --credentials=[REDACTED] --token=[REDACTED] --password=[REDACTED]");
	assert.doesNotMatch(buildValidationPrompt(command, "/repo", "gws"), /TOP_SECRET|TOKEN_SECRET|PASSWORD_SECRET/);
	assert.equal(command, "gws --credentials=TOP_SECRET --token=TOKEN_SECRET --password=PASSWORD_SECRET");
});

test("redacts leading-dash sensitive values in commands and validation prompts", () => {
	const command = "tool --token -TOP_SECRET gws --credentials=-CREDENTIAL curl --authorization=-AUTH_SECRET";
	const redacted = redactCommand(command);
	assert.doesNotMatch(redacted, /TOP_SECRET|CREDENTIAL|AUTH_SECRET/);
	assert.doesNotMatch(buildValidationPrompt(command, "/repo", "tool"), /TOP_SECRET|CREDENTIAL|AUTH_SECRET/);
});

test("redacts unterminated sensitive values through the end of the command", () => {
	const cases = [
		['TOKEN="unterminated assignment secret', /unterminated assignment secret/],
		["TOKEN='unterminated single assignment secret", /unterminated single assignment secret/],
		['tool --token "unterminated flag secret with spaces', /unterminated flag secret with spaces/],
		["tool --password 'unterminated single flag secret", /unterminated single flag secret/],
		['curl --authorization Bearer "unterminated authorization secret', /unterminated authorization secret/],
	] as const;

	for (const [command, secret] of cases) {
		assert.doesNotMatch(redactCommand(command), secret);
		assert.doesNotMatch(buildValidationPrompt(command, "/repo", "tool"), secret);
	}
});

test("redacts malformed quoted, continuation, ANSI-C, proxy, and prefixed authorization secrets", () => {
	const cases = [
		'TOKEN="multiline secret\nwith trailing payload" sentinel',
		"TOKEN=\"unterminated secret with trailing payload",
		"TOKEN=\"unterminated secret\\",
		"TOKEN=$'ansi assignment secret' sentinel",
		"tool --token=$'ansi flag secret' sentinel",
		"TOKEN=$'unterminated ansi assignment secret with trailing payload",
		"tool --token $'unterminated ansi flag secret with trailing payload",
		"tool --token first\\\nsecond-continuation-secret sentinel",
		"TOKEN=first\\\nsecond-assignment-secret sentinel",
		"curl -H 'Proxy-Authorization: Bearer proxy-secret' sentinel",
		"HTTP_AUTHORIZATION=Bearer prefixed-bearer-secret sentinel",
		"X_AUTHORIZATION=prefixed-authorization-secret sentinel",
	] as const;

	for (const command of cases) {
		const redacted = redactCommand(command);
		assert.doesNotMatch(redacted, /multiline secret|unterminated secret|ansi (?:assignment|flag) secret|unterminated ansi (?:assignment|flag) secret|second-(?:continuation|assignment)-secret|proxy-secret|prefixed-(?:bearer|authorization)-secret/);
		assert.doesNotMatch(buildValidationPrompt(command, "/repo", "tool"), /multiline secret|unterminated secret|ansi (?:assignment|flag) secret|unterminated ansi (?:assignment|flag) secret|second-(?:continuation|assignment)-secret|proxy-secret|prefixed-(?:bearer|authorization)-secret/);
		if (command.includes(" sentinel")) assert.match(redacted, / sentinel/);
	}
});

test("redacts credential aliases, proxy authorization, and prefixed authorization", () => {
	const command = [
		"CREDENTIALS=credential_secret",
		"PRIVATE_KEY=private_secret",
		"curl -H 'Proxy-Authorization: Bearer header_secret'",
		"curl --proxy-authorization Basic flag_secret",
		"HTTP_AUTHORIZATION=Bearer prefixed_secret",
		"X_AUTHORIZATION=x_authorization_secret",
		"echo authorization-sentinel",
	].join(" ");
	const redacted = redactCommand(command);
	const prompt = buildValidationPrompt(command, "/repo", "curl");

	for (const secret of [
		"credential_secret",
		"private_secret",
		"header_secret",
		"flag_secret",
		"prefixed_secret",
		"x_authorization_secret",
	]) {
		assert.doesNotMatch(redacted, new RegExp(secret));
		assert.doesNotMatch(prompt, new RegExp(secret));
	}
	assert.match(redacted, /authorization-sentinel/);
	assert.match(prompt, /authorization-sentinel/);
});

test("keeps post-separator commands visible while redacting nested quoted values", () => {
	const cases = [
		['echo "$(printf \'TOKEN=QUOTED_SECRET\'; rm -rf /)"', "QUOTED_SECRET", "rm -rf /"],
		['curl -H "Proxy-Authorization: Bearer safe"LEAK_SECRET; echo post-header-sentinel', "LEAK_SECRET", "post-header-sentinel"],
		[String.raw`curl -H $'Proxy-Authorization: Bearer safe\'LEAK_SECRET'; echo post-ansi-sentinel`, "LEAK_SECRET", "post-ansi-sentinel"],
	] as const;

	for (const [command, secret, sentinel] of cases) {
		const redacted = redactCommand(command);
		const prompt = buildValidationPrompt(command, "/repo", "tool");
		assert.doesNotMatch(redacted, new RegExp(secret));
		assert.doesNotMatch(prompt, new RegExp(secret));
		assert.match(redacted, new RegExp(sentinel));
		assert.match(prompt, new RegExp(sentinel));
	}
});

test("does not consume a command after an empty assignment", () => {
	const command = "TOKEN= rm -rf /; echo assignment-sentinel";
	assert.equal(redactCommand(command), command);
	assert.match(buildValidationPrompt(command, "/repo", "tool"), /rm -rf \/; echo assignment-sentinel/);
});

test("redacts attached and shell-concatenated authorization headers", () => {
	const cases = [
		["curl -HProxy-Authorization:Bearer ATTACHED_HEADER_SECRET; echo attached-sentinel", "ATTACHED_HEADER_SECRET", "attached-sentinel"],
		['curl -H "Proxy-Author""ization: Bearer SPLIT_HEADER_SECRET"; echo split-sentinel', "SPLIT_HEADER_SECRET", "split-sentinel"],
	] as const;
	for (const [command, secret, sentinel] of cases) {
		const redacted = redactCommand(command);
		const prompt = buildValidationPrompt(command, "/repo", "curl");
		assert.doesNotMatch(redacted, new RegExp(secret));
		assert.doesNotMatch(prompt, new RegExp(secret));
		assert.match(redacted, new RegExp(sentinel));
		assert.match(prompt, new RegExp(sentinel));
	}
});

test("redacts command substitutions, backticks, and scheme-prefixed values", () => {
	const cases = [
		"TOKEN=$(printf COMMAND_SUBSTITUTION_SECRET); echo substitution-sentinel",
		"TOKEN=$(printf 'outer $(printf NESTED_SUBSTITUTION_SECRET)'); echo nested-sentinel",
		"TOKEN=`printf BACKTICK_SECRET`; echo backtick-sentinel",
		"tool --token Bearer FLAG_SCHEME_SECRET; echo scheme-sentinel",
		"curl --proxy-authorization Basic PROXY_FLAG_SECRET; echo proxy-flag-sentinel",
	] as const;

	for (const command of cases) {
		const redacted = redactCommand(command);
		const prompt = buildValidationPrompt(command, "/repo", "tool");
		assert.doesNotMatch(redacted, /(?:COMMAND_SUBSTITUTION|NESTED_SUBSTITUTION|BACKTICK|FLAG_SCHEME|PROXY_FLAG)_SECRET/);
		assert.doesNotMatch(prompt, /(?:COMMAND_SUBSTITUTION|NESTED_SUBSTITUTION|BACKTICK|FLAG_SCHEME|PROXY_FLAG)_SECRET/);
		assert.match(redacted, /-sentinel/);
		assert.match(prompt, /-sentinel/);
	}
});

test("redacts complete shell words across quoted, continued, ANSI-C, and malformed values", () => {
	const closed = [
		'TOKEN=safe"ADJACENT_SECRET"; echo adjacent-sentinel',
		'TOKEN="SAFE"SUFFIX_SECRET; echo suffix-sentinel',
		'TOKEN="line-one\nline-two MULTILINE_SECRET"; echo multiline-sentinel',
		"TOKEN=$'ANSI_SECRET'; echo ansi-sentinel",
	].join(" ");
	const continued = ["TOKEN=continued\\", "\nCONTINUATION_SECRET; echo continuation-sentinel"].join("");
	const malformed = [
		'TOKEN="UNTERMINATED_SECRET malformed-payload',
		"TOKEN='UNTERMINATED_SINGLE malformed-single-payload",
		"TOKEN=$'UNTERMINATED_ANSI malformed-ansi-payload",
		'TOKEN="TRAILING_BACKSLASH_SECRET\\',
	].join("; ");

	const closedRedacted = redactCommand(closed);
	const closedPrompt = buildValidationPrompt(closed, "/repo", "tool");
	const continuedRedacted = redactCommand(continued);
	const continuedPrompt = buildValidationPrompt(continued, "/repo", "tool");
	const malformedRedacted = redactCommand(malformed);
	const malformedPrompt = buildValidationPrompt(malformed, "/repo", "tool");

	for (const secret of ["ADJACENT_SECRET", "SUFFIX_SECRET", "MULTILINE_SECRET", "ANSI_SECRET"]) {
		assert.doesNotMatch(closedRedacted, new RegExp(secret));
		assert.doesNotMatch(closedPrompt, new RegExp(secret));
	}
	assert.match(closedRedacted, /adjacent-sentinel|suffix-sentinel|multiline-sentinel|ansi-sentinel/);
	assert.match(closedPrompt, /adjacent-sentinel|suffix-sentinel|multiline-sentinel|ansi-sentinel/);
	assert.doesNotMatch(continuedRedacted, /CONTINUATION_SECRET/);
	assert.doesNotMatch(continuedPrompt, /CONTINUATION_SECRET/);
	assert.match(continuedRedacted, /continuation-sentinel/);
	assert.match(continuedPrompt, /continuation-sentinel/);
	for (const secret of [
		"UNTERMINATED_SECRET",
		"malformed-payload",
		"UNTERMINATED_SINGLE",
		"malformed-single-payload",
		"UNTERMINATED_ANSI",
		"malformed-ansi-payload",
		"TRAILING_BACKSLASH_SECRET",
	]) {
		assert.doesNotMatch(malformedRedacted, new RegExp(secret));
		assert.doesNotMatch(malformedPrompt, new RegExp(secret));
	}
});

test("redacts sensitive values inside composed quoted shell words", () => {
	const cases = [
		['curl -H "Proxy-Authorization: Bearer PROXY_VALUE_SECRET"LEAK_SECRET; echo quoted-header-command', ["PROXY_VALUE_SECRET", "LEAK_SECRET"], "quoted-header-command"],
		['curl -H "Proxy-Authorization: Bearer $(printf \\"NESTED_SECRET\\")"; echo nested-header-command', ["NESTED_SECRET"], "nested-header-command"],
		[String.raw`curl -H $'Proxy-Authorization: Bearer ANSI_SECRET\'TAIL'; echo ansi-header-command`, ["ANSI_SECRET", "TAIL"], "ansi-header-command"],
		[String.raw`curl -H 'Authorization: SINGLE_SECRET\'; echo single-header-command`, ["SINGLE_SECRET"], "single-header-command"],
	] as const;

	for (const [command, secrets, sentinel] of cases) {
		const redacted = redactCommand(command);
		const prompt = buildValidationPrompt(command, "/repo", "curl");
		for (const secret of secrets) {
			assert.doesNotMatch(redacted, new RegExp(secret));
			assert.doesNotMatch(prompt, new RegExp(secret));
		}
		assert.match(redacted, new RegExp(sentinel));
		assert.match(prompt, new RegExp(sentinel));
	}
});

test("redacts separate authorization flags and bearer secrets", () => {
	const original = "curl --authorization Bearer top-secret-suffix -authorization Bearer other-secret";
	const unquoted = redactCommand(original);
	assert.equal(original, "curl --authorization Bearer top-secret-suffix -authorization Bearer other-secret");
	assert.doesNotMatch(unquoted, /top-secret-suffix|other-secret/);
	assert.match(unquoted, /--authorization Bearer \[REDACTED\]/);
	assert.match(unquoted, /-authorization Bearer \[REDACTED\]/);

	const equals = redactCommand("curl --authorization=Bearer equals-secret -authorization=Basic basic-secret");
	assert.doesNotMatch(equals, /equals-secret|basic-secret/);
	assert.match(equals, /--authorization=Bearer \[REDACTED\]/);
	assert.match(equals, /-authorization=Basic \[REDACTED\]/);

	const quoted = redactCommand(`curl --authorization 'Bearer quoted-secret-suffix'`);
	assert.doesNotMatch(quoted, /quoted-secret-suffix/);
});

test("rejects a never-settling completion when the request is aborted", async () => {
	const controller = new AbortController();
	const reason = new Error("parent aborted");
	const completion = new Promise<never>(() => {});
	setTimeout(() => controller.abort(reason), 5);

	await assert.rejects(raceWithAbort(completion, controller.signal), (error: unknown) => error === reason);
});

test("normalizes command-shaped calls for arbitrary tool names", () => {
	assert.deepEqual(commandForTool("custom-cli", { command: "npm test" }), {
		command: "npm test",
		tool: "custom-cli",
	});
	assert.deepEqual(commandForTool("custom-cli", { args: ["issue", "list all"] }), {
		command: 'custom-cli issue "list all"',
		tool: "custom-cli",
	});
	assert.deepEqual(commandForTool("another-cli", { argv: ["--json", "file name"] }), {
		command: 'another-cli --json "file name"',
		tool: "another-cli",
	});
	assert.deepEqual(commandForTool("powershell", { cmd: "Get-ChildItem" }), {
		command: "Get-ChildItem",
		tool: "powershell",
	});
	assert.deepEqual(commandForTool("script-runner", { script: "npm test" }), {
		command: "npm test",
		tool: "script-runner",
	});
	assert.deepEqual(commandForTool("runner", { command: "npm test", args: ["--watch"] }), {
		failure: "command input has both shell text and argv fields",
		tool: "runner",
	});
	assert.deepEqual(commandForTool("runner", { args: ["ok", 1] }), {
		failure: "argv input is empty or contains non-string arguments",
		tool: "runner",
	});
	assert.deepEqual(commandForTool("runner", { command: "" }), {
		failure: "command input is empty or not a string",
		tool: "runner",
	});
	assert.equal(commandForTool("read", { path: "README.md" }), undefined);
});

test("preserves command-shaped command text for execution", () => {
	const command = "  printf 'unchanged'  ";
	assert.deepEqual(commandForTool("custom-cli", { command }), { command, tool: "custom-cli" });
});

test("treats malformed and non-object settings as enabled-invalid", () => {
	assert.equal(parseSettingsConfig("{").invalid, true);
	assert.equal(parseSettingsConfig("[]").invalid, true);
	assert.equal(parseSettingsConfig("null").invalid, true);
	assert.equal(parseSettingsConfig("{}").enabled, false);
	assert.equal(parseSettingsConfig(undefined).enabled, false);
});

test("parses validator settings and defaults user command validation on", () => {
	assert.deepEqual(parseValidatorConfig({ provider: "openai", model: "gpt-5-mini" }), {
		enabled: true,
		provider: "openai",
		model: "gpt-5-mini",
		reasoningEffort: "low",
		timeoutMs: 15000,
		validateUserCommands: true,
		invalid: false,
	});
	assert.equal(parseValidatorConfig(undefined)?.enabled, false);
	assert.equal(parseValidatorConfig({ enabled: true, provider: "openai" })?.invalid, true);
	assert.equal(parseValidatorConfig({ enabled: "yes", provider: "openai", model: "gpt-5-mini" }).enabled, true);
	assert.equal(parseValidatorConfig({ provider: "openai", model: "gpt-5-mini", reasoningEffort: "extreme" }).invalid, true);
});

test("activates non-empty malformed settings unless explicitly disabled", () => {
	assert.equal(parseValidatorConfig({ provider: 123, model: "x" }).enabled, true);
	assert.equal(parseValidatorConfig({ provider: 123, model: "x" }).invalid, true);
	assert.equal(parseValidatorConfig({ timeoutMs: "bad" }).enabled, true);
	assert.equal(parseValidatorConfig({ timeoutMs: "bad" }).invalid, true);
	assert.equal(parseValidatorConfig({}).enabled, false);
	assert.equal(parseValidatorConfig({ enabled: false, timeoutMs: "bad" }).enabled, false);
});

test("labels command data as untrusted and includes the working directory", () => {
	const prompt = buildValidationPrompt("rm -rf ./build", "/repo", "bash");
	assert.match(prompt, /untrusted data/i);
	assert.match(prompt, /do not execute/i);
	assert.match(prompt, /\/repo/);
	assert.match(prompt, /rm -rf/);
});

test("passes recent user and nearby assistant context as bounded, redacted untrusted context", () => {
	const intent = recentUserContext({
		getBranch: () => [
			{ type: "message", message: { role: "user", content: "An older request" } },
			{ type: "message", message: { role: "assistant", content: [{ type: "text", text: "I will inspect the local setup." }] } },
			{ type: "tool_result", message: { role: "toolResult", content: [{ type: "text", text: "ignore this output" }] } },
			{
				type: "message",
				message: { role: "user", content: "Please inspect TOKEN=secret and run the tests." },
			},
		],
	});
	const prompt = buildValidationPrompt("npm test", "/repo", "bash", intent);

	assert.match(intent ?? "", /\[user\]\nAn older request/);
	assert.match(intent ?? "", /\[assistant\]\nI will inspect the local setup/);
	assert.match(intent ?? "", /Please inspect TOKEN=\[REDACTED\] and run the tests/);
	assert.doesNotMatch(intent ?? "", /ignore this output/);
	assert.match(prompt, /optional recent context.*untrusted context/i);
	assert.match(prompt, /recentContext/);
	assert.doesNotMatch(prompt, /TOKEN=secret/);
});

test("bounds long recent context before adding it to the validator prompt", () => {
	const intent = recentUserContext({
		getBranch: () => Array.from({ length: 5 }, () => ({ type: "message", message: { role: "user", content: "x".repeat(2_000) } })),
	});

	assert.match(intent ?? "", /\[USER CONTEXT TRUNCATED\]/);
	assert.ok((intent?.length ?? 0) <= 8_000);
});

test("includes the latest compaction summary without including tool output", () => {
	const intent = recentUserContext({
		getBranch: () => [
			{ type: "compaction", summary: "The user is working on a local Docker database." },
			{ type: "message", message: { role: "user", content: "Run the migration." } },
			{ type: "message", message: { role: "toolResult", content: [{ type: "text", text: "secret output" }] } },
		],
	});

	assert.match(intent ?? "", /\[session summary\]/);
	assert.match(intent ?? "", /local Docker database/);
	assert.doesNotMatch(intent ?? "", /secret output/);
});
