import { App, TFile, normalizePath } from "obsidian";
import type {
	CharacterRecord,
	CuratedListRecord,
	InkVaultSettings,
	SubscriptionRecord,
	WorkRecord,
} from "../types/work";
import { normalizeWorkFromFrontmatter } from "./frontmatterNormalizer";
import { normalizeSubscriptionFromFrontmatter } from "./subscriptions";
import { parseReadingLog } from "./readingLog";
import { resolveWorkBanner } from "./seriesBanners";
import { parseCuratedListMarkdown } from "./curatedLists";
import { normalizeCharacterFromFrontmatter } from "./characters";
import type { ReadingSessionInput } from "./showcase";

function stripWikilink(raw: string): string {
	return raw.trim().replace(/^!\[\[/, "").replace(/^\[\[/, "").replace(/\]\]$/, "").split("|")[0].trim();
}

export function resolveVaultAssetUrl(app: App, rawPath: string, sourceFilePath: string): string | null {
	const cleaned = stripWikilink(rawPath);
	if (!cleaned) return null;
	if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith("data:")) {
		return cleaned;
	}

	const normalized = normalizePath(cleaned);
	const direct = app.vault.getAbstractFileByPath(normalized);
	if (direct instanceof TFile) {
		return app.vault.getResourcePath(direct);
	}

	const resolved = app.metadataCache.getFirstLinkpathDest(cleaned, sourceFilePath);
	if (resolved instanceof TFile) {
		return app.vault.getResourcePath(resolved);
	}

	// Fallback for files inside ignored folders (e.g. assets/covers synced via OneDrive)
	try {
		return app.vault.adapter.getResourcePath(normalized);
	} catch {
		return null;
	}
}

function isInsideFolder(filePath: string, folder: string): boolean {
	const cleanFolder = normalizePath(folder);
	if (!cleanFolder) return true;
	return filePath === cleanFolder || filePath.startsWith(`${cleanFolder}/`);
}

function isWorkFrontmatter(fm: Record<string, unknown> | undefined): boolean {
	if (!fm) return false;
	const type = typeof fm.type === "string" ? fm.type.trim().toLowerCase() : "";
	if (type === "obra" || type === "book" || type === "comic" || type === "manga" || type === "hq") {
		return true;
	}
	if (type === "assinatura" || type === "lista" || type === "retrospectiva" || type === "painel-leitura") {
		return false;
	}
	// Legacy Acervo de Leitura detection
	if (fm["Status de Leitura"] !== undefined || fm["Situação"] !== undefined) {
		return true;
	}
	return false;
}

export function indexVaultWorks(app: App, settings: InkVaultSettings): WorkRecord[] {
	const worksFolder = normalizePath(settings.worksFolder);
	const listsFolder = normalizePath(settings.listsFolder);
	const subsFolder = normalizePath(settings.subscriptionsFolder);
	const files = app.vault.getMarkdownFiles();
	const records: WorkRecord[] = [];

	const resolveAsset = (raw: string, srcPath: string) => resolveVaultAssetUrl(app, raw, srcPath);

	for (const file of files) {
		if (listsFolder && isInsideFolder(file.path, listsFolder)) continue;
		if (subsFolder && isInsideFolder(file.path, subsFolder)) continue;

		const cache = app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter as Record<string, unknown> | undefined;
		const inWorksFolder = isInsideFolder(file.path, worksFolder);

		if (inWorksFolder) {
			if (!fm) continue;
			const typeStr = typeof fm.type === "string" ? fm.type.trim().toLowerCase() : "";
			if (typeStr === "lista" || typeStr === "assinatura" || typeStr === "retrospectiva") {
				continue;
			}
		} else if (!settings.indexAllTypeObra || !isWorkFrontmatter(fm)) {
			continue;
		}

		if (!fm) continue;

		const rec = normalizeWorkFromFrontmatter(
			fm,
			{
				path: file.path,
				basename: file.basename,
				mtime: file.stat.mtime,
				ctime: file.stat.ctime,
			},
			resolveAsset
		);

		const resolvedBanner = resolveWorkBanner(
			rec.hero,
			rec.heroPosition,
			rec.heroFit,
			rec.serie,
			settings.seriesBanners
		);
		if (resolvedBanner.isInheritedFromSeries && resolvedBanner.heroPath) {
			rec.heroUrl = resolveAsset(resolvedBanner.heroPath, file.path);
			rec.heroPosition = resolvedBanner.heroPosition;
			rec.heroFit = resolvedBanner.heroFit;
			rec.heroInheritedFromSeries = true;
		}

		records.push(rec);
	}

	return records;
}

export function indexVaultSubscriptions(
	app: App,
	settings: InkVaultSettings
): SubscriptionRecord[] {
	const subsFolder = normalizePath(settings.subscriptionsFolder);
	const files = app.vault.getMarkdownFiles();
	const records: SubscriptionRecord[] = [];
	const resolveAsset = (raw: string, srcPath: string) => resolveVaultAssetUrl(app, raw, srcPath);

	for (const file of files) {
		const cache = app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter as Record<string, unknown> | undefined;
		if (!fm) continue;

		const typeStr = typeof fm.type === "string" ? fm.type.trim().toLowerCase() : "";
		const inSubsFolder = subsFolder ? isInsideFolder(file.path, subsFolder) : false;
		if (!inSubsFolder && typeStr !== "assinatura" && typeStr !== "subscription") continue;
		if (typeStr && typeStr !== "assinatura" && typeStr !== "subscription") continue;

		records.push(
			normalizeSubscriptionFromFrontmatter(
				fm,
				{
					path: file.path,
					basename: file.basename,
					mtime: file.stat.mtime,
					ctime: file.stat.ctime,
				},
				resolveAsset
			)
		);
	}

	return records;
}

export async function loadVaultReadingSessions(
	app: App,
	works: WorkRecord[]
): Promise<Record<string, ReadingSessionInput[]>> {
	const result: Record<string, ReadingSessionInput[]> = {};
	const candidates = works.filter(
		(w) =>
			w.statusLeitura !== "Não Iniciado" ||
			Boolean(w.ultimaLeitura) ||
			w.paginaAtual > 0
	);

	await Promise.all(
		candidates.map(async (w) => {
			const file = app.vault.getAbstractFileByPath(w.filePath);
			if (!(file instanceof TFile)) return;
			try {
				const md = await app.vault.cachedRead(file);
				const entries = parseReadingLog(md);
				if (entries.length > 0) {
					result[w.filePath] = entries
						.filter((e) => Boolean(e.date))
						.map((e) => ({ date: e.date, page: e.page }));
				}
			} catch {
				// Ignore unreadable files safely
			}
		})
	);

	return result;
}

export async function indexVaultCuratedLists(
	app: App,
	settings: InkVaultSettings
): Promise<CuratedListRecord[]> {
	const listsFolder = normalizePath(settings.listsFolder || "Listas");
	const files = app.vault.getMarkdownFiles();
	const candidates: TFile[] = [];

	for (const file of files) {
		const cache = app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter as Record<string, unknown> | undefined;
		const typeStr = typeof fm?.type === "string" ? fm.type.trim().toLowerCase() : "";
		const inListsFolder = listsFolder ? isInsideFolder(file.path, listsFolder) : false;

		if (typeStr === "lista" || typeStr === "list") {
			candidates.push(file);
		} else if (inListsFolder && (!typeStr || typeStr === "curated-list")) {
			candidates.push(file);
		}
	}

	const records: CuratedListRecord[] = [];
	await Promise.all(
		candidates.map(async (file) => {
			try {
				const raw = await app.vault.cachedRead(file);
				records.push(
					parseCuratedListMarkdown(raw, {
						filePath: file.path,
						fileName: file.name,
						mtime: file.stat.mtime,
					})
				);
			} catch {
				// Ignore unreadable list files safely
			}
		})
	);

	records.sort((a, b) => {
		if (a.destaque !== b.destaque) return a.destaque ? -1 : 1;
		const upd = (b.atualizadoEm || "").localeCompare(a.atualizadoEm || "");
		if (upd !== 0) return upd;
		return a.titulo.localeCompare(b.titulo, "pt-BR");
	});

	return records;
}

export function indexVaultCharacters(
	app: App,
	settings: InkVaultSettings
): CharacterRecord[] {
	const charsFolder = normalizePath(settings.charactersFolder || "Personagens");
	const files = app.vault.getMarkdownFiles();
	const records: CharacterRecord[] = [];
	const resolveAsset = (raw: string, srcPath: string) => resolveVaultAssetUrl(app, raw, srcPath);

	for (const file of files) {
		const cache = app.metadataCache.getFileCache(file);
		const fm = cache?.frontmatter as Record<string, unknown> | undefined;
		const typeStr = typeof fm?.type === "string" ? fm.type.trim().toLowerCase() : "";
		const inCharsFolder = charsFolder ? isInsideFolder(file.path, charsFolder) : false;

		if (typeStr === "personagem" || typeStr === "character") {
			records.push(
				normalizeCharacterFromFrontmatter(
					fm ?? {},
					{
						path: file.path,
						basename: file.basename,
						mtime: file.stat.mtime,
						ctime: file.stat.ctime,
					},
					resolveAsset
				)
			);
		} else if (inCharsFolder && !typeStr) {
			records.push(
				normalizeCharacterFromFrontmatter(
					fm ?? {},
					{
						path: file.path,
						basename: file.basename,
						mtime: file.stat.mtime,
						ctime: file.stat.ctime,
					},
					resolveAsset
				)
			);
		}
	}

	records.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
	return records;
}
