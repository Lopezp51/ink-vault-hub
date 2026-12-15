import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Notice, TFile, WorkspaceLeaf } from "obsidian";
import type InkVaultHubPlugin from "../main";
import { getIntlLocale, getSystemLanguage } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/react";
import { indexVaultWorks } from "../data/vaultIndex";
import {
	applyFiltersAndSort,
	computePublisherCounts,
	computeWorkTypeCounts,
} from "../data/filterAndSort";
import { resolveDynamicAccent } from "../data/publisherTheme";
import {
	createEmptyHistory,
	popBackHistory,
	popForwardHistory,
	pushHistory,
	type HubNavHistory,
	type HubNavSnapshot,
} from "../data/navHistory";
import {
	addWorkReadingLogEntry,
	createWorkNote,
	deleteWorkReadingLogEntry,
	readWorkReadingLog,
	updateWorkFrontmatter,
	workRecordToEditable,
} from "../data/workWriter";
import {
	DEFAULT_FILTER_STATE,
	type FilterState,
	type HubTabId,
	type InkVaultSettings,
	type ViewMode,
	type WorkEditableFields,
	type WorkRecord,
} from "../types/work";
import { FilterBar } from "./components/FilterBar";
import { WorkGrid } from "./components/WorkGrid";
import { WorkDetailModal } from "./components/WorkDetailModal";

const InkHubInner: React.FC<{
	plugin: InkVaultHubPlugin;
	leaf: WorkspaceLeaf;
	settings: InkVaultSettings;
}> = ({ plugin, leaf, settings }) => {
	const { t, L, locale, formatNumber } = useI18n();
	const [works, setWorks] = useState<WorkRecord[]>(() =>
		indexVaultWorks(plugin.app, settings)
	);
	const [activeTab, setActiveTab] = useState<HubTabId>(
		settings.openInShowcase ? "showcase" : "library"
	);
	const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
	const [viewMode, setViewMode] = useState<ViewMode>(settings.defaultViewMode);
	const [selectedWorkPath, setSelectedWorkPath] = useState<string | null>(null);
	const [isCreating, setIsCreating] = useState(false);
	const [navHistory, setNavHistory] = useState<HubNavHistory>(() => createEmptyHistory());

	const currentSnapshotRef = useRef<HubNavSnapshot>({
		tab: activeTab,
		filters,
		selectedWorkPath,
	});
	currentSnapshotRef.current = { tab: activeTab, filters, selectedWorkPath };
	const navHistoryRef = useRef<HubNavHistory>(navHistory);
	navHistoryRef.current = navHistory;

	const navigateTo = useCallback((next: HubNavSnapshot) => {
		const prev = currentSnapshotRef.current;
		setNavHistory((h) => pushHistory(h, prev, next));
		setActiveTab(next.tab);
		setFilters(next.filters);
		setSelectedWorkPath(next.selectedWorkPath);
		setIsCreating(false);
	}, []);

	const handleGoBack = useCallback(() => {
		const { nextHistory, target } = popBackHistory(
			navHistoryRef.current,
			currentSnapshotRef.current
		);
		if (!target) return false;
		setNavHistory(nextHistory);
		setActiveTab(target.tab);
		setFilters(target.filters);
		setSelectedWorkPath(target.selectedWorkPath);
		setIsCreating(false);
		return true;
	}, []);

	const handleGoForward = useCallback(() => {
		const { nextHistory, target } = popForwardHistory(
			navHistoryRef.current,
			currentSnapshotRef.current
		);
		if (!target) return false;
		setNavHistory(nextHistory);
		setActiveTab(target.tab);
		setFilters(target.filters);
		setSelectedWorkPath(target.selectedWorkPath);
		setIsCreating(false);
		return true;
	}, []);

	// Intercept mouse Back/Forward buttons and Alt+Left/Right when this view is active and has history
	useEffect(() => {
		const isHubActive = () =>
			plugin.app.workspace.getMostRecentLeaf() === leaf ||
			plugin.app.workspace.activeLeaf === leaf;

		const onMouseDown = (e: MouseEvent) => {
			if (!isHubActive()) return;
			if (e.button === 3 && navHistoryRef.current.back.length > 0) {
				e.preventDefault();
				e.stopImmediatePropagation();
			} else if (e.button === 4 && navHistoryRef.current.forward.length > 0) {
				e.preventDefault();
				e.stopImmediatePropagation();
			}
		};

		const onMouseUp = (e: MouseEvent) => {
			if (!isHubActive()) return;
			if (e.button === 3 && navHistoryRef.current.back.length > 0) {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleGoBack();
			} else if (e.button === 4 && navHistoryRef.current.forward.length > 0) {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleGoForward();
			}
		};

		const onKeyDown = (e: KeyboardEvent) => {
			if (!isHubActive()) return;
			const target = e.target as HTMLElement | null;
			const inInput =
				target &&
				(target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.tagName === "SELECT" ||
					target.isContentEditable);
			if (inInput) return;

			if (e.altKey && e.key === "ArrowLeft" && navHistoryRef.current.back.length > 0) {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleGoBack();
			} else if (
				e.altKey &&
				e.key === "ArrowRight" &&
				navHistoryRef.current.forward.length > 0
			) {
				e.preventDefault();
				e.stopImmediatePropagation();
				handleGoForward();
			}
		};

		window.addEventListener("mousedown", onMouseDown, true);
		window.addEventListener("mouseup", onMouseUp, true);
		window.addEventListener("keydown", onKeyDown, true);
		return () => {
			window.removeEventListener("mousedown", onMouseDown, true);
			window.removeEventListener("mouseup", onMouseUp, true);
			window.removeEventListener("keydown", onKeyDown, true);
		};
	}, [plugin, leaf, handleGoBack, handleGoForward]);

	// Re-index reactively on vault / metadataCache changes (debounced)
	useEffect(() => {
		let timer: number | null = null;
		const refresh = () => {
			if (timer !== null) window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				setWorks(indexVaultWorks(plugin.app, plugin.settings));
			}, 120);
		};

		setWorks(indexVaultWorks(plugin.app, settings));

		const refs = [
			plugin.app.metadataCache.on("changed", refresh),
			plugin.app.vault.on("create", refresh),
			plugin.app.vault.on("delete", refresh),
			plugin.app.vault.on("rename", refresh),
		];

		return () => {
			if (timer !== null) window.clearTimeout(timer);
			for (const ref of refs) {
				plugin.app.metadataCache.offref(ref);
				plugin.app.vault.offref(ref);
			}
		};
	}, [plugin, settings]);

	const typeCounts = useMemo(() => computeWorkTypeCounts(works), [works]);
	const publisherCounts = useMemo(
		() => computePublisherCounts(works, filters.workType),
		[works, filters.workType]
	);
	const filteredWorks = useMemo(
		() => applyFiltersAndSort(works, filters, getIntlLocale(locale)),
		[works, filters, locale]
	);

	const selectedWork = useMemo(
		() => (selectedWorkPath ? works.find((w) => w.filePath === selectedWorkPath) ?? null : null),
		[works, selectedWorkPath]
	);

	const dynamicTheme = useMemo(() => {
		if (activeTab === "lists") {
			return resolveDynamicAccent(false, settings.accentColor, "all", null);
		}
		return resolveDynamicAccent(
			settings.dynamicPublisherTheme,
			settings.accentColor,
			filters.workType,
			filters.publisher
		);
	}, [
		activeTab,
		settings.dynamicPublisherTheme,
		settings.accentColor,
		filters.workType,
		filters.publisher,
	]);

	// Phase 1 preview stats for Showcase & Series tabs
	const quickStats = useMemo(() => {
		let read = 0;
		let reading = 0;
		let owned = 0;
		let transitOrPre = 0;
		let wishlist = 0;
		let pagesRead = 0;
		const seriesMap = new Map<string, { name: string; total: number; read: number }>();

		for (const w of works) {
			if (w.statusLeitura === "Lido") read++;
			if (w.statusLeitura === "Lendo" || w.statusLeitura === "Relendo") reading++;
			if (w.posse === "Na Estante") owned++;
			if (w.posse === "Em Trânsito" || w.posse === "Pré-Venda") transitOrPre++;
			if (w.posse === "Wishlist") wishlist++;
			pagesRead += w.paginaAtual || 0;

			if (w.serie) {
				const cur = seriesMap.get(w.serie) ?? { name: w.serie, total: 0, read: 0 };
				cur.total++;
				if (w.statusLeitura === "Lido") cur.read++;
				seriesMap.set(w.serie, cur);
			}
		}

		const topSeries = [...seriesMap.values()].sort(
			(a, b) => b.total - a.total || a.name.localeCompare(b.name)
		);

		return { read, reading, owned, transitOrPre, wishlist, pagesRead, topSeries };
	}, [works]);

	const handleTabChange = useCallback(
		(tab: HubTabId) => {
			navigateTo({
				tab,
				filters: currentSnapshotRef.current.filters,
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFiltersChange = useCallback((patch: Partial<FilterState>) => {
		setFilters((prev) => ({ ...prev, ...patch }));
	}, []);

	const handleResetFilters = useCallback(() => {
		navigateTo({
			tab: currentSnapshotRef.current.tab,
			filters: DEFAULT_FILTER_STATE,
			selectedWorkPath: null,
		});
	}, [navigateTo]);

	const handleOpenNote = useCallback(
		(filePath: string) => {
			const file = plugin.app.vault.getAbstractFileByPath(filePath);
			if (file instanceof TFile) {
				void plugin.app.workspace.getLeaf("tab").openFile(file);
			}
		},
		[plugin]
	);

	const handleSelectWork = useCallback(
		(work: WorkRecord) => {
			if (settings.cardClickAction === "note") {
				handleOpenNote(work.filePath);
			} else {
				navigateTo({
					tab: currentSnapshotRef.current.tab,
					filters: currentSnapshotRef.current.filters,
					selectedWorkPath: work.filePath,
				});
			}
		},
		[settings.cardClickAction, handleOpenNote, navigateTo]
	);

	const handleToggleFavorite = useCallback(
		async (work: WorkRecord) => {
			const next = workRecordToEditable(work);
			next.favorito = !work.favorito;
			await updateWorkFrontmatter(plugin.app, work.filePath, next);
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin]
	);

	const handleSaveWork = useCallback(
		async (fields: WorkEditableFields, existingPath?: string) => {
			if (existingPath) {
				await updateWorkFrontmatter(plugin.app, existingPath, fields);
				new Notice(t("modal.saved"));
			} else {
				const created = await createWorkNote(plugin.app, fields, plugin.settings);
				new Notice(t("modal.created", { path: created.path }));
			}
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleFilterBySeries = useCallback(
		(series: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, series },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByCollection = useCallback(
		(collection: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, collection },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByCreator = useCallback(
		(creator: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, creator },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleQuickRate = useCallback(
		async (work: WorkRecord, nextRating: number | null) => {
			const next = workRecordToEditable(work);
			next.nota = nextRating;
			await updateWorkFrontmatter(plugin.app, work.filePath, next);
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin]
	);

	const handleLoadReadingLog = useCallback(
		(filePath: string) => readWorkReadingLog(plugin.app, filePath),
		[plugin]
	);

	const handleAddReadingLog = useCallback(
		async (
			work: WorkRecord,
			entry: { date: string; page: number | null; obs: string }
		) => {
			const updated = await addWorkReadingLogEntry(plugin.app, work, entry, locale);
			new Notice(L("Registro de leitura adicionado!", "Reading log entry added!"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
			return updated;
		},
		[plugin, locale, L]
	);

	const handleDeleteReadingLog = useCallback(
		async (work: WorkRecord, rawLine: string) => {
			const updated = await deleteWorkReadingLogEntry(plugin.app, work, rawLine);
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
			return updated;
		},
		[plugin]
	);

	const modalOpen = Boolean(selectedWork || isCreating);

	const rootStyle = useMemo(
		() =>
			({
				["--ivh-accent" as string]: dynamicTheme.accent,
				["--ivh-accent-fg" as string]: dynamicTheme.accentFg,
				["--ivh-accent-soft" as string]: `color-mix(in srgb, ${dynamicTheme.accent} 16%, transparent)`,
				["--ivh-accent-border" as string]: `color-mix(in srgb, ${dynamicTheme.accent} 42%, transparent)`,
			}) as React.CSSProperties,
		[dynamicTheme]
	);

	return (
		<div
			className={`ivh-hub-root ${modalOpen ? "has-modal-open" : ""} ${
				dynamicTheme.isDynamic ? "has-dynamic-theme" : ""
			}`}
			style={rootStyle}
		>
			<div className="ivh-top-accent-line" />
			<div className="ivh-hub-inner">
				<FilterBar
					activeTab={activeTab}
					onTabChange={handleTabChange}
					canGoBack={navHistory.back.length > 0}
					canGoForward={navHistory.forward.length > 0}
					onGoBack={handleGoBack}
					onGoForward={handleGoForward}
					filters={filters}
					onFiltersChange={handleFiltersChange}
					onResetFilters={handleResetFilters}
					viewMode={viewMode}
					onViewModeChange={setViewMode}
					typeCounts={typeCounts}
					publisherCounts={publisherCounts}
					shownCount={filteredWorks.length}
					totalCount={works.length}
					hideEmptyByDefault={settings.hideEmptyPublishers}
					onNewWork={() => {
						setSelectedWorkPath(null);
						setIsCreating(true);
					}}
					onOpenSettings={() => plugin.openSettings("integrations")}
				/>

				<main className="ivh-main-content">
					{activeTab === "library" ? (
						<WorkGrid
							works={filteredWorks}
							totalVaultCount={works.length}
							viewMode={viewMode}
							settings={settings}
							onSelect={handleSelectWork}
							onToggleFavorite={(w) => void handleToggleFavorite(w)}
							onResetFilters={handleResetFilters}
							onNewWork={() => {
								setSelectedWorkPath(null);
								setIsCreating(true);
							}}
						/>
					) : null}

					{activeTab === "showcase" ? (
						<section className="ivh-phase-card">
							<h2>{t("hub.phasePreview.showcaseTitle")}</h2>
							<p>{t("hub.phasePreview.showcaseDesc")}</p>
							<div className="ivh-kpi-strip">
								<div className="ivh-kpi-box">
									<span>{L("Total de Obras", "Total Works")}</span>
									<strong>{formatNumber(works.length)}</strong>
								</div>
								<div className="ivh-kpi-box">
									<span>{L("Na Estante", "Owned")}</span>
									<strong>{formatNumber(quickStats.owned)}</strong>
								</div>
								<div className="ivh-kpi-box">
									<span>{L("Lidos", "Read")}</span>
									<strong>{formatNumber(quickStats.read)}</strong>
								</div>
								<div className="ivh-kpi-box">
									<span>{L("Lendo Agora", "Reading")}</span>
									<strong>{formatNumber(quickStats.reading)}</strong>
								</div>
								<div className="ivh-kpi-box">
									<span>{L("Pré-Venda / Trânsito", "Pre-Order / Transit")}</span>
									<strong>{formatNumber(quickStats.transitOrPre)}</strong>
								</div>
								<div className="ivh-kpi-box">
									<span>{L("Páginas Lidas", "Pages Read")}</span>
									<strong>{formatNumber(quickStats.pagesRead)}</strong>
								</div>
							</div>
							<button
								type="button"
								className="ivh-btn ivh-btn-primary"
								onClick={() => setActiveTab("library")}
							>
								{t("hub.phasePreview.goLibrary")}
							</button>
						</section>
					) : null}

					{activeTab === "series" ? (
						<section className="ivh-phase-card">
							<h2>{t("hub.phasePreview.seriesTitle")}</h2>
							<p>{t("hub.phasePreview.seriesDesc")}</p>
							<div className="ivh-series-preview-grid">
								{quickStats.topSeries.map((s) => (
									<button
										key={s.name}
										type="button"
										className="ivh-series-preview-item"
										onClick={() => handleFilterBySeries(s.name)}
									>
										<strong>{s.name}</strong>
										<span>
											{s.total} {L("vols.", "vols.")} · {s.read}{" "}
											{L("lidos", "read")}
										</span>
									</button>
								))}
							</div>
						</section>
					) : null}

					{activeTab === "lists" ? (
						<section className="ivh-phase-card">
							<h2>{t("hub.phasePreview.listsTitle")}</h2>
							<p>{t("hub.phasePreview.listsDesc")}</p>
							<button
								type="button"
								className="ivh-btn ivh-btn-primary"
								onClick={() => setActiveTab("library")}
							>
								{t("hub.phasePreview.goLibrary")}
							</button>
						</section>
					) : null}
				</main>
			</div>

			{modalOpen ? (
				<WorkDetailModal
					work={isCreating ? null : selectedWork}
					isCreateMode={isCreating}
					defaultAccent={settings.accentColor}
					dynamicThemeEnabled={settings.dynamicPublisherTheme}
					modalHeroHeightPx={settings.modalHeroHeightPx}
					onClose={() => {
						if (isCreating) {
							setIsCreating(false);
						} else {
							navigateTo({
								tab: currentSnapshotRef.current.tab,
								filters: currentSnapshotRef.current.filters,
								selectedWorkPath: null,
							});
						}
					}}
					onSave={handleSaveWork}
					onToggleFavorite={handleToggleFavorite}
					onQuickRate={handleQuickRate}
					onLoadReadingLog={handleLoadReadingLog}
					onAddReadingLog={handleAddReadingLog}
					onDeleteReadingLog={handleDeleteReadingLog}
					onOpenNote={handleOpenNote}
					onFilterBySeries={handleFilterBySeries}
					onFilterByCollection={handleFilterByCollection}
					onFilterByCreator={handleFilterByCreator}
				/>
			) : null}
		</div>
	);
};

export const InkHubApp: React.FC<{ plugin: InkVaultHubPlugin; leaf: WorkspaceLeaf }> = ({
	plugin,
	leaf,
}) => {
	const [settings, setSettings] = useState<InkVaultSettings>(() => ({ ...plugin.settings }));

	useEffect(() => {
		return plugin.onSettingsChange((next) => setSettings({ ...next }));
	}, [plugin]);

	return (
		<I18nProvider
			language={settings.language}
			currency={settings.currency}
			systemLanguage={getSystemLanguage()}
		>
			<InkHubInner plugin={plugin} leaf={leaf} settings={settings} />
		</I18nProvider>
	);
};
