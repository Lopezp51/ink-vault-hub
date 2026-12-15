import { DEFAULT_SETTINGS, type InkVaultSettings, type SubfolderRule } from "../types/work";
import type { CurrencyPreference, LanguagePreference } from "../i18n/types";

export const SECRET_SETTING_KEYS: ReadonlyArray<keyof InkVaultSettings> = [
	"googleBooksApiKey",
	"metronUsername",
	"metronPassword",
	"comicVineApiKey",
];

function cleanFolder(raw: unknown, fallback: string): string {
	if (typeof raw !== "string") return fallback;
	const trimmed = raw.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
	return trimmed || fallback;
}

function cleanString(raw: unknown): string {
	return typeof raw === "string" ? raw.trim() : "";
}

function cleanLanguage(raw: unknown): LanguagePreference {
	return raw === "auto" || raw === "pt-BR" || raw === "en" ? raw : DEFAULT_SETTINGS.language;
}

function cleanCurrency(raw: unknown): CurrencyPreference {
	return raw === "auto" || raw === "BRL" || raw === "USD" || raw === "EUR"
		? raw
		: DEFAULT_SETTINGS.currency;
}

function cleanSubfolderRule(raw: unknown): SubfolderRule {
	return raw === "type" || raw === "series" || raw === "flat"
		? raw
		: DEFAULT_SETTINGS.subfolderRule;
}

function cleanAccentColor(raw: unknown): string {
	if (typeof raw !== "string") return DEFAULT_SETTINGS.accentColor;
	const s = raw.trim();
	return /^#[0-9a-fA-F]{6}$/.test(s) ? s : DEFAULT_SETTINGS.accentColor;
}

export function normalizeSettings(raw: Partial<InkVaultSettings> | null | undefined): InkVaultSettings {
	const src = raw ?? {};
	return {
		googleBooksApiKey: cleanString(src.googleBooksApiKey),
		metronUsername: cleanString(src.metronUsername),
		metronPassword: cleanString(src.metronPassword),
		comicVineApiKey: cleanString(src.comicVineApiKey),

		worksFolder: cleanFolder(src.worksFolder, DEFAULT_SETTINGS.worksFolder),
		subfolderRule: cleanSubfolderRule(src.subfolderRule),
		subscriptionsFolder: cleanFolder(src.subscriptionsFolder, DEFAULT_SETTINGS.subscriptionsFolder),
		listsFolder: cleanFolder(src.listsFolder, DEFAULT_SETTINGS.listsFolder),
		coversFolder: cleanFolder(src.coversFolder, DEFAULT_SETTINGS.coversFolder),
		galleryFolder: cleanFolder(src.galleryFolder, DEFAULT_SETTINGS.galleryFolder),

		language: cleanLanguage(src.language),
		currency: cleanCurrency(src.currency),

		accentColor: cleanAccentColor(src.accentColor),
		dynamicPublisherTheme:
			typeof src.dynamicPublisherTheme === "boolean"
				? src.dynamicPublisherTheme
				: DEFAULT_SETTINGS.dynamicPublisherTheme,
		openInShowcase:
			typeof src.openInShowcase === "boolean"
				? src.openInShowcase
				: DEFAULT_SETTINGS.openInShowcase,
		defaultViewMode:
			src.defaultViewMode === "grid" ||
			src.defaultViewMode === "horizontal" ||
			src.defaultViewMode === "list"
				? src.defaultViewMode
				: DEFAULT_SETTINGS.defaultViewMode,
		settingsLayoutMode:
			src.settingsLayoutMode === "tabs" || src.settingsLayoutMode === "list"
				? src.settingsLayoutMode
				: DEFAULT_SETTINGS.settingsLayoutMode,
	};
}

/**
 * Strips private API keys/credentials from settings before exporting a backup JSON.
 */
export function sanitizeSettingsForExport(
	settings: InkVaultSettings,
	includeSecrets = false
): Partial<InkVaultSettings> {
	const copy: Partial<InkVaultSettings> = { ...settings };
	if (!includeSecrets) {
		for (const key of SECRET_SETTING_KEYS) {
			delete copy[key];
		}
	}
	return copy;
}

export function countConfiguredIntegrations(settings: InkVaultSettings): number {
	let count = 0;
	if (settings.googleBooksApiKey.trim()) count++;
	if (settings.metronPassword.trim()) count++;
	if (settings.comicVineApiKey.trim()) count++;
	return count;
}
