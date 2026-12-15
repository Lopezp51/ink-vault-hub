import { App, TFile, normalizePath } from "obsidian";
import type { ResolvedLocale } from "../i18n/types";
import type { InkVaultSettings, WorkEditableFields, WorkRecord } from "../types/work";
import { buildCanonicalFrontmatter } from "./frontmatterNormalizer";
import { workTypeToFolderName } from "./publishersAndTypes";
import {
	appendReadingLogEntry,
	getLatestReadingDate,
	getLocalTodayIso,
	parseReadingLog,
	removeReadingLogLine,
	type ReadingLogEntry,
} from "./readingLog";

function sanitizeFileName(name: string): string {
	return name
		.replace(/[\\/:*?"<>|]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 140);
}

async function ensureFolderExists(app: App, folderPath: string): Promise<void> {
	const normalized = normalizePath(folderPath);
	if (!normalized) return;
	const parts = normalized.split("/");
	let current = "";
	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

export function resolveNewWorkFolder(
	fields: WorkEditableFields,
	settings: InkVaultSettings
): string {
	const root = normalizePath(settings.worksFolder || "Acervo");
	if (settings.subfolderRule === "flat") return root;
	if (settings.subfolderRule === "series") {
		const seriesDir = sanitizeFileName(fields.serie || workTypeToFolderName(fields.tipoObra));
		return normalizePath(`${root}/${seriesDir}`);
	}
	return normalizePath(`${root}/${workTypeToFolderName(fields.tipoObra)}`);
}

export function workRecordToEditable(w: WorkRecord): WorkEditableFields {
	return {
		titulo: w.titulo,
		tipoObra: w.tipoObra,
		serie: w.serie,
		volume: w.volume,
		totalVolumesSerie: w.totalVolumesSerie,
		colecoes: [...w.colecoes],
		universo: w.universo,
		autores: [...w.autores],
		roteiro: [...w.roteiro],
		arte: [...w.arte],
		cores: [...w.cores],
		tradutor: [...w.tradutor],
		editora: [...w.editora],
		seloOriginal: [...w.seloOriginal],
		formato: w.formato,
		midia: w.midia,
		paginas: w.paginas,
		isbn: w.isbn,
		edicoesOriginais: w.edicoesOriginais,
		dataPublicacao: w.dataPublicacao,
		idiomaEdicao: w.idiomaEdicao,
		posse: w.posse,
		emprestadoPara: w.emprestadoPara,
		pegarEmPromocao: w.pegarEmPromocao,
		planejoPegarEm: w.planejoPegarEm,
		assinatura: w.assinatura,
		loja: w.loja,
		valorCapa: w.valorCapa,
		valorPago: w.valorPago,
		dataCompra: w.dataCompra,
		dataEntrega: w.dataEntrega,
		ensacadoEm: w.ensacadoEm,
		localizacao: w.localizacao,
		statusLeitura: w.statusLeitura,
		paginaAtual: w.paginaAtual,
		dataInicio: w.dataInicio,
		dataFim: w.dataFim,
		ultimaLeitura: w.ultimaLeitura,
		vezesLido: w.vezesLido,
		nota: w.nota,
		favorito: w.favorito,
		revisado: w.revisado,
		generos: [...w.generos],
		moods: [...w.moods],
		ritmo: w.ritmo,
		caderno: w.caderno,
		cover: w.cover,
		hero: w.hero,
		heroPosition: w.heroPosition,
		heroFit: w.heroFit,
		arquivoLeitura: w.arquivoLeitura,
		galeria: [...w.galeria],
		listas: [...w.listas],
		tags: [...w.tags],
		observacoes: w.observacoes,
	};
}

const CANONICAL_KEYS_TO_SYNC = [
	"type",
	"titulo",
	"tipo_obra",
	"revisado",
	"serie",
	"volume",
	"total_volumes_serie",
	"colecoes",
	"universo",
	"autores",
	"roteiro",
	"arte",
	"cores",
	"tradutor",
	"editora",
	"selo_original",
	"formato",
	"midia",
	"paginas",
	"isbn",
	"edicoes_originais",
	"data_publicacao",
	"idioma_edicao",
	"posse",
	"emprestado_para",
	"pegar_em_promocao",
	"planejo_pegar_em",
	"assinatura",
	"loja",
	"valor_capa",
	"valor_pago",
	"data_compra",
	"data_entrega",
	"ensacado_em",
	"localizacao",
	"status_leitura",
	"pagina_atual",
	"data_inicio",
	"data_fim",
	"ultima_leitura",
	"vezes_lido",
	"nota",
	"favorito",
	"generos",
	"moods",
	"ritmo",
	"caderno",
	"cover",
	"hero",
	"hero_position",
	"hero_fit",
	"arquivo_leitura",
	"galeria",
	"listas",
	"tags",
	"observacoes",
];

export async function updateWorkFrontmatter(
	app: App,
	filePath: string,
	fields: WorkEditableFields
): Promise<void> {
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`Note not found: ${filePath}`);
	}

	const nextFm = buildCanonicalFrontmatter(fields);
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		for (const key of CANONICAL_KEYS_TO_SYNC) {
			if (key in nextFm) {
				fm[key] = nextFm[key];
			} else {
				delete fm[key];
			}
		}
	});
}

export async function createWorkNote(
	app: App,
	fields: WorkEditableFields,
	settings: InkVaultSettings
): Promise<TFile> {
	const folder = resolveNewWorkFolder(fields, settings);
	await ensureFolderExists(app, folder);

	const baseName = sanitizeFileName(fields.titulo || "Nova Obra");
	let targetPath = normalizePath(`${folder}/${baseName}.md`);
	let suffix = 2;
	while (app.vault.getAbstractFileByPath(targetPath)) {
		targetPath = normalizePath(`${folder}/${baseName} (${suffix}).md`);
		suffix++;
	}

	const file = await app.vault.create(targetPath, "\n");
	await updateWorkFrontmatter(app, file.path, fields);
	return file;
}

export async function readWorkReadingLog(app: App, filePath: string): Promise<ReadingLogEntry[]> {
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) return [];
	const content = await app.vault.read(file);
	return parseReadingLog(content);
}

export async function addWorkReadingLogEntry(
	app: App,
	work: WorkRecord,
	entry: { date: string; page: number | null; obs: string },
	locale: ResolvedLocale = "pt-BR"
): Promise<ReadingLogEntry[]> {
	const file = app.vault.getAbstractFileByPath(work.filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`Note not found: ${work.filePath}`);
	}

	const dateIso = entry.date.trim() || getLocalTodayIso();
	await app.vault.process(file, (content) =>
		appendReadingLogEntry(content, { ...entry, date: dateIso }, locale)
	);

	const allEntries = await readWorkReadingLog(app, work.filePath);

	// Sync frontmatter reading progress, latest date, and status automatically
	const total = work.paginas ?? 0;
	const maxLogPage = allEntries.reduce((acc, e) => (e.page !== null && e.page > acc ? e.page : acc), 0);
	const loggedPage =
		entry.page !== null && entry.page >= 0 ? Math.round(entry.page) : work.paginaAtual;
	const bestPage = Math.max(work.paginaAtual, loggedPage, maxLogPage);
	const clampedPage = total > 0 ? Math.min(bestPage, total) : bestPage;
	const reachedEnd = total > 0 && clampedPage >= total;
	const newestDate = getLatestReadingDate(work.ultimaLeitura, allEntries);

	const nextFields = workRecordToEditable(work);
	nextFields.paginaAtual = clampedPage;
	nextFields.ultimaLeitura = newestDate || dateIso;
	nextFields.caderno = true;
	if (!nextFields.dataInicio) nextFields.dataInicio = dateIso;
	if (reachedEnd) {
		nextFields.statusLeitura = "Lido";
		if (!nextFields.dataFim) nextFields.dataFim = newestDate || dateIso;
		nextFields.vezesLido = Math.max(1, nextFields.vezesLido);
	} else if (clampedPage > 0 && nextFields.statusLeitura === "Não Iniciado") {
		nextFields.statusLeitura = "Lendo";
	}

	await updateWorkFrontmatter(app, work.filePath, nextFields);
	return allEntries;
}

export async function deleteWorkReadingLogEntry(
	app: App,
	work: WorkRecord,
	rawLine: string
): Promise<ReadingLogEntry[]> {
	const file = app.vault.getAbstractFileByPath(work.filePath);
	if (!(file instanceof TFile)) return [];
	await app.vault.process(file, (content) => removeReadingLogLine(content, rawLine));
	const remaining = await readWorkReadingLog(app, work.filePath);
	// Recompute ultima_leitura from remaining logs if present
	if (remaining.length > 0) {
		const latestRemaining = getLatestReadingDate("", remaining);
		if (latestRemaining && latestRemaining !== work.ultimaLeitura) {
			const nextFields = workRecordToEditable(work);
			nextFields.ultimaLeitura = latestRemaining;
			await updateWorkFrontmatter(app, work.filePath, nextFields);
		}
	}
	return remaining;
}

export async function markWorkAsArrived(app: App, work: WorkRecord): Promise<void> {
	const next = workRecordToEditable(work);
	next.posse = "Na Estante";
	if (!next.dataEntrega) {
		next.dataEntrega = getLocalTodayIso();
	}
	await updateWorkFrontmatter(app, work.filePath, next);
}

export async function adjustSubscriptionReceived(
	app: App,
	filePath: string,
	delta: number
): Promise<number> {
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`Subscription not found: ${filePath}`);
	}

	let nextReceived = 0;
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		const curRaw = fm.volume_recebido ?? fm["Volume Atual Recebido"] ?? 0;
		const cur = Math.max(0, Math.round(Number(curRaw) || 0));
		const volFinalRaw = fm.volume_final ?? fm["Volume Final Contratado"];
		const volFinal = volFinalRaw ? Math.round(Number(volFinalRaw) || 0) : 0;
		const updated = Math.max(0, cur + delta);
		nextReceived = volFinal > 0 ? Math.min(volFinal, updated) : updated;

		if ("Volume Atual Recebido" in fm && !("volume_recebido" in fm)) {
			fm["Volume Atual Recebido"] = nextReceived;
		} else {
			fm.volume_recebido = nextReceived;
		}
	});
	return nextReceived;
}
