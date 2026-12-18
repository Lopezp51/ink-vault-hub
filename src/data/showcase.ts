import type { InkVaultSettings, WorkRecord, WorkTypeId } from "../types/work";

export interface MonthlyReadingBar {
	month: number; // 1..12
	pages: number;
	titles: number;
	isCurrentMonth: boolean;
	isRecordMonth: boolean;
}

export interface ReadingSessionInput {
	date: string;
	page: number | null;
}

export interface HeatmapDay {
	date: string; // YYYY-MM-DD
	day: number; // 1..31
	count: number;
	pages: number;
	workTitles: string[];
	level: 0 | 1 | 2 | 3 | 4;
}

export interface HeatmapMonth {
	month: number; // 1..12
	activeDays: number;
	totalPages: number;
	startWeekday: number; // 0 (Sun) .. 6 (Sat)
	days: HeatmapDay[];
}

export interface MonthlyHistoryGroup {
	key: string; // YYYY-MM
	year: number;
	month: number;
	works: WorkRecord[];
	totalPages: number;
	avgRating: number | null;
}

export interface ReadingProgressDashboard {
	availableYears: number[];
	focusYear: number | "all";
	focusMonth: number; // 1..12
	monthPages: number;
	monthTitles: number;
	yearPages: number;
	yearTitles: number;
	allTimePages: number;
	allTimeTitles: number;
	avgRating: number | null;
	goalMonthPagesPct: number;
	goalMonthTitlesPct: number;
	goalYearPagesPct: number;
	goalYearTitlesPct: number;
	monthlyBars: MonthlyReadingBar[];
	heatmapDays: HeatmapDay[];
	heatmapMonths: HeatmapMonth[];
	longestStreakDays: number;
	activeDaysInYear: number;
	formatBreakdown: Array<{ name: string; count: number; pct: number }>;
	topCollections: Array<{ name: string; count: number; pages: number }>;
	monthlyGroups: MonthlyHistoryGroup[];
}

export interface TrackingItem {
	work: WorkRecord;
	daysWaiting: number | null;
	isOverdueRelease: boolean;
}

export type WishlistRecorte = "all" | "released" | "planned" | "promo" | "subscription";

export interface ShowcaseLogisticsData {
	currentlyReading: WorkRecord[];
	readingQueue: WorkRecord[]; // Na Estante + Não Iniciado
	trackingItems: TrackingItem[]; // Pré-Venda + Em Trânsito
	inTransitCount: number;
	preOrderCount: number;
	upcomingReleases: WorkRecord[];
	recentReleases: WorkRecord[];
	wishlistAll: WorkRecord[];
	wishlistReleased: WorkRecord[];
	wishlistPlanned: Array<{ period: string; works: WorkRecord[] }>;
	wishlistPromo: WorkRecord[];
	wishlistSubscription: WorkRecord[];
	recentPurchases: WorkRecord[];
	monthSpend: number;
	yearSpend: number;
	totalSpend: number;
	podiumTop5: WorkRecord[];
	hallHighlights: WorkRecord[];
	hallFavorites: WorkRecord[];
	hallFiveStars: WorkRecord[];
}

function parseIsoParts(iso: string | undefined | null): { y: number; m: number; d: number } | null {
	if (!iso) return null;
	const match = iso.trim().match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
	if (!match) return null;
	return {
		y: Number(match[1]),
		m: Number(match[2]),
		d: match[3] ? Number(match[3]) : 1,
	};
}

function diffDaysIso(fromIso: string, toIso: string): number | null {
	const a = parseIsoParts(fromIso);
	const b = parseIsoParts(toIso);
	if (!a || !b) return null;
	const tA = Date.UTC(a.y, a.m - 1, a.d);
	const tB = Date.UTC(b.y, b.m - 1, b.d);
	return Math.max(0, Math.round((tB - tA) / 86400000));
}

function getWorkReadDate(w: WorkRecord): string {
	return w.ultimaLeitura || w.dataFim || w.dataInicio || "";
}

function getWorkEffectivePages(w: WorkRecord): number {
	if (w.statusLeitura === "Lido") return w.paginas ?? w.paginaAtual ?? 0;
	return w.paginaAtual || 0;
}

function computeLongestStreak(sortedUniqueDates: string[]): number {
	if (sortedUniqueDates.length === 0) return 0;
	let best = 1;
	let cur = 1;
	for (let i = 1; i < sortedUniqueDates.length; i++) {
		const diff = diffDaysIso(sortedUniqueDates[i - 1], sortedUniqueDates[i]);
		if (diff === 1) {
			cur++;
			if (cur > best) best = cur;
		} else if (diff && diff > 1) {
			cur = 1;
		}
	}
	return best;
}

export function computeReadingProgressDashboard(
	works: WorkRecord[],
	settings: Pick<
		InkVaultSettings,
		"goalPagesMonth" | "goalTitlesMonth" | "goalPagesYear" | "goalTitlesYear"
	>,
	options: {
		todayIso: string;
		focusYear?: number | "all";
		focusMonth?: number;
		heatmapYear?: number;
		workType?: WorkTypeId;
		onlyHighRated?: boolean;
		sessionsByWork?: Record<string, ReadingSessionInput[]>;
	}
): ReadingProgressDashboard {
	const todayParts = parseIsoParts(options.todayIso) ?? { y: 2026, m: 12, d: 15 };
	const focusYear = options.focusYear ?? todayParts.y;
	const focusMonth = options.focusMonth ?? todayParts.m;
	const sessionsByWork = options.sessionsByWork ?? {};

	const readWorksAll = works.filter((w) => {
		if (options.workType && options.workType !== "all" && w.workTypeId !== options.workType) {
			return false;
		}
		if (options.onlyHighRated && (w.nota === null || w.nota < 4.5)) {
			return false;
		}
		const hasLogs = (sessionsByWork[w.filePath]?.length ?? 0) > 0;
		return w.statusLeitura === "Lido" || Boolean(w.ultimaLeitura) || hasLogs;
	});

	const yearSet = new Set<number>([todayParts.y]);
	for (const w of readWorksAll) {
		const p = parseIsoParts(getWorkReadDate(w));
		if (p) yearSet.add(p.y);
		for (const s of sessionsByWork[w.filePath] ?? []) {
			const sp = parseIsoParts(s.date);
			if (sp) yearSet.add(sp.y);
		}
	}
	const availableYears = [...yearSet].sort((a, b) => b - a);
	const chartYear = focusYear === "all" ? todayParts.y : focusYear;
	const activeHeatmapYear = options.heatmapYear ?? chartYear;

	let monthPages = 0;
	let monthTitles = 0;
	let yearPages = 0;
	let yearTitles = 0;
	let allTimePages = 0;
	let allTimeTitles = 0;
	let ratingSum = 0;
	let ratingCount = 0;

	const monthlyAcc = Array.from({ length: 12 }, (_, idx) => ({
		month: idx + 1,
		pages: 0,
		titles: 0,
	}));

	const dayMap = new Map<string, { count: number; pages: number; titles: Set<string> }>();
	const formatMap = new Map<string, number>();
	const colMap = new Map<string, { count: number; pages: number }>();
	const groupMap = new Map<string, WorkRecord[]>();

	const addDaySession = (dateIso: string, deltaPages: number, workTitle: string) => {
		const sp = parseIsoParts(dateIso);
		if (!sp) return;
		const safeDelta = Math.max(0, deltaPages);

		if (sp.y === activeHeatmapYear) {
			const fullIso = `${sp.y}-${String(sp.m).padStart(2, "0")}-${String(sp.d).padStart(2, "0")}`;
			const curDay = dayMap.get(fullIso) ?? { count: 0, pages: 0, titles: new Set<string>() };
			curDay.count++;
			curDay.pages += safeDelta;
			curDay.titles.add(workTitle);
			dayMap.set(fullIso, curDay);
		}

		if (sp.y === chartYear) {
			yearPages += safeDelta;
			monthlyAcc[sp.m - 1].pages += safeDelta;
			if (sp.m === focusMonth) {
				monthPages += safeDelta;
			}
		}
	};

	for (const w of readWorksAll) {
		const pages = getWorkEffectivePages(w);
		const readDate = getWorkReadDate(w);
		const parts = parseIsoParts(readDate);

		allTimePages += pages;
		allTimeTitles++;

		const inScope = focusYear === "all" || (parts && parts.y === focusYear);
		if (inScope) {
			if (w.nota !== null) {
				ratingSum += w.nota;
				ratingCount++;
			}
			const fmt = w.formato || w.tipoObra;
			formatMap.set(fmt, (formatMap.get(fmt) ?? 0) + 1);

			for (const col of w.colecoes.length > 0 ? w.colecoes : w.serie ? [w.serie] : []) {
				const cur = colMap.get(col) ?? { count: 0, pages: 0 };
				cur.count++;
				cur.pages += pages;
				colMap.set(col, cur);
			}

			if (parts) {
				const key = `${parts.y}-${String(parts.m).padStart(2, "0")}`;
				const arr = groupMap.get(key) ?? [];
				arr.push(w);
				groupMap.set(key, arr);
			}
		}

		// Title counts remain tied to the work's read/completion date
		if (parts && parts.y === chartYear) {
			yearTitles++;
			monthlyAcc[parts.m - 1].titles++;
			if (parts.m === focusMonth) {
				monthTitles++;
			}
		}

		// Daily sessions: prefer individual reading logs (delta pages per session day)
		const rawLogs = (sessionsByWork[w.filePath] ?? []).filter((s) => Boolean(parseIsoParts(s.date)));
		if (rawLogs.length > 0) {
			const ascLogs = [...rawLogs].sort((a, b) => {
				if (a.date !== b.date) return a.date.localeCompare(b.date);
				return (a.page ?? 0) - (b.page ?? 0);
			});
			let accPage = 0;
			for (const log of ascLogs) {
				let delta = 0;
				if (log.page !== null && Number.isFinite(log.page)) {
					delta = log.page >= accPage ? log.page - accPage : log.page;
					accPage = log.page;
				}
				addDaySession(log.date, delta, w.titulo);
			}
			if (w.statusLeitura === "Lido" && pages > accPage && readDate) {
				addDaySession(readDate, pages - accPage, w.titulo);
			}
		} else if (readDate) {
			addDaySession(readDate, pages, w.titulo);
		}
	}

	const maxMonthPages = Math.max(0, ...monthlyAcc.map((b) => b.pages));
	const monthlyBars: MonthlyReadingBar[] = monthlyAcc.map((b) => ({
		...b,
		isCurrentMonth: chartYear === todayParts.y && b.month === todayParts.m,
		isRecordMonth: maxMonthPages > 0 && b.pages === maxMonthPages,
	}));

	// Build 12-month calendar heatmap & flat heatmapDays for activeHeatmapYear
	const heatmapDays: HeatmapDay[] = [];
	const heatmapMonths: HeatmapMonth[] = [];

	for (let m = 1; m <= 12; m++) {
		const daysInMonth = new Date(Date.UTC(activeHeatmapYear, m, 0)).getUTCDate();
		const startWeekday = new Date(Date.UTC(activeHeatmapYear, m - 1, 1)).getUTCDay();
		const mDays: HeatmapDay[] = [];
		let mActive = 0;
		let mPages = 0;

		for (let d = 1; d <= daysInMonth; d++) {
			const iso = `${activeHeatmapYear}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
			const hit = dayMap.get(iso);
			const count = hit?.count ?? 0;
			const dayPages = hit?.pages ?? 0;
			const workTitles = hit ? [...hit.titles] : [];
			if (count > 0) {
				mActive++;
				mPages += dayPages;
			}
			const level: 0 | 1 | 2 | 3 | 4 =
				count === 0
					? 0
					: dayPages >= 220 || count >= 3
						? 4
						: dayPages >= 120 || count >= 2
							? 3
							: dayPages >= 50
								? 2
								: 1;
			const cell: HeatmapDay = {
				date: iso,
				day: d,
				count,
				pages: dayPages,
				workTitles,
				level,
			};
			mDays.push(cell);
			heatmapDays.push(cell);
		}

		heatmapMonths.push({
			month: m,
			activeDays: mActive,
			totalPages: mPages,
			startWeekday,
			days: mDays,
		});
	}

	const activeDatesSorted = [...dayMap.keys()].sort();
	const longestStreakDays = computeLongestStreak(activeDatesSorted);

	const totalFmt = [...formatMap.values()].reduce((a, b) => a + b, 0) || 1;
	const formatBreakdown = [...formatMap.entries()]
		.map(([name, count]) => ({ name, count, pct: Math.round((count / totalFmt) * 100) }))
		.sort((a, b) => b.count - a.count)
		.slice(0, 6);

	const topCollections = [...colMap.entries()]
		.map(([name, info]) => ({ name, ...info }))
		.sort((a, b) => b.count - a.count || b.pages - a.pages)
		.slice(0, 5);

	const monthlyGroups: MonthlyHistoryGroup[] = [...groupMap.entries()]
		.sort((a, b) => b[0].localeCompare(a[0]))
		.map(([key, list]) => {
			const [yStr, mStr] = key.split("-");
			const sortedList = [...list].sort((a, b) =>
				getWorkReadDate(b).localeCompare(getWorkReadDate(a))
			);
			const totalPages = sortedList.reduce((acc, w) => acc + getWorkEffectivePages(w), 0);
			const rated = sortedList.filter((w) => w.nota !== null);
			const avg =
				rated.length > 0
					? Math.round((rated.reduce((s, w) => s + (w.nota ?? 0), 0) / rated.length) * 10) / 10
					: null;
			return {
				key,
				year: Number(yStr),
				month: Number(mStr),
				works: sortedList,
				totalPages,
				avgRating: avg,
			};
		});

	const pct = (val: number, goal: number) =>
		goal > 0 ? Math.min(100, Math.round((val / goal) * 100)) : 0;

	return {
		availableYears,
		focusYear,
		focusMonth,
		monthPages,
		monthTitles,
		yearPages,
		yearTitles,
		allTimePages,
		allTimeTitles,
		avgRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
		goalMonthPagesPct: pct(monthPages, settings.goalPagesMonth),
		goalMonthTitlesPct: pct(monthTitles, settings.goalTitlesMonth),
		goalYearPagesPct: pct(yearPages, settings.goalPagesYear),
		goalYearTitlesPct: pct(yearTitles, settings.goalTitlesYear),
		monthlyBars,
		heatmapDays,
		heatmapMonths,
		longestStreakDays,
		activeDaysInYear: activeDatesSorted.length,
		formatBreakdown,
		topCollections,
		monthlyGroups,
	};
}

export function computeShowcaseLogistics(
	works: WorkRecord[],
	todayIso: string
): ShowcaseLogisticsData {
	const todayParts = parseIsoParts(todayIso) ?? { y: 2026, m: 12, d: 15 };
	const curYmPrefix = `${todayParts.y}-${String(todayParts.m).padStart(2, "0")}`;
	const curYearPrefix = `${todayParts.y}-`;

	const currentlyReading = works
		.filter((w) => w.statusLeitura === "Lendo" || w.statusLeitura === "Relendo")
		.sort((a, b) => (b.ultimaLeitura || "").localeCompare(a.ultimaLeitura || ""));

	const readingQueue = works
		.filter((w) => w.posse === "Na Estante" && w.statusLeitura === "Não Iniciado")
		.sort((a, b) => (b.dataEntrega || b.dataCompra || "").localeCompare(a.dataEntrega || a.dataCompra || ""));

	const trackingItems: TrackingItem[] = works
		.filter((w) => w.posse === "Em Trânsito" || w.posse === "Pré-Venda")
		.map((w) => {
			const isFuturePreOrder = Boolean(
				w.posse === "Pré-Venda" && w.dataCompra && w.dataCompra > todayIso
			);
			const effectiveReleaseDate =
				w.posse === "Pré-Venda" && w.dataCompra ? w.dataCompra : w.dataPublicacao;
			return {
				work: w,
				daysWaiting:
					w.dataCompra && !isFuturePreOrder ? diffDaysIso(w.dataCompra, todayIso) : null,
				isOverdueRelease: Boolean(effectiveReleaseDate && effectiveReleaseDate <= todayIso),
			};
		})
		.sort((a, b) => {
			if (a.work.posse !== b.work.posse) {
				return a.work.posse === "Em Trânsito" ? -1 : 1;
			}
			return (b.daysWaiting ?? -1) - (a.daysWaiting ?? -1);
		});

	const inTransitCount = trackingItems.filter((x) => x.work.posse === "Em Trânsito").length;
	const preOrderCount = trackingItems.filter((x) => x.work.posse === "Pré-Venda").length;

	const withPubDate = works.filter((w) => Boolean(w.dataPublicacao));
	const upcomingReleases = withPubDate
		.filter((w) => w.dataPublicacao > todayIso)
		.sort((a, b) => a.dataPublicacao.localeCompare(b.dataPublicacao));
	const recentReleases = withPubDate
		.filter((w) => w.dataPublicacao <= todayIso)
		.sort((a, b) => b.dataPublicacao.localeCompare(a.dataPublicacao))
		.slice(0, 12);

	const wishlistAll = works
		.filter((w) => w.posse === "Wishlist")
		.sort((a, b) => (a.dataPublicacao || "9999").localeCompare(b.dataPublicacao || "9999"));
	const wishlistReleased = wishlistAll.filter(
		(w) => Boolean(w.dataPublicacao && w.dataPublicacao <= todayIso)
	);
	const wishlistPromo = wishlistAll.filter((w) => w.pegarEmPromocao);
	const wishlistSubscription = wishlistAll.filter((w) => w.assinatura);

	const plannedMap = new Map<string, WorkRecord[]>();
	for (const w of wishlistAll) {
		const key = w.planejoPegarEm || "Sem data definida";
		const list = plannedMap.get(key) ?? [];
		list.push(w);
		plannedMap.set(key, list);
	}
	const wishlistPlanned = [...plannedMap.entries()]
		.sort((a, b) => {
			if (a[0] === "Sem data definida") return 1;
			if (b[0] === "Sem data definida") return -1;
			return a[0].localeCompare(b[0]);
		})
		.map(([period, list]) => ({ period, works: list }));

	const recentPurchases = works
		.filter((w) => w.posse !== "Wishlist" && (w.dataCompra || w.dataEntrega || (w.valorPago ?? 0) > 0))
		.sort((a, b) =>
			(b.dataCompra || b.dataEntrega || "").localeCompare(a.dataCompra || a.dataEntrega || "")
		);

	let monthSpend = 0;
	let yearSpend = 0;
	let totalSpend = 0;
	for (const w of recentPurchases) {
		const paid = w.valorPago ?? 0;
		if (paid <= 0) continue;
		totalSpend += paid;
		const dt = w.dataCompra || w.dataEntrega || "";
		if (dt.startsWith(curYearPrefix)) yearSpend += paid;
		if (dt.startsWith(curYmPrefix)) monthSpend += paid;
	}

	const ratedWorks = works
		.filter((w) => w.nota !== null || w.favorito)
		.sort((a, b) => {
			const rDiff = (b.nota ?? 0) - (a.nota ?? 0);
			if (rDiff !== 0) return rDiff;
			if (a.favorito !== b.favorito) return a.favorito ? -1 : 1;
			return (b.paginas ?? 0) - (a.paginas ?? 0);
		});

	const podiumTop5 = ratedWorks.slice(0, 5);
	const hallHighlights = ratedWorks.slice(0, 12);
	const hallFavorites = works
		.filter((w) => w.favorito)
		.sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0))
		.slice(0, 12);
	const hallFiveStars = works
		.filter((w) => w.nota !== null && w.nota >= 4.5)
		.sort((a, b) => (b.nota ?? 0) - (a.nota ?? 0) || (b.ultimaLeitura || "").localeCompare(a.ultimaLeitura || ""))
		.slice(0, 12);

	return {
		currentlyReading,
		readingQueue,
		trackingItems,
		inTransitCount,
		preOrderCount,
		upcomingReleases,
		recentReleases,
		wishlistAll,
		wishlistReleased,
		wishlistPlanned,
		wishlistPromo,
		wishlistSubscription,
		recentPurchases,
		monthSpend: Math.round(monthSpend * 100) / 100,
		yearSpend: Math.round(yearSpend * 100) / 100,
		totalSpend: Math.round(totalSpend * 100) / 100,
		podiumTop5,
		hallHighlights,
		hallFavorites,
		hallFiveStars,
	};
}

export interface PublicationYearGroup {
	year: number | "unknown";
	works: WorkRecord[];
}

export interface PublicationCatalogData {
	availableYears: number[];
	totalCount: number;
	groups: PublicationYearGroup[];
}

function matchesShowcaseQuery(w: WorkRecord, q: string): boolean {
	if (!q) return true;
	const hay = [
		w.titulo,
		w.serie,
		...w.allPublishers,
		...w.colecoes,
		w.loja,
		w.formato,
	]
		.filter(Boolean)
		.join(" ")
		.toLowerCase();
	return hay.includes(q);
}

export function groupWorksByPublicationYear(
	works: WorkRecord[],
	options: {
		year?: number | "all";
		workType?: WorkTypeId;
		search?: string;
		sort?: "desc" | "asc";
		includeUndated?: boolean;
	} = {}
): PublicationCatalogData {
	const yearFilter = options.year ?? "all";
	const workType = options.workType ?? "all";
	const q = (options.search ?? "").trim().toLowerCase();
	const sortDir = options.sort ?? "desc";

	const yearSet = new Set<number>();
	const baseFiltered = works.filter((w) => {
		if (workType !== "all" && w.workTypeId !== workType) return false;
		if (q && !matchesShowcaseQuery(w, q)) return false;
		const p = parseIsoParts(w.dataPublicacao);
		const yr = p?.y ?? w.pubYear ?? null;
		if (yr !== null) {
			yearSet.add(yr);
			return true;
		}
		return Boolean(options.includeUndated);
	});

	const availableYears = [...yearSet].sort((a, b) => b - a);
	const map = new Map<number | "unknown", WorkRecord[]>();

	for (const w of baseFiltered) {
		const p = parseIsoParts(w.dataPublicacao);
		const yr: number | "unknown" = p?.y ?? w.pubYear ?? "unknown";
		if (yearFilter !== "all" && yr !== yearFilter) continue;
		const list = map.get(yr) ?? [];
		list.push(w);
		map.set(yr, list);
	}

	const keys = [...map.keys()].sort((a, b) => {
		if (a === "unknown") return 1;
		if (b === "unknown") return -1;
		return sortDir === "desc" ? b - a : a - b;
	});

	let totalCount = 0;
	const groups: PublicationYearGroup[] = keys.map((yr) => {
		const list = [...(map.get(yr) ?? [])].sort((a, b) => {
			const dA = a.dataPublicacao || (a.pubYear ? `${a.pubYear}-00-00` : "");
			const dB = b.dataPublicacao || (b.pubYear ? `${b.pubYear}-00-00` : "");
			const cmp = sortDir === "desc" ? dB.localeCompare(dA) : dA.localeCompare(dB);
			if (cmp !== 0) return cmp;
			return a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true });
		});
		totalCount += list.length;
		return { year: yr, works: list };
	});

	return { availableYears, totalCount, groups };
}

export interface PurchaseYearGroup {
	year: number | "unknown";
	works: WorkRecord[];
	totalSpend: number;
}

export interface PurchaseHistoryData {
	availableYears: number[];
	totalCount: number;
	totalSpend: number;
	groups: PurchaseYearGroup[];
}

export function groupWorksByPurchaseYear(
	works: WorkRecord[],
	options: {
		year?: number | "all";
		workType?: WorkTypeId;
		search?: string;
		sort?: "desc" | "asc";
	} = {}
): PurchaseHistoryData {
	const yearFilter = options.year ?? "all";
	const workType = options.workType ?? "all";
	const q = (options.search ?? "").trim().toLowerCase();
	const sortDir = options.sort ?? "desc";

	const yearSet = new Set<number>();
	const purchased = works.filter((w) => {
		if (w.posse === "Wishlist") return false;
		const hasPurchaseInfo = Boolean(w.dataCompra || w.dataEntrega || (w.valorPago ?? 0) > 0);
		if (!hasPurchaseInfo) return false;
		if (workType !== "all" && w.workTypeId !== workType) return false;
		if (q && !matchesShowcaseQuery(w, q)) return false;
		const p = parseIsoParts(w.dataCompra || w.dataEntrega);
		if (p) yearSet.add(p.y);
		return true;
	});

	const availableYears = [...yearSet].sort((a, b) => b - a);
	const map = new Map<number | "unknown", WorkRecord[]>();

	for (const w of purchased) {
		const p = parseIsoParts(w.dataCompra || w.dataEntrega);
		const yr: number | "unknown" = p?.y ?? "unknown";
		if (yearFilter !== "all" && yr !== yearFilter) continue;
		const list = map.get(yr) ?? [];
		list.push(w);
		map.set(yr, list);
	}

	const keys = [...map.keys()].sort((a, b) => {
		if (a === "unknown") return 1;
		if (b === "unknown") return -1;
		return sortDir === "desc" ? b - a : a - b;
	});

	let totalCount = 0;
	let totalSpend = 0;

	const groups: PurchaseYearGroup[] = keys.map((yr) => {
		const list = [...(map.get(yr) ?? [])].sort((a, b) => {
			const dA = a.dataCompra || a.dataEntrega || "";
			const dB = b.dataCompra || b.dataEntrega || "";
			const cmp = sortDir === "desc" ? dB.localeCompare(dA) : dA.localeCompare(dB);
			if (cmp !== 0) return cmp;
			return a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true });
		});
		const groupSpend =
			Math.round(list.reduce((acc, w) => acc + (w.valorPago ?? 0), 0) * 100) / 100;
		totalCount += list.length;
		totalSpend += groupSpend;
		return { year: yr, works: list, totalSpend: groupSpend };
	});

	return {
		availableYears,
		totalCount,
		totalSpend: Math.round(totalSpend * 100) / 100,
		groups,
	};
}
