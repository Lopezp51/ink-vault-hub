import React, { useState } from "react";
import { Notice } from "obsidian";
import type InkVaultHubPlugin from "../main";
import { getSystemLanguage, resolveLocale } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/react";
import { countConfiguredIntegrations } from "../data/settingsHelpers";
import { getGraphPresetDefinitions } from "../data/graphPresets";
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
import type {
	ConnectionTestResult,
	GraphPresetId,
	InkVaultSettings,
	SettingsTabId,
	SubfolderRule,
} from "../types/work";
import type { CurrencyPreference, LanguagePreference } from "../i18n/types";

interface SettingsAppProps {
	plugin: InkVaultHubPlugin;
	initialTab?: SettingsTabId;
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
	const { t, L, locale } = useI18n();
	const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
	const [testing, setTesting] = useState<Record<string, boolean>>({});
	const [results, setResults] = useState<Record<string, ConnectionTestResult | null>>({});
	const [savedFlash, setSavedFlash] = useState(false);
	const [applyingGraph, setApplyingGraph] = useState(false);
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

	const detectedLang =
		resolveLocale("auto", getSystemLanguage()) === "pt-BR" ? "PT-BR" : "English";
	const isListMode = settings.settingsLayoutMode === "list";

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

			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.general.section.appearance")}</h3>
				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">{t("settings.general.accent.label")}</div>
						<div className="ivh-setting-desc">{t("settings.general.accent.desc")}</div>
					</div>
					<input
						type="color"
						className="ivh-color-input"
						value={settings.accentColor}
						onChange={(e) => void patchAndSave({ accentColor: e.target.value })}
					/>
				</div>

				<div className="ivh-setting-item">
					<div className="ivh-setting-info">
						<div className="ivh-setting-name">
							{t("settings.general.dynamicTheme.label")}
						</div>
						<div className="ivh-setting-desc">
							{t("settings.general.dynamicTheme.desc")}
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
							{L("Abrir o Hub na Vitrine", "Open Hub in Showcase")}
						</div>
						<div className="ivh-setting-desc">
							{L(
								"Quando ativado, o Ink Vault Hub abre diretamente na aba Vitrine ao invés da Biblioteca.",
								"When enabled, Ink Vault Hub opens directly on the Showcase tab instead of Library."
							)}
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

	const renderAbout = () => (
		<div className="ivh-settings-section-group">
			<div className="ivh-card">
				<h3 className="ivh-card-title">{t("settings.title")}</h3>
				<p className="ivh-provider-desc">{t("settings.about.philosophy")}</p>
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
		</div>
	);

	return (
		<div
			className="ivh-settings-root"
			style={{ ["--ivh-accent" as string]: settings.accentColor }}
		>
			<div className="ivh-settings-header">
				<div>
					<h2 className="ivh-settings-title">{t("settings.title")}</h2>
					<p className="ivh-settings-subtitle">{t("settings.subtitle")}</p>
				</div>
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

			{!isListMode ? (
				<div className="ivh-settings-tabs" role="tablist">
					{(["integrations", "general", "about"] as SettingsTabId[]).map((tabId) => (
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
						{renderIntegrations()}
						{renderGeneral()}
						{renderAbout()}
					</>
				) : activeTab === "integrations" ? (
					renderIntegrations()
				) : activeTab === "general" ? (
					renderGeneral()
				) : (
					renderAbout()
				)}
			</div>
		</div>
	);
};

export const SettingsApp: React.FC<SettingsAppProps> = ({
	plugin,
	initialTab = "integrations",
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
