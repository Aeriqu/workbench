import { Key, matchesKey, truncateToWidth } from "@earendil-works/pi-tui";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

export interface PickerItem {
	value: string;
	label: string;
	description?: string;
	searchText?: string;
}

export async function searchableSelect(
	ctx: ExtensionContext,
	title: string,
	items: PickerItem[],
	initialIndex = 0,
): Promise<string | null> {
	if (items.length === 0) return null;

	if (ctx.mode !== "tui") {
		const selected = await ctx.ui.select(title, items.map((item) => item.label));
		return items.find((item) => item.label === selected)?.value ?? null;
	}

	const result = await ctx.ui.custom<string | null>((tui, theme, _keybindings, done) => {
		let cursor = Math.max(0, Math.min(initialIndex, items.length - 1));
		let query = "";
		let cachedLines: string[] | undefined;
		const maxVisible = 12;

		function visibleItems(): PickerItem[] {
			const needle = query.trim().toLowerCase();
			if (!needle) return items;
			return items.filter((item) =>
				`${item.label} ${item.description ?? ""} ${item.searchText ?? ""}`.toLowerCase().includes(needle),
			);
		}

		function refresh(): void {
			const visible = visibleItems();
			if (visible.length === 0) cursor = 0;
			else if (cursor >= visible.length) cursor = visible.length - 1;
			cachedLines = undefined;
			tui.requestRender();
		}

		return {
			render(width: number): string[] {
				if (cachedLines) return cachedLines;

				const safeWidth = Math.max(10, width);
				const visible = visibleItems();
				const lines: string[] = [];
				const add = (line = "") => lines.push(truncateToWidth(line, safeWidth, ""));
				const border = theme.fg("accent", "─".repeat(safeWidth));

				add(border);
				add(` ${theme.fg("accent", theme.bold(title))}`);
				add(` ${theme.fg("text", `Search: ${query || "-"}`)}`);
				add();

				if (visible.length === 0) {
					add(theme.fg("warning", " No matches."));
				} else {
					const start = Math.max(0, Math.min(cursor - Math.floor(maxVisible / 2), Math.max(0, visible.length - maxVisible)));
					const end = Math.min(visible.length, start + maxVisible);

					for (let index = start; index < end; index++) {
						const item = visible[index];
						const active = index === cursor;
						const prefix = active ? theme.fg("accent", "> ") : "  ";
						const label = active ? theme.fg("accent", item.label) : theme.fg("text", item.label);
						add(`${prefix}${label}`);
						if (item.description) add(`   ${theme.fg("muted", item.description)}`);
					}

					if (visible.length > maxVisible) add(theme.fg("dim", ` ${start + 1}-${end} of ${visible.length}`));
				}

				add();
				add(theme.fg("dim", " Type to search • ↑↓ move • enter select • backspace delete • esc cancel"));
				add(border);
				cachedLines = lines;
				return lines;
			},

			invalidate(): void {
				cachedLines = undefined;
			},

			handleInput(data: string): void {
			const visible = visibleItems();
			if (matchesKey(data, Key.up)) {
				if (visible.length > 0) cursor = cursor === 0 ? visible.length - 1 : cursor - 1;
				refresh();
				return;
			}
			if (matchesKey(data, Key.down)) {
				if (visible.length > 0) cursor = cursor === visible.length - 1 ? 0 : cursor + 1;
				refresh();
				return;
			}
			if (matchesKey(data, Key.enter)) {
				done(visible[cursor]?.value ?? null);
				return;
			}
			if (matchesKey(data, Key.escape)) {
				done(null);
				return;
			}
			if (data === "\u007f" || data === "\b") {
				if (query.length > 0) {
					query = query.slice(0, -1);
					refresh();
				}
				return;
			}
			if (data.length === 1 && data >= " " && data !== "\u001b") {
				query += data;
				cursor = 0;
				refresh();
			}
			},
		};
	});

	return result ?? null;
}
