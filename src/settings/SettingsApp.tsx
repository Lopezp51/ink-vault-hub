import React, { useMemo, useRef, useState } from "react";
import { Notice } from "obsidian";
import type InkVaultHubPlugin from "../main";
import { getSystemLanguage, resolveLocale } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/react";
import {
	buildSettingsBackupJson,
	countConfiguredIntegrations,
	parseSettingsBackupJson,
	resetSettingsToDefaults,
} from "../data/settingsHelpers";
import {
	exportWorksToCsv,
	exportWorksToJson,
	selectPreviewWork,
} from "../data/exportData";
import {
	computeContrastForeground,
	getPublisherPreviewSwatches,
} from "../data/publisherTheme";
import { getGraphPresetDefinitions } from "../data/graphPresets";
import {
	indexVaultCharacters,
	indexVaultSubscriptions,
	indexVaultWorks,
} from "../data/vaultIndex";
import { applyGraphViewPreset } from "../data/workWriter";
import {
	testAniListConnection,
	testBrasilApiConnection,
	testComicVineConnection,
	testGoogleBooksConnection,
	testJikanConnection,
	testMetronConnection,
	testOpenLibraryConnection,
} from "../providers/connectionTests";
import { WorkCard } from "../ui/components/WorkCard";
import {
	DEFAULT_SETTINGS,
	type CardClickAction,
	type ConnectionTestResult,
	type GraphPresetId,
	type GridSizingMode,
	type InkVaultSettings,
	type SettingsTabId,
	type SubfolderRule,
	type ViewMode,
	type WorkRecord,
} from "../types/work";
import type { CurrencyPreference, LanguagePreference } from "../i18n/types";

interface SettingsAppProps {
	plugin: InkVaultHubPlugin;
	initialTab?: SettingsTabId;
}

const ACCENT_PRESETS: ReadonlyArray<{ hex: string; label: string }> = [
	{ hex: "#c88a5a", label: "Âmbar Ink" },
	{ hex: "#2b7de9", label: "Azul DC" },
	{ hex: "#e23636", label: "Vermelho HQ" },
	{ hex: "#c056d8", label: "Roxo Mangá" },
	{ hex: "#d4a441", label: "Ouro Editorial" },
	{ hex: "#10b981", label: "Esmeralda" },
];

const TAB_ORDER: ReadonlyArray<SettingsTabId> = [
	"general",
	"cards",
	"library",
	"integrations",
	"data",
	"about",
];

function triggerTextDownload(filename: string, content: string, mimeType: string): void {
	const blob = new Blob([content], { type: mimeType });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function todayStamp(): string {
	return new Date().toISOString().slice(0, 10);
}

const SecretField: React.FC<{
	label: string;
	value: string;
	placeholder: string;
	onChange: (value: string) => void;
}> = ({ label, value, placeholder, onChange }) => {
	const { t } = useI18n();
	const [visible, setVisible] = useState(false);

	return (
		<div className="ivh-field-row">
			<label className="ivh-field-label">{label}</label>
			<div className="ivh-secret-input-wrap">
				<input
					type={visible ? "text" : "password"}
					className="ivh-input"
					value={value}
					placeholder={placeholder}
					spellCheck={false}
					autoComplete="off"
					onChange={(e) => onChange(e.target.value)}
				/>
				<button
					type="button"
					className="ivh-btn ivh-btn-subtle"
					onClick={() => setVisible((v) => !v)}
				>
					{visible ? t("settings.integrations.hide") : t("settings.integrations.show")}
				</button>
				{value ? (
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={() => onChange("")}
					>
						{t("settings.integrations.clear")}
					</button>
				) : null}
			</div>
		</div>
	);
};

const SettingsInner: React.FC<{
	plugin: InkVaultHubPlugin;
	settings: InkVaultSettings;
	updateSettings: (patch: Partial<InkVaultSettings>) => Promise<void>;
	initialTab: SettingsTabId;
}> = ({ plugin, settings, updateSettings, initialTab }) => {
	const { t, locale } = useI18n();
	const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
	const [testing, setTesting] = useState<Record<string, boolean>>({});
	const [results, setResults] = useState<Record<string, ConnectionTestResult | null>>({});
	const [savedFlash, setSavedFlash] = useState(false);
	const [applyingGraph, setApplyingGraph] = useState(false);

	// Live card preview state (non-destructive)
	const [previewWorkPath, setPreviewWorkPath] = useState<string>("");
	const [previewModeOverride, setPreviewModeOverride] = useState<ViewMode | null>(null);
	const [previewFavOverride, setPreviewFavOverride] = useState<boolean | null>(null);

	// Data & backup state
	const [includeSecretsOnExport, setIncludeSecretsOnExport] = useState(false);
	const [keepSecretsOnReset, setKeepSecretsOnReset] = useState(true);
	const [keepBannersOnReset, setKeepBannersOnReset] = useState(true);
	const [confirmReset, setConfirmReset] = useState(false);
	const [backupFeedback, setBackupFeedback] = useState<{
		ok: boolean;
		message: string;
	} | null>(null);
	const restoreInputRef = useRef<HTMLInputElement | null>(null);

	// Indexed snapshot of current vault for Live Preview & Vault Summary
	const vaultWorks = useMemo(
		() => indexVaultWorks(plugin.app, settings),
		[plugin.app, settings.worksFolder, settings.indexAllTypeObra, settings.listsFolder, settings.subscriptionsFolder]
	);

	const vaultSummary = useMemo(() => {
		const seriesSet = new Set<string>();
		for (const w of vaultWorks) {
			if (w.serie.trim()) seriesSet.add(w.serie.trim().toLowerCase());
		}
		const subscriptions = indexVaultSubscriptions(plugin.app, settings);
		const characters = indexVaultCharacters(plugin.app, settings);
		const listsFolderPrefix = settings.listsFolder.trim().replace(/^\/+|\/+$/g, "");
		const listsCount = listsFolderPrefix
			? plugin.app.vault
					.getMarkdownFiles()
					.filter((f) => f.path.startsWith(`${listsFolderPrefix}/`)).length
			: 0;
		return {
			worksCount: vaultWorks.length,
			seriesCount: seriesSet.size,
			subscriptionsCount: subscriptions.length,
			charactersCount: characters.length,
			listsCount,
		};
	}, [
		plugin.app,
		vaultWorks,
		settings.subscriptionsFolder,
		settings.charactersFolder,
		settings.listsFolder,
	]);

	const defaultPreviewWork = useMemo(() => selectPreviewWork(vaultWorks), [vaultWorks]);

	const activePreviewWork: WorkRecord = useMemo(() => {
		const base =
			(previewWorkPath && vaultWorks.find((w) => w.filePath === previewWorkPath)) ||
			defaultPreviewWork;
		if (previewFavOverride === null) return base;
		return { ...base, favorito: previewFavOverride };
	}, [previewWorkPath, vaultWorks, defaultPreviewWork, previewFavOverride]);

	const effectivePreviewMode: ViewMode = previewModeOverride ?? settings.defaultViewMode;
	const accentFg = useMemo(
		() => computeContrastForeground(settings.accentColor),
		[settings.accentColor]
	);
	const dynamicSwatches = useMemo(() => getPublisherPreviewSwatches(), []);

	const graphPresets = getGraphPresetDefinitions({
		worksFolder: settings.worksFolder,
		charactersFolder: settings.charactersFolder,
		listsFolder: settings.listsFolder,
		subscriptionsFolder: settings.subscriptionsFolder,
	});

	const patchAndSave = async (patch: Partial<InkVaultSettings>) => {
		await updateSettings(patch);
		setSavedFlash(true);
		window.setTimeout(() => setSavedFlash(false), 1800);
	};

	const runTest = async (id: string, fn: () => Promise<ConnectionTestResult>) => {
		setTesting((prev) => ({ ...prev, [id]: true }));
		setResults((prev) => ({ ...prev, [id]: null }));
		try {
			const res = await fn();
			setResults((prev) => ({ ...prev, [id]: res }));
		} finally {
			setTesting((prev) => ({ ...prev, [id]: false }));
		}
	};

	const handleExportSettings = () => {
		const json = buildSettingsBackupJson(
			settings,
			plugin.manifest.version,
			includeSecretsOnExport
		);
		triggerTextDownload(
			`ink-vault-hub-settings-${todayStamp()}.json`,
			json,
			"application/json;charset=utf-8"
		);
		const msg = t("settings.data.backup.exportedNotice");
		setBackupFeedback({ ok: true, message: msg });
		new Notice(msg);
	};

	const handleRestoreFile = async (file: File) => {
		try {
			const text = await file.text();
			const parsed = parseSettingsBackupJson(text, settings);
			if (!parsed.ok) {
				const errMsg = t("settings.data.backup.invalidError");
				setBackupFeedback({ ok: false, message: errMsg });
				new Notice(errMsg);
				return;
			}
			await updateSettings(parsed.settings);
			const okMsg = parsed.preservedLocalSecrets
				? t("settings.data.backup.restoredPreservedKeys", {
						count: parsed.restoredKeysCount,
					})
				: t("settings.data.backup.restoredNotice", {
						count: parsed.restoredKeysCount,
					});
			setBackupFeedback({ ok: true, message: okMsg });
			new Notice(okMsg);
		} catch {
			const errMsg = t("settings.data.backup.invalidError");
			setBackupFeedback({ ok: false, message: errMsg });
			new Notice(errMsg);
		}
	};

	const handleExportWorksCsv = () => {
		if (vaultWorks.length === 0) {
			new Notice(t("settings.data.export.emptyNotice"));
			return;
		}
		const csv = exportWorksToCsv(vaultWorks, true);
		triggerTextDownload(
			`ink-vault-collection-${todayStamp()}.csv`,
			csv,
			"text/csv;charset=utf-8"
		);
		new Notice(
			t("settings.data.export.doneNotice", { count: vaultWorks.length, format: "CSV" })
		);
	};

	const handleExportWorksJson = () => {
		if (vaultWorks.length === 0) {
			new Notice(t("settings.data.export.emptyNotice"));
			return;
		}
		const json = exportWorksToJson(vaultWorks, plugin.manifest.version);
		triggerTextDownload(
			`ink-vault-collection-${todayStamp()}.json`,
			json,
			"application/json;charset=utf-8"
		);
		new Notice(
			t("settings.data.export.doneNotice", { count: vaultWorks.length, format: "JSON" })
		);
	};

	const handleResetDefaults = async () => {
		if (!confirmReset) {
			setConfirmReset(true);
			window.setTimeout(() => setConfirmReset(false), 4500);
			return;
		}
		setConfirmReset(false);
		const next = resetSettingsToDefaults(settings, {
			preserveSecrets: keepSecretsOnReset,
			preserveSeriesBanners: keepBannersOnReset,
		});
		await updateSettings(next);
		new Notice(t("settings.data.reset.doneNotice"));
	};

	const handleRemoveSeriesBanner = async (seriesKey: string) => {
		const next = { ...settings.seriesBanners };
		delete next[seriesKey];
		await patchAndSave({ seriesBanners: next });
		new Notice(t("settings.library.banners.removedNotice"));
	};

	const handleUnhideSeries = async (seriesKey: string) => {
		const next = settings.hiddenSeries.filter((k) => k !== seriesKey);
		await patchAndSave({ hiddenSeries: next });
		new Notice(t("series.unhiddenNotice", { name: seriesKey }));
	};

	const detectedLang =
		resolveLocale("auto", getSystemLanguage()) === "pt-BR" ? "PT-BR" : "English";
	const isListMode = settings.settingsLayoutMode === "list";

	/* ==================== TAB 1: GENERAL ==================== */
	const renderGeneral = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.general.section.locale")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.language.label")}</div>
						<div className="ivh-setting-desc">
							{t("settings.general.language.desc", { detected: detectedLang })}
						</div>
					</div>
					<select
						className="ivh-select"
						value={settings.language}
						onChange={(e) =>
							void patchAndSave({ language: e.target.value as LanguagePreference })
						}
					>
						<option value="auto">{t("settings.general.language.auto")}</option>
						<option value="pt-BR">Português (BR)</option>
						<option value="en">English</option>
					</select>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.currency.label")}</div>
						<div className="ivh-setting-desc">{t("settings.general.currency.desc")}</div>
					</div>
					<select
						className="ivh-select"
						value={settings.currency}
						onChange={(e) =>
							void patchAndSave({ currency: e.target.value as CurrencyPreference })
						}
					>
						<option value="auto">{t("settings.general.currency.auto")}</option>
						<option value="BRL">BRL (R$)</option>
						<option value="USD">USD ($)</option>
						<option value="EUR">EUR (€)</option>
					</select>
				</div>
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.general.section.appearance")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.accent.label")}</div>
						<div className="ivh-setting-desc">{t("settings.general.accent.desc")}</div>
					</div>
					<div className="ivh-accent-picker-row">
						<div className="ivh-accent-swatches">
							{ACCENT_PRESETS.map((preset) => (
								<button
									key={preset.hex}
									type="button"
									className={`ivh-accent-dot ${
										settings.accentColor.toLowerCase() === preset.hex.toLowerCase()
											? "is-active"
											: ""
									}`}
									style={{ background: preset.hex }}
									title={`${preset.label} (${preset.hex})`}
									aria-label={preset.label}
									onClick={() => void patchAndSave({ accentColor: preset.hex })}
								/>
							))}
						</div>
						<input
							type="color"
							className="ivh-color-input"
							value={settings.accentColor}
							onChange={(e) => void patchAndSave({ accentColor: e.target.value })}
						/>
						{settings.accentColor.toLowerCase() !== DEFAULT_SETTINGS.accentColor ? (
							<button
								type="button"
								className="ivh-btn ivh-btn-subtle ivh-btn-xs"
								onClick={() =>
									void patchAndSave({ accentColor: DEFAULT_SETTINGS.accentColor })
								}
							>
								{t("settings.general.accent.reset")}
							</button>
						) : null}
					</div>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.dynamicTheme.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.dynamicTheme.desc")}
						</div>
						<div
							className={`ivh-dynamic-swatch-strip ${
								settings.dynamicPublisherTheme ? "" : "is-muted"
							}`}
						>
							<span className="ivh-swatch-strip-label">
								{t("settings.general.dynamicTheme.previewLabel")}
							</span>
							{dynamicSwatches.map((sw) => (
								<span key={sw.name} className="ivh-graph-swatch-pill">
									<i style={{ background: sw.color }} />
									{sw.name}
								</span>
							))}
						</div>
					</div>
					<input
						type="checkbox"
						checked={settings.dynamicPublisherTheme}
						onChange={(e) =>
							void patchAndSave({ dynamicPublisherTheme: e.target.checked })
						}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.openInShowcase.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.openInShowcase.desc")}
						</div>
					</div>
					<input
						type="checkbox"
						checked={settings.openInShowcase}
						onChange={(e) => void patchAndSave({ openInShowcase: e.target.checked })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.heroHeight.label")} ({settings.modalHeroHeightPx}px)
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.heroHeight.desc")}
						</div>
					</div>
					<input
						type="range"
						min={140}
						max={360}
						step={10}
						value={settings.modalHeroHeightPx}
						onChange={(e) =>
							void patchAndSave({ modalHeroHeightPx: Number(e.target.value) })
						}
					/>
				</div>
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">🎯 {t("settings.general.section.goals")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.goalPagesMonth")}</div>
					</div>
					<input
						type="number"
						min={1}
						step={50}
						className="ivh-input ivh-input-sm"
						value={settings.goalPagesMonth}
						onChange={(e) =>
							void patchAndSave({
								goalPagesMonth: Math.max(1, Number(e.target.value) || 1),
							})
						}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.goalTitlesMonth")}</div>
					</div>
					<input
						type="number"
						min={1}
						step={1}
						className="ivh-input ivh-input-sm"
						value={settings.goalTitlesMonth}
						onChange={(e) =>
							void patchAndSave({
								goalTitlesMonth: Math.max(1, Number(e.target.value) || 1),
							})
						}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.goalPagesYear")}</div>
					</div>
					<input
						type="number"
						min={1}
						step={500}
						className="ivh-input ivh-input-sm"
						value={settings.goalPagesYear}
						onChange={(e) =>
							void patchAndSave({
								goalPagesYear: Math.max(1, Number(e.target.value) || 1),
							})
						}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.goalTitlesYear")}</div>
					</div>
					<input
						type="number"
						min={1}
						step={5}
						className="ivh-input ivh-input-sm"
						value={settings.goalTitlesYear}
						onChange={(e) =>
							void patchAndSave({
								goalTitlesYear: Math.max(1, Number(e.target.value) || 1),
							})
						}
					/>
				</div>
			</div>
		</div>
	);

	/* ==================== TAB 2: CARDS & GRID (WITH LIVE PREVIEW) ==================== */
	const renderCards = () => (
		<div className="ivh-settings-section-group">
			{/* Live Preview Card */}
			<div className="ivh-card ivh-preview-card-shell">
				<div className="ivh-preview-header">
					<div>
						<h3 className="ivh-card-title">✨ {t("settings.cards.preview.title")}</h3>
						<p className="ivh-provider-desc">{t("settings.cards.preview.desc")}</p>
					</div>
					<div className="ivh-preview-controls">
						{vaultWorks.length > 0 ? (
							<select
								className="ivh-select ivh-preview-select"
								aria-label={t("settings.cards.preview.workLabel")}
								value={activePreviewWork.filePath}
								onChange={(e) => {
									setPreviewWorkPath(e.target.value);
									setPreviewFavOverride(null);
								}}
							>
								{vaultWorks.slice(0, 80).map((w) => (
									<option key={w.filePath} value={w.filePath}>
										{w.titulo}
									</option>
								))}
							</select>
						) : (
							<span className="ivh-badge ivh-badge-muted">
								{t("settings.cards.preview.sampleFallback")}
							</span>
						)}
						<div
							className="ivh-view-switch"
							role="group"
							aria-label={t("settings.cards.preview.modeLabel")}
						>
							{(["grid", "horizontal", "list"] as ViewMode[]).map((mode) => (
								<button
									key={mode}
									type="button"
									className={`ivh-seg-btn ${effectivePreviewMode === mode ? "is-active" : ""}`}
									onClick={() => setPreviewModeOverride(mode)}
								>
									{t(`hub.view.${mode}` as const)}
								</button>
							))}
						</div>
					</div>
				</div>

				<div
					className={`ivh-preview-stage is-mode-${effectivePreviewMode}`}
					style={{
						["--ivh-accent" as string]: settings.accentColor,
						["--ivh-accent-fg" as string]: accentFg,
						["--ivh-card-radius" as string]: `${settings.cardBorderRadius}px`,
						["--ivh-grid-gap" as string]: `${settings.gridGapPx}px`,
					}}
				>
					<div
						className="ivh-preview-slot"
						style={
							effectivePreviewMode === "grid"
								? { width: `${Math.min(260, Math.max(130, settings.cardWidthPx))}px` }
								: undefined
						}
					>
						<WorkCard
							work={activePreviewWork}
							viewMode={effectivePreviewMode}
							settings={settings}
							onSelect={() => {
								new Notice(
									settings.cardClickAction === "note"
										? t("settings.cards.clickAction.note")
										: t("settings.cards.clickAction.modal")
								);
							}}
							onToggleFavorite={() =>
								setPreviewFavOverride((prev) =>
									prev === null ? !activePreviewWork.favorito : !prev
								)
							}
						/>
					</div>
				</div>
				<div className="ivh-preview-footnote">{t("settings.cards.preview.clickHint")}</div>
			</div>

			{/* Layout & Dimensions */}
			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.cards.section.layout")}</h3>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.cards.defaultView.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.cards.defaultView.desc")}
						</div>
					</div>
					<select
						className="ivh-select"
						value={settings.defaultViewMode}
						onChange={(e) => {
							const nextMode = e.target.value as ViewMode;
							setPreviewModeOverride(null);
							void patchAndSave({ defaultViewMode: nextMode });
						}}
					>
						<option value="grid">{t("hub.view.grid")}</option>
						<option value="horizontal">{t("hub.view.horizontal")}</option>
						<option value="list">{t("hub.view.list")}</option>
					</select>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.cards.sizingMode.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.cards.sizingMode.desc")}
						</div>
					</div>
					<select
						className="ivh-select"
						value={settings.gridSizingMode}
						onChange={(e) =>
							void patchAndSave({ gridSizingMode: e.target.value as GridSizingMode })
						}
					>
						<option value="width">{t("settings.cards.sizingMode.width")}</option>
						<option value="columns">{t("settings.cards.sizingMode.columns")}</option>
					</select>
				</div>

				{settings.gridSizingMode === "width" ? (
					<div className="ivh-setting-item">
						<div className="ivh-setting-info">
							<div className="ivh-setting-name">
								{t("settings.cards.cardWidth.label")} ({settings.cardWidthPx}px)
							</div>
							<div className="ivh-setting-desc">
								{t("settings.cards.cardWidth.desc")}
							</div>
						</div>
						<input
							type="range"
							min={120}
							max={280}
							step={4}
							value={settings.cardWidthPx}
							onChange={(e) =>
								void patchAndSave({ cardWidthPx: Number(e.target.value) })
							}
						/>
					</div>
				) : (
					<div className="ivh-setting-item">
						<div className="ivh-setting-info">
							<div className="ivh-setting-name">
								{t("settings.cards.gridColumns.label")} ({settings.gridColumns})
							</div>
							<div className="ivh-setting-desc">
								{t("settings.cards.gridColumns.desc")}
							</div>
						</div>
						<input
							type="range"
							min={2}
							max={10}
							step={1}
							value={settings.gridColumns}
							onChange={(e) =>
								void patchAndSave({ gridColumns: Number(e.target.value) })
							}
						/>
					</div>
				)}

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.cards.gridGap.label")} ({settings.gridGapPx}px)
						</div>
						<div className="ivh-setting-desc">{t("settings.cards.gridGap.desc")}</div>
					</div>
					<input
						type="range"
						min={8}
						max={32}
						step={2}
						value={settings.gridGapPx}
						onChange={(e) => void patchAndSave({ gridGapPx: Number(e.target.value) })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.cards.borderRadius.label")} ({settings.cardBorderRadius}px)
						</div>
						<div className="ivh-setting-desc">
							{t("settings.cards.borderRadius.desc")}
						</div>
					</div>
					<input
						type="range"
						min={0}
						max={24}
						step={1}
						value={settings.cardBorderRadius}
						onChange={(e) =>
							void patchAndSave({ cardBorderRadius: Number(e.target.value) })
						}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.cards.clickAction.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.cards.clickAction.desc")}
						</div>
					</div>
					<select
						className="ivh-select"
						value={settings.cardClickAction}
						onChange={(e) =>
							void patchAndSave({ cardClickAction: e.target.value as CardClickAction })
						}
					>
						<option value="modal">{t("settings.cards.clickAction.modal")}</option>
						<option value="note">{t("settings.cards.clickAction.note")}</option>
					</select>
				</div>
			</div>

			{/* Badges & Visible Elements */}
			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.cards.section.badges")}</h3>

				{(
					[
						{
							key: "showStatusBadge",
							label: t("settings.cards.showStatus.label"),
							desc: t("settings.cards.showStatus.desc"),
						},
						{
							key: "showOwnershipBadge",
							label: t("settings.cards.showOwnership.label"),
							desc: t("settings.cards.showOwnership.desc"),
						},
						{
							key: "showRatingBadge",
							label: t("settings.cards.showRating.label"),
							desc: t("settings.cards.showRating.desc"),
						},
						{
							key: "showPublisherBadge",
							label: t("settings.cards.showPublisher.label"),
							desc: t("settings.cards.showPublisher.desc"),
						},
						{
							key: "showProgressBar",
							label: t("settings.cards.showProgress.label"),
							desc: t("settings.cards.showProgress.desc"),
						},
						{
							key: "showFavoriteBadge",
							label: t("settings.cards.showFavorite.label"),
							desc: t("settings.cards.showFavorite.desc"),
						},
					] as const
				).map((item) => (
					<div key={item.key} className="ivh-setting-item">
						<div className="ivh-setting-info">
							<div className="ivh-setting-name">{item.label}</div>
							<div className="ivh-setting-desc">{item.desc}</div>
						</div>
						<input
							type="checkbox"
							checked={settings[item.key]}
							onChange={(e) =>
								void patchAndSave({ [item.key]: e.target.checked })
							}
						/>
					</div>
				))}
			</div>
		</div>
	);

	/* ==================== TAB 3: LIBRARY & GRAPH ==================== */
	const seriesBannerEntries = Object.entries(settings.seriesBanners);

	const renderLibrary = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.general.section.folders")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.worksFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.worksFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.worksFolder}
						onChange={(e) => void patchAndSave({ worksFolder: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.subfolderRule.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.subfolderRule.desc")}
						</div>
					</div>
					<select
						className="ivh-select"
						value={settings.subfolderRule}
						onChange={(e) =>
							void patchAndSave({ subfolderRule: e.target.value as SubfolderRule })
						}
					>
						<option value="type">{t("settings.general.subfolderRule.type")}</option>
						<option value="series">{t("settings.general.subfolderRule.series")}</option>
						<option value="flat">{t("settings.general.subfolderRule.flat")}</option>
					</select>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.subscriptionsFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.subscriptionsFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.subscriptionsFolder}
						onChange={(e) => void patchAndSave({ subscriptionsFolder: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.listsFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.listsFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.listsFolder}
						onChange={(e) => void patchAndSave({ listsFolder: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.charactersFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.charactersFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.charactersFolder}
						onChange={(e) => void patchAndSave({ charactersFolder: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.coversFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.coversFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.coversFolder}
						onChange={(e) => void patchAndSave({ coversFolder: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.library.galleryFolder.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.library.galleryFolder.desc")}
						</div>
					</div>
					<input
						type="text"
						className="ivh-input ivh-input-sm"
						value={settings.galleryFolder}
						onChange={(e) => void patchAndSave({ galleryFolder: e.target.value })}
					/>
				</div>
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.library.section.indexing")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.library.indexAll.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.library.indexAll.desc")}
						</div>
					</div>
					<input
						type="checkbox"
						checked={settings.indexAllTypeObra}
						onChange={(e) => void patchAndSave({ indexAllTypeObra: e.target.checked })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.library.hideEmpty.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.library.hideEmpty.desc")}
						</div>
					</div>
					<input
						type="checkbox"
						checked={settings.hideEmptyPublishers}
						onChange={(e) =>
							void patchAndSave({ hideEmptyPublishers: e.target.checked })
						}
					/>
				</div>
			</div>

			<div className="ivh-card">
				<div className="ivh-provider-title-row">
					<h3 className="ivh-card-title">🖼️ {t("settings.library.section.banners")}</h3>
					<span className="ivh-badge ivh-badge-muted">{seriesBannerEntries.length}</span>
				</div>
				<p className="ivh-setting-desc" style={{ marginTop: 0 }}>
					{t("settings.library.banners.desc")}
				</p>
				{seriesBannerEntries.length === 0 ? (
					<div className="ivh-empty-inline">{t("settings.library.banners.empty")}</div>
				) : (
					<div className="ivh-banner-list">
						{seriesBannerEntries.map(([seriesKey, cfg]) => (
							<div key={seriesKey} className="ivh-banner-list-row">
								<div className="ivh-banner-list-info">
									<strong>{seriesKey}</strong>
									<span className="ivh-setting-desc">
										{cfg.hero} · {cfg.heroFit} ({cfg.heroPosition}%)
									</span>
								</div>
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle ivh-btn-xs"
									onClick={() => void handleRemoveSeriesBanner(seriesKey)}
								>
									{t("settings.library.banners.remove")}
								</button>
							</div>
						))}
					</div>
				)}
			</div>

			<div className="ivh-card">
				<div className="ivh-provider-title-row">
					<h3 className="ivh-card-title">🙈 {t("settings.library.section.hiddenSeries")}</h3>
					<span className="ivh-badge ivh-badge-muted">{settings.hiddenSeries.length}</span>
				</div>
				<p className="ivh-setting-desc" style={{ marginTop: 0 }}>
					{t("settings.library.hiddenSeries.desc")}
				</p>
				{settings.hiddenSeries.length === 0 ? (
					<div className="ivh-empty-inline">{t("settings.library.hiddenSeries.empty")}</div>
				) : (
					<div className="ivh-banner-list">
						{settings.hiddenSeries.map((seriesKey) => (
							<div key={seriesKey} className="ivh-banner-list-row">
								<div className="ivh-banner-list-info">
									<strong>{seriesKey}</strong>
								</div>
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle ivh-btn-xs"
									onClick={() => void handleUnhideSeries(seriesKey)}
								>
									👁️ {t("series.unhideBtn")}
								</button>
							</div>
						))}
					</div>
				)}
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">🕸️ {t("graph.presetsTitle")}</h3>
				<p className="ivh-setting-desc" style={{ marginTop: 0 }}>
					{t("graph.presetsDesc")}
				</p>
				<div className="ivh-graph-presets-grid">
					{(["by-publisher", "by-work-type"] as GraphPresetId[]).map((pid) => {
						const def = graphPresets[pid];
						const label =
							pid === "by-publisher"
								? t("graph.preset.byPublisher")
								: t("graph.preset.byWorkType");
						return (
							<div key={pid} className="ivh-graph-preset-card">
								<div className="ivh-graph-preset-head">
									<strong>{label}</strong>
									<button
										type="button"
										className="ivh-btn ivh-btn-primary ivh-btn-xs"
										disabled={applyingGraph}
										onClick={() => {
											setApplyingGraph(true);
											void applyGraphViewPreset(plugin.app, pid, settings)
												.then(() => {
													new Notice(
														t("graph.appliedNotice", { preset: label })
													);
												})
												.finally(() => setApplyingGraph(false));
										}}
									>
										✓ {t("graph.applyBtn")}
									</button>
								</div>
								<div className="ivh-graph-swatches">
									{def.swatches.map((sw) => (
										<span key={sw.id} className="ivh-graph-swatch-pill">
											<i style={{ background: sw.hex }} />
											{locale === "pt-BR" ? sw.labelPt : sw.labelEn}
										</span>
									))}
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</div>
	);

	/* ==================== TAB 4: INTEGRATIONS ==================== */
	const renderResult = (id: string) => {
		const r = results[id];
		if (!r) return null;
		return (
			<div className={`ivh-test-result ${r.ok ? "is-ok" : "is-err"}`}>
				<span>{r.ok ? "✓" : "✕"}</span>
				<span>{r.message}</span>
			</div>
		);
	};

	const renderIntegrations = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-info-banner">
				<span>🔒</span>
				<span>{t("settings.integrations.banner")}</span>
			</div>

			<div className="ivh-section-heading">
				<div>
					<h3>{t("settings.integrations.keysTitle")}</h3>
					<p>{t("settings.integrations.keysDesc")}</p>
				</div>
				{savedFlash ? (
					<span className="ivh-saved-pill">✓ {t("settings.integrations.saved")}</span>
				) : null}
			</div>

			{/* Google Books */}
			<div className="ivh-card">
				<div className="ivh-provider-header">
					<div>
						<div className="ivh-provider-title-row">
							<h4 className="ivh-provider-title">
								{t("settings.integrations.googleBooks.title")}
							</h4>
							<span
								className={`ivh-badge ${
									settings.googleBooksApiKey.trim()
										? "ivh-badge-ok"
										: "ivh-badge-muted"
								}`}
							>
								{settings.googleBooksApiKey.trim()
									? t("settings.integrations.badgeConfigured")
									: t("settings.integrations.badgeOptional")}
							</span>
						</div>
						<p className="ivh-provider-desc">
							{t("settings.integrations.googleBooks.desc")}{" "}
							<a
								href="https://console.cloud.google.com/apis/library/books.googleapis.com"
								target="_blank"
								rel="noopener noreferrer"
							>
								Google Cloud Console ↗
							</a>
						</p>
					</div>
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						disabled={Boolean(testing.googleBooks)}
						onClick={() =>
							void runTest("googleBooks", () =>
								testGoogleBooksConnection(settings.googleBooksApiKey)
							)
						}
					>
						{testing.googleBooks
							? t("settings.integrations.testing")
							: t("settings.integrations.testBtn")}
					</button>
				</div>

				<SecretField
					label={t("settings.integrations.googleBooks.keyLabel")}
					value={settings.googleBooksApiKey}
					placeholder={t("settings.integrations.googleBooks.keyPlaceholder")}
					onChange={(val) => void patchAndSave({ googleBooksApiKey: val })}
				/>
				{renderResult("googleBooks")}
			</div>

			{/* Metron */}
			<div className="ivh-card">
				<div className="ivh-provider-header">
					<div>
						<div className="ivh-provider-title-row">
							<h4 className="ivh-provider-title">
								{t("settings.integrations.metron.title")}
							</h4>
							<span
								className={`ivh-badge ${
									settings.metronPassword.trim()
										? "ivh-badge-ok"
										: "ivh-badge-muted"
								}`}
							>
								{settings.metronPassword.trim()
									? t("settings.integrations.badgeConfigured")
									: t("settings.integrations.badgeOptional")}
							</span>
						</div>
						<p className="ivh-provider-desc">
							{t("settings.integrations.metron.desc")}{" "}
							<a href="https://metron.cloud" target="_blank" rel="noopener noreferrer">
								metron.cloud ↗
							</a>
						</p>
					</div>
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						disabled={Boolean(testing.metron)}
						onClick={() =>
							void runTest("metron", () =>
								testMetronConnection(
									settings.metronUsername,
									settings.metronPassword
								)
							)
						}
					>
						{testing.metron
							? t("settings.integrations.testing")
							: t("settings.integrations.testBtn")}
					</button>
				</div>

				<div className="ivh-field-row">
					<label className="ivh-field-label">
						{t("settings.integrations.metron.userLabel")}
					</label>
					<input
						type="text"
						className="ivh-input"
						value={settings.metronUsername}
						placeholder={t("settings.integrations.metron.userPlaceholder")}
						spellCheck={false}
						autoComplete="off"
						onChange={(e) => void patchAndSave({ metronUsername: e.target.value })}
					/>
				</div>

				<SecretField
					label={t("settings.integrations.metron.passLabel")}
					value={settings.metronPassword}
					placeholder={t("settings.integrations.metron.passPlaceholder")}
					onChange={(val) => void patchAndSave({ metronPassword: val })}
				/>
				{renderResult("metron")}
			</div>

			{/* Comic Vine */}
			<div className="ivh-card">
				<div className="ivh-provider-header">
					<div>
						<div className="ivh-provider-title-row">
							<h4 className="ivh-provider-title">
								{t("settings.integrations.comicVine.title")}
							</h4>
							<span
								className={`ivh-badge ${
									settings.comicVineApiKey.trim()
										? "ivh-badge-ok"
										: "ivh-badge-muted"
								}`}
							>
								{settings.comicVineApiKey.trim()
									? t("settings.integrations.badgeConfigured")
									: t("settings.integrations.badgeOptional")}
							</span>
						</div>
						<p className="ivh-provider-desc">
							{t("settings.integrations.comicVine.desc")}{" "}
							<a
								href="https://comicvine.gamespot.com/api/"
								target="_blank"
								rel="noopener noreferrer"
							>
								comicvine.gamespot.com/api ↗
							</a>
						</p>
					</div>
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						disabled={Boolean(testing.comicVine)}
						onClick={() =>
							void runTest("comicVine", () =>
								testComicVineConnection(settings.comicVineApiKey)
							)
						}
					>
						{testing.comicVine
							? t("settings.integrations.testing")
							: t("settings.integrations.testBtn")}
					</button>
				</div>

				<SecretField
					label={t("settings.integrations.comicVine.keyLabel")}
					value={settings.comicVineApiKey}
					placeholder={t("settings.integrations.comicVine.keyPlaceholder")}
					onChange={(val) => void patchAndSave({ comicVineApiKey: val })}
				/>
				{renderResult("comicVine")}
			</div>

			{/* Zero-Config Providers */}
			<div className="ivh-section-heading">
				<div>
					<h3>{t("settings.integrations.zeroConfigTitle")}</h3>
					<p>{t("settings.integrations.zeroConfigDesc")}</p>
				</div>
			</div>

			<div className="ivh-zero-grid">
				{[
					{
						id: "brasilApi",
						name: "BrasilAPI ISBN (CBL)",
						desc: t("settings.integrations.brasilApi.desc"),
						test: testBrasilApiConnection,
					},
					{
						id: "anilist",
						name: "AniList GraphQL",
						desc: t("settings.integrations.anilist.desc"),
						test: testAniListConnection,
					},
					{
						id: "jikan",
						name: "Jikan (MyAnimeList)",
						desc: t("settings.integrations.jikan.desc"),
						test: testJikanConnection,
					},
					{
						id: "openLibrary",
						name: "Open Library",
						desc: t("settings.integrations.openLibrary.desc"),
						test: testOpenLibraryConnection,
					},
				].map((item) => (
					<div key={item.id} className="ivh-card ivh-zero-card">
						<div className="ivh-provider-title-row">
							<h4 className="ivh-provider-title">{item.name}</h4>
							<span className="ivh-badge ivh-badge-ready">
								{t("settings.integrations.badgeReady")}
							</span>
						</div>
						<p className="ivh-provider-desc">{item.desc}</p>
						<div className="ivh-zero-actions">
							<button
								type="button"
								className="ivh-btn ivh-btn-subtle"
								disabled={Boolean(testing[item.id])}
								onClick={() => void runTest(item.id, item.test)}
							>
								{testing[item.id]
									? t("settings.integrations.testing")
									: t("settings.integrations.testBtn")}
							</button>
						</div>
						{renderResult(item.id)}
					</div>
				))}
			</div>
		</div>
	);

	/* ==================== TAB 5: DATA & BACKUP ==================== */
	const renderData = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-card">
				<h3 className="ivh-card-title">📊 {t("settings.data.summary.title")}</h3>
				<div className="ivh-data-kpi-grid">
					<div className="ivh-data-kpi">
						<strong>{vaultSummary.worksCount}</strong>
						<span>{t("settings.data.summary.works")}</span>
					</div>
					<div className="ivh-data-kpi">
						<strong>{vaultSummary.seriesCount}</strong>
						<span>{t("settings.data.summary.series")}</span>
					</div>
					<div className="ivh-data-kpi">
						<strong>{vaultSummary.subscriptionsCount}</strong>
						<span>{t("settings.data.summary.subscriptions")}</span>
					</div>
					<div className="ivh-data-kpi">
						<strong>
							{vaultSummary.listsCount} · {vaultSummary.charactersCount}
						</strong>
						<span>{t("settings.data.summary.listsAndChars")}</span>
					</div>
				</div>
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">💾 {t("settings.data.backup.title")}</h3>
				<p className="ivh-provider-desc" style={{ marginTop: 0 }}>
					{t("settings.data.backup.desc")}
				</p>

				<label className="ivh-inline-check">
					<input
						type="checkbox"
						checked={includeSecretsOnExport}
						onChange={(e) => setIncludeSecretsOnExport(e.target.checked)}
					/>
					<span>{t("settings.data.backup.includeSecrets")}</span>
				</label>

				<div className="ivh-data-actions">
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						onClick={handleExportSettings}
					>
						⬇ {t("settings.data.backup.exportBtn")}
					</button>
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={() => restoreInputRef.current?.click()}
					>
						⬆ {t("settings.data.backup.restoreBtn")}
					</button>
					<input
						ref={restoreInputRef}
						type="file"
						accept="application/json,.json"
						style={{ display: "none" }}
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (file) void handleRestoreFile(file);
							e.target.value = "";
						}}
					/>
				</div>

				{backupFeedback ? (
					<div className={`ivh-test-result ${backupFeedback.ok ? "is-ok" : "is-err"}`}>
						<span>{backupFeedback.ok ? "✓" : "✕"}</span>
						<span>{backupFeedback.message}</span>
					</div>
				) : null}
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">📤 {t("settings.data.export.title")}</h3>
				<p className="ivh-provider-desc" style={{ marginTop: 0 }}>
					{t("settings.data.export.desc")}
				</p>
				<div className="ivh-data-actions">
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						onClick={handleExportWorksCsv}
					>
						📑 {t("settings.data.export.csvBtn")}
					</button>
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={handleExportWorksJson}
					>
						📦 {t("settings.data.export.jsonBtn")}
					</button>
				</div>
			</div>

			<div className="ivh-card ivh-card-danger">
				<h3 className="ivh-card-title">⚠️ {t("settings.data.reset.title")}</h3>
				<p className="ivh-provider-desc" style={{ marginTop: 0 }}>
					{t("settings.data.reset.desc")}
				</p>
				<label className="ivh-inline-check">
					<input
						type="checkbox"
						checked={keepSecretsOnReset}
						onChange={(e) => setKeepSecretsOnReset(e.target.checked)}
					/>
					<span>{t("settings.data.reset.keepSecrets")}</span>
				</label>
				<label className="ivh-inline-check">
					<input
						type="checkbox"
						checked={keepBannersOnReset}
						onChange={(e) => setKeepBannersOnReset(e.target.checked)}
					/>
					<span>{t("settings.data.reset.keepBanners")}</span>
				</label>
				<div className="ivh-data-actions">
					<button
						type="button"
						className={`ivh-btn ${confirmReset ? "ivh-btn-danger" : "ivh-btn-subtle"}`}
						onClick={() => void handleResetDefaults()}
					>
						{confirmReset
							? t("settings.data.reset.confirmBtn")
							: t("settings.data.reset.btn")}
					</button>
				</div>
			</div>
		</div>
	);

	/* ==================== TAB 6: ABOUT ==================== */
	const renderAbout = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-card">
				<div className="ivh-provider-header">
					<div>
						<div className="ivh-provider-title-row">
							<h3 className="ivh-card-title">{t("settings.title")}</h3>
							<span className="ivh-badge ivh-badge-ok">
								v{plugin.manifest.version}
							</span>
						</div>
						<p className="ivh-provider-desc">{t("settings.about.philosophy")}</p>
					</div>
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						onClick={() => void plugin.activateHubView()}
					>
						{t("settings.about.openHubBtn")}
					</button>
				</div>

				<p className="ivh-provider-desc">{t("settings.about.status")}</p>
				<div className="ivh-about-meta">
					<div>
						<strong>{t("settings.about.version")}:</strong> {plugin.manifest.version}
					</div>
					<div>
						<strong>{t("settings.about.repo")}:</strong>{" "}
						<a
							href="https://github.com/Lopezp51/ink-vault-hub"
							target="_blank"
							rel="noopener noreferrer"
						>
							Lopezp51/ink-vault-hub ↗
						</a>
					</div>
					<div>
						{t("shell.configuredCount", {
							count: countConfiguredIntegrations(settings),
						})}
					</div>
				</div>
			</div>

			<div className="ivh-card">
				<h3 className="ivh-card-title">⌨️ {t("settings.about.shortcutsTitle")}</h3>
				<div className="ivh-shortcuts-list">
					<div className="ivh-shortcut-row">
						<kbd>Alt + ← / →</kbd>
						<span>{t("settings.about.shortcut.nav")}</span>
					</div>
					<div className="ivh-shortcut-row">
						<kbd>Ctrl + P</kbd>
						<span>{t("settings.about.shortcut.palette")}</span>
					</div>
					<div className="ivh-shortcut-row">
						<kbd>Ctrl + Z</kbd>
						<span>{t("settings.about.shortcut.triage")}</span>
					</div>
					<div className="ivh-shortcut-row">
						<kbd>← / → / Esc</kbd>
						<span>{t("settings.about.shortcut.lightbox")}</span>
					</div>
				</div>
			</div>
		</div>
	);

	const renderTabContent = (tabId: SettingsTabId) => {
		switch (tabId) {
			case "general":
				return renderGeneral();
			case "cards":
				return renderCards();
			case "library":
				return renderLibrary();
			case "integrations":
				return renderIntegrations();
			case "data":
				return renderData();
			case "about":
				return renderAbout();
		}
	};

	return (
		<div
			className="ivh-settings-root"
			style={{
				["--ivh-accent" as string]: settings.accentColor,
				["--ivh-accent-fg" as string]: accentFg,
			}}
		>
			<div className="ivh-settings-header">
				<div>
					<h2 className="ivh-settings-title">{t("settings.title")}</h2>
					<p className="ivh-settings-subtitle">{t("settings.subtitle")}</p>
				</div>
				<div className="ivh-settings-header-right">
					{savedFlash ? (
						<span className="ivh-saved-pill">✓ {t("settings.integrations.saved")}</span>
					) : null}
					<div className="ivh-layout-switch">
						<button
							type="button"
							className={`ivh-seg-btn ${!isListMode ? "is-active" : ""}`}
							onClick={() => void patchAndSave({ settingsLayoutMode: "tabs" })}
						>
							{t("settings.layout.tabs")}
						</button>
						<button
							type="button"
							className={`ivh-seg-btn ${isListMode ? "is-active" : ""}`}
							onClick={() => void patchAndSave({ settingsLayoutMode: "list" })}
						>
							{t("settings.layout.list")}
						</button>
					</div>
				</div>
			</div>

			{!isListMode ? (
				<div className="ivh-settings-tabs" role="tablist">
					{TAB_ORDER.map((tabId) => (
						<button
							key={tabId}
							type="button"
							role="tab"
							aria-selected={activeTab === tabId}
							className={`ivh-tab-btn ${activeTab === tabId ? "is-active" : ""}`}
							onClick={() => setActiveTab(tabId)}
						>
							{t(`settings.tab.${tabId}` as const)}
						</button>
					))}
				</div>
			) : null}

			<div className="ivh-settings-body">
				{isListMode ? (
					<>
						{TAB_ORDER.map((tabId) => (
							<section key={tabId} className="ivh-settings-list-section">
								<h3 className="ivh-settings-list-heading">
									{t(`settings.tab.${tabId}` as const)}
								</h3>
								{renderTabContent(tabId)}
							</section>
						))}
					</>
				) : (
					renderTabContent(activeTab)
				)}
			</div>
		</div>
	);
};

export const SettingsApp: React.FC<SettingsAppProps> = ({
	plugin,
	initialTab = "general",
}) => {
	const [settings, setSettings] = useState<InkVaultSettings>(() => ({ ...plugin.settings }));

	const updateSettings = async (patch: Partial<InkVaultSettings>) => {
		const next = await plugin.updateSettings(patch);
		setSettings({ ...next });
	};

	return (
		<I18nProvider
			language={settings.language}
			currency={settings.currency}
			systemLanguage={getSystemLanguage()}
		>
			<SettingsInner
				plugin={plugin}
				settings={settings}
				updateSettings={updateSettings}
				initialTab={initialTab}
			/>
		</I18nProvider>
	);
};
