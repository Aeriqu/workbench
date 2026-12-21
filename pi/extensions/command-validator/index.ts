import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { formatValidatorReason } from "./gate.ts";
import { loadValidatorConfig } from "./config.ts";
import {
	consumeValidatorDisplay,
	handleValidatorSessionStart,
	registerValidatorCommand,
} from "./runtime.ts";
import { registerValidatorHandlers, type ValidatorExtensionAPI } from "./validator.ts";

export default function (pi: ExtensionAPI) {
	const config = loadValidatorConfig();

	pi.on("session_start", (_event, ctx) => {
		handleValidatorSessionStart(ctx, config);
	});

	registerValidatorCommand(pi, config);
	registerValidatorHandlers(pi as ValidatorExtensionAPI, config);

	pi.on("tool_result", (event) => {
		const display = consumeValidatorDisplay(event.toolCallId);
		if (!display) return;

		const approval = display.userApproved ? " | user approved" : "";
		const annotation = `[AI validator: ${display.decision} | risk: ${display.risk} | reason: ${formatValidatorReason(display.reason)}${approval}]`;
		let annotated = false;
		const content = event.content.map((item) => {
			if (annotated || item.type !== "text") return item;
			annotated = true;
			return { ...item, text: `${item.text}${item.text.endsWith("\n") ? "" : "\n"}${annotation}` };
		});
		if (!annotated) content.push({ type: "text", text: annotation });
		return { content };
	});
}
