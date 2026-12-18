import type {
	CoverShowcaseItem,
	ResolvedVariantCover,
	VariantCoverEntry,
	WorkRecord,
} from "../types/work";

export const VARIANT_COVER_TYPES = [
	"Capa Variante",
	"Capa B",
	"Capa C",
	"1:10 Incentive",
	"1:25 Incentive",
	"1:50 Incentive",
	"1:100 Incentive",
	"Exclusiva",
	"Virgin",
	"Foil",
	"Sketch",
	"Connecting",
	"Wraparound",
] as const;

function asTrimmedString(val: unknown): string {
	if (typeof val === "string") return val.trim();
	if (typeof val === "number" && Number.isFinite(val)) return String(val);
	return "";
}

export function stripCoverWikilink(raw: string): string {
	return raw
		.trim()
		.replace(/^!\[\[/, "")
		.replace(/^\[\[/, "")
		.replace(/\]\]$/, "")
		.split("|")[0]
		.trim();
}

export function normalizeVariantPathKey(rawPath: string): string {
	return stripCoverWikilink(rawPath).replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
}

function firstStringFromRecord(rec: Record<string, unknown>, keys: string[]): string {
	for (const k of keys) {
		const s = asTrimmedString(rec[k]);
		if (s) return s;
	}
	return "";
}

/**
 * Parses `capas_variantes` / `variant_covers` from YAML frontmatter.
 * Accepts both structured objects ({ path, rotulo, artista, tipo } + EN aliases)
 * and simple string paths, deduplicating by normalized path.
 */
export function normalizeVariantCovers(raw: unknown): VariantCoverEntry[] {
	if (!raw) return [];
	const items = Array.isArray(raw) ? raw : [raw];
	const seen = new Set<string>();
	const result: VariantCoverEntry[] = [];

	for (const item of items) {
		let entry: VariantCoverEntry | null = null;
		if (typeof item === "string") {
			const cleanPath = stripCoverWikilink(item);
			if (cleanPath) {
				entry = { path: cleanPath, rotulo: "", artista: "", tipo: "" };
			}
		} else if (item && typeof item === "object" && !Array.isArray(item)) {
			const rec = item as Record<string, unknown>;
			const rawPath = firstStringFromRecord(rec, [
				"path",
				"caminho",
				"cover",
				"capa",
				"imagem",
				"image",
				"url",
			]);
			const cleanPath = stripCoverWikilink(rawPath);
			if (cleanPath) {
				entry = {
					path: cleanPath,
					rotulo: firstStringFromRecord(rec, ["rotulo", "rótulo", "label", "titulo", "title", "nome"]),
					artista: firstStringFromRecord(rec, ["artista", "artist", "capa_artista", "cover_artist"]),
					tipo: firstStringFromRecord(rec, ["tipo", "type", "ratio", "edicao", "edition"]),
				};
			}
		}

		if (!entry) continue;
		const key = normalizeVariantPathKey(entry.path);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		result.push(entry);
	}

	return result;
}

/**
 * Produces clean minimal YAML objects for `capas_variantes`, omitting empty optional fields.
 */
export function serializeVariantCoversForYaml(
	entries: VariantCoverEntry[]
): Array<Record<string, string>> {
	const seen = new Set<string>();
	const out: Array<Record<string, string>> = [];

	for (const entry of entries) {
		const path = stripCoverWikilink(entry.path);
		if (!path) continue;
		const key = normalizeVariantPathKey(path);
		if (seen.has(key)) continue;
		seen.add(key);

		const obj: Record<string, string> = { path };
		const rotulo = entry.rotulo.trim();
		const artista = entry.artista.trim();
		const tipo = entry.tipo.trim();
		if (rotulo) obj.rotulo = rotulo;
		if (artista) obj.artista = artista;
		if (tipo) obj.tipo = tipo;
		out.push(obj);
	}

	return out;
}

/**
 * Formats a concise human-readable label for a variant cover.
 */
export function formatVariantCoverLabel(
	entry: Pick<VariantCoverEntry, "path" | "rotulo" | "artista" | "tipo">,
	fallbackIndex?: number
): string {
	if (entry.rotulo.trim()) return entry.rotulo.trim();
	const parts = [entry.tipo.trim(), entry.artista.trim()].filter(Boolean);
	if (parts.length > 0) return parts.join(" — ");
	if (typeof fallbackIndex === "number") {
		return `Variante ${fallbackIndex + 1}`;
	}
	const fileName = entry.path.split(/[\\/]/).pop() ?? entry.path;
	return fileName.replace(/\.[^.]+$/, "") || "Capa Variante";
}

/**
 * Resolves which cover path should be displayed as the active cover.
 * If `capaAtiva` matches one of `variants`, that variant is active.
 * Otherwise, falls back to the main `cover` (or first variant if `cover` is empty).
 */
export function resolveActiveCoverSelection<T extends VariantCoverEntry>(
	primaryCover: string,
	capaAtiva: string,
	variants: T[]
): { activePath: string; activeVariant: T | null } {
	const cleanPrimary = stripCoverWikilink(primaryCover);
	const activeKey = normalizeVariantPathKey(capaAtiva);

	if (activeKey) {
		const matched = variants.find((v) => normalizeVariantPathKey(v.path) === activeKey) ?? null;
		if (matched) {
			return { activePath: matched.path, activeVariant: matched };
		}
		if (cleanPrimary && normalizeVariantPathKey(cleanPrimary) === activeKey) {
			return { activePath: cleanPrimary, activeVariant: null };
		}
	}

	if (cleanPrimary) {
		return { activePath: cleanPrimary, activeVariant: null };
	}

	if (variants.length > 0) {
		return { activePath: variants[0].path, activeVariant: variants[0] };
	}

	return { activePath: "", activeVariant: null };
}

/**
 * Builds the ordered list of all displayable covers for a work (Main Cover + Variants)
 * for the cover switcher strip, cover manager grid, and fullscreen Carousel Lightbox.
 */
export function buildCoverShowcaseItems(
	work: Pick<
		WorkRecord,
		"cover" | "primaryCoverUrl" | "capaAtiva" | "variantCovers" | "activeVariantCover"
	>,
	primaryLabel = "Capa Principal"
): CoverShowcaseItem[] {
	const items: CoverShowcaseItem[] = [];
	const activeVariantKey = work.activeVariantCover
		? normalizeVariantPathKey(work.activeVariantCover.path)
		: "";

	if (work.cover && work.primaryCoverUrl) {
		items.push({
			id: "primary",
			path: work.cover,
			url: work.primaryCoverUrl,
			label: primaryLabel,
			artist: "",
			type: "",
			isPrimary: true,
			isActive: !activeVariantKey,
		});
	}

	work.variantCovers.forEach((variant: ResolvedVariantCover, index: number) => {
		if (!variant.url) return;
		const vKey = normalizeVariantPathKey(variant.path);
		const isActive = activeVariantKey
			? vKey === activeVariantKey
			: items.length === 0 && index === 0;
		items.push({
			id: `variant:${variant.path}`,
			path: variant.path,
			url: variant.url,
			label: formatVariantCoverLabel(variant, index),
			artist: variant.artista,
			type: variant.tipo,
			isPrimary: false,
			isActive,
		});
	});

	return items;
}

export function upsertVariantCover(
	variants: VariantCoverEntry[],
	nextEntry: VariantCoverEntry
): VariantCoverEntry[] {
	const cleanPath = stripCoverWikilink(nextEntry.path);
	if (!cleanPath) return [...variants];
	const targetKey = normalizeVariantPathKey(cleanPath);
	const sanitized: VariantCoverEntry = {
		path: cleanPath,
		rotulo: nextEntry.rotulo.trim(),
		artista: nextEntry.artista.trim(),
		tipo: nextEntry.tipo.trim(),
	};

	const idx = variants.findIndex((v) => normalizeVariantPathKey(v.path) === targetKey);
	if (idx >= 0) {
		const copy = [...variants];
		copy[idx] = sanitized;
		return copy;
	}
	return [...variants, sanitized];
}

export function updateVariantCoverMeta(
	variants: VariantCoverEntry[],
	targetPath: string,
	patch: Partial<Pick<VariantCoverEntry, "rotulo" | "artista" | "tipo">>
): VariantCoverEntry[] {
	const targetKey = normalizeVariantPathKey(targetPath);
	return variants.map((v) => {
		if (normalizeVariantPathKey(v.path) !== targetKey) return v;
		return {
			...v,
			rotulo: patch.rotulo !== undefined ? patch.rotulo.trim() : v.rotulo,
			artista: patch.artista !== undefined ? patch.artista.trim() : v.artista,
			tipo: patch.tipo !== undefined ? patch.tipo.trim() : v.tipo,
		};
	});
}

export function removeVariantCoverFromList(
	variants: VariantCoverEntry[],
	capaAtiva: string,
	pathToRemove: string
): { capasVariantes: VariantCoverEntry[]; capaAtiva: string } {
	const removeKey = normalizeVariantPathKey(pathToRemove);
	const nextVariants = variants.filter((v) => normalizeVariantPathKey(v.path) !== removeKey);
	const nextActive =
		capaAtiva && normalizeVariantPathKey(capaAtiva) === removeKey ? "" : capaAtiva;
	return {
		capasVariantes: nextVariants,
		capaAtiva: nextActive,
	};
}

export function workHasVariantFlagOrCovers(
	work: Pick<WorkRecord, "capaVariante" | "capasVariantes">
): boolean {
	return Boolean(work.capaVariante || work.capasVariantes.length > 0);
}

export function countWorkCovers(work: Pick<WorkRecord, "cover" | "capasVariantes">): number {
	return (work.cover.trim() ? 1 : 0) + work.capasVariantes.length;
}
