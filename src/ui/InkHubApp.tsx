import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownRenderer, Notice, TFile, WorkspaceLeaf } from "obsidian";
import type InkVaultHubPlugin from "../main";
import { getIntlLocale, getSystemLanguage } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/react";
import {
	indexVaultCharacters,
	indexVaultCuratedLists,
	indexVaultSubscriptions,
	indexVaultWorks,
	loadVaultReadingSessions,
	resolveVaultAssetUrl,
} from "../data/vaultIndex";
import type { ReadingSessionInput } from "../data/showcase";
import { getSeriesBannerForName, normalizeSeriesBannerKey } from "../data/seriesBanners";
import { normalizeSeriesKey } from "../data/seriesTracker";
import { createListEntryId, getWorkLinkStem } from "../data/curatedLists";
import type { PlannedWorkPatch } from "../data/quickTriage";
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
	addGalleryImageToWork,
	addVariantCoverToWork,
	addWorkQuote,
	addWorkReadingLogEntry,
	adjustSubscriptionReceived,
	applyGraphViewPreset,
	applyWorkFieldPatches,
	createCuratedListNote,
	createOrUpdateCharacterNote,
	createWorkNote,
	deleteCuratedListNote,
	deleteWorkQuote,
	deleteWorkReadingLogEntry,
	ensureCharacterNotesExist,
	exportReadingWrappedNote,
	markWorkAsArrived,
	openDigitalWorkFile,
	readWorkNotebook,
	readWorkReadingLog,
	removeGalleryImageFromWork,
	removeVariantCoverFromWork,
	saveCuratedListNote,
	saveWorkReview,
	setWorkActiveCover,
	toggleWorkInCuratedList,
	toggleWorkVariantFlag,
	updateWorkFrontmatter,
	updateWorkVariantCoverMeta,
	workRecordToEditable,
	type AddVariantCoverMeta,
} from "../data/workWriter";
import {
	DEFAULT_FILTER_STATE,
	type CharacterEditableFields,
	type CharacterRecord,
	type CuratedListDraft,
	type CuratedListMode,
	type CuratedListRecord,
	type FilterState,
	type GraphPresetId,
	type HubTabId,
	type InkVaultSettings,
	type SeriesBannerConfig,
	type ShowcaseLensId,
	type SubscriptionRecord,
	type VariantCoverEntry,
	type ViewMode,
	type WorkEditableFields,
	type WorkRecord,
	type WorkTypeId,
} from "../types/work";
import type { ReadingWrappedReport } from "../data/annualWrapped";
import {
	downloadCoverToVault,
	listSavedBannersInVault,
	saveLocalImageFileToVault,
	saveNonDestructiveAssetToVault,
} from "../data/coverDownloader";
import { FilterBar } from "./components/FilterBar";
import { WorkGrid } from "./components/WorkGrid";
import { WorkDetailModal } from "./components/WorkDetailModal";
import { AddWorkModal } from "./components/AddWorkModal";
import { ShowcaseView } from "./components/ShowcaseView";
import { SeriesView } from "./components/SeriesView";
import { SeriesBanner } from "./components/SeriesBanner";
import { SeriesBannerModal } from "./components/SeriesBannerModal";
import { CuratedListsView } from "./components/CuratedListsView";
import { QuickTriageModal } from "./components/QuickTriageModal";
import { StatsPanel } from "./components/StatsPanel";
import { AnnualWrappedModal } from "./components/AnnualWrappedModal";

const InkHubInner: React.FC<{
	plugin: InkVaultHubPlugin;
	leaf: WorkspaceLeaf;
	settings: InkVaultSettings;
}> = ({ plugin, leaf, settings }) => {
	const { t, L, locale, formatCurrency } = useI18n();
	const [works, setWorks] = useState<WorkRecord[]>(() =>
		indexVaultWorks(plugin.app, settings)
	);
	const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>(() =>
		indexVaultSubscriptions(plugin.app, settings)
	);
	const [characters, setCharacters] = useState<CharacterRecord[]>(() =>
		indexVaultCharacters(plugin.app, settings)
	);
	const [curatedLists, setCuratedLists] = useState<CuratedListRecord[]>([]);
	const [selectedListPath, setSelectedListPath] = useState<string | null>(null);
	const [sessionsByWork, setSessionsByWork] = useState<Record<string, ReadingSessionInput[]>>({});
	const [activeTab, setActiveTab] = useState<HubTabId>(
		settings.openInShowcase ? "showcase" : "library"
	);
	const [showcaseLens, setShowcaseLens] = useState<ShowcaseLensId>("overview");
	const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTER_STATE);
	const [viewMode, setViewMode] = useState<ViewMode>(settings.defaultViewMode);
	useEffect(() => {
		setViewMode(settings.defaultViewMode);
	}, [settings.defaultViewMode]);
	const [selectedWorkPath, setSelectedWorkPath] = useState<string | null>(null);
	const [isCreating, setIsCreating] = useState(false);
	const [isTriageOpen, setIsTriageOpen] = useState(false);
	const [isStatsOpen, setIsStatsOpen] = useState(false);
	const [isWrappedOpen, setIsWrappedOpen] = useState(false);
	const [editingBannerSeries, setEditingBannerSeries] = useState<string | null>(null);
	const [navHistory, setNavHistory] = useState<HubNavHistory>(() => createEmptyHistory());

	const currentSnapshotRef = useRef<HubNavSnapshot>({
		tab: activeTab,
		showcaseLens,
		filters,
		selectedWorkPath,
	});
	currentSnapshotRef.current = { tab: activeTab, showcaseLens, filters, selectedWorkPath };
	const navHistoryRef = useRef<HubNavHistory>(navHistory);
	navHistoryRef.current = navHistory;

	const navigateTo = useCallback((next: HubNavSnapshot) => {
		const prev = currentSnapshotRef.current;
		const resolvedNext: HubNavSnapshot = {
			...next,
			showcaseLens: next.showcaseLens ?? prev.showcaseLens ?? "overview",
		};
		setNavHistory((h) => pushHistory(h, prev, resolvedNext));
		setActiveTab(resolvedNext.tab);
		if (resolvedNext.showcaseLens) {
			setShowcaseLens(resolvedNext.showcaseLens);
		}
		setFilters(resolvedNext.filters);
		setSelectedWorkPath(resolvedNext.selectedWorkPath);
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
		if (target.showcaseLens) {
			setShowcaseLens(target.showcaseLens);
		}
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
		if (target.showcaseLens) {
			setShowcaseLens(target.showcaseLens);
		}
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

	// Listen for Obsidian command palette triggers (Triage, Analytics, Wrapped)
	useEffect(() => {
		const offTriage = plugin.onOpenTriage(() => {
			setSelectedWorkPath(null);
			setIsCreating(false);
			setIsStatsOpen(false);
			setIsWrappedOpen(false);
			setIsTriageOpen(true);
		});
		const offAnalytics = plugin.onOpenAnalytics(() => {
			setSelectedWorkPath(null);
			setIsCreating(false);
			setIsTriageOpen(false);
			setIsWrappedOpen(false);
			setIsStatsOpen(true);
		});
		const offWrapped = plugin.onOpenWrapped(() => {
			setSelectedWorkPath(null);
			setIsCreating(false);
			setIsTriageOpen(false);
			setIsStatsOpen(false);
			setIsWrappedOpen(true);
		});
		return () => {
			offTriage();
			offAnalytics();
			offWrapped();
		};
	}, [plugin]);

	// Re-index reactively on vault / metadataCache changes (debounced)
	useEffect(() => {
		let timer: number | null = null;
		let cancelled = false;
		const refreshLists = () => {
			void indexVaultCuratedLists(plugin.app, plugin.settings).then((loaded) => {
				if (!cancelled) setCuratedLists(loaded);
			});
		};
		const refresh = () => {
			if (timer !== null) window.clearTimeout(timer);
			timer = window.setTimeout(() => {
				setWorks(indexVaultWorks(plugin.app, plugin.settings));
				setSubscriptions(indexVaultSubscriptions(plugin.app, plugin.settings));
				setCharacters(indexVaultCharacters(plugin.app, plugin.settings));
				refreshLists();
			}, 120);
		};

		setWorks(indexVaultWorks(plugin.app, settings));
		setSubscriptions(indexVaultSubscriptions(plugin.app, settings));
		setCharacters(indexVaultCharacters(plugin.app, settings));
		refreshLists();

		const refs = [
			plugin.app.metadataCache.on("changed", refresh),
			plugin.app.vault.on("create", refresh),
			plugin.app.vault.on("delete", refresh),
			plugin.app.vault.on("rename", refresh),
			plugin.app.vault.on("modify", refresh),
		];

		return () => {
			cancelled = true;
			if (timer !== null) window.clearTimeout(timer);
			for (const ref of refs) {
				plugin.app.metadataCache.offref(ref);
				plugin.app.vault.offref(ref);
			}
		};
	}, [plugin, settings]);

	// Load per-day reading log sessions asynchronously for Showcase Heatmap & Streak
	useEffect(() => {
		let cancelled = false;
		void loadVaultReadingSessions(plugin.app, works).then((loaded) => {
			if (!cancelled) setSessionsByWork(loaded);
		});
		return () => {
			cancelled = true;
		};
	}, [plugin, works]);

	const typeCounts = useMemo(() => computeWorkTypeCounts(works), [works]);
	const publisherCounts = useMemo(
		() => computePublisherCounts(works, filters.workType),
		[works, filters.workType]
	);
	const filteredWorks = useMemo(
		() => applyFiltersAndSort(works, filters, getIntlLocale(locale), characters),
		[works, filters, locale, characters]
	);
	const unreviewedCount = useMemo(() => works.filter((w) => !w.revisado).length, [works]);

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

	const handleTabChange = useCallback(
		(tab: HubTabId) => {
			navigateTo({
				tab,
				showcaseLens: currentSnapshotRef.current.showcaseLens,
				filters: currentSnapshotRef.current.filters,
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleShowcaseLensChange = useCallback(
		(lens: ShowcaseLensId) => {
			navigateTo({
				tab: "showcase",
				showcaseLens: lens,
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
			let finalFields = { ...fields };
			const titleSeed =
				(existingPath ? existingPath.split("/").pop()?.replace(/\.md$/i, "") : "") ||
				finalFields.titulo;

			if (/^https?:\/\//i.test(finalFields.cover.trim())) {
				const downloaded = await downloadCoverToVault(
					plugin.app,
					finalFields.cover,
					titleSeed,
					plugin.settings.coversFolder
				);
				if (downloaded) {
					finalFields = { ...finalFields, cover: downloaded.vaultPath };
				}
			}

			if (/^https?:\/\//i.test(finalFields.hero.trim())) {
				const heroFolder = `${plugin.settings.coversFolder || "assets/covers"}/heroes`;
				const downloadedHero = await downloadCoverToVault(
					plugin.app,
					finalFields.hero,
					`${titleSeed}-banner`,
					heroFolder
				);
				if (downloadedHero) {
					finalFields = { ...finalFields, hero: downloadedHero.vaultPath };
				}
			}

			if (existingPath) {
				await updateWorkFrontmatter(plugin.app, existingPath, finalFields);
				new Notice(t("modal.saved"));
			} else {
				const created = await createWorkNote(plugin.app, finalFields, plugin.settings);
				new Notice(t("modal.created", { path: created.path }));
			}
			if (finalFields.personagens.length > 0) {
				const createdChars = await ensureCharacterNotesExist(
					plugin.app,
					finalFields.personagens,
					plugin.settings,
					{
						editora: finalFields.seloOriginal[0] || finalFields.editora[0] || "",
						universo: finalFields.universo || finalFields.colecoes[0] || "",
					}
				);
				if (createdChars > 0) {
					new Notice(t("characters.autoCreatedNotice", { count: createdChars }));
					setCharacters(indexVaultCharacters(plugin.app, plugin.settings));
				}
			}
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleUploadImage = useCallback(
		async (
			file: Blob & { name?: string },
			kind: "cover" | "hero",
			titleHint: string
		): Promise<{ vaultPath: string; previewUrl: string }> => {
			if (kind === "hero") {
				const heroFolder = `${plugin.settings.coversFolder || "assets/covers"}/heroes`;
				return saveNonDestructiveAssetToVault(plugin.app, file, titleHint, heroFolder);
			}
			const coverFolder = plugin.settings.coversFolder || "assets/covers";
			return saveLocalImageFileToVault(plugin.app, file, titleHint, coverFolder);
		},
		[plugin]
	);

	const handleListSavedBanners = useCallback(
		() => listSavedBannersInVault(plugin.app, plugin.settings.coversFolder),
		[plugin]
	);

	const handleSaveSeriesBanner = useCallback(
		async (seriesName: string, config: SeriesBannerConfig | null) => {
			const key = normalizeSeriesBannerKey(seriesName);
			if (!key) return;
			const nextMap: Record<string, SeriesBannerConfig> = {
				...(plugin.settings.seriesBanners ?? {}),
			};
			if (config && config.hero.trim()) {
				nextMap[key] = config;
				await plugin.updateSettings({ seriesBanners: nextMap });
				new Notice(t("seriesBanner.savedNotice", { series: seriesName }));
			} else {
				delete nextMap[key];
				await plugin.updateSettings({ seriesBanners: nextMap });
				new Notice(t("seriesBanner.removedNotice", { series: seriesName }));
			}
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleResolveBannerUrl = useCallback(
		(rawPath: string) => resolveVaultAssetUrl(plugin.app, rawPath, ""),
		[plugin]
	);

	const handleLoadNotebook = useCallback(
		(filePath: string) => readWorkNotebook(plugin.app, filePath),
		[plugin]
	);

	const handleAddQuote = useCallback(
		async (
			work: WorkRecord,
			entry: { text: string; page: number | null; speaker: string }
		) => {
			const updated = await addWorkQuote(plugin.app, work, entry, locale);
			new Notice(t("notebook.quoteAdded"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
			return updated;
		},
		[plugin, locale, t]
	);

	const handleDeleteQuote = useCallback(
		async (work: WorkRecord, rawLine: string) => {
			return deleteWorkQuote(plugin.app, work, rawLine);
		},
		[plugin]
	);

	const handleSaveReview = useCallback(
		async (work: WorkRecord, reviewText: string) => {
			const updated = await saveWorkReview(plugin.app, work, reviewText, locale);
			new Notice(t("notebook.reviewSaved"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
			return updated;
		},
		[plugin, locale, t]
	);

	const handleAddGalleryImage = useCallback(
		async (work: WorkRecord, file: Blob & { name?: string }) => {
			await addGalleryImageToWork(plugin.app, work, file, plugin.settings);
			new Notice(t("gallery.added"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleRemoveGalleryImage = useCallback(
		async (work: WorkRecord, vaultPath: string) => {
			await removeGalleryImageFromWork(plugin.app, work, vaultPath);
			new Notice(t("gallery.removed"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleAddVariantCover = useCallback(
		async (
			work: WorkRecord,
			source:
				| { kind: "file"; file: Blob & { name?: string } }
				| { kind: "url"; url: string },
			meta: AddVariantCoverMeta
		) => {
			await addVariantCoverToWork(plugin.app, work, source, meta, plugin.settings);
			new Notice(t("variants.addedNotice"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleSetActiveCover = useCallback(
		async (work: WorkRecord, variantPathOrEmpty: string) => {
			await setWorkActiveCover(plugin.app, work, variantPathOrEmpty);
			new Notice(t("variants.activeNotice"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleUpdateVariantMeta = useCallback(
		async (
			work: WorkRecord,
			targetPath: string,
			patch: Partial<Pick<VariantCoverEntry, "rotulo" | "artista" | "tipo">>
		) => {
			await updateWorkVariantCoverMeta(plugin.app, work, targetPath, patch);
			new Notice(t("variants.updatedNotice"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleRemoveVariantCover = useCallback(
		async (work: WorkRecord, variantPath: string) => {
			await removeVariantCoverFromWork(plugin.app, work, variantPath);
			new Notice(t("variants.removedNotice"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleToggleVariantFlag = useCallback(
		async (work: WorkRecord) => {
			const nextVal = await toggleWorkVariantFlag(plugin.app, work);
			new Notice(nextVal ? t("variants.flagOnNotice") : t("variants.flagOffNotice"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleOpenDigitalFile = useCallback(
		async (work: WorkRecord) => {
			const res = await openDigitalWorkFile(plugin.app, work.arquivoLeitura, work.filePath);
			if (!res.ok) {
				new Notice(t("reader.notFound", { error: res.error ?? "?" }));
			}
		},
		[plugin, t]
	);

	const handleRenderMarkdown = useCallback(
		async (markdown: string, el: HTMLElement, sourcePath: string) => {
			await MarkdownRenderer.render(plugin.app, markdown, el, sourcePath, plugin);
		},
		[plugin]
	);

	const handleDownloadCoverUrl = useCallback(
		async (
			imageUrl: string,
			titleHint: string
		): Promise<{ vaultPath: string; previewUrl: string } | null> => {
			return downloadCoverToVault(
				plugin.app,
				imageUrl,
				titleHint,
				plugin.settings.coversFolder || "assets/covers"
			);
		},
		[plugin]
	);

	const handleCreateFromAddModal = useCallback(
		async (fields: WorkEditableFields, options: { downloadCover: boolean }) => {
			let finalFields = { ...fields, revisado: false };
			let coverFailed = false;
			if (options.downloadCover && /^https?:\/\//i.test(finalFields.cover.trim())) {
				const saved = await downloadCoverToVault(
					plugin.app,
					finalFields.cover,
					finalFields.titulo,
					plugin.settings.coversFolder
				);
				if (saved) {
					finalFields = { ...finalFields, cover: saved.vaultPath };
				} else {
					coverFailed = true;
				}
			}
			const created = await createWorkNote(plugin.app, finalFields, plugin.settings);
			if (finalFields.personagens.length > 0) {
				await ensureCharacterNotesExist(
					plugin.app,
					finalFields.personagens,
					plugin.settings,
					{
						editora: finalFields.seloOriginal[0] || finalFields.editora[0] || "",
						universo: finalFields.universo || finalFields.colecoes[0] || "",
					}
				);
				setCharacters(indexVaultCharacters(plugin.app, plugin.settings));
			}
			new Notice(
				coverFailed
					? t("addWork.coverDownloadFailed")
					: t("modal.created", { path: created.path })
			);
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleFilterBySeries = useCallback(
		(series: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, series, sort: "volume-asc" },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleMarkArrived = useCallback(
		async (work: WorkRecord) => {
			await markWorkAsArrived(plugin.app, work);
			new Notice(t("showcase.markedArrived"));
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleAdjustSubVolume = useCallback(
		async (filePath: string, delta: number) => {
			const nextCount = await adjustSubscriptionReceived(plugin.app, filePath, delta);
			new Notice(t("showcase.subUpdated", { count: nextCount }));
			setSubscriptions(indexVaultSubscriptions(plugin.app, plugin.settings));
		},
		[plugin, t]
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

	const handleFilterByCharacter = useCallback(
		(characterName: string, includeVariants: boolean) => {
			navigateTo({
				tab: "library",
				filters: {
					...DEFAULT_FILTER_STATE,
					character: characterName,
					includeCharacterVariants: includeVariants,
				},
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByWorkType = useCallback(
		(workType: WorkTypeId) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, workType },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByPublisher = useCallback(
		(publisher: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, publisher },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByGenre = useCallback(
		(genre: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, genre },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterByMood = useCallback(
		(mood: string) => {
			navigateTo({
				tab: "library",
				filters: { ...DEFAULT_FILTER_STATE, mood },
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleFilterShamePile = useCallback(() => {
		navigateTo({
			tab: "library",
			filters: { ...DEFAULT_FILTER_STATE, onlyUnreadOwned: true, sort: "paid-desc" },
			selectedWorkPath: null,
		});
	}, [navigateTo]);

	const handleExportWrapped = useCallback(
		async (report: ReadingWrappedReport) => {
			const file = await exportReadingWrappedNote(
				plugin.app,
				report,
				(val) => (val !== null ? formatCurrency(val) : "—"),
				locale
			);
			new Notice(t("wrapped.exportedNotice", { path: file.path }));
			await plugin.app.workspace.getLeaf("tab").openFile(file);
		},
		[plugin, formatCurrency, locale, t]
	);

	const handleSaveCharacter = useCallback(
		async (fields: CharacterEditableFields, existingPath?: string) => {
			await createOrUpdateCharacterNote(plugin.app, fields, plugin.settings, existingPath);
			new Notice(t("characters.savedNotice", { name: fields.nome }));
			setCharacters(indexVaultCharacters(plugin.app, plugin.settings));
		},
		[plugin, t]
	);

	const handleApplyGraphPreset = useCallback(
		async (presetId: GraphPresetId) => {
			await applyGraphViewPreset(plugin.app, presetId, plugin.settings);
			new Notice(
				t("graph.appliedNotice", {
					preset:
						presetId === "by-publisher"
							? t("graph.preset.byPublisher")
							: t("graph.preset.byWorkType"),
				})
			);
		},
		[plugin, t]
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

	const refreshCuratedListsNow = useCallback(async () => {
		const loaded = await indexVaultCuratedLists(plugin.app, plugin.settings);
		setCuratedLists(loaded);
	}, [plugin]);

	const handleCreateCuratedList = useCallback(
		async (draft: CuratedListDraft): Promise<string | null> => {
			const created = await createCuratedListNote(plugin.app, draft, plugin.settings);
			new Notice(t("lists.createdNotice", { title: draft.titulo }));
			await refreshCuratedListsNow();
			return created.path;
		},
		[plugin, t, refreshCuratedListsNow]
	);

	const handleSaveCuratedList = useCallback(
		async (list: CuratedListRecord, nextDraft: CuratedListDraft) => {
			await saveCuratedListNote(plugin.app, list, nextDraft);
			await refreshCuratedListsNow();
		},
		[plugin, refreshCuratedListsNow]
	);

	const handleDeleteCuratedList = useCallback(
		async (list: CuratedListRecord) => {
			await deleteCuratedListNote(plugin.app, list.filePath);
			new Notice(t("lists.deletedNotice", { title: list.titulo }));
			await refreshCuratedListsNow();
		},
		[plugin, t, refreshCuratedListsNow]
	);

	const handleToggleWorkInList = useCallback(
		async (list: CuratedListRecord, work: WorkRecord) => {
			const added = await toggleWorkInCuratedList(plugin.app, list, work);
			new Notice(
				added
					? t("lists.addedWorkNotice", { list: list.titulo })
					: t("lists.removedWorkNotice", { list: list.titulo })
			);
			await refreshCuratedListsNow();
		},
		[plugin, t, refreshCuratedListsNow]
	);

	const handleQuickCreateListWithWork = useCallback(
		async (title: string, mode: CuratedListMode, work: WorkRecord) => {
			const icon = mode === "reading-order" ? "🗺️" : mode === "ranking" ? "🏆" : "📚";
			await createCuratedListNote(
				plugin.app,
				{
					titulo: title,
					descricao: "",
					icone: icon,
					modo: mode,
					destaque: false,
					entries: [
						{
							id: createListEntryId("w"),
							kind: "work",
							linkTarget: getWorkLinkStem(work),
							note: "",
						},
					],
				},
				plugin.settings
			);
			new Notice(t("lists.createdNotice", { title }));
			await refreshCuratedListsNow();
		},
		[plugin, t, refreshCuratedListsNow]
	);

	const handleOpenListFromModal = useCallback(
		(filePath: string) => {
			setSelectedListPath(filePath);
			navigateTo({
				tab: "lists",
				filters: currentSnapshotRef.current.filters,
				selectedWorkPath: null,
			});
		},
		[navigateTo]
	);

	const handleApplyTriagePatches = useCallback(
		async (patches: PlannedWorkPatch[], noticeLabel?: string): Promise<number> => {
			const byPath = new Map(works.map((w) => [w.filePath, w]));
			const count = await applyWorkFieldPatches(plugin.app, byPath, patches);
			const addedChars: string[] = [];
			for (const p of patches) {
				if (Array.isArray(p.after.personagens)) {
					addedChars.push(...p.after.personagens);
				}
			}
			if (addedChars.length > 0) {
				await ensureCharacterNotesExist(plugin.app, addedChars, plugin.settings);
				setCharacters(indexVaultCharacters(plugin.app, plugin.settings));
			}
			if (noticeLabel) {
				new Notice(noticeLabel);
			}
			setWorks(indexVaultWorks(plugin.app, plugin.settings));
			return count;
		},
		[plugin, works]
	);

	const modalOpen = Boolean(
		selectedWork || isCreating || editingBannerSeries || isTriageOpen || isStatsOpen || isWrappedOpen
	);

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
					unreviewedCount={unreviewedCount}
					onOpenTriage={() => {
						setSelectedWorkPath(null);
						setIsCreating(false);
						setIsStatsOpen(false);
						setIsWrappedOpen(false);
						setIsTriageOpen(true);
					}}
					onOpenStats={() => {
						setSelectedWorkPath(null);
						setIsCreating(false);
						setIsTriageOpen(false);
						setIsWrappedOpen(false);
						setIsStatsOpen(true);
					}}
					onOpenWrapped={() => {
						setSelectedWorkPath(null);
						setIsCreating(false);
						setIsTriageOpen(false);
						setIsStatsOpen(false);
						setIsWrappedOpen(true);
					}}
					onNewWork={() => {
						setSelectedWorkPath(null);
						setIsCreating(true);
					}}
					onOpenSettings={() => plugin.openSettings("general")}
				/>

				<main className="ivh-main-content">
					{activeTab === "library" ? (
						<>
							{filters.series || filters.collection || filters.character ? (
								<SeriesBanner
									allWorks={works}
									characters={characters}
									seriesName={filters.series}
									collectionName={filters.collection}
									characterName={filters.character}
									includeCharacterVariants={filters.includeCharacterVariants}
									onToggleIncludeVariants={(next) =>
										handleFiltersChange({ includeCharacterVariants: next })
									}
									seriesBanners={settings.seriesBanners}
									resolveBannerUrl={handleResolveBannerUrl}
									currentSort={filters.sort}
									onSortByVolume={() => handleFiltersChange({ sort: "volume-asc" })}
									onEditSeriesBanner={(name) => setEditingBannerSeries(name)}
									onClear={() =>
										handleFiltersChange({
											series: null,
											collection: null,
											character: null,
										})
									}
								/>
							) : null}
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
						</>
					) : null}

					{activeTab === "showcase" ? (
						<ShowcaseView
							works={works}
							subscriptions={subscriptions}
							sessionsByWork={sessionsByWork}
							settings={settings}
							activeLens={showcaseLens}
							onLensChange={handleShowcaseLensChange}
							onSelectWork={handleSelectWork}
							onMarkArrived={handleMarkArrived}
							onAdjustSubVolume={handleAdjustSubVolume}
							onFilterByCollection={handleFilterByCollection}
							onGoLibrary={() => handleTabChange("library")}
						/>
					) : null}

					{activeTab === "series" ? (
						<SeriesView
							works={works}
							characters={characters}
							seriesBanners={settings.seriesBanners}
							hiddenSeries={settings.hiddenSeries}
							resolveBannerUrl={handleResolveBannerUrl}
							onSelectWork={handleSelectWork}
							onEditSeriesBanner={(name) => setEditingBannerSeries(name)}
							onToggleHideSeries={(seriesKey, seriesName) => {
								const norm = normalizeSeriesKey(seriesKey);
								const exists = settings.hiddenSeries.includes(norm);
								const next = exists
									? settings.hiddenSeries.filter((k) => k !== norm)
									: [...settings.hiddenSeries, norm];
								void plugin.updateSettings({ hiddenSeries: next }).then(() => {
									new Notice(
										exists
											? t("series.unhiddenNotice", { name: seriesName })
											: t("series.hiddenNotice", { name: seriesName })
									);
								});
							}}
							onOpenSeriesInLibrary={handleFilterBySeries}
							onOpenSagaInLibrary={handleFilterByCollection}
							onOpenCharacterInLibrary={handleFilterByCharacter}
							onSaveCharacter={handleSaveCharacter}
							onOpenNote={handleOpenNote}
							onApplyGraphPreset={handleApplyGraphPreset}
						/>
					) : null}

					{activeTab === "lists" ? (
						<CuratedListsView
							lists={curatedLists}
							works={works}
							selectedListPath={selectedListPath}
							onSelectListPath={setSelectedListPath}
							onSelectWork={handleSelectWork}
							onOpenNote={handleOpenNote}
							onCreateList={handleCreateCuratedList}
							onSaveList={handleSaveCuratedList}
							onDeleteList={handleDeleteCuratedList}
						/>
					) : null}
				</main>
			</div>

			{selectedWork && !isCreating ? (
				<WorkDetailModal
					work={selectedWork}
					isCreateMode={false}
					settings={settings}
					defaultAccent={settings.accentColor}
					dynamicThemeEnabled={settings.dynamicPublisherTheme}
					modalHeroHeightPx={settings.modalHeroHeightPx}
					onClose={() => {
						navigateTo({
							tab: currentSnapshotRef.current.tab,
							filters: currentSnapshotRef.current.filters,
							selectedWorkPath: null,
						});
					}}
					onSave={handleSaveWork}
					onToggleFavorite={handleToggleFavorite}
					onQuickRate={handleQuickRate}
					onLoadReadingLog={handleLoadReadingLog}
					onAddReadingLog={handleAddReadingLog}
					onDeleteReadingLog={handleDeleteReadingLog}
					onOpenNote={handleOpenNote}
					onUploadImage={handleUploadImage}
					onDownloadCoverUrl={handleDownloadCoverUrl}
					onListSavedBanners={handleListSavedBanners}
					onSaveSeriesBanner={handleSaveSeriesBanner}
					onLoadNotebook={handleLoadNotebook}
					onAddQuote={handleAddQuote}
					onDeleteQuote={handleDeleteQuote}
					onSaveReview={handleSaveReview}
					onAddGalleryImage={handleAddGalleryImage}
					onRemoveGalleryImage={handleRemoveGalleryImage}
					onAddVariantCover={handleAddVariantCover}
					onSetActiveCover={handleSetActiveCover}
					onUpdateVariantMeta={handleUpdateVariantMeta}
					onRemoveVariantCover={handleRemoveVariantCover}
					onToggleVariantFlag={handleToggleVariantFlag}
					onOpenDigitalFile={handleOpenDigitalFile}
					onRenderMarkdown={handleRenderMarkdown}
					curatedLists={curatedLists}
					knownCharacters={characters}
					onToggleWorkInList={handleToggleWorkInList}
					onQuickCreateListWithWork={handleQuickCreateListWithWork}
					onOpenList={handleOpenListFromModal}
					onFilterBySeries={handleFilterBySeries}
					onFilterByCollection={handleFilterByCollection}
					onFilterByCreator={handleFilterByCreator}
					onFilterByCharacter={handleFilterByCharacter}
				/>
			) : null}

			{editingBannerSeries ? (
				<SeriesBannerModal
					seriesName={editingBannerSeries}
					currentConfig={getSeriesBannerForName(editingBannerSeries, settings.seriesBanners)}
					currentPreviewUrl={(() => {
						const cfg = getSeriesBannerForName(
							editingBannerSeries,
							settings.seriesBanners
						);
						return cfg ? handleResolveBannerUrl(cfg.hero) : null;
					})()}
					modalHeroHeightPx={settings.modalHeroHeightPx}
					onListSavedBanners={handleListSavedBanners}
					onUploadBannerFile={(file, series) =>
						handleUploadImage(file, "hero", `${series}-banner`)
					}
					onSaveSeriesBanner={handleSaveSeriesBanner}
					onClose={() => setEditingBannerSeries(null)}
				/>
			) : null}

			{isCreating ? (
				<AddWorkModal
					settings={settings}
					knownCharacters={characters}
					onClose={() => setIsCreating(false)}
					onOpenSettings={() => plugin.openSettings("general")}
					onUploadImage={handleUploadImage}
					onCreateWork={handleCreateFromAddModal}
				/>
			) : null}

			{isTriageOpen ? (
				<QuickTriageModal
					allWorks={works}
					filteredWorks={filteredWorks}
					onApplyPatches={handleApplyTriagePatches}
					onOpenWork={handleSelectWork}
					onClose={() => setIsTriageOpen(false)}
				/>
			) : null}

			{isStatsOpen ? (
				<StatsPanel
					works={works}
					onSelectWork={handleSelectWork}
					onFilterByWorkType={handleFilterByWorkType}
					onFilterByPublisher={handleFilterByPublisher}
					onFilterByCreator={handleFilterByCreator}
					onFilterByGenre={handleFilterByGenre}
					onFilterByMood={handleFilterByMood}
					onFilterShamePile={handleFilterShamePile}
					onOpenWrapped={() => setIsWrappedOpen(true)}
					onClose={() => setIsStatsOpen(false)}
				/>
			) : null}

			{isWrappedOpen ? (
				<AnnualWrappedModal
					works={works}
					sessionsByWork={sessionsByWork}
					onSelectWork={handleSelectWork}
					onExportMarkdown={handleExportWrapped}
					onClose={() => setIsWrappedOpen(false)}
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
