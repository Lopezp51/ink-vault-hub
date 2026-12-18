import type {
	ResolvedVariantCover,
	WorkEditableFields,
	WorkMedia,
	WorkPace,
	WorkRecord,
} from "../types/work";
import {
	KNOWN_ORIGINAL_IMPRINTS,
	inferSeriesAndVolume,
	normalizeFormatName,
	normalizeOwnershipStatus,
	normalizePublisherName,
	normalizeReadingStatus,
	normalizeWorkType,
	parseVolumeNumber,
	workTypeToId,
} from "./publishersAndTypes";
import { stripCharacterLink, toCharacterWikilink } from "./characters";
import {
	normalizeVariantCovers,
	resolveActiveCoverSelection,
	serializeVariantCoversForYaml,
	stripCoverWikilink,
} from "./variantCovers";

export interface VaultFileMeta {
	path: string;
	basename: string;
	mtime: number;
	ctime: number;
}

export type AssetResolver = (rawPath: string, sourceFilePath: string) => string | null;

function firstDefined(fm: Record<string, unknown>, keys: string[]): unknown {
	for (const k of keys) {
		if (fm[k] !== undefined && fm[k] !== null && fm[k] !== "") {
			return fm[k];
		}
	}
	return undefined;
}

function asString(val: unknown): string {
	if (typeof val === "string") return val.trim();
	if (typeof val === "number" && Number.isFinite(val)) return String(val);
	return "";
}

function asStringArray(val: unknown): string[] {
	if (Array.isArray(val)) {
		return val
			.map((v) => asString(v))
			.filter(Boolean)
			.filter((v, idx, arr) => arr.indexOf(v) === idx);
	}
	if (typeof val === "string") {
		const trimmed = val.trim();
		if (!trimmed) return [];
		if (trimmed.includes(",")) {
			return trimmed
				.split(",")
				.map((s) => s.trim())
				.filter(Boolean);
		}
		return [trimmed];
	}
	return [];
}

function asBool(val: unknown): boolean {
	if (typeof val === "boolean") return val;
	if (typeof val === "string") {
		const s = val.trim().toLowerCase();
		return s === "true" || s === "sim" || s === "yes" || s === "1";
	}
	return false;
}

function asNumber(val: unknown): number | null {
	if (typeof val === "number" && Number.isFinite(val)) return val;
	if (typeof val === "string") {
		const cleaned = val.trim().replace(/^R\$\s*/i, "").replace(",", ".");
		if (!cleaned) return null;
		const n = Number(cleaned);
		return Number.isFinite(n) ? n : null;
	}
	return null;
}

/**
 * Clamps personal rating to the 0..5 star scale in 0.5 increments.
 * Returns null if missing or <= 0.
 */
export function normalizeRatingFive(val: unknown): number | null {
	const n = asNumber(val);
	if (n === null || n <= 0) return null;
	const clamped = Math.min(5, Math.max(0.5, n));
	return Math.round(clamped * 2) / 2;
}

export function normalizeIsoDate(val: unknown): string {
	if (!val) return "";
	if (val instanceof Date && !Number.isNaN(val.getTime())) {
		return val.toISOString().slice(0, 10);
	}
	const s = asString(val);
	if (!s) return "";
	const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
	if (iso) return iso[1];
	const ym = s.match(/^(\d{4}-\d{2})$/);
	if (ym) return ym[1];
	const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
	if (br) return `${br[3]}-${br[2]}-${br[1]}`;
	return s;
}

function extractYear(iso: string): number | null {
	const m = iso.match(/^(\d{4})/);
	if (!m) return null;
	const y = Number(m[1]);
	return y >= 1800 && y <= 2100 ? y : null;
}

function normalizeMedia(val: unknown, formato: string): WorkMedia {
	const s = asString(val).toLowerCase();
	if (s === "digital" || s === "ebook" || s === "e-book") return "Digital";
	const fmt = formato.toLowerCase();
	if (fmt === "e-book" || fmt === "audiobook") return "Digital";
	return "Física";
}

function normalizePace(val: unknown): WorkPace {
	const s = asString(val).toLowerCase();
	if (s === "rápido" || s === "rapido" || s === "fast") return "Rápido";
	if (s === "médio" || s === "medio" || s === "medium") return "Médio";
	if (s === "denso" || s === "lento" || s === "slow" || s === "dense") return "Denso";
	return "";
}

function splitPublishersAndImprints(
	rawEditora: string[],
	rawSelo: string[]
): { editora: string[]; seloOriginal: string[] } {
	const normEd = rawEditora.map(normalizePublisherName).filter(Boolean);
	const normSelo = rawSelo.map(normalizePublisherName).filter(Boolean);

	if (normSelo.length > 0) {
		return {
			editora: normEd.filter((v, i, a) => a.indexOf(v) === i),
			seloOriginal: normSelo.filter((v, i, a) => a.indexOf(v) === i),
		};
	}

	// Legacy Acervo de Leitura style: Editora: [DC, Panini] -> seloOriginal: [DC], editora: [Panini]
	if (normEd.length >= 2) {
		const imprints = normEd.filter((p) => KNOWN_ORIGINAL_IMPRINTS.has(p));
		const locals = normEd.filter((p) => !KNOWN_ORIGINAL_IMPRINTS.has(p));
		if (imprints.length > 0 && locals.length > 0) {
			return { editora: locals, seloOriginal: imprints };
		}
	}

	return {
		editora: normEd.filter((v, i, a) => a.indexOf(v) === i),
		seloOriginal: [],
	};
}

export function normalizeWorkFromFrontmatter(
	fm: Record<string, unknown>,
	fileMeta: VaultFileMeta,
	resolveAsset?: AssetResolver
): WorkRecord {
	const tags = asStringArray(firstDefined(fm, ["tags", "tag"]));
	const universo = asString(firstDefined(fm, ["universo", "Universo", "universe"]));
	const titulo =
		asString(firstDefined(fm, ["titulo", "Título", "title", "título"])) || fileMeta.basename;

	const tipoObra = normalizeWorkType(
		firstDefined(fm, ["tipo_obra", "Tipo", "tipo", "work_type", "media_type"]),
		tags,
		universo
	);

	const colecoes = asStringArray(firstDefined(fm, ["colecoes", "Coleção", "colecao", "collections"]));
	const personagens = asStringArray(
		firstDefined(fm, ["personagens", "Personagens", "characters", "character"])
	)
		.map(stripCharacterLink)
		.filter(Boolean)
		.filter((v, idx, arr) => arr.indexOf(v) === idx);
	let serie = asString(firstDefined(fm, ["serie", "Série", "series"]));
	let volume = asString(firstDefined(fm, ["volume", "Volume", "vol"]));

	if (!serie || !volume) {
		const inferred = inferSeriesAndVolume(titulo, colecoes);
		if (!serie && inferred.serie) serie = inferred.serie;
		if (!volume && inferred.volume) volume = inferred.volume;
	}

	const totalVolumesRaw = asNumber(
		firstDefined(fm, ["total_volumes_serie", "total_volumes", "volumes_total"])
	);
	const totalVolumesSerie =
		totalVolumesRaw !== null && totalVolumesRaw > 0 ? Math.round(totalVolumesRaw) : null;

	const autores = asStringArray(
		firstDefined(fm, ["autores", "autor", "Autor", "authors", "author", "Equipe Criativa Geral"])
	);
	const roteiro = asStringArray(firstDefined(fm, ["roteiro", "Roteiro", "writer", "writers"]));
	const arte = asStringArray(firstDefined(fm, ["arte", "Arte", "artist", "artists"]));
	const cores = asStringArray(firstDefined(fm, ["cores", "Cores", "colorist", "colorists"]));
	const tradutor = asStringArray(firstDefined(fm, ["tradutor", "Tradutor", "translator"]));

	const { editora, seloOriginal } = splitPublishersAndImprints(
		asStringArray(firstDefined(fm, ["editora", "Editora", "publisher", "publishers"])),
		asStringArray(firstDefined(fm, ["selo_original", "selo", "imprint", "imprints"]))
	);

	const rawFmt = asStringArray(firstDefined(fm, ["formato", "Formato", "format"]))[0] ?? "";
	const formato = normalizeFormatName(rawFmt);
	const midia = normalizeMedia(firstDefined(fm, ["midia", "Mídia", "media"]), formato);

	const paginasRaw = asNumber(firstDefined(fm, ["paginas", "Páginas", "pages"]));
	const paginas = paginasRaw !== null && paginasRaw > 0 ? Math.round(paginasRaw) : null;

	const isbn = asString(firstDefined(fm, ["isbn", "ISBN"]));
	const edicoesOriginais = asString(
		firstDefined(fm, ["edicoes_originais", "collected_issues", "issues"])
	);
	const dataPublicacao = normalizeIsoDate(
		firstDefined(fm, ["data_publicacao", "Data de Publicação", "published", "release_date"])
	);
	const idiomaEdicao =
		asString(firstDefined(fm, ["idioma_edicao", "idioma", "language"])) || "PT-BR";

	const posse = normalizeOwnershipStatus(
		firstDefined(fm, ["posse", "Situação", "situacao", "ownership"]),
		fm["Chegou"] ?? fm["chegou"],
		fm["Emprestado"] ?? fm["emprestado"]
	);

	const emprestadoPara = asString(
		firstDefined(fm, ["emprestado_para", "borrowed_by", "lent_to"])
	);
	const pegarEmPromocao = asBool(
		firstDefined(fm, ["pegar_em_promocao", "Pegar em promoção", "on_sale_watch"])
	);
	const planejoPegarEm = normalizeIsoDate(
		firstDefined(fm, ["planejo_pegar_em", "Planejo pegar em", "planned_buy"])
	);
	const assinatura = asBool(firstDefined(fm, ["assinatura", "Assinatura", "subscription"]));
	const loja = asString(firstDefined(fm, ["loja", "store"]));
	const valorCapa = asNumber(firstDefined(fm, ["valor_capa", "cover_price", "original_price"]));
	const valorPago = asNumber(firstDefined(fm, ["valor_pago", "valor", "price_paid", "paid"]));
	const dataCompra = normalizeIsoDate(
		firstDefined(fm, ["data_compra", "Processado em", "purchase_date"])
	);
	const dataEntrega = normalizeIsoDate(
		firstDefined(fm, ["data_entrega", "Data de Entrega", "delivery_date"])
	);
	const ensacadoEm = normalizeIsoDate(
		firstDefined(fm, ["ensacado_em", "Colocado no saquinho", "bagged_at"])
	);
	const localizacao = asString(firstDefined(fm, ["localizacao", "estante", "shelf", "location"]));

	const statusLeitura = normalizeReadingStatus(
		firstDefined(fm, ["status_leitura", "Status de Leitura", "reading_status", "status"])
	);

	const rawPagAtual = asNumber(firstDefined(fm, ["pagina_atual", "current_page"]));
	let paginaAtual = rawPagAtual !== null && rawPagAtual >= 0 ? Math.round(rawPagAtual) : 0;
	if (statusLeitura === "Lido" && paginas && paginaAtual === 0) {
		paginaAtual = paginas;
	}
	if (paginas && paginaAtual > paginas) {
		paginaAtual = paginas;
	}

	const dataInicio = normalizeIsoDate(firstDefined(fm, ["data_inicio", "date_started"]));
	const dataFim = normalizeIsoDate(firstDefined(fm, ["data_fim", "date_finished"]));
	const ultimaLeitura = normalizeIsoDate(
		firstDefined(fm, ["ultima_leitura", "Última Leitura", "last_read"]) || dataFim
	);

	const vezesRaw = asNumber(firstDefined(fm, ["vezes_lido", "Vezes que Li", "rereads"]));
	const vezesLido =
		vezesRaw !== null && vezesRaw >= 0
			? Math.round(vezesRaw)
			: statusLeitura === "Lido"
				? 1
				: 0;

	const nota = normalizeRatingFive(firstDefined(fm, ["nota", "Avaliação", "avaliacao", "rating"]));
	const favorito = asBool(firstDefined(fm, ["favorito", "Favorito", "favorite"]));
	const revisado = asBool(firstDefined(fm, ["revisado", "Revisado", "reviewed"]));
	const generos = asStringArray(firstDefined(fm, ["generos", "Gêneros", "genres", "genre"]));
	const moods = asStringArray(firstDefined(fm, ["moods", "clima", "mood"]));
	const ritmo = normalizePace(firstDefined(fm, ["ritmo", "pace"]));
	const caderno = asBool(firstDefined(fm, ["caderno", "notebook"]));

	const cover = asString(firstDefined(fm, ["cover", "imagem", "capa"]));
	const capaVariante = asBool(
		firstDefined(fm, ["capa_variante", "variant_cover", "is_variant", "edicao_variante"])
	);
	const capasVariantes = normalizeVariantCovers(
		firstDefined(fm, ["capas_variantes", "variant_covers", "variants"])
	);
	const rawCapaAtiva = stripCoverWikilink(
		asString(firstDefined(fm, ["capa_ativa", "active_cover"]))
	);
	const hero = asString(firstDefined(fm, ["hero", "banner"]));
	const rawHeroPos = asNumber(firstDefined(fm, ["hero_position", "banner_position"]));
	const heroPosition =
		rawHeroPos !== null ? Math.min(100, Math.max(0, Math.round(rawHeroPos))) : hero ? 50 : 22;
	const rawHeroFit = asString(firstDefined(fm, ["hero_fit", "banner_fit"])).toLowerCase();
	const heroFit = rawHeroFit === "contain" ? "contain" : "cover";
	const arquivoLeitura = asString(firstDefined(fm, ["arquivo_leitura", "file", "ebook_path"]));
	const galeria = asStringArray(firstDefined(fm, ["galeria", "gallery"]));
	const listas = asStringArray(firstDefined(fm, ["listas", "lists"]));
	const observacoes = asString(firstDefined(fm, ["observacoes", "notes", "sinopse"]));

	const allPublishers = [...seloOriginal, ...editora].filter(
		(v, i, arr) => Boolean(v) && arr.indexOf(v) === i
	);
	const allCreators = [...autores, ...roteiro, ...arte, ...cores, ...tradutor].filter(
		(v, i, arr) => Boolean(v) && arr.indexOf(v) === i
	);

	const readProgressPct =
		statusLeitura === "Lido"
			? 100
			: paginas && paginas > 0
				? Math.min(100, Math.round((paginaAtual / paginas) * 100))
				: 0;

	const primaryCoverUrl = cover && resolveAsset ? resolveAsset(cover, fileMeta.path) : null;
	const variantCovers: ResolvedVariantCover[] = capasVariantes.map((v) => ({
		...v,
		url: resolveAsset ? resolveAsset(v.path, fileMeta.path) : null,
	}));
	const activeResolution = resolveActiveCoverSelection(cover, rawCapaAtiva, variantCovers);
	const activeVariantCover = activeResolution.activeVariant;
	const capaAtiva = activeVariantCover ? activeVariantCover.path : "";
	const coverUrl = activeVariantCover
		? activeVariantCover.url ?? primaryCoverUrl
		: primaryCoverUrl;
	const heroUrl = hero && resolveAsset ? resolveAsset(hero, fileMeta.path) : null;
	const galleryUrls: Array<{ path: string; url: string }> = [];
	if (resolveAsset && galeria.length > 0) {
		for (const item of galeria) {
			const url = resolveAsset(item, fileMeta.path);
			if (url) galleryUrls.push({ path: item, url });
		}
	}

	return {
		filePath: fileMeta.path,
		fileName: fileMeta.basename,
		mtime: fileMeta.mtime,
		ctime: fileMeta.ctime,
		type: asString(fm.type) || "obra",
		workTypeId: workTypeToId(tipoObra),
		pubYear: extractYear(dataPublicacao),
		readProgressPct,
		volumeNumber: parseVolumeNumber(volume),
		allPublishers,
		allCreators,
		coverUrl,
		primaryCoverUrl,
		variantCovers,
		activeVariantCover,
		heroUrl,
		heroInheritedFromSeries: false,
		galleryUrls,

		titulo,
		tipoObra,
		serie,
		volume,
		totalVolumesSerie,
		colecoes,
		universo,
		personagens,

		autores,
		roteiro,
		arte,
		cores,
		tradutor,

		editora,
		seloOriginal,
		formato,
		midia,
		paginas,
		isbn,
		edicoesOriginais,
		dataPublicacao,
		idiomaEdicao,

		posse,
		emprestadoPara,
		pegarEmPromocao,
		planejoPegarEm,
		assinatura,
		loja,
		valorCapa,
		valorPago,
		dataCompra,
		dataEntrega,
		ensacadoEm,
		localizacao,

		statusLeitura,
		paginaAtual,
		dataInicio,
		dataFim,
		ultimaLeitura,
		vezesLido,
		nota,
		favorito,
		revisado,
		generos,
		moods,
		ritmo,
		caderno,

		cover,
		capaVariante,
		capaAtiva,
		capasVariantes,
		hero,
		heroPosition,
		heroFit,
		arquivoLeitura,
		galeria,
		listas,
		tags,
		observacoes,
	};
}

/**
 * Produces a clean canonical YAML frontmatter object, omitting empty optional fields.
 */
export function buildCanonicalFrontmatter(fields: WorkEditableFields): Record<string, unknown> {
	const out: Record<string, unknown> = {
		type: "obra",
		titulo: fields.titulo.trim(),
		tipo_obra: fields.tipoObra,
		revisado: Boolean(fields.revisado),
	};

	const setStr = (k: string, v: string) => {
		const s = v.trim();
		if (s) out[k] = s;
	};
	const setArr = (k: string, arr: string[]) => {
		const clean = arr.map((s) => s.trim()).filter(Boolean);
		if (clean.length > 0) out[k] = clean;
	};
	const setNum = (k: string, n: number | null) => {
		if (n !== null && Number.isFinite(n)) out[k] = n;
	};

	setStr("serie", fields.serie);
	setStr("volume", fields.volume);
	setNum("total_volumes_serie", fields.totalVolumesSerie);
	setArr("colecoes", fields.colecoes);
	setStr("universo", fields.universo);
	setArr(
		"personagens",
		(fields.personagens ?? []).map(toCharacterWikilink).filter(Boolean)
	);

	setArr("autores", fields.autores);
	setArr("roteiro", fields.roteiro);
	setArr("arte", fields.arte);
	setArr("cores", fields.cores);
	setArr("tradutor", fields.tradutor);

	setArr("editora", fields.editora.map(normalizePublisherName));
	setArr("selo_original", fields.seloOriginal.map(normalizePublisherName));
	setStr("formato", normalizeFormatName(fields.formato));
	out.midia = fields.midia;
	setNum("paginas", fields.paginas);
	setStr("isbn", fields.isbn);
	setStr("edicoes_originais", fields.edicoesOriginais);
	setStr("data_publicacao", fields.dataPublicacao);
	setStr("idioma_edicao", fields.idiomaEdicao);

	out.posse = fields.posse;
	setStr("emprestado_para", fields.emprestadoPara);
	if (fields.pegarEmPromocao) out.pegar_em_promocao = true;
	setStr("planejo_pegar_em", fields.planejoPegarEm);
	if (fields.assinatura) out.assinatura = true;
	setStr("loja", fields.loja);
	setNum("valor_capa", fields.valorCapa);
	setNum("valor_pago", fields.valorPago);
	setStr("data_compra", fields.dataCompra);
	setStr("data_entrega", fields.dataEntrega);
	setStr("ensacado_em", fields.ensacadoEm);
	setStr("localizacao", fields.localizacao);

	out.status_leitura = fields.statusLeitura;
	if (fields.paginaAtual > 0) out.pagina_atual = Math.round(fields.paginaAtual);
	setStr("data_inicio", fields.dataInicio);
	setStr("data_fim", fields.dataFim);
	setStr("ultima_leitura", fields.ultimaLeitura);
	if (fields.vezesLido > 0) out.vezes_lido = Math.round(fields.vezesLido);

	const cleanNota = normalizeRatingFive(fields.nota);
	if (cleanNota !== null) out.nota = cleanNota;
	if (fields.favorito) out.favorito = true;
	setArr("generos", fields.generos);
	setArr("moods", fields.moods);
	setStr("ritmo", fields.ritmo);
	if (fields.caderno) out.caderno = true;

	setStr("cover", fields.cover);
	if (fields.capaVariante) out.capa_variante = true;
	const serializedVariants = serializeVariantCoversForYaml(fields.capasVariantes ?? []);
	if (serializedVariants.length > 0) {
		out.capas_variantes = serializedVariants;
	}
	const resolvedActive = resolveActiveCoverSelection(
		fields.cover,
		fields.capaAtiva ?? "",
		fields.capasVariantes ?? []
	);
	if (resolvedActive.activeVariant && fields.capaAtiva?.trim()) {
		out.capa_ativa = resolvedActive.activeVariant.path;
	}
	setStr("hero", fields.hero);
	if (fields.hero && fields.heroPosition !== 50) {
		out.hero_position = Math.min(100, Math.max(0, Math.round(fields.heroPosition)));
	}
	if (fields.hero && fields.heroFit === "contain") {
		out.hero_fit = "contain";
	}
	setStr("arquivo_leitura", fields.arquivoLeitura);
	setArr("galeria", fields.galeria);
	setArr("listas", fields.listas);
	setStr("observacoes", fields.observacoes);

	const baseTags = fields.tags.length > 0 ? fields.tags : ["obra", workTypeToId(fields.tipoObra)];
	setArr("tags", baseTags);

	return out;
}
