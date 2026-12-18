import type { WorkRecord, WorkTypeId } from "../types/work";

export type TbrPageBucketId = "quick" | "medium" | "brick";

export interface WorkTypeOverviewRow {
	workTypeId: Exclude<WorkTypeId, "all">;
	count: number;
	ownedCount: number;
	readCount: number;
	pagesRead: number;
	sharePct: number;
}

export interface YearlyReadTrendPoint {
	year: number;
	readCount: number;
	pagesRead: number;
}

export interface OverviewMetrics {
	totalWorks: number;
	ownedCount: number;
	readCount: number;
	readingCount: number;
	wishlistCount: number;
	totalPagesRead: number;
	avgRating: number | null;
	ratedCount: number;
	byWorkType: WorkTypeOverviewRow[];
	yearlyReadTrend: YearlyReadTrendPoint[];
}

export interface ValueRankingWork {
	work: WorkRecord;
	paid: number;
	pages: number;
	costPerPage: number;
}

export interface ShamePileWork {
	work: WorkRecord;
	paid: number;
}

export interface SpendGroupRow {
	name: string;
	count: number;
	totalPaid: number;
	sharePct: number;
}

export interface FinancialMetrics {
	totalPaid: number;
	totalCoverPrice: number;
	totalSavings: number;
	avgDiscountPct: number | null;
	paidWorksCount: number;
	paidReadCount: number;
	totalPaidRead: number;
	totalPagesReadPaid: number;
	avgCostPerPageRead: number | null;
	bestValueWorks: ValueRankingWork[];
	byStore: SpendGroupRow[];
	byPublisher: SpendGroupRow[];
	shamePileCount: number;
	shamePileTotalPaid: number;
	shamePileTopExpensive: ShamePileWork[];
}

export interface TbrBucketRow {
	id: TbrPageBucketId;
	count: number;
	totalPages: number;
	sharePct: number;
}

export interface CompletionByTypeRow {
	workTypeId: Exclude<WorkTypeId, "all">;
	finished: number;
	paused: number;
	abandoned: number;
	rate: number;
	avgRating: number | null;
}

export interface RatingCurveRow {
	id: "5" | "4" | "3" | "2" | "1";
	label: string;
	count: number;
	color: string;
}

export interface TbrHealthMetrics {
	totalTbr: number;
	withPagesCount: number;
	withoutPagesCount: number;
	totalTbrPages: number;
	avgTbrPages: number | null;
	buckets: TbrBucketRow[];
	quickWins: Array<{ work: WorkRecord; pages: number }>;
	finishedCount: number;
	pausedCount: number;
	abandonedCount: number;
	completionRate: number | null;
	byWorkTypeCompletion: CompletionByTypeRow[];
	ratingCurve: RatingCurveRow[];
}

export interface DnaRankingItem {
	name: string;
	count: number;
	readCount: number;
	avgRating: number | null;
}

export interface CreatorsDnaMetrics {
	writers: DnaRankingItem[];
	artists: DnaRankingItem[];
	authors: DnaRankingItem[];
	publishers: DnaRankingItem[];
	genres: DnaRankingItem[];
	moods: DnaRankingItem[];
}

export interface CollectionAnalytics {
	overview: OverviewMetrics;
	financial: FinancialMetrics;
	tbrHealth: TbrHealthMetrics;
	dna: CreatorsDnaMetrics;
}

function round1(n: number): number {
	return Math.round(n * 10) / 10;
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function extractYear(iso: string): number | null {
	const m = iso.trim().match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
	if (!m) return null;
	const y = Number(m[1]);
	return Number.isFinite(y) ? y : null;
}

function isOwned(w: Pick<WorkRecord, "posse">): boolean {
	return (
		w.posse === "Na Estante" ||
		w.posse === "Emprestado (Peguei)" ||
		w.posse === "Emprestado (Emprestei)"
	);
}

export function classifyPageBucket(pages: number | null): TbrPageBucketId | null {
	if (pages === null || !Number.isFinite(pages) || pages <= 0) return null;
	if (pages <= 80) return "quick";
	if (pages <= 240) return "medium";
	return "brick";
}

export function isShamePileWork(
	work: Pick<WorkRecord, "posse" | "statusLeitura" | "valorPago">
): boolean {
	return (
		work.posse === "Na Estante" &&
		work.statusLeitura === "Não Iniciado" &&
		work.valorPago !== null &&
		work.valorPago > 0
	);
}

function effectivePagesRead(w: WorkRecord): number {
	if (w.statusLeitura === "Lido") {
		const base = w.paginas ?? w.paginaAtual ?? 0;
		const mult = Math.max(1, w.vezesLido || 1);
		return base * mult;
	}
	return Math.max(0, w.paginaAtual || 0);
}

function buildDnaRanking(
	works: WorkRecord[],
	extractor: (w: WorkRecord) => string[],
	limit = 10
): DnaRankingItem[] {
	const map = new Map<
		string,
		{ name: string; count: number; readCount: number; ratingSum: number; ratedCount: number }
	>();

	for (const w of works) {
		const seen = new Set<string>();
		for (const raw of extractor(w)) {
			const clean = raw.trim();
			if (!clean) continue;
			const key = clean
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "")
				.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);

			const entry = map.get(key) ?? {
				name: clean,
				count: 0,
				readCount: 0,
				ratingSum: 0,
				ratedCount: 0,
			};
			entry.count += 1;
			if (w.statusLeitura === "Lido") entry.readCount += 1;
			if (w.nota !== null) {
				entry.ratingSum += w.nota;
				entry.ratedCount += 1;
			}
			map.set(key, entry);
		}
	}

	return [...map.values()]
		.map((e) => ({
			name: e.name,
			count: e.count,
			readCount: e.readCount,
			avgRating: e.ratedCount > 0 ? round1(e.ratingSum / e.ratedCount) : null,
		}))
		.sort(
			(a, b) =>
				b.count - a.count ||
				(b.avgRating ?? 0) - (a.avgRating ?? 0) ||
				a.name.localeCompare(b.name, "pt-BR")
		)
		.slice(0, limit);
}

export function computeCollectionAnalytics(works: WorkRecord[]): CollectionAnalytics {
	// === 1. Overview ===
	let ownedCount = 0;
	let readCount = 0;
	let readingCount = 0;
	let wishlistCount = 0;
	let totalPagesRead = 0;
	let ratingSum = 0;
	let ratedCount = 0;

	const typeMap = new Map<
		Exclude<WorkTypeId, "all">,
		{ count: number; ownedCount: number; readCount: number; pagesRead: number }
	>();
	const yearMap = new Map<number, { readCount: number; pagesRead: number }>();

	// === 2. Financial ===
	let totalPaid = 0;
	let totalCoverPrice = 0;
	let discountPaidSum = 0;
	let discountCoverSum = 0;
	let paidWorksCount = 0;
	let paidReadCount = 0;
	let totalPaidRead = 0;
	let totalPagesReadPaid = 0;
	const valueCandidates: ValueRankingWork[] = [];
	const storeSpend = new Map<string, { name: string; count: number; totalPaid: number }>();
	const pubSpend = new Map<string, { name: string; count: number; totalPaid: number }>();
	let shamePileCount = 0;
	let shamePileTotalPaid = 0;
	const shameCandidates: ShamePileWork[] = [];

	// === 3. TBR Health & Completion ===
	let totalTbr = 0;
	let withPagesCount = 0;
	let withoutPagesCount = 0;
	let totalTbrPages = 0;
	const bucketMap: Record<TbrPageBucketId, { count: number; totalPages: number }> = {
		quick: { count: 0, totalPages: 0 },
		medium: { count: 0, totalPages: 0 },
		brick: { count: 0, totalPages: 0 },
	};
	const quickWinCandidates: Array<{ work: WorkRecord; pages: number }> = [];
	let finishedCount = 0;
	let pausedCount = 0;
	let abandonedCount = 0;
	const compByType = new Map<
		Exclude<WorkTypeId, "all">,
		{ finished: number; paused: number; abandoned: number; ratingSum: number; ratedCount: number }
	>();
	const ratingCounts: Record<"5" | "4" | "3" | "2" | "1", number> = {
		"5": 0,
		"4": 0,
		"3": 0,
		"2": 0,
		"1": 0,
	};

	for (const w of works) {
		const owned = isOwned(w);
		const pages = effectivePagesRead(w);

		if (owned) ownedCount += 1;
		if (w.statusLeitura === "Lido") {
			readCount += 1;
			finishedCount += 1;
		} else if (w.statusLeitura === "Lendo" || w.statusLeitura === "Relendo") {
			readingCount += 1;
		} else if (w.statusLeitura === "Pausado") {
			pausedCount += 1;
		} else if (w.statusLeitura === "Abandonado") {
			abandonedCount += 1;
		}

		if (w.posse === "Wishlist") wishlistCount += 1;
		totalPagesRead += pages;

		if (w.nota !== null) {
			ratingSum += w.nota;
			ratedCount += 1;
			if (w.nota >= 4.75) ratingCounts["5"] += 1;
			else if (w.nota >= 3.75) ratingCounts["4"] += 1;
			else if (w.nota >= 2.75) ratingCounts["3"] += 1;
			else if (w.nota >= 1.75) ratingCounts["2"] += 1;
			else ratingCounts["1"] += 1;
		}

		const tRow = typeMap.get(w.workTypeId) ?? {
			count: 0,
			ownedCount: 0,
			readCount: 0,
			pagesRead: 0,
		};
		tRow.count += 1;
		if (owned) tRow.ownedCount += 1;
		if (w.statusLeitura === "Lido") tRow.readCount += 1;
		tRow.pagesRead += pages;
		typeMap.set(w.workTypeId, tRow);

		const cRow = compByType.get(w.workTypeId) ?? {
			finished: 0,
			paused: 0,
			abandoned: 0,
			ratingSum: 0,
			ratedCount: 0,
		};
		if (w.statusLeitura === "Lido") cRow.finished += 1;
		else if (w.statusLeitura === "Pausado") cRow.paused += 1;
		else if (w.statusLeitura === "Abandonado") cRow.abandoned += 1;
		if (w.nota !== null) {
			cRow.ratingSum += w.nota;
			cRow.ratedCount += 1;
		}
		compByType.set(w.workTypeId, cRow);

		if (w.statusLeitura === "Lido") {
			const y = extractYear(w.dataFim) ?? extractYear(w.ultimaLeitura);
			if (y !== null) {
				const yr = yearMap.get(y) ?? { readCount: 0, pagesRead: 0 };
				yr.readCount += 1;
				yr.pagesRead += w.paginas ?? w.paginaAtual ?? 0;
				yearMap.set(y, yr);
			}
		}

		// Financial
		if (w.valorPago !== null && w.valorPago > 0) {
			paidWorksCount += 1;
			totalPaid += w.valorPago;

			if (w.valorCapa !== null && w.valorCapa > 0) {
				totalCoverPrice += w.valorCapa;
				discountPaidSum += w.valorPago;
				discountCoverSum += w.valorCapa;
			}

			if (w.statusLeitura === "Lido" && w.paginas !== null && w.paginas > 0) {
				paidReadCount += 1;
				totalPaidRead += w.valorPago;
				totalPagesReadPaid += w.paginas;
				valueCandidates.push({
					work: w,
					paid: w.valorPago,
					pages: w.paginas,
					costPerPage: round2(w.valorPago / w.paginas),
				});
			}

			if (w.loja.trim()) {
				const key = w.loja.trim().toLowerCase();
				const s = storeSpend.get(key) ?? { name: w.loja.trim(), count: 0, totalPaid: 0 };
				s.count += 1;
				s.totalPaid += w.valorPago;
				storeSpend.set(key, s);
			}

			const primaryPub = w.seloOriginal[0] || w.editora[0] || "";
			if (primaryPub) {
				const key = primaryPub.toLowerCase();
				const p = pubSpend.get(key) ?? { name: primaryPub, count: 0, totalPaid: 0 };
				p.count += 1;
				p.totalPaid += w.valorPago;
				pubSpend.set(key, p);
			}
		} else if (w.valorCapa !== null && w.valorCapa > 0 && owned) {
			totalCoverPrice += w.valorCapa;
		}

		if (isShamePileWork(w) && w.valorPago !== null) {
			shamePileCount += 1;
			shamePileTotalPaid += w.valorPago;
			shameCandidates.push({ work: w, paid: w.valorPago });
		}

		// TBR Health (owned on shelf, not yet started)
		if (w.posse === "Na Estante" && w.statusLeitura === "Não Iniciado") {
			totalTbr += 1;
			const bucket = classifyPageBucket(w.paginas);
			if (bucket && w.paginas !== null) {
				withPagesCount += 1;
				totalTbrPages += w.paginas;
				bucketMap[bucket].count += 1;
				bucketMap[bucket].totalPages += w.paginas;
				quickWinCandidates.push({ work: w, pages: w.paginas });
			} else {
				withoutPagesCount += 1;
			}
		}
	}

	const totalWorks = works.length;
	const byWorkType: WorkTypeOverviewRow[] = [...typeMap.entries()]
		.map(([workTypeId, v]) => ({
			workTypeId,
			count: v.count,
			ownedCount: v.ownedCount,
			readCount: v.readCount,
			pagesRead: v.pagesRead,
			sharePct: totalWorks > 0 ? Math.round((v.count / totalWorks) * 100) : 0,
		}))
		.sort((a, b) => b.count - a.count);

	const yearlyReadTrend: YearlyReadTrendPoint[] = [...yearMap.entries()]
		.map(([year, v]) => ({ year, readCount: v.readCount, pagesRead: v.pagesRead }))
		.sort((a, b) => a.year - b.year);

	const totalSavings = Math.max(0, round2(discountCoverSum - discountPaidSum));
	const avgDiscountPct =
		discountCoverSum > 0
			? Math.max(0, round1(((discountCoverSum - discountPaidSum) / discountCoverSum) * 100))
			: null;

	const bestValueWorks = valueCandidates
		.sort((a, b) => a.costPerPage - b.costPerPage || b.pages - a.pages)
		.slice(0, 6);

	const shamePileTopExpensive = shameCandidates
		.sort((a, b) => b.paid - a.paid)
		.slice(0, 6);

	const byStore: SpendGroupRow[] = [...storeSpend.values()]
		.map((s) => ({
			name: s.name,
			count: s.count,
			totalPaid: round2(s.totalPaid),
			sharePct: totalPaid > 0 ? Math.round((s.totalPaid / totalPaid) * 100) : 0,
		}))
		.sort((a, b) => b.totalPaid - a.totalPaid)
		.slice(0, 8);

	const byPublisher: SpendGroupRow[] = [...pubSpend.values()]
		.map((p) => ({
			name: p.name,
			count: p.count,
			totalPaid: round2(p.totalPaid),
			sharePct: totalPaid > 0 ? Math.round((p.totalPaid / totalPaid) * 100) : 0,
		}))
		.sort((a, b) => b.totalPaid - a.totalPaid)
		.slice(0, 8);

	const buckets: TbrBucketRow[] = (["quick", "medium", "brick"] as TbrPageBucketId[]).map(
		(id) => ({
			id,
			count: bucketMap[id].count,
			totalPages: bucketMap[id].totalPages,
			sharePct:
				withPagesCount > 0 ? Math.round((bucketMap[id].count / withPagesCount) * 100) : 0,
		})
	);

	const quickWins = quickWinCandidates
		.sort((a, b) => a.pages - b.pages || a.work.titulo.localeCompare(b.work.titulo, "pt-BR"))
		.slice(0, 6);

	const decidedTotal = finishedCount + pausedCount + abandonedCount;
	const completionRate =
		decidedTotal > 0 ? Math.round((finishedCount / decidedTotal) * 100) : null;

	const byWorkTypeCompletion: CompletionByTypeRow[] = [...compByType.entries()]
		.map(([workTypeId, c]) => {
			const tot = c.finished + c.paused + c.abandoned;
			return {
				workTypeId,
				finished: c.finished,
				paused: c.paused,
				abandoned: c.abandoned,
				rate: tot > 0 ? Math.round((c.finished / tot) * 100) : 0,
				avgRating: c.ratedCount > 0 ? round1(c.ratingSum / c.ratedCount) : null,
			};
		})
		.filter((r) => r.finished + r.paused + r.abandoned > 0)
		.sort((a, b) => b.finished - a.finished);

	const ratingCurve: RatingCurveRow[] = [
		{ id: "5", label: "★ 5.0", count: ratingCounts["5"], color: "#f59e0b" },
		{ id: "4", label: "★ 4.0–4.5", count: ratingCounts["4"], color: "#22c55e" },
		{ id: "3", label: "★ 3.0–3.5", count: ratingCounts["3"], color: "#38bdf8" },
		{ id: "2", label: "★ 2.0–2.5", count: ratingCounts["2"], color: "#a855f7" },
		{ id: "1", label: "★ 0.5–1.5", count: ratingCounts["1"], color: "#ef4444" },
	];

	return {
		overview: {
			totalWorks,
			ownedCount,
			readCount,
			readingCount,
			wishlistCount,
			totalPagesRead,
			avgRating: ratedCount > 0 ? round1(ratingSum / ratedCount) : null,
			ratedCount,
			byWorkType,
			yearlyReadTrend,
		},
		financial: {
			totalPaid: round2(totalPaid),
			totalCoverPrice: round2(totalCoverPrice),
			totalSavings,
			avgDiscountPct,
			paidWorksCount,
			paidReadCount,
			totalPaidRead: round2(totalPaidRead),
			totalPagesReadPaid,
			avgCostPerPageRead:
				totalPagesReadPaid > 0 ? round2(totalPaidRead / totalPagesReadPaid) : null,
			bestValueWorks,
			byStore,
			byPublisher,
			shamePileCount,
			shamePileTotalPaid: round2(shamePileTotalPaid),
			shamePileTopExpensive,
		},
		tbrHealth: {
			totalTbr,
			withPagesCount,
			withoutPagesCount,
			totalTbrPages,
			avgTbrPages: withPagesCount > 0 ? Math.round(totalTbrPages / withPagesCount) : null,
			buckets,
			quickWins,
			finishedCount,
			pausedCount,
			abandonedCount,
			completionRate,
			byWorkTypeCompletion,
			ratingCurve,
		},
		dna: {
			writers: buildDnaRanking(works, (w) => w.roteiro, 10),
			artists: buildDnaRanking(works, (w) => w.arte, 10),
			authors: buildDnaRanking(works, (w) => w.autores, 10),
			publishers: buildDnaRanking(works, (w) => w.allPublishers, 10),
			genres: buildDnaRanking(works, (w) => w.generos, 10),
			moods: buildDnaRanking(works, (w) => w.moods, 10),
		},
	};
}
