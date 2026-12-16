import { requestUrl } from "obsidian";
import type { InkVaultSettings } from "../types/work";
import {
	cleanIsbn,
	mergeIsbnCandidates,
	normalizeAniListMedia,
	normalizeBrasilApiIsbn,
	normalizeComicVineItem,
	normalizeGoogleBooksItem,
	normalizeJikanManga,
	normalizeMetronIssue,
	normalizeOpenLibraryDoc,
} from "./normalizeCandidate";
import type { SearchResponse, WorkSearchCandidate } from "./types";

const USER_AGENT = "InkVaultHub/0.1.0 (+https://github.com/Lopezp51/ink-vault-hub)";

function parseJsonSafe<T>(resp: { json?: unknown; text: string }): T | null {
	try {
		return (resp.json ?? JSON.parse(resp.text)) as T;
	} catch {
		return null;
	}
}

async function fetchBrasilApiIsbn(isbn: string): Promise<WorkSearchCandidate | null> {
	const resp = await requestUrl({
		url: `https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`,
		method: "GET",
		headers: { Accept: "application/json" },
		throw: false,
	});
	if (resp.status < 200 || resp.status >= 300) return null;
	const data = parseJsonSafe<Record<string, unknown>>(resp);
	return data ? normalizeBrasilApiIsbn(data, isbn) : null;
}

async function fetchGoogleBooks(
	q: string,
	apiKey: string,
	maxResults = 12
): Promise<WorkSearchCandidate[]> {
	const key = apiKey.trim();
	const url =
		`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${maxResults}` +
		(key ? `&key=${encodeURIComponent(key)}` : "");

	const resp = await requestUrl({
		url,
		method: "GET",
		headers: { Accept: "application/json" },
		throw: false,
	});
	if (resp.status < 200 || resp.status >= 300) {
		throw new Error(`Google Books HTTP ${resp.status}`);
	}
	const payload = parseJsonSafe<{ items?: Array<Record<string, unknown>> }>(resp);
	const items = payload?.items ?? [];
	return items
		.map(normalizeGoogleBooksItem)
		.filter((x): x is WorkSearchCandidate => Boolean(x));
}

async function fetchOpenLibrary(q: string, limit = 12): Promise<WorkSearchCandidate[]> {
	const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}`;
	const resp = await requestUrl({
		url,
		method: "GET",
		headers: { Accept: "application/json", "User-Agent": USER_AGENT },
		throw: false,
	});
	if (resp.status < 200 || resp.status >= 300) {
		throw new Error(`Open Library HTTP ${resp.status}`);
	}
	const payload = parseJsonSafe<{ docs?: Array<Record<string, unknown>> }>(resp);
	return (payload?.docs ?? [])
		.map(normalizeOpenLibraryDoc)
		.filter((x): x is WorkSearchCandidate => Boolean(x));
}

/**
 * ISBN-10 / ISBN-13 cascade: BrasilAPI (CBL) + Google Books in parallel, with Open Library fallback.
 */
export async function lookupByIsbn(
	rawIsbn: string,
	settings: Pick<InkVaultSettings, "googleBooksApiKey">
): Promise<SearchResponse> {
	const isbn = cleanIsbn(rawIsbn);
	if (!isbn) {
		return { candidates: [], warnings: ["ISBN inválido. Informe 10 ou 13 dígitos."] };
	}

	const warnings: string[] = [];
	const [brRes, gbRes] = await Promise.allSettled([
		fetchBrasilApiIsbn(isbn),
		fetchGoogleBooks(`isbn:${isbn}`, settings.googleBooksApiKey, 3),
	]);

	const brCandidate = brRes.status === "fulfilled" ? brRes.value : null;
	const gbCandidate =
		gbRes.status === "fulfilled" && gbRes.value.length > 0 ? gbRes.value[0] : null;
	if (gbRes.status === "rejected") {
		warnings.push(`Google Books: ${String(gbRes.reason)}`);
	}

	let olCandidate: WorkSearchCandidate | null = null;
	if (!brCandidate && !gbCandidate) {
		try {
			const olList = await fetchOpenLibrary(`isbn:${isbn}`, 3);
			olCandidate = olList[0] ?? null;
		} catch (err) {
			warnings.push(`Open Library: ${err instanceof Error ? err.message : String(err)}`);
		}
	}

	const merged = mergeIsbnCandidates(brCandidate, gbCandidate, olCandidate);
	const candidates: WorkSearchCandidate[] = [];
	if (merged) candidates.push(merged);
	if (brCandidate && gbCandidate) {
		// Also offer individual source records in case the user prefers one raw version
		candidates.push(brCandidate, gbCandidate);
	}

	return { candidates, warnings };
}

export async function searchBooks(
	query: string,
	settings: Pick<InkVaultSettings, "googleBooksApiKey">,
	source: "google-books" | "open-library" = "google-books"
): Promise<SearchResponse> {
	const trimmed = query.trim();
	if (!trimmed) return { candidates: [], warnings: [] };

	const warnings: string[] = [];
	if (source === "open-library") {
		const candidates = await fetchOpenLibrary(trimmed, 12);
		return { candidates, warnings };
	}

	try {
		const candidates = await fetchGoogleBooks(trimmed, settings.googleBooksApiKey, 12);
		if (candidates.length > 0) return { candidates, warnings };
		// Automatic fallback to Open Library when Google Books finds nothing
		const fallback = await fetchOpenLibrary(trimmed, 10);
		return { candidates: fallback, warnings };
	} catch (err) {
		warnings.push(`Google Books: ${err instanceof Error ? err.message : String(err)}`);
		const fallback = await fetchOpenLibrary(trimmed, 10);
		return { candidates: fallback, warnings };
	}
}

const ANILIST_SEARCH_QUERY = `
query ($search: String, $perPage: Int) {
  Page(page: 1, perPage: $perPage) {
    media(search: $search, type: MANGA, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
      id
      format
      volumes
      genres
      description(asHtml: false)
      startDate { year month day }
      title { romaji english native }
      coverImage { extraLarge large }
      staff(perPage: 8) {
        edges {
          role
          node { name { full } }
        }
      }
    }
  }
}
`;

export async function searchManga(
	query: string,
	source: "anilist" | "jikan" = "anilist"
): Promise<SearchResponse> {
	const trimmed = query.trim();
	if (!trimmed) return { candidates: [], warnings: [] };

	if (source === "jikan") {
		const resp = await requestUrl({
			url: `https://api.jikan.moe/v4/manga?q=${encodeURIComponent(trimmed)}&limit=12`,
			method: "GET",
			headers: { Accept: "application/json" },
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			throw new Error(`Jikan HTTP ${resp.status}`);
		}
		const payload = parseJsonSafe<{ data?: Array<Record<string, unknown>> }>(resp);
		const candidates = (payload?.data ?? [])
			.map(normalizeJikanManga)
			.filter((x): x is WorkSearchCandidate => Boolean(x));
		return { candidates, warnings: [] };
	}

	const resp = await requestUrl({
		url: "https://graphql.anilist.co",
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
		},
		body: JSON.stringify({
			query: ANILIST_SEARCH_QUERY,
			variables: { search: trimmed, perPage: 12 },
		}),
		throw: false,
	});
	if (resp.status < 200 || resp.status >= 300) {
		throw new Error(`AniList HTTP ${resp.status}`);
	}
	const payload = parseJsonSafe<{
		data?: { Page?: { media?: Array<Record<string, unknown>> } };
	}>(resp);
	const candidates = (payload?.data?.Page?.media ?? [])
		.map(normalizeAniListMedia)
		.filter((x): x is WorkSearchCandidate => Boolean(x));
	return { candidates, warnings: [] };
}

export async function searchComics(
	query: string,
	settings: Pick<InkVaultSettings, "comicVineApiKey" | "metronUsername" | "metronPassword">,
	options: {
		source?: "comic-vine" | "metron";
		resource?: "volume" | "issue";
	} = {}
): Promise<SearchResponse> {
	const trimmed = query.trim();
	if (!trimmed) return { candidates: [], warnings: [] };

	const source = options.source ?? "comic-vine";
	const resource = options.resource ?? "volume";

	if (source === "metron") {
		const token = settings.metronPassword.trim();
		if (!token) {
			return {
				candidates: [],
				warnings: ["Metron não configurado. Cole seu API Token em Configurações → Integrações."],
			};
		}
		const url = `https://metron.cloud/api/issue/?series_name=${encodeURIComponent(trimmed)}`;
		const resp = await requestUrl({
			url,
			method: "GET",
			headers: {
				Accept: "application/json",
				Authorization: `Bearer ${token}`,
				"User-Agent": USER_AGENT,
			},
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			throw new Error(`Metron HTTP ${resp.status}`);
		}
		const payload = parseJsonSafe<{ results?: Array<Record<string, unknown>> }>(resp);
		const candidates = (payload?.results ?? [])
			.slice(0, 12)
			.map(normalizeMetronIssue)
			.filter((x): x is WorkSearchCandidate => Boolean(x));
		return { candidates, warnings: [] };
	}

	const key = settings.comicVineApiKey.trim();
	if (!key) {
		return {
			candidates: [],
			warnings: [
				"Comic Vine API Key não configurada. Adicione sua chave gratuita em Configurações → Integrações.",
			],
		};
	}

	const url =
		`https://comicvine.gamespot.com/api/search/?api_key=${encodeURIComponent(key)}` +
		`&format=json&resources=${resource}&query=${encodeURIComponent(trimmed)}&limit=12`;

	const resp = await requestUrl({
		url,
		method: "GET",
		headers: { Accept: "application/json", "User-Agent": USER_AGENT },
		throw: false,
	});
	if (resp.status < 200 || resp.status >= 300) {
		throw new Error(`Comic Vine HTTP ${resp.status}`);
	}
	const payload = parseJsonSafe<{
		status_code?: number;
		results?: Array<Record<string, unknown>>;
	}>(resp);
	if (payload?.status_code && payload.status_code !== 1) {
		throw new Error(`Comic Vine API error (status_code ${payload.status_code})`);
	}

	const candidates = (payload?.results ?? [])
		.map((item) => normalizeComicVineItem(item, resource))
		.filter((x): x is WorkSearchCandidate => Boolean(x));
	return { candidates, warnings: [] };
}

/**
 * Enriches a selected Comic Vine candidate by fetching its detail resource (e.g. person_credits).
 */
export async function enrichComicVineCandidate(
	candidate: WorkSearchCandidate,
	apiKey: string
): Promise<WorkSearchCandidate> {
	const key = apiKey.trim();
	if (candidate.source !== "comic-vine" || !candidate.detailUrl || !key) {
		return candidate;
	}
	try {
		const sep = candidate.detailUrl.includes("?") ? "&" : "?";
		const url = `${candidate.detailUrl}${sep}api_key=${encodeURIComponent(key)}&format=json`;
		const resp = await requestUrl({
			url,
			method: "GET",
			headers: { Accept: "application/json", "User-Agent": USER_AGENT },
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) return candidate;
		const payload = parseJsonSafe<{ results?: Record<string, unknown> }>(resp);
		if (!payload?.results) return candidate;
		const isIssue = candidate.id.startsWith("cv:issue:");
		const detailed = normalizeComicVineItem(payload.results, isIssue ? "issue" : "volume");
		if (!detailed) return candidate;
		return {
			...candidate,
			roteiro: detailed.roteiro.length > 0 ? detailed.roteiro : candidate.roteiro,
			arte: detailed.arte.length > 0 ? detailed.arte : candidate.arte,
			cores: detailed.cores.length > 0 ? detailed.cores : candidate.cores,
			editora: detailed.editora.length > 0 ? detailed.editora : candidate.editora,
			seloOriginal:
				detailed.seloOriginal.length > 0 ? detailed.seloOriginal : candidate.seloOriginal,
			dataPublicacao: detailed.dataPublicacao || candidate.dataPublicacao,
			coverUrl: detailed.coverUrl || candidate.coverUrl,
			observacoes: detailed.observacoes || candidate.observacoes,
		};
	} catch {
		return candidate;
	}
}
