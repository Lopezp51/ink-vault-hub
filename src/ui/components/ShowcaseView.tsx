import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import { getLocalTodayIso } from "../../data/readingLog";
import {
	computeReadingProgressDashboard,
	computeShowcaseLogistics,
	groupWorksByPublicationYear,
	groupWorksByPurchaseYear,
	type ReadingSessionInput,
	type WishlistRecorte,
} from "../../data/showcase";
import { computeSubscriptionsSummary } from "../../data/subscriptions";
import { OWNERSHIP_STATUS_COLORS, WORK_TYPES } from "../../data/publishersAndTypes";
import type {
	InkVaultSettings,
	ShowcaseLensId,
	SubscriptionRecord,
	WorkRecord,
	WorkTypeId,
} from "../../types/work";
import { StarRating } from "./StarRating";

interface ShowcaseViewProps {
	works: WorkRecord[];
	subscriptions: SubscriptionRecord[];
	sessionsByWork: Record<string, ReadingSessionInput[]>;
	settings: InkVaultSettings;
	activeLens: ShowcaseLensId;
	onLensChange: (lens: ShowcaseLensId) => void;
	onSelectWork: (work: WorkRecord) => void;
	onMarkArrived: (work: WorkRecord) => Promise<void>;
	onAdjustSubVolume: (filePath: string, delta: number) => Promise<void>;
	onFilterByCollection: (col: string) => void;
	onGoLibrary: () => void;
}

function formatNumericDate(iso: string | undefined, locale: string): string {
	if (!iso) return "";
	const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (!m) return iso;
	return locale === "en" ? `${m[2]}/${m[3]}/${m[1]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

export const ShowcaseView: React.FC<ShowcaseViewProps> = ({
	works,
	subscriptions,
	sessionsByWork,
	settings,
	activeLens,
	onLensChange,
	onSelectWork,
	onMarkArrived,
	onAdjustSubVolume,
	onFilterByCollection,
	onGoLibrary,
}) => {
	const {
		t,
		L,
		locale,
		formatCurrency,
		formatIsoDate,
		formatNumber,
		getOwnershipLabel,
		getWorkTypeLabel,
		monthShortNames,
		monthLongNames,
	} = useI18n();

	const todayIso = useMemo(() => getLocalTodayIso(), []);
	const curYear = Number(todayIso.slice(0, 4));
	const curMonth = Number(todayIso.slice(5, 7));

	const [heroIdx, setHeroIdx] = useState(0);
	const [focusYear, setFocusYear] = useState<number | "all">(curYear);
	const [focusMonth, setFocusMonth] = useState<number>(curMonth);
	const [heatmapYear, setHeatmapYear] = useState<number>(curYear);
	const [progressType, setProgressType] = useState<WorkTypeId>("all");
	const [onlyHighRated, setOnlyHighRated] = useState(false);

	// Dedicated lens filters: Data de Publicação
	const [pubYearFilter, setPubYearFilter] = useState<number | "all">("all");
	const [pubTypeFilter, setPubTypeFilter] = useState<WorkTypeId>("all");
	const [pubSearch, setPubSearch] = useState("");
	const [pubSort, setPubSort] = useState<"desc" | "asc">("desc");

	// Dedicated lens filters: Histórico de Compra
	const [buyYearFilter, setBuyYearFilter] = useState<number | "all">("all");
	const [buyTypeFilter, setBuyTypeFilter] = useState<WorkTypeId>("all");
	const [buySearch, setBuySearch] = useState("");
	const [buySort, setBuySort] = useState<"desc" | "asc">("desc");

	// Dedicated lens filters: Wishlist & TBR
	const [wishlistTab, setWishlistTab] = useState<WishlistRecorte>("all");
	const [pickedTbr, setPickedTbr] = useState<WorkRecord | null>(null);
	const [busyPath, setBusyPath] = useState<string | null>(null);

	const logistics = useMemo(() => computeShowcaseLogistics(works, todayIso), [works, todayIso]);
	const progress = useMemo(
		() =>
			computeReadingProgressDashboard(works, settings, {
				todayIso,
				focusYear,
				focusMonth,
				heatmapYear,
				workType: progressType,
				onlyHighRated,
				sessionsByWork,
			}),
		[
			works,
			settings,
			todayIso,
			focusYear,
			focusMonth,
			heatmapYear,
			progressType,
			onlyHighRated,
			sessionsByWork,
		]
	);
	const subSummary = useMemo(() => computeSubscriptionsSummary(subscriptions), [subscriptions]);

	const pubCatalog = useMemo(
		() =>
			groupWorksByPublicationYear(works, {
				year: pubYearFilter,
				workType: pubTypeFilter,
				search: pubSearch,
				sort: pubSort,
			}),
		[works, pubYearFilter, pubTypeFilter, pubSearch, pubSort]
	);

	const purchaseCatalog = useMemo(
		() =>
			groupWorksByPurchaseYear(works, {
				year: buyYearFilter,
				workType: buyTypeFilter,
				search: buySearch,
				sort: buySort,
			}),
		[works, buyYearFilter, buyTypeFilter, buySearch, buySort]
	);

	const heroPool = useMemo(() => {
		if (logistics.currentlyReading.length > 0) return logistics.currentlyReading;
		if (logistics.podiumTop5.length > 0) return logistics.podiumTop5;
		return works.slice(0, 5);
	}, [logistics.currentlyReading, logistics.podiumTop5, works]);

	const safeHeroIdx = heroPool.length > 0 ? heroIdx % heroPool.length : 0;
	const heroWork = heroPool[safeHeroIdx] ?? null;

	const maxBarPages = useMemo(
		() => Math.max(1, ...progress.monthlyBars.map((b) => b.pages)),
		[progress.monthlyBars]
	);

	const lensItems: Array<{ id: ShowcaseLensId; count?: number }> = [
		{ id: "overview" },
		{ id: "progress" },
		{ id: "queue", count: logistics.readingQueue.length },
		{ id: "releases", count: pubCatalog.totalCount },
		{ id: "purchases", count: purchaseCatalog.totalCount },
		{ id: "tracking", count: logistics.trackingItems.length },
		{ id: "wishlist", count: logistics.wishlistAll.length },
		{ id: "subscriptions", count: subSummary.activeCount },
	];

	const handlePickRandom = () => {
		if (logistics.readingQueue.length === 0) return;
		const candidates =
			logistics.readingQueue.length > 1 && pickedTbr
				? logistics.readingQueue.filter((w) => w.filePath !== pickedTbr.filePath)
				: logistics.readingQueue;
		const pick = candidates[Math.floor(Math.random() * candidates.length)];
		setPickedTbr(pick ?? null);
	};

	const handleMarkArrivedClick = async (w: WorkRecord) => {
		setBusyPath(w.filePath);
		try {
			await onMarkArrived(w);
		} finally {
			setBusyPath(null);
		}
	};

	const handleSubStep = async (filePath: string, delta: number) => {
		setBusyPath(filePath);
		try {
			await onAdjustSubVolume(filePath, delta);
		} finally {
			setBusyPath(null);
		}
	};

	const renderProgressWidgets = (compact: boolean) => (
		<div className="ivh-sc-progress-stack">
			{!compact ? (
				<div className="ivh-sc-filter-strip">
					<label className="ivh-sc-inline-filter">
						<span>{L("Ano", "Year")}</span>
						<select
							className="ivh-select"
							value={String(focusYear)}
							onChange={(e) => {
								const nextVal =
									e.target.value === "all" ? "all" : Number(e.target.value);
								setFocusYear(nextVal);
								if (typeof nextVal === "number") {
									setHeatmapYear(nextVal);
								}
							}}
						>
							<option value="all">{L("Todos os anos", "All years")}</option>
							{progress.availableYears.map((y) => (
								<option key={y} value={y}>
									{y}
								</option>
							))}
						</select>
					</label>

					<label className="ivh-sc-inline-filter">
						<span>{L("Mês em foco", "Focus month")}</span>
						<select
							className="ivh-select"
							value={focusMonth}
							onChange={(e) => setFocusMonth(Number(e.target.value))}
						>
							{monthLongNames.map((name, i) => (
								<option key={name} value={i + 1}>
									{name}
								</option>
							))}
						</select>
					</label>

					<label className="ivh-sc-inline-filter">
						<span>{L("Tipo", "Type")}</span>
						<select
							className="ivh-select"
							value={progressType}
							onChange={(e) => setProgressType(e.target.value as WorkTypeId)}
						>
							{WORK_TYPES.map((wt) => (
								<option key={wt.id} value={wt.id}>
									{getWorkTypeLabel(wt.id)}
								</option>
							))}
						</select>
					</label>

					<button
						type="button"
						className={`ivh-chip ${onlyHighRated ? "is-active" : ""}`}
						onClick={() => setOnlyHighRated((v) => !v)}
					>
						★ {L("Nota ≥ 4.5", "Rating ≥ 4.5")}
					</button>
				</div>
			) : null}

			{/* Goals + Monthly Chart Dual Grid */}
			<div className="ivh-sc-dual-grid">
				<div className="ivh-panel-box ivh-sc-card">
					<div className="ivh-sc-card-head">
						<h3>🎯 {L("Metas de Leitura", "Reading Goals")}</h3>
						<span className="ivh-sc-muted">
							{monthShortNames[focusMonth - 1]}/{focusYear === "all" ? curYear : focusYear}
						</span>
					</div>

					<div className="ivh-goal-rows">
						<div className="ivh-goal-item">
							<div className="ivh-goal-top">
								<span>{L("Páginas no mês", "Monthly pages")}</span>
								<strong>
									{formatNumber(progress.monthPages)} /{" "}
									{formatNumber(settings.goalPagesMonth)} ({progress.goalMonthPagesPct}%)
								</strong>
							</div>
							<div className="ivh-kpi-bar">
								<div
									className="ivh-kpi-bar-fill"
									style={{ width: `${progress.goalMonthPagesPct}%` }}
								/>
							</div>
						</div>

						<div className="ivh-goal-item">
							<div className="ivh-goal-top">
								<span>{L("Títulos no mês", "Monthly titles")}</span>
								<strong>
									{progress.monthTitles} / {settings.goalTitlesMonth} (
									{progress.goalMonthTitlesPct}%)
								</strong>
							</div>
							<div className="ivh-kpi-bar">
								<div
									className="ivh-kpi-bar-fill"
									style={{ width: `${progress.goalMonthTitlesPct}%` }}
								/>
							</div>
						</div>

						<div className="ivh-goal-item">
							<div className="ivh-goal-top">
								<span>
									{L("Páginas no ano", "Yearly pages")} (
									{focusYear === "all" ? curYear : focusYear})
								</span>
								<strong>
									{formatNumber(progress.yearPages)} /{" "}
									{formatNumber(settings.goalPagesYear)} ({progress.goalYearPagesPct}%)
								</strong>
							</div>
							<div className="ivh-kpi-bar">
								<div
									className="ivh-kpi-bar-fill is-gold"
									style={{ width: `${progress.goalYearPagesPct}%` }}
								/>
							</div>
						</div>

						<div className="ivh-goal-item">
							<div className="ivh-goal-top">
								<span>{L("Títulos no ano", "Yearly titles")}</span>
								<strong>
									{progress.yearTitles} / {settings.goalTitlesYear} (
									{progress.goalYearTitlesPct}%)
								</strong>
							</div>
							<div className="ivh-kpi-bar">
								<div
									className="ivh-kpi-bar-fill is-gold"
									style={{ width: `${progress.goalYearTitlesPct}%` }}
								/>
							</div>
						</div>
					</div>

					<div className="ivh-sc-mini-stats">
						<span>
							🏛️ {L("Histórico:", "All-time:")}{" "}
							<strong>{formatNumber(progress.allTimePages)} págs</strong> ·{" "}
							<strong>{progress.allTimeTitles}</strong> {L("obras", "works")}
						</span>
						{progress.avgRating !== null ? (
							<span className="ivh-inline-stars-wrap">
								{L("Média:", "Avg:")}{" "}
								<StarRating rating={progress.avgRating} size="xs" showNumber />
							</span>
						) : null}
					</div>
				</div>

				{/* Monthly Bar Chart */}
				<div className="ivh-panel-box ivh-sc-card">
					<div className="ivh-sc-card-head">
						<h3>
							📊 {L("Progresso Mensal", "Monthly Progress")} (
							{focusYear === "all" ? curYear : focusYear})
						</h3>
						<div className="ivh-bar-legend">
							<span className="is-cur">{L("Atual", "Current")}</span>
							<span className="is-rec">{L("Recorde", "Record")}</span>
						</div>
					</div>
					<div className="ivh-month-chart">
						{progress.monthlyBars.map((b) => {
							const hPct =
								b.pages > 0 ? Math.max(8, Math.round((b.pages / maxBarPages) * 100)) : 2;
							return (
								<button
									key={b.month}
									type="button"
									className={`ivh-month-col ${b.isCurrentMonth ? "is-cur" : ""} ${
										b.isRecordMonth ? "is-rec" : ""
									} ${focusMonth === b.month ? "is-selected" : ""}`}
									title={`${monthLongNames[b.month - 1]}: ${formatNumber(b.pages)} págs · ${b.titles} ${L("obras", "works")}`}
									onClick={() => setFocusMonth(b.month)}
								>
									<span className="ivh-month-val">
										{b.pages > 0 ? b.titles : ""}
									</span>
									<div className="ivh-month-bar-track">
										<div
											className="ivh-month-bar-fill"
											style={{ height: `${hPct}%` }}
										/>
									</div>
									<span className="ivh-month-lbl">
										{monthShortNames[b.month - 1]}
									</span>
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{!compact ? (
				<>
					<div className="ivh-sc-dual-grid">
						<div className="ivh-panel-box ivh-sc-card">
							<h3>📦 {L("Divisão por Formato", "Breakdown by Format")}</h3>
							<div className="ivh-breakdown-list">
								{progress.formatBreakdown.map((f) => (
									<div key={f.name} className="ivh-breakdown-row">
										<div className="ivh-goal-top">
											<span>{f.name}</span>
											<strong>
												{f.count} ({f.pct}%)
											</strong>
										</div>
										<div className="ivh-kpi-bar">
											<div
												className="ivh-kpi-bar-fill"
												style={{ width: `${f.pct}%` }}
											/>
										</div>
									</div>
								))}
							</div>
						</div>

						<div className="ivh-panel-box ivh-sc-card">
							<h3>🌌 {L("Top 5 Coleções Mais Lidas", "Top 5 Most Read Collections")}</h3>
							<div className="ivh-top-cols-list">
								{progress.topCollections.map((c, idx) => (
									<button
										key={c.name}
										type="button"
										className="ivh-top-col-row"
										onClick={() => onFilterByCollection(c.name)}
									>
										<span className="ivh-rank-num">#{idx + 1}</span>
										<strong>{c.name}</strong>
										<span className="ivh-sc-muted">
											{c.count} {L("obras", "works")} · {formatNumber(c.pages)}p
										</span>
									</button>
								))}
							</div>
						</div>
					</div>

					<div className="ivh-panel-box ivh-sc-card">
						<h3>
							🗂️ {L("Histórico Mensal de Leituras", "Monthly Reading History")} (
							{progress.monthlyGroups.length})
						</h3>
						{progress.monthlyGroups.length === 0 ? (
							<p className="ivh-sc-muted">
								{L("Nenhuma leitura encontrada para esse recorte.", "No reads in this scope.")}
							</p>
						) : (
							<div className="ivh-month-history-list">
								{progress.monthlyGroups.map((g) => (
									<div key={g.key} className="ivh-month-group">
										<div className="ivh-month-group-head">
											<strong>
												{monthLongNames[g.month - 1]} {g.year}
											</strong>
											<span className="ivh-sc-muted">
												{g.works.length} {L("título(s)", "title(s)")} ·{" "}
												{formatNumber(g.totalPages)} págs
												{g.avgRating !== null ? ` · ★ ${g.avgRating}` : ""}
											</span>
										</div>
										<div className="ivh-mini-cover-row">
											{g.works.map((w) => (
												<button
													key={w.filePath}
													type="button"
													className="ivh-mini-work-pill"
													onClick={() => onSelectWork(w)}
												>
													{w.coverUrl ? (
														<img src={w.coverUrl} alt="" />
													) : null}
													<div>
														<strong>{w.titulo}</strong>
														<span className="ivh-mini-pill-meta">
															{w.nota !== null ? (
																<StarRating rating={w.nota} size="xs" />
															) : null}
															{w.paginas ? <span>{w.paginas}p</span> : null}
														</span>
													</div>
												</button>
											))}
										</div>
									</div>
								))}
							</div>
						)}
					</div>

					{renderHeatmapCard()}
				</>
			) : null}
		</div>
	);

	const renderHeatmapCard = () => (
		<div className="ivh-panel-box ivh-sc-card">
			<div className="ivh-sc-card-head">
				<div className="ivh-hm-title-wrap">
					<h3>🟩 {L("Mapa de Calor Diário", "Daily Reading Heatmap")}</h3>
					<select
						className="ivh-select ivh-hm-year-select"
						value={heatmapYear}
						onChange={(e) => setHeatmapYear(Number(e.target.value))}
						aria-label={L("Ano do mapa de calor", "Heatmap year")}
					>
						{progress.availableYears.map((y) => (
							<option key={y} value={y}>
								{y}
							</option>
						))}
					</select>
				</div>
				<div className="ivh-sc-streak-meta">
					<span>
						🔥 {L("Maior sequência:", "Best streak:")}{" "}
						<strong>
							{progress.longestStreakDays}{" "}
							{progress.longestStreakDays === 1 ? L("dia", "day") : L("dias", "days")}
						</strong>
					</span>
					<span>
						📅 <strong>{progress.activeDaysInYear}</strong>{" "}
						{L("dias ativos", "active days")}
					</span>
					<span className="ivh-hm-legend" aria-hidden="true">
						<span>{L("Menos", "Less")}</span>
						<i className="ivh-hm-swatch is-l0" />
						<i className="ivh-hm-swatch is-l1" />
						<i className="ivh-hm-swatch is-l2" />
						<i className="ivh-hm-swatch is-l3" />
						<i className="ivh-hm-swatch is-l4" />
						<span>{L("Mais", "More")}</span>
					</span>
				</div>
			</div>

			<div className="ivh-hm-months-grid">
				{progress.heatmapMonths.map((hm) => (
					<button
						key={hm.month}
						type="button"
						className={`ivh-hm-month-box ${focusMonth === hm.month ? "is-selected" : ""}`}
						onClick={() => setFocusMonth(hm.month)}
						title={`${monthLongNames[hm.month - 1]}: ${hm.activeDays} ${L("dias ativos", "active days")} · ${formatNumber(hm.totalPages)} págs`}
					>
						<div className="ivh-hm-month-head">
							<strong>{monthShortNames[hm.month - 1]}</strong>
							<span>{hm.activeDays}d</span>
						</div>
						<div className="ivh-hm-days-grid">
							{Array.from({ length: hm.startWeekday }, (_, i) => (
								<span key={`pad-${i}`} className="ivh-hm-day is-pad" />
							))}
							{hm.days.map((d) => (
								<span
									key={d.date}
									className={`ivh-hm-day is-l${d.level}`}
									title={
										d.count > 0
											? `${formatIsoDate(d.date)}: ${formatNumber(d.pages)} págs (${d.workTitles.join(", ")})`
											: `${formatIsoDate(d.date)}: ${L("Sem leitura", "No reading")}`
									}
								/>
							))}
						</div>
					</button>
				))}
			</div>
		</div>
	);

	const renderTrackingTable = (maxItems?: number) => {
		const list = maxItems
			? logistics.trackingItems.slice(0, maxItems)
			: logistics.trackingItems;
		if (list.length === 0) {
			return (
				<p className="ivh-sc-muted">
					{L(
						"Nenhum item em Pré-Venda ou Em Trânsito no momento.",
						"No Pre-Orders or In Transit items right now."
					)}
				</p>
			);
		}
		return (
			<div className="ivh-track-list">
				{list.map(({ work, daysWaiting, isOverdueRelease }) => (
					<div key={work.filePath} className="ivh-track-row">
						<div
							className="ivh-track-main"
							role="button"
							tabIndex={0}
							onClick={() => onSelectWork(work)}
						>
							{work.coverUrl ? (
								<img src={work.coverUrl} alt="" className="ivh-track-thumb" />
							) : null}
							<div className="ivh-track-info">
								<strong>{work.titulo}</strong>
								<div className="ivh-track-sub">
									<span
										className="ivh-dot-pill"
										style={{
											["--pill-color" as string]:
												OWNERSHIP_STATUS_COLORS[work.posse],
										}}
									>
										{getOwnershipLabel(work.posse)}
									</span>
									{daysWaiting !== null ? (
										<span
											className={`ivh-wait-tag ${
												daysWaiting >= 30 ? "is-late" : ""
											}`}
										>
											⏳ {daysWaiting} {L("dias aguardando", "days waiting")}
										</span>
									) : null}
									{work.posse === "Pré-Venda" && work.dataCompra && !isOverdueRelease ? (
										<span className="ivh-wait-tag">
											🗓️ {L("Previsto", "Expected")}: {formatNumericDate(work.dataCompra, locale)}
										</span>
									) : null}
									{work.posse === "Pré-Venda" && isOverdueRelease ? (
										<span className="ivh-released-tag">
											🔔 {L("Já lançou!", "Released!")}
										</span>
									) : null}
									{work.posse !== "Pré-Venda" && work.dataPublicacao ? (
										<span>📅 {formatNumericDate(work.dataPublicacao, locale)}</span>
									) : null}
									{work.valorPago ? (
										<span>{formatCurrency(work.valorPago)}</span>
									) : null}
								</div>
							</div>
						</div>
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							disabled={busyPath === work.filePath}
							onClick={() => void handleMarkArrivedClick(work)}
						>
							✓ {L("Chegou!", "Arrived!")}
						</button>
					</div>
				))}
			</div>
		);
	};

	const renderReleasesLens = () => (
		<div className="ivh-sc-sections">
			<div className="ivh-sc-filter-strip">
				<span className="ivh-results-badge">
					{formatNumber(pubCatalog.totalCount)} {L("resultados", "results")}
				</span>

				<label className="ivh-sc-inline-filter">
					<span>{L("Ano", "Year")}</span>
					<select
						className="ivh-select"
						value={String(pubYearFilter)}
						onChange={(e) =>
							setPubYearFilter(
								e.target.value === "all" ? "all" : Number(e.target.value)
							)
						}
					>
						<option value="all">{L("Todos os anos", "All years")}</option>
						{pubCatalog.availableYears.map((y) => (
							<option key={y} value={y}>
								{y}
							</option>
						))}
					</select>
				</label>

				<label className="ivh-sc-inline-filter">
					<span>{L("Tipo", "Type")}</span>
					<select
						className="ivh-select"
						value={pubTypeFilter}
						onChange={(e) => setPubTypeFilter(e.target.value as WorkTypeId)}
					>
						{WORK_TYPES.map((wt) => (
							<option key={wt.id} value={wt.id}>
								{getWorkTypeLabel(wt.id)}
							</option>
						))}
					</select>
				</label>

				<label className="ivh-sc-inline-filter">
					<span>{L("Ordem", "Order")}</span>
					<select
						className="ivh-select"
						value={pubSort}
						onChange={(e) => setPubSort(e.target.value as "desc" | "asc")}
					>
						<option value="desc">{L("Mais recentes", "Newest first")}</option>
						<option value="asc">{L("Mais antigos", "Oldest first")}</option>
					</select>
				</label>

				<input
					type="text"
					className="ivh-search-input ivh-sc-lens-search"
					value={pubSearch}
					placeholder={L("Filtrar por título, série ou editora...", "Filter by title, series or publisher...")}
					onChange={(e) => setPubSearch(e.target.value)}
				/>
			</div>

			{pubCatalog.groups.length === 0 ? (
				<div className="ivh-panel-box ivh-sc-card">
					<p className="ivh-sc-muted">
						{L(
							"Nenhuma obra com data de publicação encontrada nesse filtro.",
							"No works with publication date found for this filter."
						)}
					</p>
				</div>
			) : (
				<div className="ivh-year-sections">
					{pubCatalog.groups.map((grp) => (
						<section key={String(grp.year)} className="ivh-year-section">
							<div className="ivh-year-section-head">
								<h3>
									<span>{L("Ano Publicação", "Publication Year")}</span>{" "}
									<strong>
										{grp.year === "unknown"
											? L("Sem data", "Undated")
											: grp.year}
									</strong>
								</h3>
								<span className="ivh-sc-muted">
									{grp.works.length} {grp.works.length === 1 ? L("obra", "work") : L("obras", "works")}
								</span>
							</div>

							<div className="ivh-editorial-grid">
								{grp.works.map((w) => (
									<button
										key={w.filePath}
										type="button"
										className="ivh-editorial-card"
										onClick={() => onSelectWork(w)}
									>
										<div className="ivh-editorial-cover">
											{w.coverUrl ? (
												<img src={w.coverUrl} alt={w.titulo} loading="lazy" />
											) : (
												<div className="ivh-cover-fallback">{w.titulo}</div>
											)}
										</div>
										<div className="ivh-editorial-body">
											<strong title={w.titulo}>{w.titulo}</strong>
											{w.nota !== null ? (
												<div className="ivh-editorial-stars">
													<StarRating rating={w.nota} size="sm" />
												</div>
											) : null}
											<span className="ivh-editorial-date">
												{w.dataPublicacao
													? formatNumericDate(w.dataPublicacao, locale)
													: w.pubYear ?? "—"}
											</span>
										</div>
									</button>
								))}
							</div>
						</section>
					))}
				</div>
			)}
		</div>
	);

	const renderPurchasesLens = () => (
		<div className="ivh-sc-sections">
			<div className="ivh-kpi-strip">
				<div className="ivh-kpi-box">
					<span>{L("Compras no Recorte", "Purchases in View")}</span>
					<strong>{formatNumber(purchaseCatalog.totalCount)}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Total no Recorte", "Total in View")}</span>
					<strong>{formatCurrency(purchaseCatalog.totalSpend)}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Gasto no Ano", "Spent This Year")} ({curYear})</span>
					<strong>{formatCurrency(logistics.yearSpend)}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Total Investido (Acervo)", "Total Invested")}</span>
					<strong>{formatCurrency(logistics.totalSpend)}</strong>
				</div>
			</div>

			<div className="ivh-sc-filter-strip">
				<span className="ivh-results-badge">
					{formatNumber(purchaseCatalog.totalCount)} {L("resultados", "results")}
				</span>

				<label className="ivh-sc-inline-filter">
					<span>{L("Ano", "Year")}</span>
					<select
						className="ivh-select"
						value={String(buyYearFilter)}
						onChange={(e) =>
							setBuyYearFilter(
								e.target.value === "all" ? "all" : Number(e.target.value)
							)
						}
					>
						<option value="all">{L("Todos os anos", "All years")}</option>
						{purchaseCatalog.availableYears.map((y) => (
							<option key={y} value={y}>
								{y}
							</option>
						))}
					</select>
				</label>

				<label className="ivh-sc-inline-filter">
					<span>{L("Tipo", "Type")}</span>
					<select
						className="ivh-select"
						value={buyTypeFilter}
						onChange={(e) => setBuyTypeFilter(e.target.value as WorkTypeId)}
					>
						{WORK_TYPES.map((wt) => (
							<option key={wt.id} value={wt.id}>
								{getWorkTypeLabel(wt.id)}
							</option>
						))}
					</select>
				</label>

				<label className="ivh-sc-inline-filter">
					<span>{L("Ordem", "Order")}</span>
					<select
						className="ivh-select"
						value={buySort}
						onChange={(e) => setBuySort(e.target.value as "desc" | "asc")}
					>
						<option value="desc">{L("Mais recentes", "Newest first")}</option>
						<option value="asc">{L("Mais antigos", "Oldest first")}</option>
					</select>
				</label>

				<input
					type="text"
					className="ivh-search-input ivh-sc-lens-search"
					value={buySearch}
					placeholder={L("Filtrar por título, série ou loja...", "Filter by title, series or store...")}
					onChange={(e) => setBuySearch(e.target.value)}
				/>
			</div>

			{purchaseCatalog.groups.length === 0 ? (
				<div className="ivh-panel-box ivh-sc-card">
					<p className="ivh-sc-muted">
						{L(
							"Nenhuma compra registrada para esse filtro.",
							"No recorded purchases for this filter."
						)}
					</p>
				</div>
			) : (
				<div className="ivh-year-sections">
					{purchaseCatalog.groups.map((grp) => (
						<section key={String(grp.year)} className="ivh-year-section">
							<div className="ivh-year-section-head">
								<h3>
									<span>{L("Ano Compra", "Purchase Year")}</span>{" "}
									<strong>
										{grp.year === "unknown"
											? L("Sem data de compra", "Undated")
											: grp.year}
									</strong>
								</h3>
								<span className="ivh-sc-muted">
									{grp.works.length}{" "}
									{grp.works.length === 1 ? L("item", "item") : L("itens", "items")}{" "}
									· <strong>{formatCurrency(grp.totalSpend)}</strong>
								</span>
							</div>

							<div className="ivh-editorial-grid">
								{grp.works.map((w) => (
									<button
										key={w.filePath}
										type="button"
										className="ivh-editorial-card"
										onClick={() => onSelectWork(w)}
									>
										<div className="ivh-editorial-cover">
											{w.coverUrl ? (
												<img src={w.coverUrl} alt={w.titulo} loading="lazy" />
											) : (
												<div className="ivh-cover-fallback">{w.titulo}</div>
											)}
										</div>
										<div className="ivh-editorial-body">
											<strong title={w.titulo}>{w.titulo}</strong>
											<span className="ivh-editorial-date">
												{formatNumericDate(w.dataCompra || w.dataEntrega, locale) || "—"}
											</span>
											<span className="ivh-editorial-price">
												{w.valorPago !== null
													? formatCurrency(w.valorPago)
													: "—"}
											</span>
										</div>
									</button>
								))}
							</div>
						</section>
					))}
				</div>
			)}
		</div>
	);

	const renderSubscriptionsPanel = () => (
		<div className="ivh-sc-progress-stack">
			<div className="ivh-kpi-strip">
				<div className="ivh-kpi-box">
					<span>{L("Assinaturas Ativas", "Active Subscriptions")}</span>
					<strong>{subSummary.activeCount}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Gasto Mensal Ativo", "Active Monthly Spend")}</span>
					<strong>{formatCurrency(subSummary.monthlyActiveSpend)}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Quitadas Recebendo", "Paid Off & Receiving")}</span>
					<strong>{subSummary.paidOffReceivingCount}</strong>
				</div>
				<div className="ivh-kpi-box">
					<span>{L("Volumes Recebidos (Ativas)", "Received Vols. (Active)")}</span>
					<strong>
						{subSummary.totalReceivedVolumes} / {subSummary.totalContractedVolumes}
					</strong>
				</div>
			</div>

			{subSummary.total === 0 ? (
				<div className="ivh-panel-box ivh-sc-card">
					<p className="ivh-sc-muted">
						{L(
							`Nenhuma nota encontrada em ${settings.subscriptionsFolder}/.`,
							`No subscription notes found in ${settings.subscriptionsFolder}/.`
						)}
					</p>
				</div>
			) : (
				<>
					{subSummary.activeItems.length > 0 ? (
						<div className="ivh-panel-box ivh-sc-card">
							<h3>📋 {L("Assinaturas Vigentes", "Active Subscriptions")}</h3>
							<div className="ivh-sub-grid">
								{subSummary.activeItems.map((sub) => (
									<div key={sub.filePath} className="ivh-sub-card">
										<div className="ivh-sub-top">
											{sub.coverUrl ? (
												<img
													src={sub.coverUrl}
													alt=""
													className="ivh-sub-thumb"
												/>
											) : null}
											<div className="ivh-sub-head-info">
												<strong>{sub.titulo}</strong>
												<div className="ivh-sub-badges">
													{sub.editora.map((ed) => (
														<span key={ed} className="ivh-neutral-pill">
															{ed}
														</span>
													))}
													<span className="ivh-neutral-pill">{sub.envio}</span>
													<span
														className={`ivh-badge ${
															sub.payment.isPaidOff
																? "ivh-badge-ok"
																: "ivh-badge-muted"
														}`}
													>
														{sub.payment.isPaidOff
															? `✅ ${L("Quitado", "Paid off")}`
															: `💳 ${sub.payment.label}`}
													</span>
												</div>
											</div>
										</div>

										<div className="ivh-sub-progress">
											<div className="ivh-goal-top">
												<span>
													{L("Volumes:", "Volumes:")} Vol.{" "}
													{sub.volumeInicial}–{sub.volumeFinal ?? "?"} (
													<strong>
														{sub.receivedCount}/{sub.totalContractedVolumes}
													</strong>
													)
												</span>
												<strong>{sub.progressPct}%</strong>
											</div>
											<div className="ivh-kpi-bar">
												<div
													className="ivh-kpi-bar-fill"
													style={{ width: `${sub.progressPct}%` }}
												/>
											</div>
										</div>

										<div className="ivh-sub-footer">
											<div className="ivh-sub-price">
												{sub.valorMensal ? (
													<span>
														<strong>{formatCurrency(sub.valorMensal)}</strong>
														/{L("mês", "mo")}
													</span>
												) : null}
												{sub.desconto ? (
													<span className="ivh-savings-text">
														{sub.desconto} OFF
													</span>
												) : null}
											</div>
											<div className="ivh-sub-actions">
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													disabled={busyPath === sub.filePath || sub.volumeRecebido <= 0}
													onClick={() => void handleSubStep(sub.filePath, -1)}
												>
													−1
												</button>
												<button
													type="button"
													className="ivh-btn ivh-btn-primary"
													disabled={busyPath === sub.filePath}
													onClick={() => void handleSubStep(sub.filePath, 1)}
												>
													+1 {L("Vol.", "Vol.")}
												</button>
											</div>
										</div>
									</div>
								))}
							</div>
						</div>
					) : null}

					{subSummary.archivedItems.length > 0 ? (
						<div className="ivh-panel-box ivh-sc-card">
							<h3>
								✅ {L("Assinaturas Concluídas / Anteriores", "Completed / Past Subscriptions")}{" "}
								({subSummary.archivedItems.length})
							</h3>
							<div className="ivh-track-list">
								{subSummary.archivedItems.map((sub) => (
									<div key={sub.filePath} className="ivh-track-row">
										<div className="ivh-track-main">
											{sub.coverUrl ? (
												<img
													src={sub.coverUrl}
													alt=""
													className="ivh-track-thumb"
												/>
											) : null}
											<div className="ivh-track-info">
												<strong>{sub.titulo}</strong>
												<div className="ivh-track-sub">
													<span className="ivh-badge ivh-badge-ok">
														{sub.status}
													</span>
													<span className="ivh-sc-muted">
														Vol. {sub.volumeInicial}–{sub.volumeFinal ?? "?"} ·{" "}
														{sub.receivedCount}/{sub.totalContractedVolumes}
													</span>
													{sub.valorTotal ? (
														<span className="ivh-sc-muted">
															{formatCurrency(sub.valorTotal)}
														</span>
													) : null}
												</div>
											</div>
										</div>
									</div>
								))}
							</div>
						</div>
					) : null}
				</>
			)}
		</div>
	);

	return (
		<div className="ivh-showcase">
			{/* Top Hero Banner + 4 Live Clickable KPIs */}
			<section className="ivh-sc-hero">
				{heroWork?.heroUrl || heroWork?.coverUrl ? (
					<img
						src={heroWork.heroUrl ?? heroWork.coverUrl ?? ""}
						alt=""
						className={`ivh-sc-hero-bg ${heroWork.heroUrl ? "is-hd" : "is-blur"}`}
					/>
				) : null}
				<div className="ivh-sc-hero-scrim" />

				<div className="ivh-sc-hero-content">
					<div className="ivh-sc-hero-left">
						{heroWork?.coverUrl ? (
							<img
								src={heroWork.coverUrl}
								alt={heroWork.titulo}
								className="ivh-sc-hero-poster"
								onClick={() => onSelectWork(heroWork)}
							/>
						) : null}

						<div className="ivh-sc-hero-info">
							<div className="ivh-sc-hero-eyebrow">
								{logistics.currentlyReading.length > 0
									? `📖 ${L("LENDO AGORA", "CURRENTLY READING")} (${safeHeroIdx + 1}/${heroPool.length})`
									: `✨ ${L("DESTAQUE DO ACERVO", "COLLECTION SPOTLIGHT")}`}
							</div>
							<h1 className="ivh-sc-hero-title">
								{heroWork ? heroWork.titulo : L("Bem-vindo ao Ink Vault", "Welcome to Ink Vault")}
							</h1>
							{heroWork ? (
								<>
									<div className="ivh-sc-hero-sub">
										{[
											...heroWork.allPublishers.slice(0, 2),
											heroWork.formato,
											heroWork.paginas
												? `${heroWork.paginaAtual} / ${heroWork.paginas} págs (${heroWork.readProgressPct}%)`
												: "",
										]
											.filter(Boolean)
											.join(" · ")}
									</div>
									{heroWork.paginas ? (
										<div className="ivh-kpi-bar ivh-sc-hero-bar">
											<div
												className="ivh-kpi-bar-fill"
												style={{ width: `${heroWork.readProgressPct}%` }}
											/>
										</div>
									) : null}
									<div className="ivh-sc-hero-actions">
										<button
											type="button"
											className="ivh-btn ivh-btn-primary"
											onClick={() => onSelectWork(heroWork)}
										>
											{L("Abrir ficha & registrar log", "Open & log reading")}
										</button>
										{heroPool.length > 1 ? (
											<div className="ivh-sc-hero-nav">
												<button
													type="button"
													className="ivh-hero-btn"
													onClick={() =>
														setHeroIdx(
															(i) => (i - 1 + heroPool.length) % heroPool.length
														)
													}
												>
													‹
												</button>
												<button
													type="button"
													className="ivh-hero-btn"
													onClick={() =>
														setHeroIdx((i) => (i + 1) % heroPool.length)
													}
												>
													›
												</button>
											</div>
										) : null}
									</div>
								</>
							) : (
								<button
									type="button"
									className="ivh-btn ivh-btn-primary"
									onClick={onGoLibrary}
								>
									{t("hub.phasePreview.goLibrary")}
								</button>
							)}
						</div>
					</div>

					{/* 4 Actionable KPI Tiles */}
					<div className="ivh-sc-hero-kpis">
						<button
							type="button"
							className="ivh-sc-kpi-tile"
							onClick={() => onLensChange("progress")}
						>
							<span>{L("Leitura no Mês", "Month Reading")}</span>
							<strong>{formatNumber(progress.monthPages)}p</strong>
							<small>
								{progress.monthTitles} {L("títulos", "titles")} ·{" "}
								{progress.goalMonthPagesPct}% {L("da meta", "of goal")}
							</small>
						</button>
						<button
							type="button"
							className="ivh-sc-kpi-tile"
							onClick={() => onLensChange("queue")}
						>
							<span>{L("Fila de Leitura", "Reading Queue")}</span>
							<strong>{logistics.readingQueue.length}</strong>
							<small>
								{logistics.upcomingReleases.length} {L("próximos lançamentos", "upcoming")}
							</small>
						</button>
						<button
							type="button"
							className="ivh-sc-kpi-tile"
							onClick={() => onLensChange("tracking")}
						>
							<span>{L("Rastreio & Wishlist", "Tracking & Wishlist")}</span>
							<strong>{logistics.trackingItems.length}</strong>
							<small>
								{logistics.inTransitCount} {L("trânsito", "transit")} ·{" "}
								{logistics.preOrderCount} {L("pré-venda", "pre-order")} ·{" "}
								{logistics.wishlistAll.length} wishlist
							</small>
						</button>
						<button
							type="button"
							className="ivh-sc-kpi-tile"
							onClick={() => onLensChange("subscriptions")}
						>
							<span>{L("Assinaturas", "Subscriptions")}</span>
							<strong>{subSummary.activeCount}</strong>
							<small>
								{formatCurrency(subSummary.monthlyActiveSpend)}/{L("mês", "mo")} ·{" "}
								{subSummary.totalReceivedVolumes}/{subSummary.totalContractedVolumes} vols
							</small>
						</button>
					</div>
				</div>
			</section>

			{/* 8 Dedicated Showcase Sub-Tabs (1:1 with user's pinned panels) */}
			<nav className="ivh-sc-lenses" role="tablist">
				{lensItems.map(({ id, count }) => (
					<button
						key={id}
						type="button"
						role="tab"
						aria-selected={activeLens === id}
						className={`ivh-sc-lens-btn ${activeLens === id ? "is-active" : ""}`}
						onClick={() => onLensChange(id)}
					>
						<span>{t(`showcase.lens.${id}` as const)}</span>
						{count !== undefined && count > 0 ? (
							<span className="ivh-sc-lens-count">{count}</span>
						) : null}
					</button>
				))}
			</nav>

			{/* LENS 1: OVERVIEW */}
			{activeLens === "overview" ? (
				<div className="ivh-sc-sections">
					{renderProgressWidgets(true)}

					{/* Currently Reading — Full-width responsive multi-column capsule shelf */}
					<div className="ivh-panel-box ivh-sc-card">
						<div className="ivh-sc-card-head">
							<div className="ivh-reading-head-title">
								<h3>
									📖 {L("Lendo Agora", "Currently Reading")} (
									{logistics.currentlyReading.length})
								</h3>
								{logistics.currentlyReading.length > 0 ? (() => {
									const activeCount = logistics.currentlyReading.filter(
										(w) => w.paginaAtual > 0
									).length;
									const queuedCount = logistics.currentlyReading.length - activeCount;
									return (
										<span className="ivh-sc-muted ivh-reading-head-sub">
											{activeCount > 0 && queuedCount > 0
												? L(
														`${activeCount} em andamento · ${queuedCount} na pilha atual`,
														`${activeCount} in progress · ${queuedCount} in active pile`
													)
												: activeCount > 0
													? L(`${activeCount} em andamento`, `${activeCount} in progress`)
													: L(`${queuedCount} na pilha atual`, `${queuedCount} in active pile`)}
										</span>
									);
								})() : null}
							</div>
						</div>
						{logistics.currentlyReading.length === 0 ? (
							<p className="ivh-sc-muted">
								{L("Nenhuma obra em andamento no momento.", "Nothing being read right now.")}
							</p>
						) : (
							<div className="ivh-reading-capsules">
								{logistics.currentlyReading.map((w) => {
									const hasStarted = w.paginaAtual > 0;
									return (
										<button
											key={w.filePath}
											type="button"
											className={`ivh-capsule ${hasStarted ? "is-in-progress" : "is-queued"}`}
											title={w.titulo}
											onClick={() => onSelectWork(w)}
										>
											{w.coverUrl ? (
												<img src={w.coverUrl} alt="" className="ivh-capsule-bg" />
											) : null}
											<div className="ivh-capsule-scrim" />
											{w.coverUrl ? (
												<img src={w.coverUrl} alt="" className="ivh-capsule-poster" />
											) : (
												<div className="ivh-capsule-poster ivh-cover-fallback">
													{w.titulo.slice(0, 2).toUpperCase()}
												</div>
											)}
											<div className="ivh-capsule-info">
												<strong>{w.titulo}</strong>
												<span>
													{hasStarted && w.paginas
														? `${w.paginaAtual} / ${w.paginas} págs · ${w.readProgressPct}%`
														: w.paginas
															? `${L("Na pilha", "In pile")} · ${w.paginas} págs`
															: w.allPublishers.join(" · ") || L("Na pilha", "In pile")}
												</span>
												{hasStarted && w.paginas ? (
													<div className="ivh-kpi-bar">
														<div
															className="ivh-kpi-bar-fill"
															style={{ width: `${w.readProgressPct}%` }}
														/>
													</div>
												) : null}
											</div>
										</button>
									);
								})}
							</div>
						)}
					</div>

					{/* Reading Queue TBR + Random Picker (Full-width balanced strip) */}
					<div className="ivh-panel-box ivh-sc-card">
						<div className="ivh-sc-card-head">
							<h3>
								📚 {L("Fila de Leitura (Na Estante)", "Reading Queue (Owned)")} (
								{logistics.readingQueue.length})
							</h3>
							<div className="ivh-sc-head-actions">
								<button
									type="button"
									className="ivh-btn ivh-btn-primary"
									disabled={logistics.readingQueue.length === 0}
									onClick={handlePickRandom}
								>
									🎲 {L("Sortear", "Pick random")}
								</button>
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle"
									onClick={() => onLensChange("queue")}
								>
									{L("Ver fila", "See all")}
								</button>
							</div>
						</div>

						{pickedTbr ? (
							<div className="ivh-tbr-spotlight">
								{pickedTbr.coverUrl ? (
									<img src={pickedTbr.coverUrl} alt="" />
								) : null}
								<div>
									<span className="ivh-panel-kicker">
										🎲 {L("PRÓXIMA LEITURA SORTEADA", "RANDOM PICK")}
									</span>
									<strong>{pickedTbr.titulo}</strong>
									<span className="ivh-sc-muted">
										{[
											...pickedTbr.allPublishers.slice(0, 2),
											pickedTbr.paginas ? `${pickedTbr.paginas}p` : "",
										]
											.filter(Boolean)
											.join(" · ")}
									</span>
								</div>
								<button
									type="button"
									className="ivh-btn ivh-btn-primary"
									onClick={() => onSelectWork(pickedTbr)}
								>
									{L("Abrir", "Open")}
								</button>
							</div>
						) : null}

						<div className="ivh-mini-cover-row">
							{logistics.readingQueue.slice(0, 10).map((w) => (
								<button
									key={w.filePath}
									type="button"
									className="ivh-mini-work-pill"
									title={w.titulo}
									onClick={() => onSelectWork(w)}
								>
									{w.coverUrl ? <img src={w.coverUrl} alt="" /> : null}
									<div>
										<strong>{w.titulo}</strong>
										<span>{w.paginas ? `${w.paginas}p` : w.formato}</span>
									</div>
								</button>
							))}
						</div>
					</div>

					{/* Dual Radar: Tracking + Upcoming Releases */}
					<div className="ivh-sc-dual-grid">
						<div className="ivh-panel-box ivh-sc-card">
							<div className="ivh-sc-card-head">
								<h3>
									📦 {L("Rastreio (Trânsito & Pré-Venda)", "Tracking & Pre-Orders")} (
									{logistics.trackingItems.length})
								</h3>
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle"
									onClick={() => onLensChange("tracking")}
								>
									{L("Ver rastreio", "See tracking")}
								</button>
							</div>
							{renderTrackingTable(5)}
						</div>

						<div className="ivh-panel-box ivh-sc-card">
							<div className="ivh-sc-card-head">
								<h3>
									📅 {L("Próximos Lançamentos", "Upcoming Releases")} (
									{logistics.upcomingReleases.length})
								</h3>
								<button
									type="button"
									className="ivh-btn ivh-btn-subtle"
									onClick={() => onLensChange("releases")}
								>
									{L("Ver publicações", "See all")}
								</button>
							</div>
							{logistics.upcomingReleases.length === 0 ? (
								<p className="ivh-sc-muted">
									{L("Nenhum lançamento futuro cadastrado.", "No upcoming releases.")}
								</p>
							) : (
								<div className="ivh-track-list">
									{logistics.upcomingReleases.slice(0, 5).map((w) => (
										<div
											key={w.filePath}
											className="ivh-track-row is-clickable"
											onClick={() => onSelectWork(w)}
										>
											<div className="ivh-track-main">
												{w.coverUrl ? (
													<img
														src={w.coverUrl}
														alt=""
														className="ivh-track-thumb"
													/>
												) : null}
												<div className="ivh-track-info">
													<strong>{w.titulo}</strong>
													<div className="ivh-track-sub">
														<span>📅 {formatNumericDate(w.dataPublicacao, locale)}</span>
														<span className="ivh-neutral-pill">
															{getOwnershipLabel(w.posse)}
														</span>
													</div>
												</div>
											</div>
										</div>
									))}
								</div>
							)}
						</div>
					</div>

					{/* Heatmap always last at the bottom */}
					{renderHeatmapCard()}
				</div>
			) : null}

			{/* LENS 2: PAINEL DE PROGRESSO DE LEITURA */}
			{activeLens === "progress" ? renderProgressWidgets(false) : null}

			{/* LENS 3: FILA DE LEITURA */}
			{activeLens === "queue" ? (
				<div className="ivh-sc-sections">
					<div className="ivh-panel-box ivh-sc-card">
						<div className="ivh-sc-card-head">
							<h3>
								📚 {L("Fila de Leitura (Na Estante e Não Lidos)", "Reading Queue (Owned & Unread)")}{" "}
								({logistics.readingQueue.length})
							</h3>
							<button
								type="button"
								className="ivh-btn ivh-btn-primary"
								disabled={logistics.readingQueue.length === 0}
								onClick={handlePickRandom}
							>
								🎲 {L("Sortear próxima leitura", "Pick random read")}
							</button>
						</div>

						{pickedTbr ? (
							<div className="ivh-tbr-spotlight">
								{pickedTbr.coverUrl ? <img src={pickedTbr.coverUrl} alt="" /> : null}
								<div>
									<span className="ivh-panel-kicker">
										🎲 {L("SUGESTÃO SORTEADA", "RANDOM PICK")}
									</span>
									<strong>{pickedTbr.titulo}</strong>
									<span className="ivh-sc-muted">
										{pickedTbr.allPublishers.join(" · ")}
									</span>
								</div>
								<button
									type="button"
									className="ivh-btn ivh-btn-primary"
									onClick={() => onSelectWork(pickedTbr)}
								>
									{L("Abrir ficha", "Open")}
								</button>
							</div>
						) : null}

						<div className="ivh-editorial-grid">
							{logistics.readingQueue.map((w) => (
								<button
									key={w.filePath}
									type="button"
									className="ivh-editorial-card"
									onClick={() => onSelectWork(w)}
								>
									<div className="ivh-editorial-cover">
										{w.coverUrl ? (
											<img src={w.coverUrl} alt={w.titulo} loading="lazy" />
										) : (
											<div className="ivh-cover-fallback">{w.titulo}</div>
										)}
									</div>
									<div className="ivh-editorial-body">
										<strong title={w.titulo}>{w.titulo}</strong>
										<span className="ivh-editorial-date">
											{[
												w.paginas ? `${w.paginas}p` : "",
												w.allPublishers[0] ?? w.formato,
											]
												.filter(Boolean)
												.join(" · ")}
										</span>
									</div>
								</button>
							))}
						</div>
					</div>
				</div>
			) : null}

			{/* LENS 4: DATA DE PUBLICAÇÃO (DEDICADA, TODOS OS ANOS OU ANO ESPECÍFICO) */}
			{activeLens === "releases" ? renderReleasesLens() : null}

			{/* LENS 5: HISTÓRICO DE COMPRA (DEDICADA, TODOS OS ANOS OU ANO ESPECÍFICO) */}
			{activeLens === "purchases" ? renderPurchasesLens() : null}

			{/* LENS 6: RASTREIO (DEDICADA) */}
			{activeLens === "tracking" ? (
				<div className="ivh-sc-sections">
					<div className="ivh-kpi-strip">
						<div className="ivh-kpi-box">
							<span>{L("Total em Acompanhamento", "Total Tracked")}</span>
							<strong>{logistics.trackingItems.length}</strong>
						</div>
						<div className="ivh-kpi-box">
							<span>{L("Em Trânsito", "In Transit")}</span>
							<strong>{logistics.inTransitCount}</strong>
						</div>
						<div className="ivh-kpi-box">
							<span>{L("Pré-Venda", "Pre-Order")}</span>
							<strong>{logistics.preOrderCount}</strong>
						</div>
						<div className="ivh-kpi-box">
							<span>{L("Já Lançaram (Pré-Venda)", "Released Pre-Orders")}</span>
							<strong>
								{
									logistics.trackingItems.filter(
										(x) => x.work.posse === "Pré-Venda" && x.isOverdueRelease
									).length
								}
							</strong>
						</div>
					</div>

					<div className="ivh-panel-box ivh-sc-card">
						<h3>
							📦 {L("Rastreio de Encomendas & Pré-Vendas", "Order Tracking & Pre-Orders")} (
							{logistics.trackingItems.length})
						</h3>
						{renderTrackingTable()}
					</div>
				</div>
			) : null}

			{/* LENS 7: WISHLIST (DEDICADA) */}
			{activeLens === "wishlist" ? (
				<div className="ivh-sc-sections">
					<div className="ivh-panel-box ivh-sc-card">
						<div className="ivh-sc-card-head">
							<h3>
								🛒 Wishlist ({logistics.wishlistAll.length})
							</h3>
							<div className="ivh-chip-wrap">
								{(
									[
										["all", L("Todos", "All"), logistics.wishlistAll.length],
										["released", L("Já Lançaram", "Released"), logistics.wishlistReleased.length],
										["planned", L("Planejamento", "Planned"), logistics.wishlistAll.length],
										["promo", L("Em Promoção", "On-Sale Watch"), logistics.wishlistPromo.length],
										["subscription", L("Assinaturas", "Subscriptions"), logistics.wishlistSubscription.length],
									] as Array<[WishlistRecorte, string, number]>
								).map(([id, label, cnt]) => (
									<button
										key={id}
										type="button"
										className={`ivh-chip ${wishlistTab === id ? "is-active" : ""}`}
										onClick={() => setWishlistTab(id)}
									>
										{label} ({cnt})
									</button>
								))}
							</div>
						</div>

						{wishlistTab === "planned" ? (
							<div className="ivh-month-history-list">
								{logistics.wishlistPlanned.map((grp) => (
									<div key={grp.period} className="ivh-month-group">
										<div className="ivh-month-group-head">
											<strong>{grp.period}</strong>
											<span className="ivh-sc-muted">
												{grp.works.length} {L("item(ns)", "item(s)")}
											</span>
										</div>
										<div className="ivh-editorial-grid">
											{grp.works.map((w) => (
												<button
													key={w.filePath}
													type="button"
													className="ivh-editorial-card"
													onClick={() => onSelectWork(w)}
												>
													<div className="ivh-editorial-cover">
														{w.coverUrl ? (
															<img src={w.coverUrl} alt={w.titulo} loading="lazy" />
														) : (
															<div className="ivh-cover-fallback">{w.titulo}</div>
														)}
													</div>
													<div className="ivh-editorial-body">
														<strong title={w.titulo}>{w.titulo}</strong>
														<span className="ivh-editorial-date">
															{w.dataPublicacao
																? formatNumericDate(w.dataPublicacao, locale)
																: "—"}
														</span>
													</div>
												</button>
											))}
										</div>
									</div>
								))}
							</div>
						) : (
							<div className="ivh-editorial-grid">
								{(wishlistTab === "released"
									? logistics.wishlistReleased
									: wishlistTab === "promo"
										? logistics.wishlistPromo
										: wishlistTab === "subscription"
											? logistics.wishlistSubscription
											: logistics.wishlistAll
								).map((w) => (
									<button
										key={w.filePath}
										type="button"
										className="ivh-editorial-card"
										onClick={() => onSelectWork(w)}
									>
										<div className="ivh-editorial-cover">
											{w.coverUrl ? (
												<img src={w.coverUrl} alt={w.titulo} loading="lazy" />
											) : (
												<div className="ivh-cover-fallback">{w.titulo}</div>
											)}
										</div>
										<div className="ivh-editorial-body">
											<strong title={w.titulo}>{w.titulo}</strong>
											<span className="ivh-editorial-date">
												{w.dataPublicacao
													? formatNumericDate(w.dataPublicacao, locale)
													: "—"}
											</span>
											{w.valorCapa || w.valorPago ? (
												<span className="ivh-editorial-price">
													{formatCurrency(w.valorPago ?? w.valorCapa ?? 0)}
												</span>
											) : null}
										</div>
									</button>
								))}
							</div>
						)}
					</div>
				</div>
			) : null}

			{/* LENS 8: PAINEL DE ASSINATURAS (DEDICADA) */}
			{activeLens === "subscriptions" ? renderSubscriptionsPanel() : null}
		</div>
	);
};
