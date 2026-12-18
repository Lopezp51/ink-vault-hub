import type {
	OwnershipStatus,
	ReadingStatus,
	WorkEditableFields,
	WorkRecord,
} from "../types/work";

export type TriagePresetId =
	| "unreviewed"
	| "missing-rating-read"
	| "missing-series"
	| "missing-cover"
	| "current-filter";

export type TriageMode = "flashcard" | "bulk";

export type FlashcardKeyGroup = "reading-status" | "rating" | "ownership";

export interface TriagePresetCounts {
	unreviewed: number;
	missingRatingRead: number;
	missingSeries: number;
	missingCover: number;
	currentFilter: number;
}

export interface BulkWorkEditDraft {
	posse: OwnershipStatus | null; // null = keep
	statusLeitura: ReadingStatus | null; // null = keep
	nota: number | "" | null; // null = keep, "" = clear, number = set
	serie: string | null; // null = keep, string = set
	colecaoAdd: string; // non-empty = append if missing
	personagemAdd: string; // non-empty = append if missing
	seloAdd: string; // non-empty = append if missing
	editoraAdd: string; // non-empty = append if missing
	favorito: boolean | null; // null = keep
	revisado: boolean | null; // null = keep
}

export interface PlannedWorkPatch {
	filePath: string;
	titulo: string;
	before: Partial<WorkEditableFields>;
	after: Partial<WorkEditableFields>;
}

export interface TriageUndoEntry {
	id: string;
	label: string;
	patches: PlannedWorkPatch[];
}

export const FLASHCARD_STATUS_SHORTCUTS: ReadonlyArray<{ key: string; value: ReadingStatus }> = [
	{ key: "1", value: "Não Iniciado" },
	{ key: "2", value: "Lendo" },
	{ key: "3", value: "Lido" },
	{ key: "4", value: "Relendo" },
	{ key: "5", value: "Pausado" },
	{ key: "6", value: "Abandonado" },
];

export const FLASHCARD_RATING_SHORTCUTS: ReadonlyArray<{
	key: string;
	value: number | null;
	label: string;
}> = [
	{ key: "1", value: 1, label: "1 ★" },
	{ key: "2", value: 2, label: "2 ★" },
	{ key: "3", value: 3, label: "3 ★" },
	{ key: "4", value: 4, label: "4 ★" },
	{ key: "5", value: 5, label: "5 ★" },
	{ key: "0", value: null, label: "0" },
];

export const FLASHCARD_OWNERSHIP_SHORTCUTS: ReadonlyArray<{
	key: string;
	value: OwnershipStatus;
}> = [
	{ key: "1", value: "Na Estante" },
	{ key: "2", value: "Wishlist" },
	{ key: "3", value: "Pré-Venda" },
	{ key: "4", value: "Em Trânsito" },
	{ key: "5", value: "Vendido" },
];

export function createEmptyBulkWorkDraft(): BulkWorkEditDraft {
	return {
		posse: null,
		statusLeitura: null,
		nota: null,
		serie: null,
		colecaoAdd: "",
		personagemAdd: "",
		seloAdd: "",
		editoraAdd: "",
		favorito: null,
		revisado: null,
	};
}

export function hasBulkDraftChanges(draft: BulkWorkEditDraft): boolean {
	return (
		draft.posse !== null ||
		draft.statusLeitura !== null ||
		draft.nota !== null ||
		draft.serie !== null ||
		draft.colecaoAdd.trim().length > 0 ||
		draft.personagemAdd.trim().length > 0 ||
		draft.seloAdd.trim().length > 0 ||
		draft.editoraAdd.trim().length > 0 ||
		draft.favorito !== null ||
		draft.revisado !== null
	);
}

export function computeTriagePresetCounts(
	allWorks: WorkRecord[],
	filteredWorks: WorkRecord[]
): TriagePresetCounts {
	let unreviewed = 0;
	let missingRatingRead = 0;
	let missingSeries = 0;
	let missingCover = 0;

	for (const w of allWorks) {
		if (!w.revisado) unreviewed += 1;
		if (w.statusLeitura === "Lido" && w.nota === null) missingRatingRead += 1;
		if (!w.serie.trim() && w.colecoes.length === 0) missingSeries += 1;
		if (!w.cover.trim()) missingCover += 1;
	}

	return {
		unreviewed,
		missingRatingRead,
		missingSeries,
		missingCover,
		currentFilter: filteredWorks.length,
	};
}

export function buildTriageQueue(
	allWorks: WorkRecord[],
	filteredWorks: WorkRecord[],
	preset: TriagePresetId,
	search = "",
	skippedPaths?: ReadonlySet<string>
): WorkRecord[] {
	let source: WorkRecord[];
	switch (preset) {
		case "unreviewed":
			source = allWorks.filter((w) => !w.revisado);
			break;
		case "missing-rating-read":
			source = allWorks.filter((w) => w.statusLeitura === "Lido" && w.nota === null);
			break;
		case "missing-series":
			source = allWorks.filter((w) => !w.serie.trim() && w.colecoes.length === 0);
			break;
		case "missing-cover":
			source = allWorks.filter((w) => !w.cover.trim());
			break;
		case "current-filter":
			source = filteredWorks;
			break;
	}

	const term = search.trim().toLowerCase();
	const matched = term
		? source.filter(
				(w) =>
					w.titulo.toLowerCase().includes(term) ||
					w.serie.toLowerCase().includes(term) ||
					w.colecoes.some((c) => c.toLowerCase().includes(term)) ||
					w.allPublishers.some((p) => p.toLowerCase().includes(term))
			)
		: [...source];

	matched.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));

	if (skippedPaths && skippedPaths.size > 0) {
		const active: WorkRecord[] = [];
		const skipped: WorkRecord[] = [];
		for (const w of matched) {
			if (skippedPaths.has(w.filePath)) skipped.push(w);
			else active.push(w);
		}
		return [...active, ...skipped];
	}

	return matched;
}

function appendUniqueTag(list: string[], raw: string): string[] | null {
	const clean = raw.trim();
	if (!clean) return null;
	const lower = clean.toLowerCase();
	if (list.some((item) => item.trim().toLowerCase() === lower)) return null;
	return [...list, clean];
}

function arraysEqual(a: readonly unknown[], b: readonly unknown[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i += 1) {
		if (a[i] === b[i]) continue;
		if (
			typeof a[i] === "object" &&
			a[i] !== null &&
			typeof b[i] === "object" &&
			b[i] !== null
		) {
			if (JSON.stringify(a[i]) === JSON.stringify(b[i])) continue;
		}
		return false;
	}
	return true;
}

export function planSingleWorkPatch(
	work: WorkRecord,
	patch: Partial<WorkEditableFields>
): PlannedWorkPatch | null {
	const before: Partial<WorkEditableFields> = {};
	const after: Partial<WorkEditableFields> = {};
	let changed = false;

	const keys = Object.keys(patch) as Array<keyof WorkEditableFields>;
	for (const key of keys) {
		const nextVal = patch[key];
		if (nextVal === undefined) continue;
		const prevVal = work[key];

		const isSame =
			Array.isArray(prevVal) && Array.isArray(nextVal)
				? arraysEqual(prevVal, nextVal)
				: prevVal === nextVal;
		if (isSame) continue;

		(before as Record<string, unknown>)[key] = Array.isArray(prevVal) ? [...prevVal] : prevVal;
		(after as Record<string, unknown>)[key] = Array.isArray(nextVal) ? [...nextVal] : nextVal;
		changed = true;
	}

	if (!changed) return null;
	return {
		filePath: work.filePath,
		titulo: work.titulo,
		before,
		after,
	};
}

export function planBulkWorkPatches(
	selectedWorks: WorkRecord[],
	draft: BulkWorkEditDraft
): PlannedWorkPatch[] {
	const planned: PlannedWorkPatch[] = [];

	for (const work of selectedWorks) {
		const patch: Partial<WorkEditableFields> = {};

		if (draft.posse !== null) {
			patch.posse = draft.posse;
		}
		if (draft.statusLeitura !== null) {
			patch.statusLeitura = draft.statusLeitura;
		}
		if (draft.nota !== null) {
			patch.nota = draft.nota === "" ? null : draft.nota;
		}
		if (draft.serie !== null) {
			patch.serie = draft.serie.trim();
		}
		if (draft.colecaoAdd.trim()) {
			const nextCols = appendUniqueTag(work.colecoes, draft.colecaoAdd);
			if (nextCols) patch.colecoes = nextCols;
		}
		if (draft.personagemAdd.trim()) {
			const nextChars = appendUniqueTag(work.personagens, draft.personagemAdd);
			if (nextChars) patch.personagens = nextChars;
		}
		if (draft.seloAdd.trim()) {
			const nextSelos = appendUniqueTag(work.seloOriginal, draft.seloAdd);
			if (nextSelos) patch.seloOriginal = nextSelos;
		}
		if (draft.editoraAdd.trim()) {
			const nextEds = appendUniqueTag(work.editora, draft.editoraAdd);
			if (nextEds) patch.editora = nextEds;
		}
		if (draft.favorito !== null) {
			patch.favorito = draft.favorito;
		}
		if (draft.revisado !== null) {
			patch.revisado = draft.revisado;
		}

		const item = planSingleWorkPatch(work, patch);
		if (item) planned.push(item);
	}

	return planned;
}

export function buildUndoPatches(patches: PlannedWorkPatch[]): PlannedWorkPatch[] {
	return patches.map((p) => ({
		filePath: p.filePath,
		titulo: p.titulo,
		before: p.after,
		after: p.before,
	}));
}
