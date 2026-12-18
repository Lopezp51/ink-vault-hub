import type { ResolvedLocale } from "../i18n/types";
import type { WorkRecord, WorkTypeId } from "../types/work";
import { getLocalTodayIso } from "./readingLog";
import type { ReadingSessionInput } from "./showcase";

export type WrappedScope = number | "all";

export interface WrappedMonthBucket {
	month: number; // 1..12
	shortLabel: string;
	fullLabel: string;
	works: WorkRecord[];
	count: number;
	pages: number;
}

export interface WrappedYearTrendItem {
	year: number;
	finishedCount: number;
	pagesRead: number;
	purchasedCount: number;
}

export interface WrappedDistributionItem {
	key: string;
	label: string;
	count: number;
	percent: number;
}

export interface WrappedCreatorHighlight {
	name: string;
	count: number;
	avgRating: number | null;
}

export interface WrappedRecords {
	thickestRead: { work: WorkRecord; pages: number } | null;
	quickestRead: { work: WorkRecord; pages: number } | null;
	bestCostPerPage: { work: WorkRecord; costPerPage: number; paid: number; pages: number } | null;
	oldestPublishedRead: { work: WorkRecord; pubYear: number } | null;
}

export interface WrappedKpis {
	finishedCount: number;
	activeReadingCount: number;
	favoriteCount: number;
	totalPagesRead: number;
	averageRating: number | null;
	ratedCount: number;
	purchasedCount: number;
	totalPaid: number;
	totalCoverPrice: number;
	totalSavings: number;
}

export interface ReadingWrappedReport {
	scope: WrappedScope;
	label: string;
	finishedWorks: WorkRecord[];
	activeWorks: WorkRecord[];
	purchasedWorks: WorkRecord[];
	podium: WorkRecord[];
	months: WrappedMonthBucket[];
	peakMonth: WrappedMonthBucket | null;
	yearlyTrend: WrappedYearTrendItem[];
	byWorkType: WrappedDistributionItem[];
	byPublisher: WrappedDistributionItem[];
	byGenre: WrappedDistributionItem[];
	topWriters: WrappedCreatorHighlight[];
	topArtists: WrappedCreatorHighlight[];
	records: WrappedRecords;
	kpis: WrappedKpis;
}

const MONTHS_SHORT_PT = [
	"Jan",
	"Fev",
	"Mar",
	"Abr",
	"Mai",
	"Jun",
	"Jul",
	"Ago",
	"Set",
	"Out",
	"Nov",
	"Dez",
];
const MONTHS_LONG_PT = [
	"Janeiro",
	"Fevereiro",
	"Março",
	"Abril",
	"Maio",
	"Junho",
	"Julho",
	"Agosto",
	"Setembro",
	"Outubro",
	"Novembro",
	"Dezembro",
];
const MONTHS_SHORT_EN = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];
const MONTHS_LONG_EN = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

function round1(n: number): number {
	return Math.round(n * 10) / 10;
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

export function extractIsoYear(dateStr: string): number | null {
	if (!dateStr) return null;
	const m = dateStr.trim().match(/\b(19\d{2}|20\d{2}|21\d{2})\b/);
	if (!m) return null;
	const y = Number(m[1]);
	return Number.isFinite(y) ? y : null;
}

export function extractIsoMonth(dateStr: string): number | null {
	if (!dateStr) return null;
	const m = dateStr.trim().match(/\b\d{4}-(\d{2})(?:-\d{2})?\b/);
	if (!m) return null;
	const month = Number(m[1]);
	return Number.isFinite(month) && month >= 1 && month <= 12 ? month : null;
}

function getWorkFinishDate(w: WorkRecord): string {
	return w.dataFim || w.ultimaLeitura || "";
}

export function getAvailableWrappedYears(
	works: WorkRecord[],
	sessionsByWork: Record<string, ReadingSessionInput[]> = {}
): number[] {
	const set = new Set<number>();
	for (const w of works) {
		const y1 = extractIsoYear(w.dataFim);
		if (y1 !== null) set.add(y1);
		const y2 = extractIsoYear(w.ultimaLeitura);
		if (y2 !== null) set.add(y2);
		const y3 = extractIsoYear(w.dataCompra);
		if (y3 !== null) set.add(y3);
		const sess = sessionsByWork[w.filePath] ?? [];
		for (const s of sess) {
			const ys = extractIsoYear(s.date);
			if (ys !== null) set.add(ys);
		}
	}
	return [...set].sort((a, b) => b - a);
}

function buildDistribution(
	works: WorkRecord[],
	extractor: (w: WorkRecord) => Array<{ key: string; label: string }>,
	limit = 6
): WrappedDistributionItem[] {
	const map = new Map<string, { label: string; count: number }>();
	for (const w of works) {
		const seen = new Set<string>();
		for (const item of extractor(w)) {
			if (!item.key || seen.has(item.key)) continue;
			seen.add(item.key);
			const cur = map.get(item.key) ?? { label: item.label, count: 0 };
			cur.count += 1;
			map.set(item.key, cur);
		}
	}
	const total = works.length;
	return [...map.entries()]
		.map(([key, v]) => ({
			key,
			label: v.label,
			count: v.count,
			percent: total > 0 ? Math.round((v.count / total) * 100) : 0,
		}))
		.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "pt-BR"))
		.slice(0, limit);
}

function buildCreatorHighlights(
	works: WorkRecord[],
	extractor: (w: WorkRecord) => string[],
	limit = 5
): WrappedCreatorHighlight[] {
	const map = new Map<string, { name: string; count: number; sum: number; rated: number }>();
	for (const w of works) {
		const seen = new Set<string>();
		for (const raw of extractor(w)) {
			const clean = raw.trim();
			if (!clean) continue;
			const key = clean.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			const cur = map.get(key) ?? { name: clean, count: 0, sum: 0, rated: 0 };
			cur.count += 1;
			if (w.nota !== null) {
				cur.sum += w.nota;
				cur.rated += 1;
			}
			map.set(key, cur);
		}
	}
	return [...map.values()]
		.map((e) => ({
			name: e.name,
			count: e.count,
			avgRating: e.rated > 0 ? round1(e.sum / e.rated) : null,
		}))
		.sort(
			(a, b) =>
				b.count - a.count ||
				(b.avgRating ?? 0) - (a.avgRating ?? 0) ||
				a.name.localeCompare(b.name, "pt-BR")
		)
		.slice(0, limit);
}

function workTypeLabel(id: Exclude<WorkTypeId, "all">, locale: ResolvedLocale): string {
	const pt = locale === "pt-BR";
	switch (id) {
		case "hq":
			return pt ? "HQs" : "Comics";
		case "manga":
			return pt ? "Mangás" : "Manga";
		case "livro":
			return pt ? "Livros" : "Books";
		case "light-novel":
			return "Light Novels";
		case "graphic-novel":
			return "Graphic Novels";
		case "artbook":
			return "Artbooks";
	}
}

export function computeReadingWrapped(
	works: WorkRecord[],
	scope: WrappedScope,
	locale: ResolvedLocale = "pt-BR",
	sessionsByWork: Record<string, ReadingSessionInput[]> = {}
): ReadingWrappedReport {
	const shortNames = locale === "pt-BR" ? MONTHS_SHORT_PT : MONTHS_SHORT_EN;
	const longNames = locale === "pt-BR" ? MONTHS_LONG_PT : MONTHS_LONG_EN;
	const label =
		scope === "all"
			? locale === "pt-BR"
				? "Todos os Anos"
				: "All Time"
			: String(scope);

	const hasSessionInYear = (w: WorkRecord, year: number): boolean => {
		const sess = sessionsByWork[w.filePath] ?? [];
		return sess.some((s) => extractIsoYear(s.date) === year);
	};

	const finishedWorks = works.filter((w) => {
		if (w.statusLeitura !== "Lido") return false;
		if (scope === "all") return true;
		const finishYear = extractIsoYear(getWorkFinishDate(w));
		if (finishYear === scope) return true;
		return finishYear === null && hasSessionInYear(w, scope);
	});

	const activeWorks = works.filter((w) => {
		if (scope === "all") {
			return w.statusLeitura !== "Não Iniciado" || w.paginaAtual > 0;
		}
		if (finishedWorks.includes(w)) return true;
		return (
			extractIsoYear(w.ultimaLeitura) === scope ||
			extractIsoYear(w.dataInicio) === scope ||
			hasSessionInYear(w, scope)
		);
	});

	const purchasedWorks = works.filter((w) => {
		if (scope === "all") return Boolean(w.dataCompra) || (w.valorPago !== null && w.valorPago > 0);
		return extractIsoYear(w.dataCompra) === scope;
	});

	// Podium Top 5
	const podium = [...finishedWorks]
		.sort((a, b) => {
			const rDiff = (b.nota ?? -1) - (a.nota ?? -1);
			if (rDiff !== 0) return rDiff;
			if (a.favorito !== b.favorito) return a.favorito ? -1 : 1;
			return (b.paginas ?? 0) - (a.paginas ?? 0);
		})
		.slice(0, 5);

	// Monthly timeline
	const months: WrappedMonthBucket[] = Array.from({ length: 12 }, (_, idx) => ({
		month: idx + 1,
		shortLabel: shortNames[idx],
		fullLabel: longNames[idx],
		works: [],
		count: 0,
		pages: 0,
	}));

	for (const w of finishedWorks) {
		const finishDate = getWorkFinishDate(w);
		const m = extractIsoMonth(finishDate);
		if (m !== null) {
			const bucket = months[m - 1];
			bucket.works.push(w);
			bucket.count += 1;
			bucket.pages += w.paginas ?? w.paginaAtual ?? 0;
		}
	}

	const peakMonth =
		[...months].filter((m) => m.count > 0).sort((a, b) => b.count - a.count || b.pages - a.pages)[0] ??
		null;

	// Yearly trend (useful for All Time view)
	const trendMap = new Map<number, WrappedYearTrendItem>();
	for (const w of works) {
		if (w.statusLeitura === "Lido") {
			const y = extractIsoYear(getWorkFinishDate(w));
			if (y !== null) {
				const cur = trendMap.get(y) ?? { year: y, finishedCount: 0, pagesRead: 0, purchasedCount: 0 };
				cur.finishedCount += 1;
				cur.pagesRead += w.paginas ?? w.paginaAtual ?? 0;
				trendMap.set(y, cur);
			}
		}
		const yc = extractIsoYear(w.dataCompra);
		if (yc !== null) {
			const cur = trendMap.get(yc) ?? { year: yc, finishedCount: 0, pagesRead: 0, purchasedCount: 0 };
			cur.purchasedCount += 1;
			trendMap.set(yc, cur);
		}
	}
	const yearlyTrend = [...trendMap.values()].sort((a, b) => a.year - b.year);

	// KPIs
	let totalPagesRead = 0;
	let ratingSum = 0;
	let ratedCount = 0;
	let favoriteCount = 0;
	for (const w of finishedWorks) {
		totalPagesRead += w.paginas ?? w.paginaAtual ?? 0;
		if (w.nota !== null) {
			ratingSum += w.nota;
			ratedCount += 1;
		}
		if (w.favorito) favoriteCount += 1;
	}
	// Add in-progress pages for active non-finished works
	for (const w of activeWorks) {
		if (w.statusLeitura !== "Lido" && w.paginaAtual > 0) {
			totalPagesRead += w.paginaAtual;
		}
	}

	let totalPaid = 0;
	let totalCoverPrice = 0;
	let savingsPaid = 0;
	let savingsCover = 0;
	for (const w of purchasedWorks) {
		if (w.valorPago !== null && w.valorPago > 0) {
			totalPaid += w.valorPago;
			if (w.valorCapa !== null && w.valorCapa > 0) {
				totalCoverPrice += w.valorCapa;
				savingsPaid += w.valorPago;
				savingsCover += w.valorCapa;
			}
		}
	}

	// Records
	const withPages = finishedWorks.filter((w) => w.paginas !== null && w.paginas > 0);
	const thickest =
		[...withPages].sort((a, b) => (b.paginas ?? 0) - (a.paginas ?? 0))[0] ?? null;
	const quickest =
		[...withPages].sort((a, b) => (a.paginas ?? 0) - (b.paginas ?? 0))[0] ?? null;

	const costCandidates = finishedWorks
		.filter((w) => w.valorPago !== null && w.valorPago > 0 && w.paginas !== null && w.paginas > 0)
		.map((w) => ({
			work: w,
			paid: w.valorPago!,
			pages: w.paginas!,
			costPerPage: round2(w.valorPago! / w.paginas!),
		}))
		.sort((a, b) => a.costPerPage - b.costPerPage);

	const oldest =
		finishedWorks
			.filter((w) => w.pubYear !== null && w.pubYear > 1900)
			.sort((a, b) => (a.pubYear ?? 9999) - (b.pubYear ?? 9999))[0] ?? null;

	const dnaSource = finishedWorks.length > 0 ? finishedWorks : activeWorks;

	return {
		scope,
		label,
		finishedWorks,
		activeWorks,
		purchasedWorks,
		podium,
		months,
		peakMonth,
		yearlyTrend,
		byWorkType: buildDistribution(dnaSource, (w) => [
			{ key: w.workTypeId, label: workTypeLabel(w.workTypeId, locale) },
		]),
		byPublisher: buildDistribution(
			dnaSource,
			(w) => w.allPublishers.map((p) => ({ key: p.toLowerCase(), label: p })),
			6
		),
		byGenre: buildDistribution(
			dnaSource,
			(w) => w.generos.map((g) => ({ key: g.toLowerCase(), label: g })),
			6
		),
		topWriters: buildCreatorHighlights(
			dnaSource,
			(w) => [...w.roteiro, ...w.autores],
			5
		),
		topArtists: buildCreatorHighlights(dnaSource, (w) => w.arte, 5),
		records: {
			thickestRead: thickest ? { work: thickest, pages: thickest.paginas! } : null,
			quickestRead: quickest ? { work: quickest, pages: quickest.paginas! } : null,
			bestCostPerPage: costCandidates[0] ?? null,
			oldestPublishedRead: oldest ? { work: oldest, pubYear: oldest.pubYear! } : null,
		},
		kpis: {
			finishedCount: finishedWorks.length,
			activeReadingCount: activeWorks.length,
			favoriteCount,
			totalPagesRead,
			averageRating: ratedCount > 0 ? round1(ratingSum / ratedCount) : null,
			ratedCount,
			purchasedCount: purchasedWorks.length,
			totalPaid: round2(totalPaid),
			totalCoverPrice: round2(totalCoverPrice),
			totalSavings: Math.max(0, round2(savingsCover - savingsPaid)),
		},
	};
}

function linkWork(w: WorkRecord): string {
	const stem = w.fileName.replace(/\.md$/i, "").trim() || w.titulo;
	return `[[${stem}]]`;
}

export function buildReadingWrappedMarkdown(
	report: ReadingWrappedReport,
	formatCurrency: (val: number | null) => string,
	locale: ResolvedLocale = "pt-BR"
): string {
	const pt = locale === "pt-BR";
	const today = getLocalTodayIso();
	const lines: string[] = [
		"---",
		"type: retrospectiva",
		`periodo: ${JSON.stringify(report.label)}`,
		`gerado_em: ${today}`,
		`lidos: ${report.kpis.finishedCount}`,
		`paginas_lidas: ${report.kpis.totalPagesRead}`,
		"---",
		"",
		`# ✨ Reading Wrapped — ${report.label}`,
		"",
		pt ? "## Resumo do Período" : "## Period Summary",
		"",
		pt ? "| Métrica | Valor |" : "| Metric | Value |",
		"| :--- | ---: |",
		`| ${pt ? "Obras concluídas" : "Works finished"} | **${report.kpis.finishedCount}** |`,
		`| ${pt ? "Páginas lidas" : "Pages read"} | **${report.kpis.totalPagesRead.toLocaleString(pt ? "pt-BR" : "en-US")}** |`,
		`| ${pt ? "Nota média" : "Average rating"} | **${report.kpis.averageRating !== null ? `★ ${report.kpis.averageRating} / 5` : "—"}** |`,
		`| ${pt ? "Favoritos" : "Favorites"} | **${report.kpis.favoriteCount}** |`,
		`| ${pt ? "Compras registradas" : "Purchases logged"} | **${report.kpis.purchasedCount}** (${formatCurrency(report.kpis.totalPaid)}) |`,
		`| ${pt ? "Economia real" : "Real savings"} | **${formatCurrency(report.kpis.totalSavings)}** |`,
		"",
	];

	if (report.podium.length > 0) {
		lines.push(pt ? "## 🏆 Pódio Top 5" : "## 🏆 Top 5 Podium", "");
		const medals = ["🥇", "🥈", "🥉", "#4", "#5"];
		report.podium.forEach((w, idx) => {
			const ratingStr = w.nota !== null ? ` · ★ ${w.nota}` : "";
			const pagesStr = w.paginas ? ` · ${w.paginas}p` : "";
			lines.push(`${idx + 1}. ${medals[idx] ?? ""} ${linkWork(w)}${ratingStr}${pagesStr}`);
		});
		lines.push("");
	}

	if (report.topWriters.length > 0 || report.topArtists.length > 0) {
		lines.push(pt ? "## 🧬 Criadores em Destaque" : "## 🧬 Featured Creators", "");
		if (report.topWriters.length > 0) {
			lines.push(
				`- **${pt ? "Roteiro / Autores" : "Writers / Authors"}:** ${report.topWriters
					.map((c) => `${c.name} (${c.count}${c.avgRating ? ` · ★ ${c.avgRating}` : ""})`)
					.join(", ")}`
			);
		}
		if (report.topArtists.length > 0) {
			lines.push(
				`- **${pt ? "Arte / Desenho" : "Artists"}:** ${report.topArtists
					.map((c) => `${c.name} (${c.count}${c.avgRating ? ` · ★ ${c.avgRating}` : ""})`)
					.join(", ")}`
			);
		}
		lines.push("");
	}

	const recLines: string[] = [];
	if (report.records.thickestRead) {
		recLines.push(
			`- **${pt ? "Maior tijolo lido" : "Thickest read"}:** ${linkWork(report.records.thickestRead.work)} (${report.records.thickestRead.pages}p)`
		);
	}
	if (report.records.quickestRead) {
		recLines.push(
			`- **${pt ? "Leitura mais rápida" : "Quickest read"}:** ${linkWork(report.records.quickestRead.work)} (${report.records.quickestRead.pages}p)`
		);
	}
	if (report.records.bestCostPerPage) {
		recLines.push(
			`- **${pt ? "Melhor custo-benefício" : "Best value"}:** ${linkWork(report.records.bestCostPerPage.work)} (${formatCurrency(report.records.bestCostPerPage.costPerPage)}/pág)`
		);
	}
	if (report.records.oldestPublishedRead) {
		recLines.push(
			`- **${pt ? "Edição mais antiga lida" : "Oldest edition read"}:** ${linkWork(report.records.oldestPublishedRead.work)} (${report.records.oldestPublishedRead.pubYear})`
		);
	}
	if (recLines.length > 0) {
		lines.push(pt ? "## 🏅 Recordes & Curiosidades" : "## 🏅 Records & Highlights", "", ...recLines, "");
	}

	return lines.join("\n");
}
