import {
	KNOWN_ORIGINAL_IMPRINTS,
	inferSeriesAndVolume,
	normalizeFormatName,
	normalizePublisherName,
	workTypeToId,
} from "../data/publishersAndTypes";
import type { CanonicalWorkType, WorkEditableFields } from "../types/work";
import type { WorkSearchCandidate } from "./types";

function splitPublishersAndImprints(
	rawPublishers: string[],
	rawImprints: string[]
): { editora: string[]; seloOriginal: string[] } {
	const editora: string[] = [];
	const seloOriginal: string[] = [];
	const pushUnique = (arr: string[], val: string) => {
		const norm = normalizePublisherName(val);
		if (norm && !arr.includes(norm)) arr.push(norm);
	};

	for (const imp of rawImprints) pushUnique(seloOriginal, imp);
	for (const pub of rawPublishers) {
		const norm = normalizePublisherName(pub);
		if (!norm) continue;
		if (KNOWN_ORIGINAL_IMPRINTS.has(norm)) {
			pushUnique(seloOriginal, norm);
		} else {
			pushUnique(editora, norm);
		}
	}
	return { editora, seloOriginal };
}

/**
 * Extracts digits (and trailing X for ISBN-10) and validates length 10 or 13.
 */
export function cleanIsbn(raw: string): string {
	const cleaned = raw.replace(/[^0-9xX]/g, "").toUpperCase();
	if (cleaned.length === 13 && /^\d{13}$/.test(cleaned)) return cleaned;
	if (cleaned.length === 10 && /^\d{9}[\dX]$/.test(cleaned)) return cleaned;
	return "";
}

function normalizeDateLoose(raw: unknown): string {
	if (typeof raw !== "string" && typeof raw !== "number") return "";
	const s = String(raw).trim();
	if (!s) return "";
	const full = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
	if (full) {
		return `${full[1]}-${full[2].padStart(2, "0")}-${full[3].padStart(2, "0")}`;
	}
	const ym = s.match(/^(\d{4})-(\d{1,2})$/);
	if (ym) {
		return `${ym[1]}-${ym[2].padStart(2, "0")}-01`;
	}
	const yr = s.match(/^(\d{4})$/);
	if (yr) {
		return `${yr[1]}-01-01`;
	}
	return "";
}

function stripHtml(raw: string | undefined | null): string {
	if (!raw) return "";
	return raw
		.replace(/<br\s*\/?>/gi, "\n")
		.replace(/<\/p>/gi, "\n")
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&quot;/gi, '"')
		.replace(/&#39;/gi, "'")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

function dedupeStrings(arr: Array<string | undefined | null>): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of arr) {
		const trimmed = (item ?? "").trim();
		if (!trimmed) continue;
		const key = trimmed.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(trimmed);
	}
	return out;
}

function inferTypeFromCategories(
	categories: string[],
	title: string,
	publisherNames: string[]
): CanonicalWorkType {
	const blob = [...categories, title, ...publisherNames]
		.join(" ")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();
	if (/\b(manga|mangas|tankobon|shonen|seinen|shojo|josei)\b/.test(blob)) return "Manga";
	if (/\b(light novel)\b/.test(blob)) return "Light Novel";
	if (/\b(artbook|art of)\b/.test(blob)) return "Artbook";
	if (/\b(graphic novel)\b/.test(blob)) return "Graphic Novel";
	if (/\b(comics?|quadrinhos?|hq|dc comics|marvel|image comics|panini comics)\b/.test(blob)) {
		return "HQ";
	}
	return "Livro";
}

function upgradeGoogleCoverUrl(raw: string | undefined): string {
	if (!raw) return "";
	return raw
		.trim()
		.replace(/^http:\/\//i, "https://")
		.replace(/&edge=curl/gi, "");
}

export function normalizeBrasilApiIsbn(
	payload: Record<string, unknown>,
	fallbackIsbn = ""
): WorkSearchCandidate | null {
	const titulo = typeof payload.title === "string" ? payload.title.trim() : "";
	if (!titulo) return null;

	const subtitulo = typeof payload.subtitle === "string" ? payload.subtitle.trim() : "";
	const authors = Array.isArray(payload.authors)
		? dedupeStrings(payload.authors.map((a) => String(a)))
		: [];
	const publisherRaw = typeof payload.publisher === "string" ? [payload.publisher] : [];
	const { editora, seloOriginal } = splitPublishersAndImprints(publisherRaw, []);
	const subjects = Array.isArray(payload.subjects)
		? dedupeStrings(payload.subjects.map((s) => String(s))).slice(0, 6)
		: [];
	const pagesNum =
		typeof payload.page_count === "number" && payload.page_count > 0
			? Math.round(payload.page_count)
			: null;
	const isbn = cleanIsbn(String(payload.isbn ?? fallbackIsbn));
	const dataPublicacao = normalizeDateLoose(payload.year);
	const fmt = normalizeFormatName(typeof payload.format === "string" ? payload.format : "");
	const coverUrl =
		typeof payload.cover_url === "string" ? payload.cover_url.trim().replace(/^http:\/\//i, "https://") : "";
	const obs = stripHtml(typeof payload.synopsis === "string" ? payload.synopsis : "").slice(0, 800);
	const inferred = inferSeriesAndVolume(titulo);
	const tipoObra = inferTypeFromCategories(subjects, titulo, [...editora, ...seloOriginal]);

	return {
		id: `brasilapi:${isbn || titulo}`,
		source: "brasilapi",
		sourceLabel: "BrasilAPI (CBL)",
		titulo,
		subtitulo: subtitulo || undefined,
		tipoObra,
		serie: inferred.serie,
		volume: inferred.volume,
		totalVolumesSerie: null,
		autores: authors,
		roteiro: [],
		arte: [],
		cores: [],
		editora,
		seloOriginal,
		formato: fmt,
		paginas: pagesNum,
		isbn,
		dataPublicacao,
		idiomaEdicao: "PT-BR",
		generos: subjects,
		coverUrl,
		observacoes: obs,
	};
}

export function normalizeGoogleBooksItem(item: Record<string, unknown>): WorkSearchCandidate | null {
	const info = (item.volumeInfo ?? {}) as Record<string, unknown>;
	const titulo = typeof info.title === "string" ? info.title.trim() : "";
	if (!titulo) return null;

	const subtitulo = typeof info.subtitle === "string" ? info.subtitle.trim() : "";
	const fullTitle =
		subtitulo && !titulo.toLowerCase().includes(subtitulo.toLowerCase())
			? `${titulo}: ${subtitulo}`
			: titulo;
	const authors = Array.isArray(info.authors)
		? dedupeStrings(info.authors.map((a) => String(a)))
		: [];
	const publisherRaw = typeof info.publisher === "string" ? [info.publisher] : [];
	const { editora, seloOriginal } = splitPublishersAndImprints(publisherRaw, []);
	const categories = Array.isArray(info.categories)
		? dedupeStrings(info.categories.map((c) => String(c))).slice(0, 6)
		: [];

	const identifiers = Array.isArray(info.industryIdentifiers)
		? (info.industryIdentifiers as Array<{ type?: string; identifier?: string }>)
		: [];
	const isbn13 = identifiers.find((x) => x.type === "ISBN_13")?.identifier;
	const isbn10 = identifiers.find((x) => x.type === "ISBN_10")?.identifier;
	const isbn = cleanIsbn(isbn13 ?? isbn10 ?? "");

	const imageLinks = (info.imageLinks ?? {}) as Record<string, string | undefined>;
	const coverUrl = upgradeGoogleCoverUrl(
		imageLinks.extraLarge ||
			imageLinks.large ||
			imageLinks.medium ||
			imageLinks.thumbnail ||
			imageLinks.smallThumbnail
	);

	const langRaw = typeof info.language === "string" ? info.language.trim().toLowerCase() : "";
	const idiomaEdicao =
		langRaw === "pt" || langRaw === "pt-br"
			? "PT-BR"
			: langRaw === "en"
				? "EN"
				: langRaw === "ja"
					? "JP"
					: langRaw
						? langRaw.toUpperCase()
						: "PT-BR";

	const pages =
		typeof info.pageCount === "number" && info.pageCount > 0 ? Math.round(info.pageCount) : null;
	const inferred = inferSeriesAndVolume(titulo);
	const tipoObra = inferTypeFromCategories(categories, fullTitle, [...editora, ...seloOriginal]);

	return {
		id: `gbooks:${String(item.id ?? isbn ?? titulo)}`,
		source: "google-books",
		sourceLabel: "Google Books",
		titulo: fullTitle,
		subtitulo: subtitulo || undefined,
		tipoObra,
		serie: inferred.serie,
		volume: inferred.volume,
		totalVolumesSerie: null,
		autores: authors,
		roteiro: [],
		arte: [],
		cores: [],
		editora,
		seloOriginal,
		formato: "",
		paginas: pages,
		isbn,
		dataPublicacao: normalizeDateLoose(info.publishedDate),
		idiomaEdicao,
		generos: categories,
		coverUrl,
		observacoes: stripHtml(typeof info.description === "string" ? info.description : "").slice(
			0,
			800
		),
	};
}

export function normalizeOpenLibraryDoc(doc: Record<string, unknown>): WorkSearchCandidate | null {
	const titulo = typeof doc.title === "string" ? doc.title.trim() : "";
	if (!titulo) return null;

	const authors = Array.isArray(doc.author_name)
		? dedupeStrings(doc.author_name.map((a) => String(a)))
		: [];
	const publishersRaw = Array.isArray(doc.publisher)
		? doc.publisher.slice(0, 2).map((p) => String(p))
		: [];
	const { editora, seloOriginal } = splitPublishersAndImprints(publishersRaw, []);
	const subjects = Array.isArray(doc.subject)
		? dedupeStrings(doc.subject.map((s) => String(s))).slice(0, 6)
		: [];
	const isbnArr = Array.isArray(doc.isbn) ? doc.isbn.map((x) => cleanIsbn(String(x))).filter(Boolean) : [];
	const isbn = isbnArr.find((x) => x.length === 13) ?? isbnArr[0] ?? "";
	const coverId = typeof doc.cover_i === "number" ? doc.cover_i : null;
	const coverUrl = coverId
		? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
		: isbn
			? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`
			: "";
	const pages =
		typeof doc.number_of_pages_median === "number" && doc.number_of_pages_median > 0
			? Math.round(doc.number_of_pages_median)
			: null;
	const inferred = inferSeriesAndVolume(titulo);
	const tipoObra = inferTypeFromCategories(subjects, titulo, [...editora, ...seloOriginal]);

	return {
		id: `ol:${String(doc.key ?? isbn ?? titulo)}`,
		source: "open-library",
		sourceLabel: "Open Library",
		titulo,
		tipoObra,
		serie: inferred.serie,
		volume: inferred.volume,
		totalVolumesSerie: null,
		autores: authors,
		roteiro: [],
		arte: [],
		cores: [],
		editora,
		seloOriginal,
		formato: "",
		paginas: pages,
		isbn,
		dataPublicacao: normalizeDateLoose(doc.first_publish_year),
		idiomaEdicao: "PT-BR",
		generos: subjects,
		coverUrl,
		observacoes: "",
	};
}

export function normalizeAniListMedia(media: Record<string, unknown>): WorkSearchCandidate | null {
	const titleObj = (media.title ?? {}) as Record<string, string | undefined>;
	const titulo = (titleObj.english || titleObj.romaji || titleObj.native || "").trim();
	if (!titulo) return null;

	const formatStr = typeof media.format === "string" ? media.format.toUpperCase() : "MANGA";
	const tipoObra: CanonicalWorkType = formatStr === "NOVEL" ? "Light Novel" : "Manga";

	const roteiro: string[] = [];
	const arte: string[] = [];
	const autores: string[] = [];

	const staffObj = media.staff as
		| { edges?: Array<{ role?: string; node?: { name?: { full?: string } } }> }
		| undefined;
	for (const edge of staffObj?.edges ?? []) {
		const name = edge.node?.name?.full?.trim();
		if (!name) continue;
		const role = (edge.role ?? "").toLowerCase();
		if (role.includes("story") && role.includes("art")) {
			roteiro.push(name);
			arte.push(name);
		} else if (role.includes("story") || role.includes("original creator")) {
			roteiro.push(name);
		} else if (role.includes("art") || role.includes("illustr")) {
			arte.push(name);
		} else if (autores.length < 3) {
			autores.push(name);
		}
	}

	const startDate = (media.startDate ?? {}) as { year?: number; month?: number; day?: number };
	const dataPublicacao = startDate.year
		? `${startDate.year}-${String(startDate.month || 1).padStart(2, "0")}-${String(startDate.day || 1).padStart(2, "0")}`
		: "";

	const coverObj = (media.coverImage ?? {}) as { extraLarge?: string; large?: string };
	const coverUrl = (coverObj.extraLarge || coverObj.large || "").trim();
	const genres = Array.isArray(media.genres)
		? dedupeStrings(media.genres.map((g) => String(g))).slice(0, 6)
		: [];
	const volumes =
		typeof media.volumes === "number" && media.volumes > 0 ? Math.round(media.volumes) : null;

	return {
		id: `anilist:${String(media.id ?? titulo)}`,
		source: "anilist",
		sourceLabel: "AniList",
		titulo,
		subtitulo:
			titleObj.romaji && titleObj.romaji !== titulo ? titleObj.romaji : undefined,
		tipoObra,
		serie: titulo,
		volume: "1",
		totalVolumesSerie: volumes,
		autores: dedupeStrings(autores),
		roteiro: dedupeStrings(roteiro),
		arte: dedupeStrings(arte),
		cores: [],
		editora: [],
		seloOriginal: [],
		formato: tipoObra === "Manga" ? "Tankobon" : "",
		paginas: null,
		isbn: "",
		dataPublicacao,
		idiomaEdicao: "PT-BR",
		generos: genres,
		coverUrl,
		observacoes: stripHtml(typeof media.description === "string" ? media.description : "").slice(
			0,
			800
		),
	};
}

export function normalizeJikanManga(item: Record<string, unknown>): WorkSearchCandidate | null {
	const titulo = String(item.title_english || item.title || "").trim();
	if (!titulo) return null;

	const typeRaw = String(item.type ?? "").toLowerCase();
	const tipoObra: CanonicalWorkType = typeRaw.includes("novel") ? "Light Novel" : "Manga";
	const authorsArr = Array.isArray(item.authors)
		? dedupeStrings(
				(item.authors as Array<{ name?: string }>).map((a) =>
					(a.name ?? "").split(",").reverse().map((p) => p.trim()).join(" ")
				)
			)
		: [];
	const genres = Array.isArray(item.genres)
		? dedupeStrings((item.genres as Array<{ name?: string }>).map((g) => g.name ?? "")).slice(0, 6)
		: [];
	const images = (item.images ?? {}) as { jpg?: { large_image_url?: string; image_url?: string } };
	const coverUrl = (images.jpg?.large_image_url || images.jpg?.image_url || "").trim();
	const published = (item.published ?? {}) as { from?: string };
	const volumes =
		typeof item.volumes === "number" && item.volumes > 0 ? Math.round(item.volumes) : null;

	return {
		id: `jikan:${String(item.mal_id ?? titulo)}`,
		source: "jikan",
		sourceLabel: "Jikan (MAL)",
		titulo,
		tipoObra,
		serie: titulo,
		volume: "1",
		totalVolumesSerie: volumes,
		autores: authorsArr,
		roteiro: [],
		arte: [],
		cores: [],
		editora: [],
		seloOriginal: [],
		formato: tipoObra === "Manga" ? "Tankobon" : "",
		paginas: null,
		isbn: "",
		dataPublicacao: normalizeDateLoose(published.from),
		idiomaEdicao: "PT-BR",
		generos: genres,
		coverUrl,
		observacoes: stripHtml(typeof item.synopsis === "string" ? item.synopsis : "").slice(0, 800),
	};
}

export function normalizeComicVineItem(
	item: Record<string, unknown>,
	resource: "volume" | "issue" = "volume"
): WorkSearchCandidate | null {
	const volumeObj = (item.volume ?? {}) as { name?: string };
	const rawName = typeof item.name === "string" ? item.name.trim() : "";
	const issueNum =
		item.issue_number !== undefined && item.issue_number !== null
			? String(item.issue_number).trim()
			: "";

	let titulo = rawName;
	let serie = "";
	let volume = "";

	if (resource === "issue") {
		const volName = (volumeObj.name ?? "").trim();
		serie = volName || rawName;
		volume = issueNum;
		if (volName && issueNum) {
			titulo = rawName ? `${volName} #${issueNum} - ${rawName}` : `${volName} #${issueNum}`;
		} else {
			titulo = rawName || volName;
		}
	} else {
		serie = rawName;
		const inf = inferSeriesAndVolume(rawName);
		if (inf.volume) {
			serie = inf.serie;
			volume = inf.volume;
		}
	}

	if (!titulo) return null;

	const publisherObj = (item.publisher ?? {}) as { name?: string };
	const pubList = publisherObj.name ? [normalizePublisherName(publisherObj.name)] : [];
	const { editora, seloOriginal } = splitPublishersAndImprints(pubList, []);

	const imageObj = (item.image ?? {}) as {
		super_url?: string;
		medium_url?: string;
		small_url?: string;
	};
	const coverUrl = (imageObj.super_url || imageObj.medium_url || imageObj.small_url || "").trim();

	const roteiro: string[] = [];
	const arte: string[] = [];
	const cores: string[] = [];
	if (Array.isArray(item.person_credits)) {
		for (const p of item.person_credits as Array<{ name?: string; role?: string }>) {
			const name = (p.name ?? "").trim();
			const role = (p.role ?? "").toLowerCase();
			if (!name) continue;
			if (role.includes("writer") || role.includes("script") || role.includes("plot")) {
				roteiro.push(name);
			}
			if (
				role.includes("pencil") ||
				role.includes("ink") ||
				role.includes("artist") ||
				role.includes("illustr")
			) {
				arte.push(name);
			}
			if (role.includes("color")) {
				cores.push(name);
			}
		}
	}

	const countOfIssues =
		typeof item.count_of_issues === "number" && item.count_of_issues > 0
			? Math.round(item.count_of_issues)
			: null;

	return {
		id: `cv:${resource}:${String(item.id ?? titulo)}`,
		source: "comic-vine",
		sourceLabel: "Comic Vine",
		titulo,
		tipoObra: "HQ",
		serie,
		volume,
		totalVolumesSerie: countOfIssues,
		autores: [],
		roteiro: dedupeStrings(roteiro),
		arte: dedupeStrings(arte),
		cores: dedupeStrings(cores),
		editora,
		seloOriginal,
		formato: resource === "issue" ? "Grampo" : "",
		paginas: null,
		isbn: "",
		dataPublicacao: normalizeDateLoose(item.cover_date ?? item.store_date ?? item.start_year),
		idiomaEdicao: "EN",
		generos: [],
		coverUrl,
		observacoes: stripHtml(
			typeof item.deck === "string" && item.deck.trim()
				? item.deck
				: typeof item.description === "string"
					? item.description
					: ""
		).slice(0, 800),
		detailUrl:
			typeof item.api_detail_url === "string" ? item.api_detail_url.trim() : undefined,
	};
}

export function normalizeMetronIssue(item: Record<string, unknown>): WorkSearchCandidate | null {
	const seriesObj = (item.series ?? {}) as { name?: string };
	const issueName = typeof item.issue === "string" ? item.issue.trim() : "";
	const numberStr =
		item.number !== undefined && item.number !== null ? String(item.number).trim() : "";
	const serie = (seriesObj.name ?? "").trim();
	const titulo = issueName || (serie && numberStr ? `${serie} #${numberStr}` : serie);
	if (!titulo) return null;

	const pubName =
		typeof (item.publisher as { name?: string } | undefined)?.name === "string"
			? [(item.publisher as { name: string }).name]
			: [];
	const { editora, seloOriginal } = splitPublishersAndImprints(pubName, []);

	return {
		id: `metron:${String(item.id ?? titulo)}`,
		source: "metron",
		sourceLabel: "Metron",
		titulo,
		tipoObra: "HQ",
		serie: serie || titulo,
		volume: numberStr,
		totalVolumesSerie: null,
		autores: [],
		roteiro: [],
		arte: [],
		cores: [],
		editora,
		seloOriginal,
		formato: "Grampo",
		paginas: null,
		isbn: "",
		dataPublicacao: normalizeDateLoose(item.cover_date ?? item.store_date),
		idiomaEdicao: "EN",
		generos: [],
		coverUrl: typeof item.image === "string" ? item.image.trim() : "",
		observacoes: stripHtml(typeof item.desc === "string" ? item.desc : "").slice(0, 800),
	};
}

/**
 * Merges ISBN lookup results prioritizing Brazilian CBL data for publisher/pages/title
 * while enriching with Google Books / Open Library HD covers, synopses, and dates.
 */
export function mergeIsbnCandidates(
	brasilApi: WorkSearchCandidate | null,
	googleBooks: WorkSearchCandidate | null,
	openLibrary: WorkSearchCandidate | null
): WorkSearchCandidate | null {
	const ordered = [brasilApi, googleBooks, openLibrary].filter(
		(x): x is WorkSearchCandidate => Boolean(x)
	);
	if (ordered.length === 0) return null;
	if (ordered.length === 1) return ordered[0];

	const primary = ordered[0];
	const pickFirstStr = (fn: (c: WorkSearchCandidate) => string): string =>
		ordered.map(fn).find((v) => Boolean(v.trim())) ?? "";
	const pickFirstNum = (fn: (c: WorkSearchCandidate) => number | null): number | null =>
		ordered.map(fn).find((v) => v !== null && v > 0) ?? null;

	const sources = ordered.map((c) => c.sourceLabel).join(" + ");

	return {
		...primary,
		id: `isbn-merged:${pickFirstStr((c) => c.isbn) || primary.titulo}`,
		sourceLabel: sources,
		titulo: primary.titulo,
		tipoObra:
			ordered.find((c) => c.tipoObra !== "Livro")?.tipoObra ?? primary.tipoObra,
		serie: pickFirstStr((c) => c.serie),
		volume: pickFirstStr((c) => c.volume),
		autores: dedupeStrings(ordered.flatMap((c) => c.autores)),
		editora: dedupeStrings(ordered.flatMap((c) => c.editora)),
		seloOriginal: dedupeStrings(ordered.flatMap((c) => c.seloOriginal)),
		formato: pickFirstStr((c) => c.formato),
		paginas: pickFirstNum((c) => c.paginas),
		isbn: pickFirstStr((c) => c.isbn),
		dataPublicacao:
			ordered.find((c) => c.dataPublicacao.length === 10 && !c.dataPublicacao.endsWith("-01-01"))
				?.dataPublicacao ?? pickFirstStr((c) => c.dataPublicacao),
		idiomaEdicao: pickFirstStr((c) => c.idiomaEdicao) || "PT-BR",
		generos: dedupeStrings(ordered.flatMap((c) => c.generos)).slice(0, 6),
		coverUrl:
			googleBooks?.coverUrl || brasilApi?.coverUrl || openLibrary?.coverUrl || "",
		observacoes:
			ordered
				.map((c) => c.observacoes)
				.sort((a, b) => b.length - a.length)[0] ?? "",
	};
}

export function candidateToWorkDraft(c: WorkSearchCandidate): WorkEditableFields {
	const typeTag = workTypeToId(c.tipoObra);
	return {
		titulo: c.titulo,
		tipoObra: c.tipoObra,
		serie: c.serie,
		volume: c.volume,
		totalVolumesSerie: c.totalVolumesSerie,
		colecoes: [],
		universo: "",
		personagens: [],
		autores: [...c.autores],
		roteiro: [...c.roteiro],
		arte: [...c.arte],
		cores: [...c.cores],
		tradutor: [],
		editora: [...c.editora],
		seloOriginal: [...c.seloOriginal],
		formato: c.formato,
		midia: "Física",
		paginas: c.paginas,
		isbn: c.isbn,
		edicoesOriginais: "",
		dataPublicacao: c.dataPublicacao,
		idiomaEdicao: c.idiomaEdicao || "PT-BR",
		posse: "Na Estante",
		emprestadoPara: "",
		pegarEmPromocao: false,
		planejoPegarEm: "",
		assinatura: false,
		loja: "",
		valorCapa: null,
		valorPago: null,
		dataCompra: "",
		dataEntrega: "",
		ensacadoEm: "",
		localizacao: "",
		statusLeitura: "Não Iniciado",
		paginaAtual: 0,
		dataInicio: "",
		dataFim: "",
		ultimaLeitura: "",
		vezesLido: 0,
		nota: null,
		favorito: false,
		revisado: false,
		generos: [...c.generos],
		moods: [],
		ritmo: "",
		caderno: false,
		cover: c.coverUrl,
		capaVariante: false,
		capaAtiva: "",
		capasVariantes: [],
		hero: "",
		heroPosition: 50,
		heroFit: "cover",
		arquivoLeitura: "",
		galeria: [],
		listas: [],
		tags: ["obra", typeTag],
		observacoes: c.observacoes,
	};
}
