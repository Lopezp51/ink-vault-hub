import type { CanonicalWorkType } from "../types/work";

export type SearchModeId = "isbn" | "books" | "manga" | "comics" | "manual";

export type ProviderSourceId =
	| "brasilapi"
	| "google-books"
	| "open-library"
	| "anilist"
	| "jikan"
	| "comic-vine"
	| "metron";

export interface WorkSearchCandidate {
	id: string;
	source: ProviderSourceId;
	sourceLabel: string;
	titulo: string;
	subtitulo?: string;
	tipoObra: CanonicalWorkType;
	serie: string;
	volume: string;
	totalVolumesSerie: number | null;
	autores: string[];
	roteiro: string[];
	arte: string[];
	cores: string[];
	editora: string[];
	seloOriginal: string[];
	formato: string;
	paginas: number | null;
	isbn: string;
	dataPublicacao: string;
	idiomaEdicao: string;
	generos: string[];
	coverUrl: string;
	observacoes: string;
	/** Optional API detail endpoint (e.g. Comic Vine issue/volume detail URL) */
	detailUrl?: string;
}

export interface SearchResponse {
	candidates: WorkSearchCandidate[];
	warnings: string[];
}
