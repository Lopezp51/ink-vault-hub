import {
	DEFAULT_SETTINGS,
	type CardClickAction,
	type GridSizingMode,
	type HeroFitMode,
	type InkVaultSettings,
	type SeriesBannerConfig,
	type SubfolderRule,
} from "../types/work";
import type { CurrencyPreference, LanguagePreference } from "../i18n/types";
import { normalizeSeriesKey } from "./seriesTracker";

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

function cleanNumber(raw: unknown, fallback: number, min: number, max: number): number {
	const n = typeof raw === "number" ? raw : Number(raw);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, Math.round(n)));
}

function cleanBool(raw: unknown, fallback: boolean): boolean {
	return typeof raw === "boolean" ? raw : fallback;
}

function cleanSeriesBanners(raw: unknown): Record<string, SeriesBannerConfig> {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
	const out: Record<string, SeriesBannerConfig> = {};
	for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
		const key = k.trim();
		if (!key || !v || typeof v !== "object") continue;
		const rec = v as Record<string, unknown>;
		const hero = typeof rec.hero === "string" ? rec.hero.trim() : "";
		if (!hero) continue;
		const heroPosition = cleanNumber(rec.heroPosition, 50, 0, 100);
		const heroFit: HeroFitMode = rec.heroFit === "contain" ? "contain" : "cover";
		out[key] = { hero, heroPosition, heroFit };
	}
	return out;
}

function cleanHiddenSeries(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of raw) {
		if (typeof item !== "string") continue;
		const norm = normalizeSeriesKey(item);
		if (!norm || seen.has(norm)) continue;
		seen.add(norm);
		out.push(norm);
	}
	return out;
}

export function normalizeSettings(
	raw: Partial<InkVaultSettings> | null | undefined
): InkVaultSettings {
	const src = raw ?? {};
	return {
		googleBooksApiKey: cleanString(src.googleBooksApiKey),
		metronUsername: cleanString(src.metronUsername),
		metronPassword: cleanString(src.metronPassword),
		comicVineApiKey: cleanString(src.comicVineApiKey),

		worksFolder: cleanFolder(src.worksFolder, DEFAULT_SETTINGS.worksFolder),
		subfolderRule: cleanSubfolderRule(src.subfolderRule),
		subscriptionsFolder: cleanFolder(
			src.subscriptionsFolder,
			DEFAULT_SETTINGS.subscriptionsFolder
		),
		listsFolder: cleanFolder(src.listsFolder, DEFAULT_SETTINGS.listsFolder),
		charactersFolder: cleanFolder(src.charactersFolder, DEFAULT_SETTINGS.charactersFolder),
		coversFolder: cleanFolder(src.coversFolder, DEFAULT_SETTINGS.coversFolder),
		galleryFolder: cleanFolder(src.galleryFolder, DEFAULT_SETTINGS.galleryFolder),
		indexAllTypeObra: cleanBool(src.indexAllTypeObra, DEFAULT_SETTINGS.indexAllTypeObra),

		seriesBanners: cleanSeriesBanners(src.seriesBanners),
		hiddenSeries: cleanHiddenSeries(src.hiddenSeries),

		goalPagesMonth: cleanNumber(src.goalPagesMonth, DEFAULT_SETTINGS.goalPagesMonth, 0, 500000),
		goalTitlesMonth: cleanNumber(src.goalTitlesMonth, DEFAULT_SETTINGS.goalTitlesMonth, 0, 5000),
		goalPagesYear: cleanNumber(src.goalPagesYear, DEFAULT_SETTINGS.goalPagesYear, 0, 5000000),
		goalTitlesYear: cleanNumber(src.goalTitlesYear, DEFAULT_SETTINGS.goalTitlesYear, 0, 50000),

		language: cleanLanguage(src.language),
		currency: cleanCurrency(src.currency),

		accentColor: cleanAccentColor(src.accentColor),
		dynamicPublisherTheme: cleanBool(
			src.dynamicPublisherTheme,
			DEFAULT_SETTINGS.dynamicPublisherTheme
		),
		modalHeroHeightPx: cleanNumber(
			src.modalHeroHeightPx,
			DEFAULT_SETTINGS.modalHeroHeightPx,
			140,
			360
		),
		openInShowcase: cleanBool(src.openInShowcase, DEFAULT_SETTINGS.openInShowcase),
		defaultViewMode:
			src.defaultViewMode === "grid" ||
			src.defaultViewMode === "horizontal" ||
			src.defaultViewMode === "list"
				? src.defaultViewMode
				: DEFAULT_SETTINGS.defaultViewMode,
		gridSizingMode: (src.gridSizingMode === "columns" ? "columns" : "width") as GridSizingMode,
		cardWidthPx: cleanNumber(src.cardWidthPx, DEFAULT_SETTINGS.cardWidthPx, 120, 280),
		gridColumns: cleanNumber(src.gridColumns, DEFAULT_SETTINGS.gridColumns, 2, 10),
		gridGapPx: cleanNumber(src.gridGapPx, DEFAULT_SETTINGS.gridGapPx, 8, 32),
		cardBorderRadius: cleanNumber(src.cardBorderRadius, DEFAULT_SETTINGS.cardBorderRadius, 0, 24),
		cardClickAction: (src.cardClickAction === "note" ? "note" : "modal") as CardClickAction,
		hideEmptyPublishers: cleanBool(
			src.hideEmptyPublishers,
			DEFAULT_SETTINGS.hideEmptyPublishers
		),
		showStatusBadge: cleanBool(src.showStatusBadge, DEFAULT_SETTINGS.showStatusBadge),
		showOwnershipBadge: cleanBool(src.showOwnershipBadge, DEFAULT_SETTINGS.showOwnershipBadge),
		showRatingBadge: cleanBool(src.showRatingBadge, DEFAULT_SETTINGS.showRatingBadge),
		showPublisherBadge: cleanBool(src.showPublisherBadge, DEFAULT_SETTINGS.showPublisherBadge),
		showProgressBar: cleanBool(src.showProgressBar, DEFAULT_SETTINGS.showProgressBar),
		showFavoriteBadge: cleanBool(src.showFavoriteBadge, DEFAULT_SETTINGS.showFavoriteBadge),
		settingsLayoutMode:
			src.settingsLayoutMode === "tabs" || src.settingsLayoutMode === "list"
				? src.settingsLayoutMode
				: DEFAULT_SETTINGS.settingsLayoutMode,
	};
}

export const SETTINGS_BACKUP_SCHEMA = "ink-vault-hub-settings";
export const SETTINGS_BACKUP_VERSION = 1;

export interface SettingsBackupEnvelope {
	schema: typeof SETTINGS_BACKUP_SCHEMA;
	version: number;
	pluginVersion: string;
	exportedAt: string;
	includesSecrets: boolean;
	settings: Partial<InkVaultSettings>;
}

export type ParseSettingsBackupResult =
	| {
			ok: true;
			settings: InkVaultSettings;
			includesSecrets: boolean;
			restoredKeysCount: number;
			preservedLocalSecrets: boolean;
	  }
	| {
			ok: false;
			errorCode: "invalid-json" | "invalid-shape";
	  };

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

export function buildSettingsBackupJson(
	settings: InkVaultSettings,
	pluginVersion: string,
	includeSecrets = false,
	exportedAt = new Date().toISOString()
): string {
	const envelope: SettingsBackupEnvelope = {
		schema: SETTINGS_BACKUP_SCHEMA,
		version: SETTINGS_BACKUP_VERSION,
		pluginVersion,
		exportedAt,
		includesSecrets: includeSecrets,
		settings: sanitizeSettingsForExport(settings, includeSecrets),
	};
	return JSON.stringify(envelope, null, 2);
}

const KNOWN_SETTINGS_KEYS = new Set<string>(Object.keys(DEFAULT_SETTINGS));

export function parseSettingsBackupJson(
	rawJson: string,
	currentSettings: InkVaultSettings
): ParseSettingsBackupResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(rawJson);
	} catch {
		return { ok: false, errorCode: "invalid-json" };
	}

	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		return { ok: false, errorCode: "invalid-shape" };
	}

	const root = parsed as Record<string, unknown>;
	let candidateObj: Record<string, unknown> | null = null;
	if (
		root.schema === SETTINGS_BACKUP_SCHEMA &&
		root.settings &&
		typeof root.settings === "object" &&
		!Array.isArray(root.settings)
	) {
		candidateObj = root.settings as Record<string, unknown>;
	} else {
		candidateObj = root;
	}

	const recognizedKeys = Object.keys(candidateObj).filter((k) => KNOWN_SETTINGS_KEYS.has(k));
	if (recognizedKeys.length === 0) {
		return { ok: false, errorCode: "invalid-shape" };
	}

	const incomingPartial: Partial<InkVaultSettings> = {};
	for (const key of recognizedKeys) {
		(incomingPartial as Record<string, unknown>)[key] = candidateObj[key];
	}

	const backupHasAnySecret = SECRET_SETTING_KEYS.some((key) => {
		const val = candidateObj?.[key];
		return typeof val === "string" && val.trim().length > 0;
	});

	const merged: Partial<InkVaultSettings> = {
		...DEFAULT_SETTINGS,
		...incomingPartial,
	};

	let preservedLocalSecrets = false;
	if (!backupHasAnySecret) {
		for (const key of SECRET_SETTING_KEYS) {
			if (currentSettings[key]) {
				preservedLocalSecrets = true;
			}
			(merged as Record<string, unknown>)[key] = currentSettings[key];
		}
	}

	return {
		ok: true,
		settings: normalizeSettings(merged),
		includesSecrets: backupHasAnySecret,
		restoredKeysCount: recognizedKeys.length,
		preservedLocalSecrets,
	};
}

export function resetSettingsToDefaults(
	currentSettings: InkVaultSettings,
	options: { preserveSecrets?: boolean; preserveSeriesBanners?: boolean } = {}
): InkVaultSettings {
	const preserveSecrets = options.preserveSecrets ?? true;
	const preserveSeriesBanners = options.preserveSeriesBanners ?? true;
	const next: Partial<InkVaultSettings> = { ...DEFAULT_SETTINGS };
	if (preserveSecrets) {
		for (const key of SECRET_SETTING_KEYS) {
			(next as Record<string, unknown>)[key] = currentSettings[key];
		}
	}
	if (preserveSeriesBanners) {
		next.seriesBanners = { ...currentSettings.seriesBanners };
		next.hiddenSeries = [...currentSettings.hiddenSeries];
	}
	return normalizeSettings(next);
}

export function countConfiguredIntegrations(settings: InkVaultSettings): number {
	let count = 0;
	if (settings.googleBooksApiKey.trim()) count++;
	if (settings.metronPassword.trim()) count++;
	if (settings.comicVineApiKey.trim()) count++;
	return count;
}
