import { App, TFile, normalizePath } from "obsidian";
import type { InkVaultSettings, WorkRecord } from "../types/work";
import { normalizeWorkFromFrontmatter } from "./frontmatterNormalizer";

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

		records.push(
			normalizeWorkFromFrontmatter(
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
