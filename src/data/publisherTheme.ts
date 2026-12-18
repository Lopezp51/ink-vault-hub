import type { WorkTypeId } from "../types/work";
import { WORK_TYPES, normalizePublisherName } from "./publishersAndTypes";

export interface DynamicAccentTheme {
	accent: string;
	accentFg: string;
	label: string;
	isDynamic: boolean;
}

const PUBLISHER_COLORS: Record<string, string> = {
	DC: "#2b7de9",
	Marvel: "#e23636",
	Panini: "#e0533c",
	JBC: "#f08c2b",
	"Pipoca & Nanquim": "#d4a441",
	Image: "#22b8cf",
	Skybound: "#e67e22",
	Vertigo: "#8b5cf6",
	DarkSide: "#be123c",
	NewPOP: "#ec4899",
	Devir: "#10b981",
	Conrad: "#0ea5e9",
	"Comix Zone": "#f97316",
	"Dark Horse": "#64748b",
	"Companhia das Letras": "#c88a5a",
	Aleph: "#14b8a6",
};

function hexToRgb(hex: string): [number, number, number] {
	const clean = hex.replace("#", "").trim();
	if (clean.length !== 6) return [200, 138, 90];
	return [
		parseInt(clean.slice(0, 2), 16),
		parseInt(clean.slice(2, 4), 16),
		parseInt(clean.slice(4, 6), 16),
	];
}

/**
 * Computes WCAG-safe foreground text color (#121212 or #ffffff) on top of a hex accent.
 */
export function computeContrastForeground(hex: string): string {
	const [r, g, b] = hexToRgb(hex).map((c) => {
		const s = c / 255;
		return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
	});
	const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	return luminance > 0.34 ? "#141414" : "#ffffff";
}

export function resolveDynamicAccent(
	enabled: boolean,
	defaultAccent: string,
	workType: WorkTypeId,
	publisher: string | null
): DynamicAccentTheme {
	const fallback: DynamicAccentTheme = {
		accent: defaultAccent,
		accentFg: computeContrastForeground(defaultAccent),
		label: "",
		isDynamic: false,
	};
	if (!enabled) return fallback;

	if (publisher) {
		const norm = normalizePublisherName(publisher);
		const pubColor = PUBLISHER_COLORS[norm];
		if (pubColor) {
			return {
				accent: pubColor,
				accentFg: computeContrastForeground(pubColor),
				label: norm,
				isDynamic: true,
			};
		}
	}

	if (workType !== "all") {
		const def = WORK_TYPES.find((w) => w.id === workType);
		if (def) {
			return {
				accent: def.color,
				accentFg: computeContrastForeground(def.color),
				label: def.canonical ?? "",
				isDynamic: true,
			};
		}
	}

	return fallback;
}

export function getPublisherPreviewSwatches(): Array<{ name: string; color: string }> {
	return [
		{ name: "DC", color: PUBLISHER_COLORS.DC },
		{ name: "Marvel", color: PUBLISHER_COLORS.Marvel },
		{ name: "Mangá", color: "#c056d8" },
		{ name: "Pipoca & Nanquim", color: PUBLISHER_COLORS["Pipoca & Nanquim"] },
		{ name: "Livros", color: "#d99b38" },
		{ name: "Image", color: PUBLISHER_COLORS.Image },
	];
}
