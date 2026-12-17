import type { GraphPresetId } from "../types/work";

export interface ObsidianGraphColorGroup {
	query: string;
	color: {
		a: number;
		rgb: number;
	};
}

export interface GraphSwatchPreview {
	id: string;
	labelPt: string;
	labelEn: string;
	hex: string;
	query: string;
}

export interface GraphPresetDefinition {
	id: GraphPresetId;
	swatches: GraphSwatchPreview[];
}

export interface GraphPresetFolders {
	worksFolder: string;
	charactersFolder: string;
	listsFolder: string;
	subscriptionsFolder: string;
}

/**
 * Converts a 6-digit hex color (e.g. "#3b82f6") to Obsidian's 24-bit integer RGB.
 */
export function hexToObsidianRgb(hex: string): number {
	const clean = hex.trim().replace(/^#/, "");
	if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0xc88a5a;
	return parseInt(clean, 16);
}

function cleanFolderPath(raw: string, fallback: string): string {
	return raw.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "") || fallback;
}

export function getGraphPresetDefinitions(
	folders: Partial<GraphPresetFolders> = {}
): Record<GraphPresetId, GraphPresetDefinition> {
	const chars = cleanFolderPath(folders.charactersFolder ?? "", "Personagens");
	const lists = cleanFolderPath(folders.listsFolder ?? "", "Listas");
	const subs = cleanFolderPath(folders.subscriptionsFolder ?? "", "Assinaturas");

	const sharedEntities: GraphSwatchPreview[] = [
		{
			id: "char-base",
			labelPt: "Personagem Base",
			labelEn: "Base Character",
			hex: "#f59e0b",
			query: `path:"${chars}" -["variante":true]`,
		},
		{
			id: "char-variant",
			labelPt: "Variante",
			labelEn: "Variant",
			hex: "#06b6d4",
			query: `path:"${chars}" ["variante":true]`,
		},
		{
			id: "lists",
			labelPt: "Listas & Ordens de Leitura",
			labelEn: "Lists & Reading Orders",
			hex: "#f97316",
			query: `path:"${lists}"`,
		},
		{
			id: "subs",
			labelPt: "Assinaturas",
			labelEn: "Subscriptions",
			hex: "#64748b",
			query: `path:"${subs}"`,
		},
	];

	return {
		"by-publisher": {
			id: "by-publisher",
			swatches: [
				...sharedEntities,
				{
					id: "dc",
					labelPt: "DC Comics",
					labelEn: "DC Comics",
					hex: "#3b82f6",
					query: `["selo_original":DC] OR ["editora":DC]`,
				},
				{
					id: "marvel",
					labelPt: "Marvel",
					labelEn: "Marvel",
					hex: "#ef4444",
					query: `["selo_original":Marvel] OR ["editora":Marvel]`,
				},
				{
					id: "indie",
					labelPt: "Image / Skybound / Vertigo / Dark Horse",
					labelEn: "Image / Skybound / Vertigo / Dark Horse",
					hex: "#10b981",
					query: `["selo_original":Image] OR ["selo_original":Skybound] OR ["selo_original":Vertigo] OR ["selo_original":"Dark Horse"]`,
				},
				{
					id: "manga",
					labelPt: "Mangás & Light Novels",
					labelEn: "Manga & Light Novels",
					hex: "#a855f7",
					query: `["tipo_obra":Manga] OR ["tipo_obra":"Light Novel"]`,
				},
				{
					id: "books",
					labelPt: "Livros",
					labelEn: "Books",
					hex: "#84cc16",
					query: `["tipo_obra":Livro]`,
				},
			],
		},
		"by-work-type": {
			id: "by-work-type",
			swatches: [
				...sharedEntities,
				{
					id: "hqs",
					labelPt: "HQs & Graphic Novels",
					labelEn: "Comics & Graphic Novels",
					hex: "#ef4444",
					query: `["tipo_obra":HQ] OR ["tipo_obra":"Graphic Novel"]`,
				},
				{
					id: "manga",
					labelPt: "Mangás & Light Novels",
					labelEn: "Manga & Light Novels",
					hex: "#a855f7",
					query: `["tipo_obra":Manga] OR ["tipo_obra":"Light Novel"]`,
				},
				{
					id: "books",
					labelPt: "Livros & Artbooks",
					labelEn: "Books & Artbooks",
					hex: "#10b981",
					query: `["tipo_obra":Livro] OR ["tipo_obra":Artbook]`,
				},
			],
		},
	};
}

/**
 * Merges a clean Ink Vault color & physics preset into an existing Obsidian graph.json object
 * without discarding unrelated user keys.
 */
export function mergeGraphConfigWithPreset(
	existing: Record<string, unknown> | null | undefined,
	presetId: GraphPresetId,
	folders: Partial<GraphPresetFolders> = {}
): Record<string, unknown> {
	const defs = getGraphPresetDefinitions(folders);
	const def = defs[presetId];
	const colorGroups: ObsidianGraphColorGroup[] = def.swatches.map((s) => ({
		query: s.query,
		color: {
			a: 1,
			rgb: hexToObsidianRgb(s.hex),
		},
	}));

	return {
		...(existing ?? {}),
		showTags: false,
		showAttachments: false,
		hideUnresolved: false,
		"collapse-color-groups": false,
		colorGroups,
		centerStrength: 0.45,
		repelStrength: 12,
		linkStrength: 1,
		linkDistance: 220,
	};
}
