import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	OWNERSHIP_STATUSES,
	READING_STATUSES,
	WORK_FORMATS,
	WORK_TYPES,
} from "../../data/publishersAndTypes";
import { countActiveAdvancedFilters } from "../../data/filterAndSort";
import type {
	FilterState,
	HubTabId,
	OwnershipStatus,
	ReadingStatus,
	SortOption,
	ViewMode,
	WorkMedia,
	WorkTypeId,
} from "../../types/work";

interface FilterBarProps {
	activeTab: HubTabId;
	onTabChange: (tab: HubTabId) => void;
	canGoBack: boolean;
	canGoForward: boolean;
	onGoBack: () => void;
	onGoForward: () => void;
	filters: FilterState;
	onFiltersChange: (patch: Partial<FilterState>) => void;
	onResetFilters: () => void;
	viewMode: ViewMode;
	onViewModeChange: (mode: ViewMode) => void;
	typeCounts: Record<WorkTypeId, number>;
	publisherCounts: Array<{ name: string; count: number }>;
	shownCount: number;
	totalCount: number;
	hideEmptyByDefault: boolean;
	unreviewedCount?: number;
	onOpenTriage?: () => void;
	onOpenStats?: () => void;
	onOpenWrapped?: () => void;
	onNewWork: () => void;
	onOpenSettings: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
	activeTab,
	onTabChange,
	canGoBack,
	canGoForward,
	onGoBack,
	onGoForward,
	filters,
	onFiltersChange,
	onResetFilters,
	viewMode,
	onViewModeChange,
	typeCounts,
	publisherCounts,
	shownCount,
	totalCount,
	hideEmptyByDefault,
	unreviewedCount = 0,
	onOpenTriage,
	onOpenStats,
	onOpenWrapped,
	onNewWork,
	onOpenSettings,
}) => {
	const { t, L, getWorkTypeLabel, getOwnershipLabel, getReadingStatusLabel, getMediaLabel } =
		useI18n();
	const [showAdvanced, setShowAdvanced] = useState(false);
	const [showEmptyTypes, setShowEmptyTypes] = useState(!hideEmptyByDefault);

	const advancedCount = useMemo(() => countActiveAdvancedFilters(filters), [filters]);
	const hasAnyFilter =
		Boolean(filters.search.trim()) ||
		filters.workType !== "all" ||
		Boolean(filters.publisher) ||
		advancedCount > 0;

	const visibleTypes = useMemo(() => {
		return WORK_TYPES.filter(
			(wt) => wt.id === "all" || showEmptyTypes || (typeCounts[wt.id] ?? 0) > 0
		);
	}, [showEmptyTypes, typeCounts]);

	const hiddenTypeCount = WORK_TYPES.length - visibleTypes.length;

	const toggleOwnership = (st: OwnershipStatus) => {
		const next = filters.ownership.includes(st)
			? filters.ownership.filter((x) => x !== st)
			: [...filters.ownership, st];
		onFiltersChange({ ownership: next });
	};

	const toggleReadingStatus = (st: ReadingStatus) => {
		const next = filters.readingStatuses.includes(st)
			? filters.readingStatuses.filter((x) => x !== st)
			: [...filters.readingStatuses, st];
		onFiltersChange({ readingStatuses: next });
	};

	return (
		<header className="ivh-toolbar">
			<div className="ivh-toolbar-top">
				<div className="ivh-toolbar-left">
					<div className="ivh-history-btns">
						<button
							type="button"
							className="ivh-history-btn"
							disabled={!canGoBack}
							onClick={onGoBack}
							title={L("Voltar (Alt+← ou botão lateral do mouse)", "Back (Alt+← or mouse Back)")}
							aria-label={L("Voltar", "Back")}
						>
							←
						</button>
						<button
							type="button"
							className="ivh-history-btn"
							disabled={!canGoForward}
							onClick={onGoForward}
							title={L("Avançar (Alt+→ ou botão lateral do mouse)", "Forward (Alt+→ or mouse Forward)")}
							aria-label={L("Avançar", "Forward")}
						>
							→
						</button>
					</div>

					<nav className="ivh-nav-tabs" role="tablist">
						{(["showcase", "library", "series", "lists"] as HubTabId[]).map((tabId) => (
							<button
								key={tabId}
								type="button"
								role="tab"
								aria-selected={activeTab === tabId}
								className={`ivh-nav-tab ${activeTab === tabId ? "is-active" : ""}`}
								onClick={() => onTabChange(tabId)}
							>
								{t(`hub.tab.${tabId}` as const)}
							</button>
						))}
					</nav>
				</div>

				<div className="ivh-toolbar-actions">
					{activeTab === "library" ? (
						<>
							<div className="ivh-search-wrap">
								<input
									type="text"
									className="ivh-search-input"
									value={filters.search}
									placeholder={t("hub.searchPlaceholder")}
									onChange={(e) => onFiltersChange({ search: e.target.value })}
								/>
								{filters.search ? (
									<button
										type="button"
										className="ivh-search-clear"
										onClick={() => onFiltersChange({ search: "" })}
										aria-label="Clear search"
									>
										×
									</button>
								) : null}
							</div>

							<button
								type="button"
								className={`ivh-btn ivh-btn-subtle ${
									showAdvanced || advancedCount > 0 ? "is-active" : ""
								}`}
								onClick={() => setShowAdvanced((v) => !v)}
							>
								{t("hub.filters")}
								{advancedCount > 0 ? (
									<span className="ivh-pill-count">{advancedCount}</span>
								) : null}
							</button>

							<select
								className="ivh-select ivh-sort-select"
								value={filters.sort}
								onChange={(e) =>
									onFiltersChange({ sort: e.target.value as SortOption })
								}
							>
								<option value="title-asc">{t("hub.sort.titleAsc")}</option>
								<option value="title-desc">{t("hub.sort.titleDesc")}</option>
								<option value="volume-asc">{t("hub.sort.volumeAsc")}</option>
								<option value="rating-desc">{t("hub.sort.ratingDesc")}</option>
								<option value="last-read-desc">{t("hub.sort.lastReadDesc")}</option>
								<option value="pub-desc">{t("hub.sort.pubDesc")}</option>
								<option value="pub-asc">{t("hub.sort.pubAsc")}</option>
								<option value="pages-desc">{t("hub.sort.pagesDesc")}</option>
								<option value="paid-desc">{t("hub.sort.paidDesc")}</option>
								<option value="recent-added">{t("hub.sort.recentAdded")}</option>
							</select>

							<div className="ivh-view-switch" role="group">
								{(["grid", "horizontal", "list"] as ViewMode[]).map((mode) => (
									<button
										key={mode}
										type="button"
										className={`ivh-seg-btn ${
											viewMode === mode ? "is-active" : ""
										}`}
										onClick={() => onViewModeChange(mode)}
									>
										{t(`hub.view.${mode}` as const)}
									</button>
								))}
							</div>

							{onOpenTriage ? (
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle"
									onClick={onOpenTriage}
									title={t("triage.toolbarTooltip")}
								>
									⚡ {t("triage.toolbarBtn")}
									{unreviewedCount > 0 ? (
										<span className="ivh-pill-count">{unreviewedCount}</span>
									) : null}
								</button>
							) : null}
						</>
					) : null}

					{onOpenStats ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={onOpenStats}
							title={t("analytics.toolbarTooltip")}
						>
							📊 {t("analytics.toolbarBtn")}
						</button>
					) : null}
					{onOpenWrapped ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={onOpenWrapped}
							title={t("wrapped.toolbarTooltip")}
						>
							✨ {t("wrapped.toolbarBtn")}
						</button>
					) : null}
					<button type="button" className="ivh-btn ivh-btn-primary" onClick={onNewWork}>
						+ {t("hub.newWork")}
					</button>
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={onOpenSettings}
						title={t("hub.settingsBtn")}
					>
						⚙
					</button>
				</div>
			</div>

			{activeTab === "library" ? (
				<>
					{/* Level 1 Dock: Work Types */}
					<div className="ivh-dock-row">
						{visibleTypes.map((wt) => {
							const count = typeCounts[wt.id] ?? 0;
							const active = filters.workType === wt.id;
							return (
								<button
									key={wt.id}
									type="button"
									className={`ivh-dock-pill ${active ? "is-active" : ""}`}
									onClick={() =>
										onFiltersChange({ workType: wt.id, publisher: null })
									}
								>
									<span>{getWorkTypeLabel(wt.id)}</span>
									<span className="ivh-dock-count">{count}</span>
								</button>
							);
						})}
						{hiddenTypeCount > 0 ? (
							<button
								type="button"
								className="ivh-dock-more"
								onClick={() => setShowEmptyTypes(true)}
							>
								{t("hub.filter.showMore", { count: hiddenTypeCount })}
							</button>
						) : showEmptyTypes && hideEmptyByDefault ? (
							<button
								type="button"
								className="ivh-dock-more"
								onClick={() => setShowEmptyTypes(false)}
							>
								{t("hub.filter.showLess")}
							</button>
						) : null}
					</div>

					{/* Level 2 Dock: Publishers / Imprints */}
					{publisherCounts.length > 0 ? (
						<div className="ivh-subdock-row">
							<button
								type="button"
								className={`ivh-sub-pill ${!filters.publisher ? "is-active" : ""}`}
								onClick={() => onFiltersChange({ publisher: null })}
							>
								{t("hub.filter.all")}
							</button>
							{publisherCounts.slice(0, 18).map((pub) => (
								<button
									key={pub.name}
									type="button"
									className={`ivh-sub-pill ${
										filters.publisher === pub.name ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											publisher:
												filters.publisher === pub.name ? null : pub.name,
										})
									}
								>
									<span>{pub.name}</span>
									<span className="ivh-sub-count">{pub.count}</span>
								</button>
							))}
						</div>
					) : null}

					{/* Advanced Filters Drawer */}
					{showAdvanced ? (
						<div className="ivh-advanced-panel">
							<div className="ivh-adv-group">
								<span className="ivh-adv-label">{t("hub.filter.ownership")}</span>
								<div className="ivh-chip-wrap">
									{OWNERSHIP_STATUSES.map((st) => (
										<button
											key={st}
											type="button"
											className={`ivh-chip ${
												filters.ownership.includes(st) ? "is-active" : ""
											}`}
											onClick={() => toggleOwnership(st)}
										>
											{getOwnershipLabel(st)}
										</button>
									))}
								</div>
							</div>

							<div className="ivh-adv-group">
								<span className="ivh-adv-label">
									{t("hub.filter.readingStatus")}
								</span>
								<div className="ivh-chip-wrap">
									{READING_STATUSES.map((st) => (
										<button
											key={st}
											type="button"
											className={`ivh-chip ${
												filters.readingStatuses.includes(st)
													? "is-active"
													: ""
											}`}
											onClick={() => toggleReadingStatus(st)}
										>
											{getReadingStatusLabel(st)}
										</button>
									))}
								</div>
							</div>

							<div className="ivh-adv-inline">
								<label className="ivh-adv-field">
									<span>{t("hub.filter.format")}</span>
									<select
										className="ivh-select"
										value={filters.format ?? ""}
										onChange={(e) =>
											onFiltersChange({ format: e.target.value || null })
										}
									>
										<option value="">{t("hub.filter.all")}</option>
										{WORK_FORMATS.map((f) => (
											<option key={f} value={f}>
												{f}
											</option>
										))}
									</select>
								</label>

								<label className="ivh-adv-field">
									<span>{t("hub.filter.media")}</span>
									<select
										className="ivh-select"
										value={filters.media ?? ""}
										onChange={(e) =>
											onFiltersChange({
												media: (e.target.value || null) as WorkMedia | null,
											})
										}
									>
										<option value="">{t("hub.filter.all")}</option>
										<option value="Física">{getMediaLabel("Física")}</option>
										<option value="Digital">{getMediaLabel("Digital")}</option>
									</select>
								</label>

								<label className="ivh-adv-field">
									<span>{t("hub.filter.minRating")}</span>
									<select
										className="ivh-select"
										value={filters.minRating ?? ""}
										onChange={(e) =>
											onFiltersChange({
												minRating: e.target.value
													? Number(e.target.value)
													: null,
											})
										}
									>
										<option value="">{t("hub.filter.all")}</option>
										{[5, 4.5, 4, 3.5, 3, 2, 1].map((r) => (
											<option key={r} value={r}>
												★ {r}+
											</option>
										))}
									</select>
								</label>
							</div>

							<div className="ivh-chip-wrap">
								<button
									type="button"
									className={`ivh-chip ${filters.onlyFavorites ? "is-active" : ""}`}
									onClick={() =>
										onFiltersChange({ onlyFavorites: !filters.onlyFavorites })
									}
								>
									♥ {t("hub.filter.onlyFavorites")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyUnreadOwned ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyUnreadOwned: !filters.onlyUnreadOwned,
										})
									}
								>
									{t("hub.filter.onlyUnreadOwned")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyOnSaleWatch ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyOnSaleWatch: !filters.onlyOnSaleWatch,
										})
									}
								>
									{t("hub.filter.onlyOnSale")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlySubscription ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlySubscription: !filters.onlySubscription,
										})
									}
								>
									{t("hub.filter.onlySubscription")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyMissingCover ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyMissingCover: !filters.onlyMissingCover,
										})
									}
								>
									{t("hub.filter.onlyMissingCover")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyMissingRating ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyMissingRating: !filters.onlyMissingRating,
										})
									}
								>
									{t("hub.filter.onlyMissingRating")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyUnreviewed ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyUnreviewed: !filters.onlyUnreviewed,
										})
									}
								>
									{t("hub.filter.onlyUnreviewed")}
								</button>
								<button
									type="button"
									className={`ivh-chip ${
										filters.onlyVariantCovers ? "is-active" : ""
									}`}
									onClick={() =>
										onFiltersChange({
											onlyVariantCovers: !filters.onlyVariantCovers,
										})
									}
								>
									✦ {t("hub.filter.onlyVariantCovers")}
								</button>
							</div>
						</div>
					) : null}

					{/* Active filter summary & counter */}
					<div className="ivh-results-bar">
						<div className="ivh-results-meta">
							<span>
								{t("hub.resultsCount", { shown: shownCount, total: totalCount })}
							</span>
							{filters.series ? (
								<button
									type="button"
									className="ivh-active-tag"
									onClick={() => onFiltersChange({ series: null })}
								>
									{filters.series} ×
								</button>
							) : null}
							{filters.collection ? (
								<button
									type="button"
									className="ivh-active-tag"
									onClick={() => onFiltersChange({ collection: null })}
								>
									#{filters.collection} ×
								</button>
							) : null}
							{filters.creator ? (
								<button
									type="button"
									className="ivh-active-tag"
									onClick={() => onFiltersChange({ creator: null })}
								>
									✎ {filters.creator} ×
								</button>
							) : null}
						</div>

						{hasAnyFilter ? (
							<button
								type="button"
								className="ivh-clear-btn"
								onClick={onResetFilters}
							>
								{t("hub.clearFilters")}
							</button>
						) : null}
					</div>
				</>
			) : null}
		</header>
	);
};
