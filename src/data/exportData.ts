import type { WorkRecord } from "../types/work";

export const WORKS_EXPORT_SCHEMA = "ink-vault-hub-collection";
export const WORKS_EXPORT_VERSION = 1;

export interface ExportedWorkItem {
	filePath: string;
	titulo: string;
	tipo_obra: string;
	serie: string;
	volume: string;
	total_volumes_serie: number | null;
	colecoes: string[];
	universo: string;
	personagens: string[];
	autores: string[];
	roteiro: string[];
	arte: string[];
	cores: string[];
	tradutor: string[];
	editora: string[];
	selo_original: string[];
	formato: string;
	midia: string;
	paginas: number | null;
	pagina_atual: number;
	progresso_pct: number;
	isbn: string;
	edicoes_originais: string;
	data_publicacao: string;
	idioma_edicao: string;
	posse: string;
	emprestado_para: string;
	pegar_em_promocao: boolean;
	planejo_pegar_em: string;
	assinatura: boolean;
	loja: string;
	valor_capa: number | null;
	valor_pago: number | null;
	data_compra: string;
	data_entrega: string;
	ensacado_em: string;
	localizacao: string;
	status_leitura: string;
	data_inicio: string;
	data_fim: string;
	ultima_leitura: string;
	vezes_lido: number;
	nota: number | null;
	favorito: boolean;
	revisado: boolean;
	generos: string[];
	moods: string[];
	ritmo: string;
	caderno: boolean;
	cover: string;
	capa_variante: boolean;
	capa_ativa: string;
	capas_variantes: WorkRecord["capasVariantes"];
	hero: string;
	arquivo_leitura: string;
	galeria: string[];
	listas: string[];
	tags: string[];
	observacoes: string;
}

export interface WorksJsonExportEnvelope {
	schema: typeof WORKS_EXPORT_SCHEMA;
	version: number;
	pluginVersion: string;
	exportedAt: string;
	totalWorks: number;
	works: ExportedWorkItem[];
}

export function escapeCsvCell(value: unknown): string {
	if (value === null || value === undefined) return "";
	const str =
		Array.isArray(value)
			? value.map((v) => String(v ?? "").trim()).filter(Boolean).join("; ")
			: typeof value === "boolean"
				? value
					? "true"
					: "false"
				: String(value);

	if (/[",\r\n]/.test(str)) {
		return `"${str.replace(/"/g, '""')}"`;
	}
	return str;
}

const CSV_COLUMNS: ReadonlyArray<{ header: string; get: (w: WorkRecord) => unknown }> = [
	{ header: "titulo", get: (w) => w.titulo },
	{ header: "tipo_obra", get: (w) => w.tipoObra },
	{ header: "serie", get: (w) => w.serie },
	{ header: "volume", get: (w) => w.volume },
	{ header: "total_volumes_serie", get: (w) => w.totalVolumesSerie },
	{ header: "editora", get: (w) => w.editora },
	{ header: "selo_original", get: (w) => w.seloOriginal },
	{ header: "formato", get: (w) => w.formato },
	{ header: "midia", get: (w) => w.midia },
	{ header: "paginas", get: (w) => w.paginas },
	{ header: "pagina_atual", get: (w) => w.paginaAtual },
	{ header: "progresso_pct", get: (w) => w.readProgressPct },
	{ header: "posse", get: (w) => w.posse },
	{ header: "status_leitura", get: (w) => w.statusLeitura },
	{ header: "nota", get: (w) => w.nota },
	{ header: "favorito", get: (w) => w.favorito },
	{ header: "revisado", get: (w) => w.revisado },
	{ header: "capa_variante", get: (w) => w.capaVariante },
	{ header: "capas_variantes_qtd", get: (w) => w.capasVariantes.length },
	{ header: "autores", get: (w) => w.autores },
	{ header: "roteiro", get: (w) => w.roteiro },
	{ header: "arte", get: (w) => w.arte },
	{ header: "cores", get: (w) => w.cores },
	{ header: "tradutor", get: (w) => w.tradutor },
	{ header: "generos", get: (w) => w.generos },
	{ header: "personagens", get: (w) => w.personagens },
	{ header: "colecoes", get: (w) => w.colecoes },
	{ header: "universo", get: (w) => w.universo },
	{ header: "isbn", get: (w) => w.isbn },
	{ header: "data_publicacao", get: (w) => w.dataPublicacao },
	{ header: "loja", get: (w) => w.loja },
	{ header: "valor_capa", get: (w) => w.valorCapa },
	{ header: "valor_pago", get: (w) => w.valorPago },
	{ header: "data_compra", get: (w) => w.dataCompra },
	{ header: "data_entrega", get: (w) => w.dataEntrega },
	{ header: "data_inicio", get: (w) => w.dataInicio },
	{ header: "data_fim", get: (w) => w.dataFim },
	{ header: "ultima_leitura", get: (w) => w.ultimaLeitura },
	{ header: "vezes_lido", get: (w) => w.vezesLido },
	{ header: "localizacao", get: (w) => w.localizacao },
	{ header: "arquivo", get: (w) => w.filePath },
];

export function exportWorksToCsv(works: WorkRecord[], includeBom = true): string {
	const headerLine = CSV_COLUMNS.map((c) => escapeCsvCell(c.header)).join(",");
	const rows = works.map((w) => CSV_COLUMNS.map((c) => escapeCsvCell(c.get(w))).join(","));
	const csv = [headerLine, ...rows].join("\r\n");
	return includeBom ? `\uFEFF${csv}` : csv;
}

export function workRecordToExportItem(w: WorkRecord): ExportedWorkItem {
	return {
		filePath: w.filePath,
		titulo: w.titulo,
		tipo_obra: w.tipoObra,
		serie: w.serie,
		volume: w.volume,
		total_volumes_serie: w.totalVolumesSerie,
		colecoes: [...w.colecoes],
		universo: w.universo,
		personagens: [...w.personagens],
		autores: [...w.autores],
		roteiro: [...w.roteiro],
		arte: [...w.arte],
		cores: [...w.cores],
		tradutor: [...w.tradutor],
		editora: [...w.editora],
		selo_original: [...w.seloOriginal],
		formato: w.formato,
		midia: w.midia,
		paginas: w.paginas,
		pagina_atual: w.paginaAtual,
		progresso_pct: w.readProgressPct,
		isbn: w.isbn,
		edicoes_originais: w.edicoesOriginais,
		data_publicacao: w.dataPublicacao,
		idioma_edicao: w.idiomaEdicao,
		posse: w.posse,
		emprestado_para: w.emprestadoPara,
		pegar_em_promocao: w.pegarEmPromocao,
		planejo_pegar_em: w.planejoPegarEm,
		assinatura: w.assinatura,
		loja: w.loja,
		valor_capa: w.valorCapa,
		valor_pago: w.valorPago,
		data_compra: w.dataCompra,
		data_entrega: w.dataEntrega,
		ensacado_em: w.ensacadoEm,
		localizacao: w.localizacao,
		status_leitura: w.statusLeitura,
		data_inicio: w.dataInicio,
		data_fim: w.dataFim,
		ultima_leitura: w.ultimaLeitura,
		vezes_lido: w.vezesLido,
		nota: w.nota,
		favorito: w.favorito,
		revisado: w.revisado,
		generos: [...w.generos],
		moods: [...w.moods],
		ritmo: w.ritmo,
		caderno: w.caderno,
		cover: w.cover,
		capa_variante: w.capaVariante,
		capa_ativa: w.capaAtiva,
		capas_variantes: w.capasVariantes.map((v) => ({ ...v })),
		hero: w.hero,
		arquivo_leitura: w.arquivoLeitura,
		galeria: [...w.galeria],
		listas: [...w.listas],
		tags: [...w.tags],
		observacoes: w.observacoes,
	};
}

export function exportWorksToJson(
	works: WorkRecord[],
	pluginVersion: string,
	exportedAt = new Date().toISOString()
): string {
	const envelope: WorksJsonExportEnvelope = {
		schema: WORKS_EXPORT_SCHEMA,
		version: WORKS_EXPORT_VERSION,
		pluginVersion,
		exportedAt,
		totalWorks: works.length,
		works: works.map(workRecordToExportItem),
	};
	return JSON.stringify(envelope, null, 2);
}

export function createFallbackPreviewWork(): WorkRecord {
	return {
		filePath: "Acervo/HQs/Absolute Batman 01.md",
		fileName: "Absolute Batman 01",
		mtime: 0,
		ctime: 0,
		type: "obra",
		workTypeId: "hq",
		titulo: "Absolute Batman Vol. 01",
		tipoObra: "HQ",
		serie: "Absolute Batman",
		volume: "1",
		totalVolumesSerie: 12,
		colecoes: ["Universo Absolute"],
		universo: "Absolute DC",
		personagens: ["Batman (Absolute)"],
		autores: [],
		roteiro: ["Scott Snyder"],
		arte: ["Nick Dragotta"],
		cores: ["Frank Martin"],
		tradutor: [],
		editora: ["Panini"],
		seloOriginal: ["DC"],
		formato: "Encadernado Capa Cartão",
		midia: "Física",
		paginas: 176,
		isbn: "",
		edicoesOriginais: "Absolute Batman #1-6",
		dataPublicacao: "2026-03-01",
		idiomaEdicao: "Português",
		posse: "Na Estante",
		emprestadoPara: "",
		pegarEmPromocao: false,
		planejoPegarEm: "",
		assinatura: true,
		loja: "Panini",
		valorCapa: 49.9,
		valorPago: 37.9,
		dataCompra: "2026-03-02",
		dataEntrega: "2026-03-08",
		ensacadoEm: "",
		localizacao: "Estante A",
		statusLeitura: "Lendo",
		paginaAtual: 112,
		dataInicio: "2026-03-10",
		dataFim: "",
		ultimaLeitura: "2026-03-15",
		vezesLido: 0,
		nota: 4.5,
		favorito: true,
		revisado: true,
		generos: ["Ação", "Super-heróis"],
		moods: ["Intenso"],
		ritmo: "Rápido",
		caderno: false,
		cover: "",
		capaVariante: false,
		capaAtiva: "",
		capasVariantes: [],
		hero: "",
		heroPosition: 50,
		heroFit: "cover",
		arquivoLeitura: "",
		galeria: [],
		listas: [],
		tags: [],
		observacoes: "",
		pubYear: 2026,
		readProgressPct: 64,
		volumeNumber: 1,
		allPublishers: ["DC", "Panini"],
		allCreators: ["Scott Snyder", "Nick Dragotta"],
		coverUrl: null,
		primaryCoverUrl: null,
		variantCovers: [],
		activeVariantCover: null,
		heroUrl: null,
		heroInheritedFromSeries: false,
		galleryUrls: [],
	};
}

/**
 * Picks the richest real work from the vault for the Settings live card preview
 * (prefers a work with cover + rating + active reading or favorite), or returns a realistic fallback.
 */
export function selectPreviewWork(works: WorkRecord[]): WorkRecord {
	if (works.length === 0) return createFallbackPreviewWork();

	let best = works[0];
	let bestScore = -1;

	for (const w of works) {
		let score = 0;
		if (w.coverUrl) score += 40;
		if (w.nota !== null) score += 16;
		if (w.favorito) score += 10;
		if (w.statusLeitura === "Lendo" || w.statusLeitura === "Relendo") score += 14;
		if (w.paginas && w.paginas > 0) score += 6;
		if (w.allPublishers.length > 0) score += 6;
		if (w.capaVariante || w.capasVariantes.length > 0) score += 4;
		if (score > bestScore) {
			bestScore = score;
			best = w;
		}
	}
	return best;
}
