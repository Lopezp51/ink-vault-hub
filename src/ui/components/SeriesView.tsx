import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import { WORK_TYPES } from "../../data/publishersAndTypes";
import { buildSagaGroups, buildSeriesGroups, type VolumeSlot } from "../../data/seriesTracker";
import { getSeriesBannerForName } from "../../data/seriesBanners";
import type { SeriesBannerConfig, SeriesModeId, WorkRecord, WorkTypeId } from "../../types/work";

type SeriesFilterId = "all" | "gaps" | "reading" | "complete";
type SeriesSortId = "volumes" | "gaps" | "readPct" | "title";

interface SeriesViewProps {
	works: WorkRecord[];
	seriesBanners?: Record<string, SeriesBannerConfig>;
	resolveBannerUrl?: (path: string) => string | null;
	onSelectWork: (work: WorkRecord) => void;
	onEditSeriesBanner?: (seriesName: string) => void;
	onOpenSeriesInLibrary: (seriesName: string) => void;
	onOpenSagaInLibrary: (sagaName: string) => void;
}

export const SeriesView: React.FC<SeriesViewProps> = ({
	works,
	seriesBanners,
	resolveBannerUrl,
	onSelectWork,
	onEditSeriesBanner,
	onOpenSeriesInLibrary,
	onOpenSagaInLibrary,
}) => {
	const { t, L, getWorkTypeLabel } = useI18n();
	const [mode, setMode] = useState<SeriesModeId>("series");
	const [search, setSearch] = useState("");
	const [workType, setWorkType] = useState<WorkTypeId>("all");
	const [publisher, setPublisher] = useState<string | null>(null);
	const [filter, setFilter] = useState<SeriesFilterId>("all");
	const [sort, setSort] = useState<SeriesSortId>("volumes");

	const seriesGroups = useMemo(() => buildSeriesGroups(works), [works]);
	const sagaGroups = useMemo(() => buildSagaGroups(works), [works]);

	// Level 1 counts (Work Types) for current mode
	const typeCounts = useMemo(() => {
		const counts: Record<WorkTypeId, number> = {
			all: 0,
			hq: 0,
			manga: 0,
			livro: 0,
			"light-novel": 0,
			"graphic-novel": 0,
			artbook: 0,
		};
		if (mode === "series") {
			counts.all = seriesGroups.length;
			for (const g of seriesGroups) {
				counts[g.workTypeId] = (counts[g.workTypeId] ?? 0) + 1;
			}
		} else {
			counts.all = sagaGroups.length;
			for (const s of sagaGroups) {
				const seen = new Set(s.works.map((w) => w.workTypeId));
				for (const wt of seen) {
					counts[wt] = (counts[wt] ?? 0) + 1;
				}
			}
		}
		return counts;
	}, [mode, seriesGroups, sagaGroups]);

	// Level 2 counts (Publishers / Imprints) scoped to selected Work Type
	const publisherCounts = useMemo(() => {
		const map = new Map<string, number>();
		if (mode === "series") {
			for (const g of seriesGroups) {
				if (workType !== "all" && g.workTypeId !== workType) continue;
				for (const pub of g.publishers) {
					map.set(pub, (map.get(pub) ?? 0) + 1);
				}
			}
		} else {
			for (const s of sagaGroups) {
				if (workType !== "all" && !s.works.some((w) => w.workTypeId === workType)) continue;
				for (const pub of s.publishers) {
					map.set(pub, (map.get(pub) ?? 0) + 1);
				}
			}
		}
		return [...map.entries()]
			.map(([name, count]) => ({ name, count }))
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
	}, [mode, seriesGroups, sagaGroups, workType]);

	const visibleTypes = useMemo(
		() => WORK_TYPES.filter((wt) => wt.id === "all" || (typeCounts[wt.id] ?? 0) > 0),
		[typeCounts]
	);

	const visibleSeries = useMemo(() => {
		const q = search.trim().toLowerCase();
		const list = seriesGroups.filter((g) => {
			if (workType !== "all" && g.workTypeId !== workType) return false;
			if (publisher && !g.publishers.includes(publisher)) return false;
			if (
				q &&
				!g.name.toLowerCase().includes(q) &&
				!g.publishers.some((p) => p.toLowerCase().includes(q))
			) {
				return false;
			}
			if (filter === "gaps" && !g.hasGaps) return false;
			if (filter === "reading" && (g.readPct === 0 || g.isCompleteRead)) return false;
			if (filter === "complete" && !g.isCompleteRead) return false;
			return true;
		});

		return [...list].sort((a, b) => {
			if (sort === "gaps")
				return b.missingVolumes.length - a.missingVolumes.length || b.works.length - a.works.length;
			if (sort === "readPct") return b.readPct - a.readPct || b.works.length - a.works.length;
			if (sort === "title") return a.name.localeCompare(b.name, "pt-BR");
			return b.works.length - a.works.length || a.name.localeCompare(b.name, "pt-BR");
		});
	}, [seriesGroups, workType, publisher, search, filter, sort]);

	const visibleSagas = useMemo(() => {
		const q = search.trim().toLowerCase();
		return sagaGroups.filter((g) => {
			if (workType !== "all" && !g.works.some((w) => w.workTypeId === workType)) return false;
			if (publisher && !g.publishers.includes(publisher)) return false;
			if (
				q &&
				!g.name.toLowerCase().includes(q) &&
				!g.publishers.some((p) => p.toLowerCase().includes(q))
			) {
				return false;
			}
			return true;
		});
	}, [sagaGroups, workType, publisher, search]);

	const slotTitle = (slot: VolumeSlot): string => {
		const base = `Vol. ${slot.number}`;
		if (slot.status === "missing") return `${base} — ${L("Faltando (buraco)", "Missing gap")}`;
		const statusLabel =
			slot.status === "read"
				? L("Lido", "Read")
				: slot.status === "reading"
					? L("Lendo", "Reading")
					: slot.status === "owned"
						? L("Na Estante", "Owned")
						: slot.status === "transit"
							? L("Em Trânsito", "In Transit")
							: slot.status === "preorder"
								? L("Pré-Venda", "Pre-Order")
								: "Wishlist";
		const title = slot.work ? ` · ${slot.work.titulo}` : "";
		return `${base} (${statusLabel})${title}`;
	};

	const totalGapsCount = useMemo(
		() =>
			seriesGroups.filter((g) => {
				if (workType !== "all" && g.workTypeId !== workType) return false;
				if (publisher && !g.publishers.includes(publisher)) return false;
				return g.hasGaps;
			}).length,
		[seriesGroups, workType, publisher]
	);

	const hasFilters = Boolean(search.trim() || workType !== "all" || publisher || filter !== "all");

	return (
		<div className="ivh-series-view">
			<div className="ivh-series-toolbar">
				<div className="ivh-view-switch" role="tablist">
					<button
						type="button"
						role="tab"
						aria-selected={mode === "series"}
						className={`ivh-seg-btn ${mode === "series" ? "is-active" : ""}`}
						onClick={() => setMode("series")}
					>
						{t("series.mode.series")} ({seriesGroups.length})
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={mode === "sagas"}
						className={`ivh-seg-btn ${mode === "sagas" ? "is-active" : ""}`}
						onClick={() => setMode("sagas")}
					>
						{t("series.mode.sagas")} ({sagaGroups.length})
					</button>
				</div>

				<input
					type="text"
					className="ivh-search-input ivh-series-search"
					value={search}
					placeholder={
						mode === "series"
							? L("Buscar série ou editora...", "Search series or publisher...")
							: L("Buscar saga ou universo...", "Search saga or universe...")
					}
					onChange={(e) => setSearch(e.target.value)}
				/>

				{mode === "series" ? (
					<div className="ivh-series-controls">
						<div className="ivh-chip-wrap">
							{(["all", "gaps", "reading", "complete"] as SeriesFilterId[]).map((f) => (
								<button
									key={f}
									type="button"
									className={`ivh-chip ${filter === f ? "is-active" : ""}`}
									onClick={() => setFilter(f)}
								>
									{t(`series.filter.${f}` as const)}
									{f === "gaps" && totalGapsCount > 0 ? ` (${totalGapsCount})` : ""}
								</button>
							))}
						</div>

						<select
							className="ivh-select"
							value={sort}
							onChange={(e) => setSort(e.target.value as SeriesSortId)}
						>
							<option value="volumes">{t("series.sort.volumes")}</option>
							<option value="gaps">{t("series.sort.gaps")}</option>
							<option value="readPct">{t("series.sort.readPct")}</option>
							<option value="title">{t("series.sort.title")}</option>
						</select>
					</div>
				) : null}
			</div>

			{/* 2-Level Filter Dock: Work Type -> Publisher/Imprint (DC, Marvel, Mangás, Panini, JBC...) */}
			<div className="ivh-series-docks">
				<div className="ivh-dock-row">
					{visibleTypes.map((wt) => (
						<button
							key={wt.id}
							type="button"
							className={`ivh-dock-pill ${workType === wt.id ? "is-active" : ""}`}
							onClick={() => {
								setWorkType(wt.id);
								setPublisher(null);
							}}
						>
							<span>{getWorkTypeLabel(wt.id)}</span>
							<span className="ivh-dock-count">{typeCounts[wt.id] ?? 0}</span>
						</button>
					))}
					{hasFilters ? (
						<button
							type="button"
							className="ivh-clear-btn ivh-series-clear-inline"
							onClick={() => {
								setSearch("");
								setWorkType("all");
								setPublisher(null);
								setFilter("all");
							}}
						>
							{t("hub.clearFilters")}
						</button>
					) : null}
				</div>

				{publisherCounts.length > 0 ? (
					<div className="ivh-subdock-row">
						<button
							type="button"
							className={`ivh-sub-pill ${!publisher ? "is-active" : ""}`}
							onClick={() => setPublisher(null)}
						>
							{t("hub.filter.all")}
						</button>
						{publisherCounts.slice(0, 18).map((pub) => (
							<button
								key={pub.name}
								type="button"
								className={`ivh-sub-pill ${publisher === pub.name ? "is-active" : ""}`}
								onClick={() =>
									setPublisher(publisher === pub.name ? null : pub.name)
								}
							>
								<span>{pub.name}</span>
								<span className="ivh-sub-count">{pub.count}</span>
							</button>
						))}
					</div>
				) : null}
			</div>

			{mode === "series" ? (
				<>
					<div className="ivh-slot-legend">
						<span>
							<i className="ivh-slot-dot is-read" /> {L("Lido", "Read")}
						</span>
						<span>
							<i className="ivh-slot-dot is-reading" /> {L("Lendo", "Reading")}
						</span>
						<span>
							<i className="ivh-slot-dot is-owned" /> {L("Na Estante", "Owned")}
						</span>
						<span>
							<i className="ivh-slot-dot is-transit" /> {L("Trânsito", "Transit")}
						</span>
						<span>
							<i className="ivh-slot-dot is-preorder" /> {L("Pré-Venda", "Pre-Order")}
						</span>
						<span>
							<i className="ivh-slot-dot is-wishlist" /> Wishlist
						</span>
						<span>
							<i className="ivh-slot-dot is-missing" /> {L("Buraco (faltando)", "Missing")}
						</span>
						<span className="ivh-series-shown-count">
							{visibleSeries.length}{" "}
							{visibleSeries.length === 1 ? L("série", "series") : L("séries", "series")}
						</span>
					</div>

					<div className="ivh-series-grid">
						{visibleSeries.map((g) => {
							const bannerCfg = getSeriesBannerForName(g.name, seriesBanners);
							const bannerUrl =
								bannerCfg && resolveBannerUrl ? resolveBannerUrl(bannerCfg.hero) : null;
							return (
							<article key={g.key} className="ivh-series-card">
								{bannerUrl ? (
									<div className="ivh-series-card-banner">
										<img
											src={bannerUrl}
											alt=""
											style={{
												objectPosition: `center ${bannerCfg?.heroPosition ?? 50}%`,
											}}
											loading="lazy"
										/>
									</div>
								) : null}
								<div className="ivh-series-card-top">
									{g.coverUrl ? (
										<img src={g.coverUrl} alt={g.name} className="ivh-series-cover" />
									) : (
										<div className="ivh-series-cover ivh-cover-fallback">
											{g.name.slice(0, 2).toUpperCase()}
										</div>
									)}

									<div className="ivh-series-meta">
										<div className="ivh-series-title-row">
											<h3>{g.name}</h3>
											{g.avgRating !== null ? (
												<span className="ivh-star-pill">★ {g.avgRating}</span>
											) : null}
										</div>

										<div className="ivh-series-sub">
											{g.publishers.slice(0, 2).join(" · ")}
											{g.hasGaps ? (
												<span className="ivh-gap-badge">
													{L(
														`Faltam ${g.missingVolumes.length} vol(s)`,
														`${g.missingVolumes.length} missing`
													)}
												</span>
											) : g.isCompleteOwned ? (
												<span className="ivh-badge ivh-badge-ok">
													✓ {L("Sem buracos", "No gaps")}
												</span>
											) : null}
										</div>

										<div className="ivh-series-bars">
											<div className="ivh-goal-item">
												<div className="ivh-goal-top">
													<span>{L("Posse", "Owned")}</span>
													<strong>
														{g.ownedCount}/{g.totalKnownVolumes} ({g.ownedPct}%)
													</strong>
												</div>
												<div className="ivh-kpi-bar">
													<div
														className="ivh-kpi-bar-fill"
														style={{ width: `${g.ownedPct}%` }}
													/>
												</div>
											</div>
											<div className="ivh-goal-item">
												<div className="ivh-goal-top">
													<span>{L("Leitura", "Read")}</span>
													<strong>
														{g.readCount}/{g.totalKnownVolumes} ({g.readPct}%)
													</strong>
												</div>
												<div className="ivh-kpi-bar">
													<div
														className="ivh-kpi-bar-fill is-green"
														style={{ width: `${g.readPct}%` }}
													/>
												</div>
											</div>
										</div>
									</div>
								</div>

								{/* Visual 1..N Volume Slots (Gap Detector) */}
								{g.slots.length > 0 ? (
									<div className="ivh-volume-slots">
										{g.slots.map((slot) => (
											<button
												key={slot.number}
												type="button"
												disabled={!slot.work}
												className={`ivh-vol-slot is-${slot.status} ${
													slot.coveredByRange ? "is-range" : ""
												}`}
												title={slotTitle(slot)}
												onClick={() => slot.work && onSelectWork(slot.work)}
											>
												{slot.number}
											</button>
										))}
									</div>
								) : null}

								<div className="ivh-series-footer">
									<span className="ivh-sc-muted">
										{g.works.length}{" "}
										{g.works.length === 1
											? L("nota vinculada", "linked note")
											: L("notas vinculadas", "linked notes")}
									</span>
									<div className="ivh-series-footer-actions">
										{onEditSeriesBanner ? (
											<button
												type="button"
												className="ivh-btn ivh-btn-subtle"
												onClick={() => onEditSeriesBanner(g.name)}
												title={L("Definir banner da série", "Set series banner")}
											>
												🖼️ Banner
											</button>
										) : null}
										<button
											type="button"
											className="ivh-btn ivh-btn-subtle"
											onClick={() => onOpenSeriesInLibrary(g.name)}
										>
											{L("Ver na Biblioteca", "Open in Library")} ↗
										</button>
									</div>
								</div>
							</article>
							);
						})}
					</div>
				</>
			) : (
				<div className="ivh-saga-grid">
					{visibleSagas.map((saga) => (
						<article
							key={saga.key}
							className="ivh-saga-card"
							role="button"
							tabIndex={0}
							onClick={() => onOpenSagaInLibrary(saga.name)}
							onKeyDown={(e) => {
								if (e.key === "Enter" || e.key === " ") {
									e.preventDefault();
									onOpenSagaInLibrary(saga.name);
								}
							}}
						>
							<div className="ivh-saga-mosaic">
								{saga.covers.length > 0 ? (
									saga.covers.map((url, idx) => (
										<img key={`${url}-${idx}`} src={url} alt="" loading="lazy" />
									))
								) : (
									<div className="ivh-cover-fallback">{saga.name}</div>
								)}
							</div>
							<div className="ivh-saga-body">
								<div className="ivh-series-title-row">
									<h3>#{saga.name}</h3>
									{saga.avgRating !== null ? (
										<span className="ivh-star-pill">★ {saga.avgRating}</span>
									) : null}
								</div>
								<div className="ivh-sc-muted">
									{saga.totalCount} {L("edições", "editions")} ·{" "}
									{saga.publishers.slice(0, 2).join(" · ")}
								</div>
								<div className="ivh-series-bars">
									<div className="ivh-goal-item">
										<div className="ivh-goal-top">
											<span>{L("Posse", "Owned")}</span>
											<strong>
												{saga.ownedCount}/{saga.totalCount} ({saga.ownedPct}%)
											</strong>
										</div>
										<div className="ivh-kpi-bar">
											<div
												className="ivh-kpi-bar-fill"
												style={{ width: `${saga.ownedPct}%` }}
											/>
										</div>
									</div>
									<div className="ivh-goal-item">
										<div className="ivh-goal-top">
											<span>{L("Leitura", "Read")}</span>
											<strong>
												{saga.readCount}/{saga.totalCount} ({saga.readPct}%)
											</strong>
										</div>
										<div className="ivh-kpi-bar">
											<div
												className="ivh-kpi-bar-fill is-green"
												style={{ width: `${saga.readPct}%` }}
											/>
										</div>
									</div>
								</div>
							</div>
						</article>
					))}
				</div>
			)}
		</div>
	);
};
