import type {
	CharacterRecord,
	FilterState,
	SortOption,
	WorkRecord,
	WorkTypeId,
} from "../types/work";
import { workMatchesCharacterFilter } from "./characters";
import { workHasVariantFlagOrCovers } from "./variantCovers";

function norm(s: string): string {
	return s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

export function applyFiltersAndSort(
	works: WorkRecord[],
	filters: FilterState,
	intlLocale = "pt-BR",
	characters: CharacterRecord[] = []
): WorkRecord[] {
	const q = norm(filters.search);
	const pubFilter = filters.publisher ? norm(filters.publisher) : null;
	const fmtFilter = filters.format ? norm(filters.format) : null;
	const seriesFilter = filters.series ? norm(filters.series) : null;
	const colFilter = filters.collection ? norm(filters.collection) : null;
	const creatorFilter = filters.creator ? norm(filters.creator) : null;
	const genreFilter = filters.genre ? norm(filters.genre) : null;
	const moodFilter = filters.mood ? norm(filters.mood) : null;

	const filtered = works.filter((w) => {
		if (filters.workType !== "all" && w.workTypeId !== filters.workType) {
			return false;
		}
		if (pubFilter && !w.allPublishers.some((p) => norm(p) === pubFilter)) {
			return false;
		}
		if (filters.ownership.length > 0 && !filters.ownership.includes(w.posse)) {
			return false;
		}
		if (
			filters.readingStatuses.length > 0 &&
			!filters.readingStatuses.includes(w.statusLeitura)
		) {
			return false;
		}
		if (fmtFilter && norm(w.formato) !== fmtFilter) {
			return false;
		}
		if (filters.media && w.midia !== filters.media) {
			return false;
		}
		if (seriesFilter && norm(w.serie) !== seriesFilter) {
			return false;
		}
		if (colFilter && !w.colecoes.some((c) => norm(c) === colFilter)) {
			return false;
		}
		if (creatorFilter && !w.allCreators.some((c) => norm(c) === creatorFilter)) {
			return false;
		}
		if (
			filters.character &&
			!workMatchesCharacterFilter(
				w,
				filters.character,
				filters.includeCharacterVariants,
				characters
			)
		) {
			return false;
		}
		if (genreFilter && !w.generos.some((g) => norm(g) === genreFilter)) {
			return false;
		}
		if (moodFilter && !w.moods.some((m) => norm(m) === moodFilter)) {
			return false;
		}
		if (filters.onlyFavorites && !w.favorito) {
			return false;
		}
		if (filters.onlyOnSaleWatch && !w.pegarEmPromocao) {
			return false;
		}
		if (filters.onlySubscription && !w.assinatura) {
			return false;
		}
		if (filters.onlyMissingCover && Boolean(w.cover || w.capasVariantes.length > 0)) {
			return false;
		}
		if (filters.onlyMissingRating && w.nota !== null) {
			return false;
		}
		if (
			filters.onlyUnreadOwned &&
			!(w.posse === "Na Estante" && w.statusLeitura === "Não Iniciado")
		) {
			return false;
		}
		if (filters.onlyUnreviewed && w.revisado) {
			return false;
		}
		if (filters.onlyVariantCovers && !workHasVariantFlagOrCovers(w)) {
			return false;
		}
		if (filters.minRating !== null && (w.nota === null || w.nota < filters.minRating)) {
			return false;
		}
		if (q) {
			const hay = [
				w.titulo,
				w.serie,
				w.universo,
				w.isbn,
				...w.colecoes,
				...w.personagens,
				...w.allPublishers,
				...w.allCreators,
				...w.generos,
				...w.capasVariantes.flatMap((v) => [v.rotulo, v.artista, v.tipo]),
			]
				.filter(Boolean)
				.map(norm)
				.join(" ");
			if (!hay.includes(q)) return false;
		}
		return true;
	});

	return sortWorks(filtered, filters.sort, intlLocale);
}

function compareTitles(a: WorkRecord, b: WorkRecord, intlLocale: string): number {
	return a.titulo.localeCompare(b.titulo, intlLocale, { numeric: true, sensitivity: "base" });
}

export function sortWorks(
	works: WorkRecord[],
	sort: SortOption,
	intlLocale = "pt-BR"
): WorkRecord[] {
	const copy = [...works];
	copy.sort((a, b) => {
		switch (sort) {
			case "title-asc":
				return compareTitles(a, b, intlLocale);
			case "title-desc":
				return compareTitles(b, a, intlLocale);
			case "volume-asc": {
				const vA = a.volumeNumber ?? 999999;
				const vB = b.volumeNumber ?? 999999;
				if (vA !== vB) return vA - vB;
				return compareTitles(a, b, intlLocale);
			}
			case "rating-desc": {
				const diff = (b.nota ?? -1) - (a.nota ?? -1);
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "last-read-desc": {
				const diff = (b.ultimaLeitura || "").localeCompare(a.ultimaLeitura || "");
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "pub-desc": {
				const diff = (b.dataPublicacao || "").localeCompare(a.dataPublicacao || "");
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "pub-asc": {
				const aVal = a.dataPublicacao || "9999-99-99";
				const bVal = b.dataPublicacao || "9999-99-99";
				const diff = aVal.localeCompare(bVal);
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "pages-desc": {
				const diff = (b.paginas ?? 0) - (a.paginas ?? 0);
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "paid-desc": {
				const diff = (b.valorPago ?? -1) - (a.valorPago ?? -1);
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
			case "recent-added": {
				const diff = b.ctime - a.ctime;
				return diff !== 0 ? diff : compareTitles(a, b, intlLocale);
			}
		}
	});
	return copy;
}

export function computeWorkTypeCounts(works: WorkRecord[]): Record<WorkTypeId, number> {
	const counts: Record<WorkTypeId, number> = {
		all: works.length,
		hq: 0,
		manga: 0,
		livro: 0,
		"light-novel": 0,
		"graphic-novel": 0,
		artbook: 0,
	};
	for (const w of works) {
		counts[w.workTypeId] = (counts[w.workTypeId] ?? 0) + 1;
	}
	return counts;
}

export function computePublisherCounts(
	works: WorkRecord[],
	workType: WorkTypeId
): Array<{ name: string; count: number }> {
	const map = new Map<string, number>();
	for (const w of works) {
		if (workType !== "all" && w.workTypeId !== workType) continue;
		for (const pub of w.allPublishers) {
			map.set(pub, (map.get(pub) ?? 0) + 1);
		}
	}
	return [...map.entries()]
		.map(([name, count]) => ({ name, count }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function countActiveAdvancedFilters(filters: FilterState): number {
	let count = 0;
	if (filters.ownership.length > 0) count++;
	if (filters.readingStatuses.length > 0) count++;
	if (filters.format) count++;
	if (filters.media) count++;
	if (filters.series) count++;
	if (filters.collection) count++;
	if (filters.creator) count++;
	if (filters.character) count++;
	if (filters.genre) count++;
	if (filters.mood) count++;
	if (filters.onlyFavorites) count++;
	if (filters.onlyOnSaleWatch) count++;
	if (filters.onlySubscription) count++;
	if (filters.onlyMissingCover) count++;
	if (filters.onlyMissingRating) count++;
	if (filters.onlyUnreadOwned) count++;
	if (filters.onlyUnreviewed) count++;
	if (filters.onlyVariantCovers) count++;
	if (filters.minRating !== null) count++;
	return count;
}
