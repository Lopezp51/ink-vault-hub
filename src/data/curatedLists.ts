import type { ResolvedLocale } from "../i18n/types";
import type {
	CuratedListDraft,
	CuratedListEntry,
	CuratedListMode,
	CuratedListRecord,
	WorkRecord,
} from "../types/work";
import { getLocalTodayIso } from "./readingLog";

export interface CuratedListTemplate {
	id: string;
	titulo: string;
	descricao: string;
	icone: string;
	modo: CuratedListMode;
	destaque: boolean;
	starterDividers?: string[];
}

export interface ResolvedListWorkRow {
	kind: "work";
	id: string;
	entryIndex: number;
	workPosition: number; // 1-based rank / step across works only
	linkTarget: string;
	note: string;
	work: WorkRecord | null;
}

export interface ResolvedListDividerRow {
	kind: "divider";
	id: string;
	entryIndex: number;
	label: string;
}

export type ResolvedCuratedListRow = ResolvedListWorkRow | ResolvedListDividerRow;

export interface ResolvedCuratedListSummary {
	rows: ResolvedCuratedListRow[];
	totalWorks: number;
	resolvedWorks: number;
	missingWorks: number;
	readWorks: number;
	ownedWorks: number;
	wishlistWorks: number;
	progressPct: number;
	nextToRead: WorkRecord | null;
	previewCovers: string[];
}

export const LIST_ICON_PRESETS: string[] = [
	"🗺️",
	"👑",
	"🏆",
	"📚",
	"⚡",
	"💎",
	"🔥",
	"⭐",
	"🦇",
	"⚔️",
	"🕰️",
	"❤️",
];

let entrySeq = 1;

export function createListEntryId(prefix: "w" | "d" = "w"): string {
	entrySeq += 1;
	return `${prefix}-${Date.now().toString(36)}-${entrySeq.toString(36)}`;
}

export function getCuratedListTemplates(
	currentYear = new Date().getFullYear(),
	locale: ResolvedLocale = "pt-BR"
): CuratedListTemplate[] {
	const pt = locale === "pt-BR";
	return [
		{
			id: "saga-reading-order",
			titulo: pt ? "Ordem de Leitura de Saga" : "Saga Reading Order",
			descricao: pt
				? "Cronologia passo a passo por fases/arcos para acompanhar uma saga ou universo."
				: "Step-by-step chronology grouped by phases/arcs to follow a saga or universe.",
			icone: "🗺️",
			modo: "reading-order",
			destaque: true,
			starterDividers: [pt ? "Fase 1: Início" : "Phase 1: Beginnings"],
		},
		{
			id: "top-all-time",
			titulo: pt ? "Top 10 da Vida" : "All-Time Top 10",
			descricao: pt
				? "As HQs, mangás e livros mais marcantes que já li."
				: "The most unforgettable comics, manga, and books I've ever read.",
			icone: "👑",
			modo: "ranking",
			destaque: true,
		},
		{
			id: "best-of-year",
			titulo: pt ? `Melhores de ${currentYear}` : `Best of ${currentYear}`,
			descricao: pt
				? `Meu ranking pessoal das melhores leituras de ${currentYear}.`
				: `My personal ranking of the best reads of ${currentYear}.`,
			icone: "🏆",
			modo: "ranking",
			destaque: true,
		},
		{
			id: "weekend-marathon",
			titulo: pt ? "Para Maratonar no Fim de Semana" : "Weekend Binge Reads",
			descricao: pt
				? "Edições fechadas e volumes curtos ideais para devorar em um fim de semana."
				: "Standalone editions and brisk volumes ideal for a weekend binge.",
			icone: "⚡",
			modo: "shelf",
			destaque: false,
		},
		{
			id: "collector-editions",
			titulo: pt ? "Edições de Colecionador" : "Collector's Editions",
			descricao: pt
				? "Omnibus, capas duras, absolutes e lombadas especiais da estante."
				: "Omnibuses, hardcovers, absolutes, and showcase editions on the shelf.",
			icone: "💎",
			modo: "shelf",
			destaque: false,
		},
	];
}

export function cleanLinkTarget(raw: string): string {
	let s = raw.trim();
	const wiki = s.match(/^\[\[([^\]|]+)(?:\|[^\]]+)?\]\]$/);
	if (wiki) s = wiki[1];
	const slash = s.lastIndexOf("/");
	if (slash >= 0) s = s.slice(slash + 1);
	return s.replace(/\.md$/i, "").trim();
}

export function normalizeWorkLinkKey(raw: string): string {
	return cleanLinkTarget(raw)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/\s+/g, " ")
		.trim();
}

export function getWorkLinkStem(work: Pick<WorkRecord, "fileName" | "titulo">): string {
	const stem = work.fileName.replace(/\.md$/i, "").trim();
	return stem || work.titulo.trim();
}

export function normalizeCuratedListEntries(entries: CuratedListEntry[]): CuratedListEntry[] {
	const seenWorks = new Set<string>();
	const out: CuratedListEntry[] = [];

	for (const entry of entries) {
		if (entry.kind === "divider") {
			const label = entry.label.replace(/\r?\n/g, " ").trim();
			if (!label) continue;
			out.push({
				id: entry.id || createListEntryId("d"),
				kind: "divider",
				label,
			});
			continue;
		}

		const target = cleanLinkTarget(entry.linkTarget);
		if (!target) continue;
		const key = normalizeWorkLinkKey(target);
		if (!key || seenWorks.has(key)) continue;
		seenWorks.add(key);
		out.push({
			id: entry.id || createListEntryId("w"),
			kind: "work",
			linkTarget: target,
			note: (entry.note ?? "").replace(/\r?\n/g, " ").trim(),
		});
	}

	return out;
}

function yamlScalar(val: string | boolean): string {
	if (typeof val === "boolean") return val ? "true" : "false";
	const str = val.trim();
	if (!str) return '""';
	if (
		/[:#\[\]{}&*!|>'"%@`,?]/.test(str) ||
		/^(true|false|yes|no|null|~)$/i.test(str) ||
		/^\d+(\.\d+)?$/.test(str) ||
		str.includes("\n")
	) {
		return JSON.stringify(str);
	}
	return str;
}

function unquoteYamlString(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) return "";
	if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
		try {
			const parsed: unknown = JSON.parse(trimmed);
			return typeof parsed === "string" ? parsed : trimmed.slice(1, -1);
		} catch {
			return trimmed.slice(1, -1);
		}
	}
	if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
		return trimmed.slice(1, -1).replace(/''/g, "'");
	}
	return trimmed;
}

function parseModeValue(rawModo: string | undefined, rawRanked: string | undefined): CuratedListMode {
	const m = (rawModo ?? "").trim().toLowerCase();
	if (m === "ranking" || m === "ranked") return "ranking";
	if (m === "reading-order" || m === "reading_order" || m === "cronologia" || m === "ordem") {
		return "reading-order";
	}
	if (m === "shelf" || m === "prateleira") return "shelf";
	if (rawRanked && rawRanked.trim().toLowerCase() === "true") return "ranking";
	return "shelf";
}

function parseBoolScalar(raw: string | undefined, fallback = false): boolean {
	if (!raw) return fallback;
	const lower = raw.trim().toLowerCase();
	if (lower === "true" || lower === "sim" || lower === "yes") return true;
	if (lower === "false" || lower === "nao" || lower === "não" || lower === "no") return false;
	return fallback;
}

function splitFrontmatter(raw: string): { fmMap: Record<string, string>; body: string } {
	const normalized = raw.replace(/\r\n/g, "\n");
	const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
	if (!match) {
		return { fmMap: {}, body: normalized };
	}
	const fmMap: Record<string, string> = {};
	for (const line of match[1].split("\n")) {
		const idx = line.indexOf(":");
		if (idx <= 0) continue;
		const key = line.slice(0, idx).trim().toLowerCase();
		const value = line.slice(idx + 1).trim();
		if (key) fmMap[key] = unquoteYamlString(value);
	}
	return { fmMap, body: normalized.slice(match[0].length) };
}

export function parseCuratedListMarkdown(
	raw: string,
	meta: { filePath: string; fileName: string; mtime: number }
): CuratedListRecord {
	const { fmMap, body } = splitFrontmatter(raw);
	const fallbackTitle = meta.fileName.replace(/\.md$/i, "").trim() || "Lista";
	const titulo = fmMap["titulo"] || fmMap["title"] || fallbackTitle;
	const descricao = fmMap["descricao"] || fmMap["description"] || "";
	const modo = parseModeValue(fmMap["modo"] ?? fmMap["mode"], fmMap["ranked"]);
	const defaultIcon = modo === "reading-order" ? "🗺️" : modo === "ranking" ? "🏆" : "📚";
	const icone = fmMap["icone"] || fmMap["icon"] || defaultIcon;
	const destaque = parseBoolScalar(fmMap["destaque"] ?? fmMap["featured"], false);
	const criadoEm = fmMap["criado_em"] || fmMap["created"] || "";
	const atualizadoEm = fmMap["atualizado_em"] || fmMap["updated"] || "";

	const parsedEntries: CuratedListEntry[] = [];
	const lines = body.split("\n");

	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line) continue;

		// Divider heading: ### Phase 1: Origins (or ## if not the main title)
		const dividerMatch = line.match(/^###\s+(.+)$/);
		if (dividerMatch) {
			const label = dividerMatch[1].trim();
			if (label) {
				parsedEntries.push({
					id: createListEntryId("d"),
					kind: "divider",
					label,
				});
			}
			continue;
		}

		// Work item bullet or numbered list: - [[Work]] — note  OR  1. [[Work]] - note
		const itemMatch = line.match(
			/^(?:[-*+]|\d+[.)])\s+\[\[([^\]|]+)(?:\|[^\]]+)?\]\](?:\s*(?:—|–|-|:)\s*(.+))?$/
		);
		if (itemMatch) {
			const linkTarget = cleanLinkTarget(itemMatch[1]);
			const note = (itemMatch[2] ?? "").trim();
			if (linkTarget) {
				parsedEntries.push({
					id: createListEntryId("w"),
					kind: "work",
					linkTarget,
					note,
				});
			}
		}
	}

	return {
		filePath: meta.filePath,
		fileName: meta.fileName,
		mtime: meta.mtime,
		titulo,
		descricao,
		icone,
		modo,
		destaque,
		criadoEm,
		atualizadoEm,
		entries: normalizeCuratedListEntries(parsedEntries),
	};
}

export function serializeCuratedListMarkdown(
	draft: CuratedListDraft,
	dates?: { criadoEm?: string; atualizadoEm?: string }
): string {
	const today = getLocalTodayIso();
	const criadoEm = dates?.criadoEm?.trim() || today;
	const atualizadoEm = dates?.atualizadoEm?.trim() || today;
	const cleanEntries = normalizeCuratedListEntries(draft.entries);
	const numbered = draft.modo === "ranking" || draft.modo === "reading-order";

	const fmLines = [
		"---",
		"type: lista",
		`titulo: ${yamlScalar(draft.titulo.trim() || "Nova Lista")}`,
		`modo: ${yamlScalar(draft.modo)}`,
		`icone: ${yamlScalar(draft.icone.trim() || "📚")}`,
		`descricao: ${yamlScalar(draft.descricao.trim())}`,
		`destaque: ${yamlScalar(draft.destaque)}`,
		`criado_em: ${yamlScalar(criadoEm)}`,
		`atualizado_em: ${yamlScalar(atualizadoEm)}`,
		"---",
		"",
	];

	const bodyLines: string[] = [];
	let orderNum = 0;

	for (const entry of cleanEntries) {
		if (entry.kind === "divider") {
			if (bodyLines.length > 0 && bodyLines[bodyLines.length - 1] !== "") {
				bodyLines.push("");
			}
			bodyLines.push(`### ${entry.label}`);
			continue;
		}

		orderNum += 1;
		const prefix = numbered ? `${orderNum}.` : "-";
		const noteSuffix = entry.note ? ` — ${entry.note}` : "";
		bodyLines.push(`${prefix} [[${entry.linkTarget}]]${noteSuffix}`);
	}

	return `${fmLines.join("\n")}${bodyLines.join("\n")}${bodyLines.length > 0 ? "\n" : ""}`;
}

export function resolveCuratedListEntries(
	list: Pick<CuratedListRecord, "entries" | "modo">,
	works: WorkRecord[]
): ResolvedCuratedListSummary {
	const byStem = new Map<string, WorkRecord>();
	const byTitle = new Map<string, WorkRecord>();

	for (const w of works) {
		const stemKey = normalizeWorkLinkKey(getWorkLinkStem(w));
		if (stemKey && !byStem.has(stemKey)) byStem.set(stemKey, w);
		const titleKey = normalizeWorkLinkKey(w.titulo);
		if (titleKey && !byTitle.has(titleKey)) byTitle.set(titleKey, w);
	}

	const rows: ResolvedCuratedListRow[] = [];
	let totalWorks = 0;
	let resolvedWorks = 0;
	let missingWorks = 0;
	let readWorks = 0;
	let ownedWorks = 0;
	let wishlistWorks = 0;
	const previewCovers: string[] = [];
	let firstUnreadInOrder: WorkRecord | null = null;
	let firstReadingInOrder: WorkRecord | null = null;

	list.entries.forEach((entry, entryIndex) => {
		if (entry.kind === "divider") {
			rows.push({
				kind: "divider",
				id: entry.id,
				entryIndex,
				label: entry.label,
			});
			return;
		}

		totalWorks += 1;
		const key = normalizeWorkLinkKey(entry.linkTarget);
		const matched = byStem.get(key) ?? byTitle.get(key) ?? null;

		if (matched) {
			resolvedWorks += 1;
			if (matched.statusLeitura === "Lido") readWorks += 1;
			if (
				matched.posse === "Na Estante" ||
				matched.posse === "Emprestado (Peguei)" ||
				matched.posse === "Emprestado (Emprestei)"
			) {
				ownedWorks += 1;
			} else if (
				matched.posse === "Wishlist" ||
				matched.posse === "Pré-Venda" ||
				matched.posse === "Em Trânsito"
			) {
				wishlistWorks += 1;
			}
			if (matched.coverUrl && previewCovers.length < 4) {
				previewCovers.push(matched.coverUrl);
			}
			if (matched.statusLeitura === "Lendo" || matched.statusLeitura === "Relendo") {
				if (!firstReadingInOrder) firstReadingInOrder = matched;
			} else if (matched.statusLeitura !== "Lido" && matched.statusLeitura !== "Abandonado") {
				if (!firstUnreadInOrder) firstUnreadInOrder = matched;
			}
		} else {
			missingWorks += 1;
		}

		rows.push({
			kind: "work",
			id: entry.id,
			entryIndex,
			workPosition: totalWorks,
			linkTarget: entry.linkTarget,
			note: entry.note,
			work: matched,
		});
	});

	const progressPct = totalWorks > 0 ? Math.round((readWorks / totalWorks) * 100) : 0;
	const nextToRead =
		list.modo === "reading-order"
			? (firstReadingInOrder ?? firstUnreadInOrder)
			: null;

	return {
		rows,
		totalWorks,
		resolvedWorks,
		missingWorks,
		readWorks,
		ownedWorks,
		wishlistWorks,
		progressPct,
		nextToRead,
		previewCovers,
	};
}

export function listContainsWork(
	list: Pick<CuratedListRecord, "entries">,
	work: Pick<WorkRecord, "fileName" | "titulo">
): boolean {
	const stemKey = normalizeWorkLinkKey(getWorkLinkStem(work));
	const titleKey = normalizeWorkLinkKey(work.titulo);
	return list.entries.some((e) => {
		if (e.kind !== "work") return false;
		const key = normalizeWorkLinkKey(e.linkTarget);
		return key === stemKey || key === titleKey;
	});
}

export function findListsContainingWork(
	lists: CuratedListRecord[],
	work: Pick<WorkRecord, "fileName" | "titulo">
): CuratedListRecord[] {
	return lists.filter((list) => listContainsWork(list, work));
}

export function toggleWorkInListEntries(
	entries: CuratedListEntry[],
	work: Pick<WorkRecord, "fileName" | "titulo">
): { entries: CuratedListEntry[]; added: boolean } {
	const stem = getWorkLinkStem(work);
	const stemKey = normalizeWorkLinkKey(stem);
	const titleKey = normalizeWorkLinkKey(work.titulo);

	const exists = entries.some((e) => {
		if (e.kind !== "work") return false;
		const k = normalizeWorkLinkKey(e.linkTarget);
		return k === stemKey || k === titleKey;
	});

	if (exists) {
		return {
			added: false,
			entries: entries.filter((e) => {
				if (e.kind !== "work") return true;
				const k = normalizeWorkLinkKey(e.linkTarget);
				return k !== stemKey && k !== titleKey;
			}),
		};
	}

	return {
		added: true,
		entries: [
			...entries,
			{
				id: createListEntryId("w"),
				kind: "work",
				linkTarget: stem,
				note: "",
			},
		],
	};
}

export function reorderListEntries(
	entries: CuratedListEntry[],
	fromIndex: number,
	toIndex: number
): CuratedListEntry[] {
	if (
		fromIndex < 0 ||
		toIndex < 0 ||
		fromIndex >= entries.length ||
		toIndex >= entries.length ||
		fromIndex === toIndex
	) {
		return entries;
	}
	const next = [...entries];
	const [moved] = next.splice(fromIndex, 1);
	next.splice(toIndex, 0, moved);
	return next;
}
