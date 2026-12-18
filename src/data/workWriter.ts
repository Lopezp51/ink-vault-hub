import { App, TFile, normalizePath } from "obsidian";
import type { ResolvedLocale } from "../i18n/types";
import type {
	CharacterEditableFields,
	CuratedListDraft,
	CuratedListRecord,
	GraphPresetId,
	InkVaultSettings,
	VariantCoverEntry,
	WorkEditableFields,
	WorkRecord,
} from "../types/work";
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
import {
	appendQuoteEntry,
	parseWorkNotebook,
	removeQuoteLine,
	upsertReviewSection,
	type WorkNotebookData,
} from "./workNotebook";
import {
	downloadNonDestructiveAssetToVault,
	saveNonDestructiveAssetToVault,
} from "./coverDownloader";
import {
	removeVariantCoverFromList,
	updateVariantCoverMeta,
	upsertVariantCover,
} from "./variantCovers";
import { detectDigitalFormat, stripDigitalWikilink } from "./digitalReader";
import { serializeCuratedListMarkdown, toggleWorkInListEntries } from "./curatedLists";
import {
	buildCharacterFrontmatter,
	normalizeCharacterKey,
	parseCharacterVariantSyntax,
	stripCharacterLink,
} from "./characters";
import { mergeGraphConfigWithPreset } from "./graphPresets";
import { buildReadingWrappedMarkdown, type ReadingWrappedReport } from "./annualWrapped";
import type { PlannedWorkPatch } from "./quickTriage";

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
		personagens: [...w.personagens],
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
		capaVariante: w.capaVariante,
		capaAtiva: w.capaAtiva,
		capasVariantes: w.capasVariantes.map((v) => ({ ...v })),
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
	"personagens",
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
	"capa_variante",
	"capa_ativa",
	"capas_variantes",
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

export async function readWorkNotebook(app: App, filePath: string): Promise<WorkNotebookData> {
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) {
		return { quotes: [], review: "" };
	}
	const content = await app.vault.read(file);
	return parseWorkNotebook(content);
}

async function markWorkCadernoFlag(app: App, file: TFile): Promise<void> {
	await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
		fm.caderno = true;
	});
}

export async function addWorkQuote(
	app: App,
	work: WorkRecord,
	entry: { text: string; page: number | null; speaker: string },
	locale: ResolvedLocale = "pt-BR"
): Promise<WorkNotebookData> {
	const file = app.vault.getAbstractFileByPath(work.filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`Note not found: ${work.filePath}`);
	}
	await app.vault.process(file, (content) => appendQuoteEntry(content, entry, locale));
	if (!work.caderno) {
		await markWorkCadernoFlag(app, file);
	}
	return readWorkNotebook(app, work.filePath);
}

export async function deleteWorkQuote(
	app: App,
	work: WorkRecord,
	rawLine: string
): Promise<WorkNotebookData> {
	const file = app.vault.getAbstractFileByPath(work.filePath);
	if (!(file instanceof TFile)) {
		return { quotes: [], review: "" };
	}
	await app.vault.process(file, (content) => removeQuoteLine(content, rawLine));
	return readWorkNotebook(app, work.filePath);
}

export async function saveWorkReview(
	app: App,
	work: WorkRecord,
	reviewText: string,
	locale: ResolvedLocale = "pt-BR"
): Promise<WorkNotebookData> {
	const file = app.vault.getAbstractFileByPath(work.filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`Note not found: ${work.filePath}`);
	}
	await app.vault.process(file, (content) => upsertReviewSection(content, reviewText, locale));
	if (reviewText.trim() && !work.caderno) {
		await markWorkCadernoFlag(app, file);
	}
	return readWorkNotebook(app, work.filePath);
}

export async function addGalleryImageToWork(
	app: App,
	work: WorkRecord,
	fileBlob: Blob & { name?: string },
	settings: InkVaultSettings
): Promise<string> {
	const slug = sanitizeFileName(work.fileName || work.titulo || "obra")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-zA-Z0-9._-]+/g, "-")
		.toLowerCase();
	const targetFolder = normalizePath(`${settings.galleryFolder || "assets/gallery"}/${slug}`);
	const { vaultPath } = await saveNonDestructiveAssetToVault(
		app,
		fileBlob,
		slug,
		targetFolder
	);

	const next = workRecordToEditable(work);
	if (!next.galeria.includes(vaultPath)) {
		next.galeria = [...next.galeria, vaultPath];
	}
	await updateWorkFrontmatter(app, work.filePath, next);
	return vaultPath;
}

export async function removeGalleryImageFromWork(
	app: App,
	work: WorkRecord,
	vaultPathToRemove: string
): Promise<void> {
	const next = workRecordToEditable(work);
	next.galeria = next.galeria.filter((p) => p !== vaultPathToRemove);
	await updateWorkFrontmatter(app, work.filePath, next);
}

function buildWorkAssetSlug(work: Pick<WorkRecord, "fileName" | "titulo">): string {
	return (
		sanitizeFileName(work.fileName || work.titulo || "obra")
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "")
			.replace(/[^a-zA-Z0-9._-]+/g, "-")
			.replace(/-+/g, "-")
			.replace(/^-|-$/g, "")
			.toLowerCase() || "obra"
	);
}

export interface AddVariantCoverMeta {
	rotulo: string;
	artista: string;
	tipo: string;
	setAsActive?: boolean;
	markAsVariantEdition?: boolean;
}

export async function addVariantCoverToWork(
	app: App,
	work: WorkRecord,
	source:
		| { kind: "file"; file: Blob & { name?: string } }
		| { kind: "url"; url: string },
	meta: AddVariantCoverMeta,
	settings: InkVaultSettings
): Promise<VariantCoverEntry> {
	const workSlug = buildWorkAssetSlug(work);
	const baseFolder = settings.coversFolder || "assets/covers";
	const targetFolder = normalizePath(`${baseFolder}/variants/${workSlug}`);
	const nameHint = meta.rotulo.trim() || meta.artista.trim() || meta.tipo.trim() || workSlug;

	let vaultPath = "";
	if (source.kind === "file") {
		const saved = await saveNonDestructiveAssetToVault(app, source.file, nameHint, targetFolder);
		vaultPath = saved.vaultPath;
	} else {
		const cleanUrl = source.url.trim();
		if (/^https?:\/\//i.test(cleanUrl)) {
			const downloaded = await downloadNonDestructiveAssetToVault(
				app,
				cleanUrl,
				nameHint,
				targetFolder
			);
			vaultPath = downloaded ? downloaded.vaultPath : cleanUrl;
		} else {
			vaultPath = cleanUrl;
		}
	}

	if (!vaultPath) {
		throw new Error("Invalid variant cover path");
	}

	const entry: VariantCoverEntry = {
		path: vaultPath,
		rotulo: meta.rotulo.trim(),
		artista: meta.artista.trim(),
		tipo: meta.tipo.trim(),
	};

	const next = workRecordToEditable(work);
	next.capasVariantes = upsertVariantCover(next.capasVariantes, entry);
	if (meta.setAsActive) {
		next.capaAtiva = entry.path;
	}
	if (meta.markAsVariantEdition) {
		next.capaVariante = true;
	}
	await updateWorkFrontmatter(app, work.filePath, next);
	return entry;
}

export async function setWorkActiveCover(
	app: App,
	work: WorkRecord,
	variantPathOrEmpty: string
): Promise<void> {
	const next = workRecordToEditable(work);
	next.capaAtiva = variantPathOrEmpty.trim();
	await updateWorkFrontmatter(app, work.filePath, next);
}

export async function updateWorkVariantCoverMeta(
	app: App,
	work: WorkRecord,
	targetPath: string,
	patch: Partial<Pick<VariantCoverEntry, "rotulo" | "artista" | "tipo">>
): Promise<void> {
	const next = workRecordToEditable(work);
	next.capasVariantes = updateVariantCoverMeta(next.capasVariantes, targetPath, patch);
	await updateWorkFrontmatter(app, work.filePath, next);
}

export async function removeVariantCoverFromWork(
	app: App,
	work: WorkRecord,
	variantPathToRemove: string
): Promise<void> {
	const next = workRecordToEditable(work);
	const updated = removeVariantCoverFromList(
		next.capasVariantes,
		next.capaAtiva,
		variantPathToRemove
	);
	next.capasVariantes = updated.capasVariantes;
	next.capaAtiva = updated.capaAtiva;
	await updateWorkFrontmatter(app, work.filePath, next);
}

export async function toggleWorkVariantFlag(
	app: App,
	work: WorkRecord,
	nextValue?: boolean
): Promise<boolean> {
	const next = workRecordToEditable(work);
	const resolved = nextValue !== undefined ? nextValue : !work.capaVariante;
	next.capaVariante = resolved;
	await updateWorkFrontmatter(app, work.filePath, next);
	return resolved;
}

interface ElectronShellLike {
	openPath?: (fullPath: string) => Promise<string>;
}

interface ElectronModuleLike {
	shell?: ElectronShellLike;
}

interface NodeRequireWindow {
	require?: (id: string) => unknown;
}

function tryOpenExternalOsPath(targetPath: string): Promise<string> | null {
	try {
		const req = (window as unknown as NodeRequireWindow).require;
		if (typeof req !== "function") return null;
		const electron = req("electron") as ElectronModuleLike | undefined;
		if (electron?.shell?.openPath) {
			return electron.shell.openPath(targetPath);
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * Hybrid digital reader opener:
 * - Vault-internal PDF -> opens inside an Obsidian tab
 * - Vault-internal CBZ/CBR/EPUB/etc. -> opens via OS default app
 * - External OS file path (e.g. D:\Quadrinhos\Batman.cbz) -> opens via Electron shell.openPath
 */
export async function openDigitalWorkFile(
	app: App,
	rawPath: string,
	sourceNotePath: string
): Promise<{ ok: boolean; error?: string }> {
	const cleaned = stripDigitalWikilink(rawPath);
	if (!cleaned) {
		return { ok: false, error: "Empty file path" };
	}

	if (/^https?:\/\//i.test(cleaned)) {
		window.open(cleaned, "_blank", "noopener,noreferrer");
		return { ok: true };
	}

	const normalized = normalizePath(cleaned);
	const direct = app.vault.getAbstractFileByPath(normalized);
	const resolved =
		direct instanceof TFile
			? direct
			: app.metadataCache.getFirstLinkpathDest(cleaned, sourceNotePath);

	if (resolved instanceof TFile) {
		const fmt = detectDigitalFormat(resolved.path);
		if (fmt === "PDF") {
			await app.workspace.getLeaf("tab").openFile(resolved);
			return { ok: true };
		}
		const appWithOpen = app as App & { openWithDefaultApp?: (path: string) => void };
		if (typeof appWithOpen.openWithDefaultApp === "function") {
			appWithOpen.openWithDefaultApp(resolved.path);
			return { ok: true };
		}
		await app.workspace.getLeaf("tab").openFile(resolved);
		return { ok: true };
	}

	const osPath = cleaned.replace(/^file:\/\/\//i, "").replace(/^file:\/\//i, "");
	const openPromise = tryOpenExternalOsPath(osPath);
	if (openPromise) {
		const errText = await openPromise;
		if (errText) {
			return { ok: false, error: errText };
		}
		return { ok: true };
	}

	return { ok: false, error: `File not found in vault: ${cleaned}` };
}

export async function createCuratedListNote(
	app: App,
	draft: CuratedListDraft,
	settings: InkVaultSettings
): Promise<TFile> {
	const folder = normalizePath(settings.listsFolder || "Listas");
	await ensureFolderExists(app, folder);

	const baseName = sanitizeFileName(draft.titulo || "Nova Lista") || "Nova Lista";
	let candidate = normalizePath(`${folder}/${baseName}.md`);
	let counter = 2;
	while (app.vault.getAbstractFileByPath(candidate)) {
		candidate = normalizePath(`${folder}/${baseName} (${counter}).md`);
		counter += 1;
	}

	const today = getLocalTodayIso();
	const content = serializeCuratedListMarkdown(draft, {
		criadoEm: today,
		atualizadoEm: today,
	});
	return app.vault.create(candidate, content);
}

export async function saveCuratedListNote(
	app: App,
	list: Pick<CuratedListRecord, "filePath" | "criadoEm">,
	nextDraft: CuratedListDraft
): Promise<void> {
	const file = app.vault.getAbstractFileByPath(list.filePath);
	if (!(file instanceof TFile)) {
		throw new Error(`List note not found: ${list.filePath}`);
	}
	const content = serializeCuratedListMarkdown(nextDraft, {
		criadoEm: list.criadoEm || getLocalTodayIso(),
		atualizadoEm: getLocalTodayIso(),
	});
	await app.vault.modify(file, content);
}

export async function deleteCuratedListNote(app: App, filePath: string): Promise<void> {
	const file = app.vault.getAbstractFileByPath(filePath);
	if (!(file instanceof TFile)) return;
	await app.vault.trash(file, true);
}

export async function toggleWorkInCuratedList(
	app: App,
	list: CuratedListRecord,
	work: WorkRecord
): Promise<boolean> {
	const { entries, added } = toggleWorkInListEntries(list.entries, work);
	await saveCuratedListNote(app, list, {
		titulo: list.titulo,
		descricao: list.descricao,
		icone: list.icone,
		modo: list.modo,
		destaque: list.destaque,
		entries,
	});
	return added;
}

export async function applyWorkFieldPatches(
	app: App,
	worksByPath: ReadonlyMap<string, WorkRecord>,
	patches: PlannedWorkPatch[]
): Promise<number> {
	let applied = 0;
	for (const item of patches) {
		const work = worksByPath.get(item.filePath);
		if (!work) continue;
		const next: WorkEditableFields = {
			...workRecordToEditable(work),
			...item.after,
		};
		await updateWorkFrontmatter(app, item.filePath, next);
		applied += 1;
	}
	return applied;
}

const CHARACTER_KEYS_TO_SYNC = [
	"type",
	"nome",
	"variante",
	"personagem_base",
	"linha_variante",
	"universo",
	"terra",
	"editora",
	"afiliacao",
	"avatar",
	"descricao",
];

function findExistingCharacterFile(
	app: App,
	cleanName: string,
	folder: string
): TFile | null {
	const directPath = normalizePath(`${folder}/${sanitizeFileName(cleanName)}.md`);
	const direct = app.vault.getAbstractFileByPath(directPath);
	if (direct instanceof TFile) return direct;

	const targetKey = normalizeCharacterKey(cleanName);
	if (!targetKey) return null;

	for (const f of app.vault.getMarkdownFiles()) {
		if (!f.path.startsWith(`${folder}/`)) continue;
		if (normalizeCharacterKey(f.basename) === targetKey) return f;
		const fm = app.metadataCache.getFileCache(f)?.frontmatter as
			| Record<string, unknown>
			| undefined;
		if (typeof fm?.nome === "string" && normalizeCharacterKey(fm.nome) === targetKey) {
			return f;
		}
	}
	return null;
}

export async function createOrUpdateCharacterNote(
	app: App,
	fields: CharacterEditableFields,
	settings: InkVaultSettings,
	existingPath?: string
): Promise<TFile> {
	const folder = normalizePath(settings.charactersFolder || "Personagens");
	await ensureFolderExists(app, folder);

	// If creating/editing a variant, ensure its Base Character note also exists
	if (fields.variante && fields.personagemBase.trim()) {
		const baseClean = stripCharacterLink(fields.personagemBase);
		if (baseClean && !findExistingCharacterFile(app, baseClean, folder)) {
			const basePath = normalizePath(`${folder}/${sanitizeFileName(baseClean)}.md`);
			const baseFile = await app.vault.create(basePath, "\n");
			const baseFm = buildCharacterFrontmatter({
				nome: baseClean,
				variante: false,
				personagemBase: "",
				linhaVariante: "",
				universo: "",
				terra: "",
				editora: fields.editora,
				afiliacao: [],
				avatar: "",
				descricao: "",
			});
			await app.fileManager.processFrontMatter(baseFile, (fm: Record<string, unknown>) => {
				for (const key of CHARACTER_KEYS_TO_SYNC) {
					if (key in baseFm) fm[key] = baseFm[key];
				}
			});
		}
	}

	let targetFile: TFile | null = null;
	if (existingPath) {
		const found = app.vault.getAbstractFileByPath(existingPath);
		if (found instanceof TFile) targetFile = found;
	}
	if (!targetFile) {
		targetFile = findExistingCharacterFile(app, fields.nome, folder);
	}
	if (!targetFile) {
		const safeName = sanitizeFileName(fields.nome || "Personagem") || "Personagem";
		const targetPath = normalizePath(`${folder}/${safeName}.md`);
		targetFile = await app.vault.create(targetPath, "\n");
	}

	const nextFm = buildCharacterFrontmatter(fields);
	await app.fileManager.processFrontMatter(targetFile, (fm: Record<string, unknown>) => {
		for (const key of CHARACTER_KEYS_TO_SYNC) {
			if (key in nextFm) {
				fm[key] = nextFm[key];
			} else {
				delete fm[key];
			}
		}
	});

	return targetFile;
}

/**
 * Smart auto-creation for character & variant notes referenced by a work:
 * - Creates missing Personagens/<Name>.md
 * - If "<Base> (<Variant>)" syntax is detected, marks variante: true, links personagem_base: "[[Base]]",
 *   and also creates Personagens/<Base>.md if missing.
 */
export async function ensureCharacterNotesExist(
	app: App,
	characterNames: string[],
	settings: InkVaultSettings,
	contextHint?: { editora?: string; universo?: string }
): Promise<number> {
	const folder = normalizePath(settings.charactersFolder || "Personagens");
	const cleanNames = characterNames
		.map(stripCharacterLink)
		.filter(Boolean)
		.filter((v, idx, arr) => arr.indexOf(v) === idx);
	if (cleanNames.length === 0) return 0;

	await ensureFolderExists(app, folder);
	let createdCount = 0;

	for (const name of cleanNames) {
		const parsed = parseCharacterVariantSyntax(name);

		if (parsed.isVariant && parsed.baseName) {
			if (!findExistingCharacterFile(app, parsed.baseName, folder)) {
				await createOrUpdateCharacterNote(
					app,
					{
						nome: parsed.baseName,
						variante: false,
						personagemBase: "",
						linhaVariante: "",
						universo: "",
						terra: "",
						editora: contextHint?.editora ?? "",
						afiliacao: [],
						avatar: "",
						descricao: "",
					},
					settings
				);
				createdCount += 1;
			}
		}

		if (!findExistingCharacterFile(app, parsed.nome, folder)) {
			await createOrUpdateCharacterNote(
				app,
				{
					nome: parsed.nome,
					variante: parsed.isVariant,
					personagemBase: parsed.baseName,
					linhaVariante: parsed.variantTag,
					universo: parsed.isVariant ? contextHint?.universo ?? "" : "",
					terra: "",
					editora: contextHint?.editora ?? "",
					afiliacao: [],
					avatar: "",
					descricao: "",
				},
				settings
			);
			createdCount += 1;
		}
	}

	return createdCount;
}

/**
 * Applies a curated Ink Vault color & physics preset to .obsidian/graph.json
 * while preserving unrelated user fields.
 */
export async function applyGraphViewPreset(
	app: App,
	presetId: GraphPresetId,
	settings: InkVaultSettings
): Promise<void> {
	const graphPath = normalizePath(`${app.vault.configDir}/graph.json`);
	let existing: Record<string, unknown> = {};

	try {
		if (await app.vault.adapter.exists(graphPath)) {
			const raw = await app.vault.adapter.read(graphPath);
			const parsed: unknown = JSON.parse(raw);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
				existing = parsed as Record<string, unknown>;
			}
		}
	} catch {
		existing = {};
	}

	const nextConfig = mergeGraphConfigWithPreset(existing, presetId, {
		worksFolder: settings.worksFolder,
		charactersFolder: settings.charactersFolder,
		listsFolder: settings.listsFolder,
		subscriptionsFolder: settings.subscriptionsFolder,
	});

	await app.vault.adapter.write(graphPath, `${JSON.stringify(nextConfig, null, 2)}\n`);
}

export async function exportReadingWrappedNote(
	app: App,
	report: ReadingWrappedReport,
	formatCurrency: (val: number | null) => string,
	locale: ResolvedLocale = "pt-BR"
): Promise<TFile> {
	const folder = normalizePath("Retrospectivas");
	await ensureFolderExists(app, folder);

	const suffix =
		report.scope === "all"
			? locale === "pt-BR"
				? "Geral"
				: "All Time"
			: String(report.scope);
	const fileName = sanitizeFileName(`Reading Wrapped ${suffix}`) || "Reading Wrapped";
	const targetPath = normalizePath(`${folder}/${fileName}.md`);
	const md = buildReadingWrappedMarkdown(report, formatCurrency, locale);

	const existing = app.vault.getAbstractFileByPath(targetPath);
	if (existing instanceof TFile) {
		await app.vault.modify(existing, md);
		return existing;
	}
	return app.vault.create(targetPath, md);
}
