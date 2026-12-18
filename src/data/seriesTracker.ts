import type { WorkRecord, WorkTypeId } from "../types/work";

export type VolumeSlotStatus =
	| "read"
	| "reading"
	| "owned"
	| "transit"
	| "preorder"
	| "wishlist"
	| "missing";

export interface VolumeSlot {
	number: number;
	status: VolumeSlotStatus;
	work: WorkRecord | null;
	coveredByRange: boolean;
}

export interface SeriesGroup {
	key: string;
	name: string;
	workTypeId: Exclude<WorkTypeId, "all">;
	publishers: string[];
	works: WorkRecord[];
	coverUrl: string | null;
	ownedCount: number;
	readCount: number;
	totalKnownVolumes: number;
	ownedPct: number;
	readPct: number;
	missingVolumes: number[];
	slots: VolumeSlot[];
	avgRating: number | null;
	hasGaps: boolean;
	isCompleteRead: boolean;
	isCompleteOwned: boolean;
	isSingleWork: boolean;
	isHidden: boolean;
}

export interface BuildSeriesOptions {
	includeWishlistOnly?: boolean;
	includeSingleWorks?: boolean;
	hiddenSeriesKeys?: ReadonlySet<string> | ReadonlyArray<string>;
	includeHidden?: boolean;
}

export interface SagaGroup {
	key: string;
	name: string;
	works: WorkRecord[];
	covers: string[];
	totalCount: number;
	ownedCount: number;
	readCount: number;
	ownedPct: number;
	readPct: number;
	avgRating: number | null;
	publishers: string[];
}

export function normalizeSeriesKey(s: string): string {
	return s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[–—−]/g, "-")
		.replace(/[∣｜]/g, "|")
		.replace(/\s*-\s*/g, " - ")
		.replace(/\s+/g, " ")
		.toLowerCase()
		.trim();
}

function normKey(s: string): string {
	return normalizeSeriesKey(s);
}

/**
 * Expands a volume string into integer volume numbers.
 * Supports single volumes ("1", "03"), ranges for omnibus/box ("1-3", "4–6"),
 * and comma-separated lists ("1, 2").
 */
export function expandVolumeRange(raw: string | null | undefined): number[] {
	if (!raw) return [];
	const cleaned = raw.trim();
	if (!cleaned) return [];

	const nums = new Set<number>();
	const rangeMatch = cleaned.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
	if (rangeMatch) {
		const start = Number(rangeMatch[1]);
		const end = Number(rangeMatch[2]);
		if (start > 0 && end >= start && end - start <= 200) {
			for (let i = start; i <= end; i++) nums.add(i);
			return [...nums];
		}
	}

	const parts = cleaned.split(/[,;&+]/);
	for (const p of parts) {
		const m = p.trim().match(/^(\d+)/);
		if (m) {
			const n = Number(m[1]);
			if (n > 0 && n <= 2000) nums.add(n);
		}
	}
	return [...nums].sort((a, b) => a - b);
}

function workToSlotStatus(w: WorkRecord): Exclude<VolumeSlotStatus, "missing"> {
	if (w.statusLeitura === "Lido") return "read";
	if (w.statusLeitura === "Lendo" || w.statusLeitura === "Relendo") return "reading";
	if (w.posse === "Em Trânsito") return "transit";
	if (w.posse === "Pré-Venda") return "preorder";
	if (w.posse === "Wishlist") return "wishlist";
	return "owned";
}

const SLOT_PRIORITY: Record<Exclude<VolumeSlotStatus, "missing">, number> = {
	read: 6,
	reading: 5,
	owned: 4,
	transit: 3,
	preorder: 2,
	wishlist: 1,
};

function isFollowedWork(w: WorkRecord): boolean {
	return w.posse !== "Wishlist" || w.statusLeitura !== "Não Iniciado";
}

function pickCanonicalSeriesName(nameCounts: Map<string, number>): string {
	let bestName = "";
	let bestCount = -1;
	for (const [candidate, count] of nameCounts.entries()) {
		if (
			count > bestCount ||
			(count === bestCount && candidate.length > bestName.length)
		) {
			bestName = candidate;
			bestCount = count;
		}
	}
	return bestName;
}

export function buildSeriesGroups(
	works: WorkRecord[],
	options: BuildSeriesOptions = {}
): SeriesGroup[] {
	const includeWishlistOnly = options.includeWishlistOnly ?? false;
	const includeSingleWorks = options.includeSingleWorks ?? false;
	const includeHidden = options.includeHidden ?? false;
	const hiddenSet = new Set<string>();
	if (options.hiddenSeriesKeys) {
		for (const rawKey of options.hiddenSeriesKeys) {
			const norm = normalizeSeriesKey(rawKey);
			if (norm) hiddenSet.add(norm);
		}
	}

	const map = new Map<string, { nameCounts: Map<string, number>; list: WorkRecord[] }>();

	for (const w of works) {
		const name = w.serie.trim();
		if (!name) continue;
		const key = normalizeSeriesKey(name);
		if (!key) continue;
		const cur = map.get(key) ?? { nameCounts: new Map<string, number>(), list: [] };
		cur.nameCounts.set(name, (cur.nameCounts.get(name) ?? 0) + 1);
		cur.list.push(w);
		map.set(key, cur);
	}

	const groups: SeriesGroup[] = [];
	for (const [key, { nameCounts, list }] of map.entries()) {
		if (!includeWishlistOnly && !list.some(isFollowedWork)) {
			continue;
		}
		const name = pickCanonicalSeriesName(nameCounts);
		const isHidden = hiddenSet.has(key);
		if (isHidden && !includeHidden) {
			continue;
		}

		const sortedWorks = [...list].sort((a, b) => {
			const vA = a.volumeNumber ?? 999999;
			const vB = b.volumeNumber ?? 999999;
			if (vA !== vB) return vA - vB;
			return a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true });
		});

		const slotMap = new Map<
			number,
			{ status: Exclude<VolumeSlotStatus, "missing">; work: WorkRecord; coveredByRange: boolean }
		>();

		let maxVol = 0;
		let declaredTotal = 0;
		for (const w of sortedWorks) {
			if (w.totalVolumesSerie && w.totalVolumesSerie > declaredTotal) {
				declaredTotal = w.totalVolumesSerie;
			}
			const vols = expandVolumeRange(w.volume);
			const isRange = vols.length > 1;
			const st = workToSlotStatus(w);
			for (const v of vols) {
				if (v > maxVol) maxVol = v;
				const prev = slotMap.get(v);
				if (!prev || SLOT_PRIORITY[st] > SLOT_PRIORITY[prev.status]) {
					slotMap.set(v, { status: st, work: w, coveredByRange: isRange });
				}
			}
		}

		const isSingleWork = sortedWorks.length < 2 && declaredTotal <= 1;
		if (isSingleWork && !includeSingleWorks) {
			continue;
		}

		const upperBound = Math.min(200, Math.max(declaredTotal, maxVol));
		const slots: VolumeSlot[] = [];
		const missingVolumes: number[] = [];

		if (upperBound > 0) {
			for (let n = 1; n <= upperBound; n++) {
				const hit = slotMap.get(n);
				if (hit) {
					slots.push({
						number: n,
						status: hit.status,
						work: hit.work,
						coveredByRange: hit.coveredByRange,
					});
				} else {
					missingVolumes.push(n);
					slots.push({
						number: n,
						status: "missing",
						work: null,
						coveredByRange: false,
					});
				}
			}
		}

		const ownedCount =
			slots.length > 0
				? slots.filter((s) => s.status === "read" || s.status === "reading" || s.status === "owned")
						.length
				: sortedWorks.filter((w) => w.posse === "Na Estante" || w.posse === "Emprestado (Peguei)")
						.length;
		const readCount =
			slots.length > 0
				? slots.filter((s) => s.status === "read").length
				: sortedWorks.filter((w) => w.statusLeitura === "Lido").length;
		const totalKnownVolumes = slots.length > 0 ? slots.length : sortedWorks.length;

		const ownedPct =
			totalKnownVolumes > 0 ? Math.min(100, Math.round((ownedCount / totalKnownVolumes) * 100)) : 0;
		const readPct =
			totalKnownVolumes > 0 ? Math.min(100, Math.round((readCount / totalKnownVolumes) * 100)) : 0;

		const rated = sortedWorks.filter((w) => w.nota !== null);
		const avgRating =
			rated.length > 0
				? Math.round((rated.reduce((acc, w) => acc + (w.nota ?? 0), 0) / rated.length) * 10) / 10
				: null;

		const pubSet = new Set<string>();
		for (const w of sortedWorks) {
			for (const p of w.allPublishers) pubSet.add(p);
		}

		const coverUrl = sortedWorks.find((w) => w.coverUrl)?.coverUrl ?? null;

		groups.push({
			key,
			name,
			workTypeId: sortedWorks[0].workTypeId,
			publishers: [...pubSet],
			works: sortedWorks,
			coverUrl,
			ownedCount,
			readCount,
			totalKnownVolumes,
			ownedPct,
			readPct,
			missingVolumes,
			slots,
			avgRating,
			hasGaps: missingVolumes.length > 0,
			isCompleteRead: totalKnownVolumes > 0 && readCount >= totalKnownVolumes,
			isCompleteOwned: totalKnownVolumes > 0 && ownedCount >= totalKnownVolumes,
			isSingleWork,
			isHidden,
		});
	}

	return groups.sort(
		(a, b) => b.works.length - a.works.length || a.name.localeCompare(b.name, "pt-BR")
	);
}

export function buildSagaGroups(
	works: WorkRecord[],
	options: { includeWishlistOnly?: boolean } = {}
): SagaGroup[] {
	const includeWishlistOnly = options.includeWishlistOnly ?? false;
	const map = new Map<string, { name: string; list: WorkRecord[] }>();

	for (const w of works) {
		for (const col of w.colecoes) {
			const trimmed = col.trim();
			if (!trimmed) continue;
			const key = normKey(trimmed);
			const cur = map.get(key) ?? { name: trimmed, list: [] };
			cur.list.push(w);
			map.set(key, cur);
		}
	}

	const sagas: SagaGroup[] = [];
	for (const [key, { name, list }] of map.entries()) {
		if (!includeWishlistOnly && !list.some(isFollowedWork)) {
			continue;
		}
		const sorted = [...list].sort(
			(a, b) => (a.dataPublicacao || "9999").localeCompare(b.dataPublicacao || "9999")
		);
		const ownedCount = sorted.filter(
			(w) => w.posse === "Na Estante" || w.posse === "Emprestado (Peguei)"
		).length;
		const readCount = sorted.filter((w) => w.statusLeitura === "Lido").length;
		const totalCount = sorted.length;
		const rated = sorted.filter((w) => w.nota !== null);
		const avgRating =
			rated.length > 0
				? Math.round((rated.reduce((acc, w) => acc + (w.nota ?? 0), 0) / rated.length) * 10) / 10
				: null;

		const pubSet = new Set<string>();
		const covers: string[] = [];
		for (const w of sorted) {
			for (const p of w.allPublishers) pubSet.add(p);
			if (w.coverUrl && covers.length < 4 && !covers.includes(w.coverUrl)) {
				covers.push(w.coverUrl);
			}
		}

		sagas.push({
			key,
			name,
			works: sorted,
			covers,
			totalCount,
			ownedCount,
			readCount,
			ownedPct: totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0,
			readPct: totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0,
			avgRating,
			publishers: [...pubSet],
		});
	}

	return sagas.sort((a, b) => b.totalCount - a.totalCount || a.name.localeCompare(b.name, "pt-BR"));
}
