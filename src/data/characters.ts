import type {
	CharacterEditableFields,
	CharacterRecord,
	WorkRecord,
	WorkTypeId,
} from "../types/work";
import type { AssetResolver, VaultFileMeta } from "./frontmatterNormalizer";
import { normalizePublisherName } from "./publishersAndTypes";

export interface ParsedCharacterSyntax {
	nome: string;
	isVariant: boolean;
	baseName: string;
	variantTag: string;
}

export interface CharacterVariantSummary {
	nome: string;
	linhaVariante: string;
	universo: string;
	terra: string;
	record: CharacterRecord | null;
	works: WorkRecord[];
	workCount: number;
	readCount: number;
	ownedCount: number;
	previewCoverUrl: string | null;
}

export interface CharacterBaseGroup {
	nome: string;
	key: string;
	record: CharacterRecord | null;
	editora: string;
	afiliacao: string[];
	descricao: string;
	directWorks: WorkRecord[];
	allWorks: WorkRecord[]; // directWorks + unique variant works
	variants: CharacterVariantSummary[];
	totalWorks: number;
	readCount: number;
	ownedCount: number;
	avgRating: number | null;
	publishers: string[];
	workTypeIds: Array<Exclude<WorkTypeId, "all">>;
	previewCoverUrl: string | null;
}

export function stripCharacterLink(raw: string): string {
	let s = raw.trim();
	const wiki = s.match(/^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$/);
	if (wiki) s = wiki[1];
	const slash = s.lastIndexOf("/");
	if (slash >= 0) s = s.slice(slash + 1);
	return s.replace(/\.md$/i, "").trim();
}

export function normalizeCharacterKey(raw: string): string {
	return stripCharacterLink(raw)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();
}

export function toCharacterWikilink(rawName: string): string {
	const clean = stripCharacterLink(rawName);
	return clean ? `[[${clean}]]` : "";
}

/**
 * Parses "<Base Name> (<Variant Tag>)" syntax, e.g.:
 *   "Mulher-Maravilha (Absolute)" -> base="Mulher-Maravilha", variantTag="Absolute", isVariant=true
 *   "Batman" -> base="", variantTag="", isVariant=false
 */
export function parseCharacterVariantSyntax(rawName: string): ParsedCharacterSyntax {
	const nome = stripCharacterLink(rawName);
	const match = nome.match(/^(.+?)\s*\(([^()]+)\)\s*$/);
	if (match) {
		const baseName = match[1].trim();
		const variantTag = match[2].trim();
		if (baseName && variantTag) {
			return {
				nome,
				isVariant: true,
				baseName,
				variantTag,
			};
		}
	}
	return {
		nome,
		isVariant: false,
		baseName: "",
		variantTag: "",
	};
}

function asStr(val: unknown): string {
	if (typeof val === "string") return val.trim();
	if (typeof val === "number" && Number.isFinite(val)) return String(val);
	return "";
}

function asStrArr(val: unknown): string[] {
	if (Array.isArray(val)) {
		return val
			.map((v) => asStr(v))
			.filter(Boolean)
			.filter((v, i, a) => a.indexOf(v) === i);
	}
	if (typeof val === "string") {
		const s = val.trim();
		if (!s) return [];
		return s
			.split(",")
			.map((x) => x.trim())
			.filter(Boolean);
	}
	return [];
}

function asBool(val: unknown): boolean {
	if (typeof val === "boolean") return val;
	if (typeof val === "string") {
		const lower = val.trim().toLowerCase();
		return lower === "true" || lower === "sim" || lower === "yes" || lower === "1";
	}
	return false;
}

export function normalizeCharacterFromFrontmatter(
	fm: Record<string, unknown>,
	meta: VaultFileMeta,
	resolveAsset?: AssetResolver
): CharacterRecord {
	const rawName = asStr(fm.nome ?? fm.name ?? fm.titulo ?? fm.title) || meta.basename;
	const parsed = parseCharacterVariantSyntax(rawName);

	const rawBase = stripCharacterLink(asStr(fm.personagem_base ?? fm.base_character ?? ""));
	const variante =
		fm.variante !== undefined || fm.is_variant !== undefined
			? asBool(fm.variante ?? fm.is_variant)
			: Boolean(rawBase) || parsed.isVariant;
	const personagemBase = variante ? rawBase || parsed.baseName : "";
	const linhaVariante =
		asStr(fm.linha_variante ?? fm.variant_line ?? "") || (variante ? parsed.variantTag : "");
	const universo = asStr(fm.universo ?? fm.universe ?? "");
	const terra = asStr(fm.terra ?? fm.earth ?? "");
	const editoraRaw = asStr(fm.editora ?? fm.publisher ?? fm.selo ?? "");
	const editora = editoraRaw ? normalizePublisherName(editoraRaw) : "";
	const afiliacao = asStrArr(fm.afiliacao ?? fm.affiliation ?? fm.equipes ?? fm.teams);
	const avatar = asStr(fm.avatar ?? fm.cover ?? fm.imagem ?? "");
	const descricao = asStr(fm.descricao ?? fm.description ?? fm.notas ?? "");

	const avatarUrl = avatar && resolveAsset ? resolveAsset(avatar, meta.path) : null;

	return {
		filePath: meta.path,
		fileName: `${meta.basename}.md`,
		mtime: meta.mtime,
		nome: rawName,
		variante,
		personagemBase,
		linhaVariante,
		universo,
		terra,
		editora,
		afiliacao,
		avatar,
		avatarUrl,
		descricao,
	};
}

export function buildCharacterFrontmatter(
	fields: CharacterEditableFields
): Record<string, unknown> {
	const out: Record<string, unknown> = {
		type: "personagem",
		nome: fields.nome.trim(),
		variante: Boolean(fields.variante),
	};

	const setStr = (k: string, v: string) => {
		const s = v.trim();
		if (s) out[k] = s;
	};

	if (fields.variante && fields.personagemBase.trim()) {
		out.personagem_base = toCharacterWikilink(fields.personagemBase);
		setStr("linha_variante", fields.linhaVariante);
	}
	setStr("universo", fields.universo);
	setStr("terra", fields.terra);
	if (fields.editora.trim()) {
		out.editora = normalizePublisherName(fields.editora);
	}
	const cleanAff = fields.afiliacao.map((s) => s.trim()).filter(Boolean);
	if (cleanAff.length > 0) out.afiliacao = cleanAff;
	setStr("avatar", fields.avatar);
	setStr("descricao", fields.descricao);

	return out;
}

function isOwnedWork(w: WorkRecord): boolean {
	return (
		w.posse === "Na Estante" ||
		w.posse === "Emprestado (Peguei)" ||
		w.posse === "Emprestado (Emprestei)"
	);
}

function pickBestCover(works: WorkRecord[]): string | null {
	const withCover = works.filter((w) => Boolean(w.coverUrl));
	if (withCover.length === 0) return null;
	const fav = withCover.find((w) => w.favorito);
	if (fav?.coverUrl) return fav.coverUrl;
	return withCover[0].coverUrl;
}

/**
 * Groups Base Characters with their linked Variants and computes work metrics.
 * Includes both explicit Personagens/*.md records AND characters referenced only in works.
 */
export function buildCharacterGroups(
	characters: CharacterRecord[],
	works: WorkRecord[]
): CharacterBaseGroup[] {
	const recordByKey = new Map<string, CharacterRecord>();
	for (const rec of characters) {
		const k = normalizeCharacterKey(rec.nome);
		if (k && !recordByKey.has(k)) recordByKey.set(k, rec);
	}

	// Map each character key to the works referencing it
	const worksByCharKey = new Map<string, WorkRecord[]>();
	const displayNameByKey = new Map<string, string>();

	for (const rec of characters) {
		const k = normalizeCharacterKey(rec.nome);
		if (k) displayNameByKey.set(k, rec.nome);
	}

	for (const w of works) {
		for (const rawChar of w.personagens) {
			const clean = stripCharacterLink(rawChar);
			const key = normalizeCharacterKey(clean);
			if (!key) continue;
			if (!displayNameByKey.has(key)) displayNameByKey.set(key, clean);
			const bucket = worksByCharKey.get(key) ?? [];
			bucket.push(w);
			worksByCharKey.set(key, bucket);
		}
	}

	// Collect all unique base keys and attach variants to their base
	const baseKeys = new Set<string>();
	const variantsByBaseKey = new Map<string, string[]>();

	const allKeys = new Set<string>([...recordByKey.keys(), ...worksByCharKey.keys()]);
	for (const key of allKeys) {
		const rec = recordByKey.get(key) ?? null;
		const displayName = rec?.nome ?? displayNameByKey.get(key) ?? key;
		const parsed = parseCharacterVariantSyntax(displayName);
		const isVar = rec ? rec.variante : parsed.isVariant;
		const baseName = rec?.personagemBase || parsed.baseName;

		if (isVar && baseName) {
			const bKey = normalizeCharacterKey(baseName);
			baseKeys.add(bKey);
			if (!displayNameByKey.has(bKey)) displayNameByKey.set(bKey, baseName);
			const list = variantsByBaseKey.get(bKey) ?? [];
			if (!list.includes(key)) list.push(key);
			variantsByBaseKey.set(bKey, list);
		} else {
			baseKeys.add(key);
		}
	}

	const groups: CharacterBaseGroup[] = [];

	for (const bKey of baseKeys) {
		const baseRec = recordByKey.get(bKey) ?? null;
		const baseName = baseRec?.nome ?? displayNameByKey.get(bKey) ?? bKey;
		const directWorks = worksByCharKey.get(bKey) ?? [];

		const variantKeys = variantsByBaseKey.get(bKey) ?? [];
		const variants: CharacterVariantSummary[] = variantKeys
			.map((vKey) => {
				const vRec = recordByKey.get(vKey) ?? null;
				const vName = vRec?.nome ?? displayNameByKey.get(vKey) ?? vKey;
				const parsed = parseCharacterVariantSyntax(vName);
				const vWorks = worksByCharKey.get(vKey) ?? [];
				return {
					nome: vName,
					linhaVariante: vRec?.linhaVariante || parsed.variantTag || vName,
					universo: vRec?.universo || "",
					terra: vRec?.terra || "",
					record: vRec,
					works: vWorks,
					workCount: vWorks.length,
					readCount: vWorks.filter((w) => w.statusLeitura === "Lido").length,
					ownedCount: vWorks.filter(isOwnedWork).length,
					previewCoverUrl: vRec?.avatarUrl ?? pickBestCover(vWorks),
				};
			})
			.sort((a, b) => b.workCount - a.workCount || a.nome.localeCompare(b.nome, "pt-BR"));

		// Deduplicate allWorks across direct + variants
		const seenWorkPaths = new Set<string>();
		const allWorks: WorkRecord[] = [];
		for (const w of directWorks) {
			if (!seenWorkPaths.has(w.filePath)) {
				seenWorkPaths.add(w.filePath);
				allWorks.push(w);
			}
		}
		for (const v of variants) {
			for (const w of v.works) {
				if (!seenWorkPaths.has(w.filePath)) {
					seenWorkPaths.add(w.filePath);
					allWorks.push(w);
				}
			}
		}

		const rated = allWorks.filter((w) => w.nota !== null);
		const avgRating =
			rated.length > 0
				? Math.round(
						(rated.reduce((sum, w) => sum + (w.nota ?? 0), 0) / rated.length) * 10
					) / 10
				: null;

		const pubSet = new Set<string>();
		if (baseRec?.editora) pubSet.add(baseRec.editora);
		for (const v of variants) {
			if (v.record?.editora) pubSet.add(v.record.editora);
		}
		for (const w of allWorks) {
			for (const p of w.allPublishers) pubSet.add(p);
		}

		const typeSet = new Set<Exclude<WorkTypeId, "all">>();
		for (const w of allWorks) typeSet.add(w.workTypeId);

		groups.push({
			nome: baseName,
			key: bKey,
			record: baseRec,
			editora: baseRec?.editora || [...pubSet][0] || "",
			afiliacao: baseRec?.afiliacao ?? [],
			descricao: baseRec?.descricao ?? "",
			directWorks,
			allWorks,
			variants,
			totalWorks: allWorks.length,
			readCount: allWorks.filter((w) => w.statusLeitura === "Lido").length,
			ownedCount: allWorks.filter(isOwnedWork).length,
			avgRating,
			publishers: [...pubSet],
			workTypeIds: [...typeSet],
			previewCoverUrl: baseRec?.avatarUrl ?? pickBestCover(allWorks),
		});
	}

	groups.sort(
		(a, b) =>
			b.totalWorks - a.totalWorks ||
			b.variants.length - a.variants.length ||
			a.nome.localeCompare(b.nome, "pt-BR")
	);

	return groups;
}

/**
 * Checks whether a work matches a character filter.
 * When `includeVariants` is true and the filter targets a Base Character,
 * also matches works tagged with any Variant linked to that Base.
 */
export function workMatchesCharacterFilter(
	work: Pick<WorkRecord, "personagens">,
	filterCharacter: string,
	includeVariants: boolean,
	characters: CharacterRecord[] = []
): boolean {
	const targetKey = normalizeCharacterKey(filterCharacter);
	if (!targetKey) return true;

	const workCharKeys = work.personagens.map(normalizeCharacterKey).filter(Boolean);
	if (workCharKeys.includes(targetKey)) return true;
	if (!includeVariants) return false;

	// Build a quick lookup of variant key -> base key from CharacterRecords
	const baseByVariantKey = new Map<string, string>();
	for (const rec of characters) {
		if (rec.variante && rec.personagemBase) {
			baseByVariantKey.set(
				normalizeCharacterKey(rec.nome),
				normalizeCharacterKey(rec.personagemBase)
			);
		}
	}

	for (const rawChar of work.personagens) {
		const vKey = normalizeCharacterKey(rawChar);
		if (baseByVariantKey.get(vKey) === targetKey) return true;
		const parsed = parseCharacterVariantSyntax(rawChar);
		if (parsed.isVariant && normalizeCharacterKey(parsed.baseName) === targetKey) {
			return true;
		}
	}

	return false;
}
