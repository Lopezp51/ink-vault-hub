import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import { WORK_TYPES } from "../../data/publishersAndTypes";
import { buildSagaGroups, buildSeriesGroups, type VolumeSlot } from "../../data/seriesTracker";
import { getSeriesBannerForName } from "../../data/seriesBanners";
import { buildCharacterGroups, parseCharacterVariantSyntax } from "../../data/characters";
import { getGraphPresetDefinitions } from "../../data/graphPresets";
import type {
	CharacterEditableFields,
	CharacterRecord,
	GraphPresetId,
	SeriesBannerConfig,
	SeriesModeId,
	WorkRecord,
	WorkTypeId,
} from "../../types/work";

type SeriesFilterId = "all" | "gaps" | "reading" | "complete";
type SeriesSortId = "volumes" | "gaps" | "readPct" | "title";

interface SeriesViewProps {
	works: WorkRecord[];
	characters?: CharacterRecord[];
	seriesBanners?: Record<string, SeriesBannerConfig>;
	hiddenSeries?: string[];
	resolveBannerUrl?: (path: string) => string | null;
	onSelectWork: (work: WorkRecord) => void;
	onEditSeriesBanner?: (seriesName: string) => void;
	onToggleHideSeries?: (seriesKey: string, seriesName: string) => void;
	onOpenSeriesInLibrary: (seriesName: string) => void;
	onOpenSagaInLibrary: (sagaName: string) => void;
	onOpenCharacterInLibrary?: (characterName: string, includeVariants: boolean) => void;
	onSaveCharacter?: (fields: CharacterEditableFields, existingPath?: string) => Promise<void>;
	onOpenNote?: (filePath: string) => void;
	onApplyGraphPreset?: (presetId: GraphPresetId) => Promise<void>;
}

export const SeriesView: React.FC<SeriesViewProps> = ({
	works,
	characters = [],
	seriesBanners,
	hiddenSeries = [],
	resolveBannerUrl,
	onSelectWork,
	onEditSeriesBanner,
	onToggleHideSeries,
	onOpenSeriesInLibrary,
	onOpenSagaInLibrary,
	onOpenCharacterInLibrary,
	onSaveCharacter,
	onOpenNote,
	onApplyGraphPreset,
}) => {
	const { t, L, locale, getWorkTypeLabel } = useI18n();
	const [mode, setMode] = useState<SeriesModeId>("series");
	const [search, setSearch] = useState("");
	const [workType, setWorkType] = useState<WorkTypeId>("all");
	const [publisher, setPublisher] = useState<string | null>(null);
	const [filter, setFilter] = useState<SeriesFilterId>("all");
	const [sort, setSort] = useState<SeriesSortId>("volumes");
	const [showSingleWorks, setShowSingleWorks] = useState(false);
	const [showHiddenOnly, setShowHiddenOnly] = useState(false);

	// Character creator / editor & Graph preset drawer states
	const [showCharEditor, setShowCharEditor] = useState(false);
	const [editingCharPath, setEditingCharPath] = useState<string | undefined>(undefined);
	const [charName, setCharName] = useState("");
	const [charIsVariant, setCharIsVariant] = useState(false);
	const [charBase, setCharBase] = useState("");
	const [charLine, setCharLine] = useState("");
	const [charUniverse, setCharUniverse] = useState("");
	const [charEarth, setCharEarth] = useState("");
	const [charPublisher, setCharPublisher] = useState("");
	const [charAffiliation, setCharAffiliation] = useState("");
	const [charDesc, setCharDesc] = useState("");
	const [savingChar, setSavingChar] = useState(false);
	const [showGraphPresets, setShowGraphPresets] = useState(false);
	const [applyingGraph, setApplyingGraph] = useState(false);

	const allSeriesGroups = useMemo(
		() =>
			buildSeriesGroups(works, {
				includeSingleWorks: true,
				hiddenSeriesKeys: hiddenSeries,
				includeHidden: true,
			}),
		[works, hiddenSeries]
	);

	const singleWorkCount = useMemo(
		() => allSeriesGroups.filter((g) => !g.isHidden && g.isSingleWork).length,
		[allSeriesGroups]
	);

	const hiddenCount = useMemo(
		() => allSeriesGroups.filter((g) => g.isHidden).length,
		[allSeriesGroups]
	);

	const effectiveShowHiddenOnly = showHiddenOnly && hiddenCount > 0;

	const seriesGroups = useMemo(() => {
		if (effectiveShowHiddenOnly) {
			return allSeriesGroups.filter((g) => g.isHidden);
		}
		return allSeriesGroups.filter(
			(g) => !g.isHidden && (showSingleWorks || !g.isSingleWork)
		);
	}, [allSeriesGroups, effectiveShowHiddenOnly, showSingleWorks]);

	const sagaGroups = useMemo(() => buildSagaGroups(works), [works]);
	const characterGroups = useMemo(
		() => buildCharacterGroups(characters, works),
		[characters, works]
	);
	const graphPresets = useMemo(() => getGraphPresetDefinitions(), []);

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
		} else if (mode === "sagas") {
			counts.all = sagaGroups.length;
			for (const s of sagaGroups) {
				const seen = new Set(s.works.map((w) => w.workTypeId));
				for (const wt of seen) {
					counts[wt] = (counts[wt] ?? 0) + 1;
				}
			}
		} else {
			counts.all = characterGroups.length;
			for (const c of characterGroups) {
				for (const wt of c.workTypeIds) {
					counts[wt] = (counts[wt] ?? 0) + 1;
				}
			}
		}
		return counts;
	}, [mode, seriesGroups, sagaGroups, characterGroups]);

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
		} else if (mode === "sagas") {
			for (const s of sagaGroups) {
				if (workType !== "all" && !s.works.some((w) => w.workTypeId === workType)) continue;
				for (const pub of s.publishers) {
					map.set(pub, (map.get(pub) ?? 0) + 1);
				}
			}
		} else {
			for (const c of characterGroups) {
				if (workType !== "all" && !c.workTypeIds.includes(workType)) continue;
				for (const pub of c.publishers) {
					map.set(pub, (map.get(pub) ?? 0) + 1);
				}
			}
		}
		return [...map.entries()]
			.map(([name, count]) => ({ name, count }))
			.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "pt-BR"));
	}, [mode, seriesGroups, sagaGroups, characterGroups, workType]);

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

	const visibleCharacters = useMemo(() => {
		const q = search.trim().toLowerCase();
		return characterGroups.filter((c) => {
			if (workType !== "all" && !c.workTypeIds.includes(workType)) return false;
			if (publisher && !c.publishers.includes(publisher)) return false;
			if (!q) return true;
			return (
				c.nome.toLowerCase().includes(q) ||
				c.editora.toLowerCase().includes(q) ||
				c.afiliacao.some((a) => a.toLowerCase().includes(q)) ||
				c.variants.some(
					(v) =>
						v.nome.toLowerCase().includes(q) ||
						v.linhaVariante.toLowerCase().includes(q) ||
						v.universo.toLowerCase().includes(q) ||
						v.terra.toLowerCase().includes(q)
				)
			);
		});
	}, [characterGroups, workType, publisher, search]);

	const openNewCharacterForm = (presetBase?: string) => {
		setEditingCharPath(undefined);
		setCharName(presetBase ? `${presetBase} ()` : "");
		setCharIsVariant(Boolean(presetBase));
		setCharBase(presetBase ?? "");
		setCharLine("");
		setCharUniverse("");
		setCharEarth("");
		setCharPublisher("");
		setCharAffiliation("");
		setCharDesc("");
		setShowCharEditor(true);
	};

	const openEditCharacterForm = (rec: CharacterRecord) => {
		setEditingCharPath(rec.filePath);
		setCharName(rec.nome);
		setCharIsVariant(rec.variante);
		setCharBase(rec.personagemBase);
		setCharLine(rec.linhaVariante);
		setCharUniverse(rec.universo);
		setCharEarth(rec.terra);
		setCharPublisher(rec.editora);
		setCharAffiliation(rec.afiliacao.join(", "));
		setCharDesc(rec.descricao);
		setShowCharEditor(true);
	};

	const handleSubmitCharacter = async () => {
		if (!onSaveCharacter || !charName.trim() || savingChar) return;
		setSavingChar(true);
		try {
			const parsed = parseCharacterVariantSyntax(charName);
			const isVar = charIsVariant || parsed.isVariant;
			await onSaveCharacter(
				{
					nome: charName.trim(),
					variante: isVar,
					personagemBase: isVar ? charBase.trim() || parsed.baseName : "",
					linhaVariante: isVar ? charLine.trim() || parsed.variantTag : "",
					universo: charUniverse.trim(),
					terra: charEarth.trim(),
					editora: charPublisher.trim(),
					afiliacao: charAffiliation
						.split(",")
						.map((s) => s.trim())
						.filter(Boolean),
					avatar: "",
					descricao: charDesc.trim(),
				},
				editingCharPath
			);
			setShowCharEditor(false);
		} finally {
			setSavingChar(false);
		}
	};

	const hasFilters = Boolean(
		search.trim() ||
			workType !== "all" ||
			publisher ||
			filter !== "all" ||
			showSingleWorks ||
			effectiveShowHiddenOnly
	);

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
					<button
						type="button"
						role="tab"
						aria-selected={mode === "characters"}
						className={`ivh-seg-btn ${mode === "characters" ? "is-active" : ""}`}
						onClick={() => setMode("characters")}
					>
						👤 {t("characters.modeTab")} ({characterGroups.length})
					</button>
				</div>

				<input
					type="text"
					className="ivh-search-input ivh-series-search"
					value={search}
					placeholder={
						mode === "series"
							? L("Buscar série ou editora...", "Search series or publisher...")
							: mode === "sagas"
								? L("Buscar saga ou universo...", "Search saga or universe...")
								: t("characters.searchPlaceholder")
					}
					onChange={(e) => setSearch(e.target.value)}
				/>

				{mode === "characters" ? (
					<div className="ivh-series-controls">
						{onApplyGraphPreset ? (
							<button
								type="button"
								className={`ivh-btn ${showGraphPresets ? "is-active" : ""}`}
								onClick={() => setShowGraphPresets((v) => !v)}
							>
								🕸️ {t("graph.presetsBtn")}
							</button>
						) : null}
						{onSaveCharacter ? (
							<button
								type="button"
								className="ivh-btn ivh-btn-primary"
								onClick={() =>
									showCharEditor
										? setShowCharEditor(false)
										: openNewCharacterForm()
								}
							>
								+ {t("characters.newBtn")}
							</button>
						) : null}
					</div>
				) : null}

				{mode === "series" ? (
					<div className="ivh-series-controls">
						<div className="ivh-chip-wrap">
							{(["all", "gaps", "reading", "complete"] as SeriesFilterId[]).map((f) => (
								<button
									key={f}
									type="button"
									className={`ivh-chip ${filter === f && !effectiveShowHiddenOnly ? "is-active" : ""}`}
									onClick={() => {
										setShowHiddenOnly(false);
										setFilter(f);
									}}
								>
									{t(`series.filter.${f}` as const)}
									{f === "gaps" && totalGapsCount > 0 ? ` (${totalGapsCount})` : ""}
								</button>
							))}
							{singleWorkCount > 0 && !effectiveShowHiddenOnly ? (
								<button
									type="button"
									className={`ivh-chip ivh-chip-dashed ${showSingleWorks ? "is-active" : ""}`}
									onClick={() => setShowSingleWorks((v) => !v)}
									title={t("series.toggleSingleTitle")}
								>
									{showSingleWorks
										? t("series.toggleSingleHide")
										: t("series.toggleSingleShow", { count: singleWorkCount })}
								</button>
							) : null}
							{hiddenCount > 0 ? (
								<button
									type="button"
									className={`ivh-chip ivh-chip-dashed ${effectiveShowHiddenOnly ? "is-active" : ""}`}
									onClick={() => setShowHiddenOnly((v) => !v)}
									title={t("series.toggleHiddenTitle")}
								>
									🙈 {t("series.hiddenPill", { count: hiddenCount })}
								</button>
							) : null}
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
								setShowSingleWorks(false);
								setShowHiddenOnly(false);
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
										{onToggleHideSeries ? (
											<button
												type="button"
												className="ivh-btn ivh-btn-subtle"
												onClick={() => onToggleHideSeries(g.key, g.name)}
												title={
													g.isHidden
														? t("series.unhideBtn")
														: t("series.hideBtn")
												}
											>
												{g.isHidden ? `👁️ ${t("series.unhideBtn")}` : "🙈"}
											</button>
										) : null}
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
			) : mode === "sagas" ? (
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
			) : (
				<div className="ivh-char-section">
					{showGraphPresets && onApplyGraphPreset ? (
						<div className="ivh-panel-box ivh-graph-preset-panel">
							<div className="ivh-sc-card-head">
								<h3>🕸️ {t("graph.presetsTitle")}</h3>
								<span className="ivh-sc-muted">{t("graph.presetsDesc")}</span>
							</div>
							<div className="ivh-graph-presets-grid">
								{(["by-publisher", "by-work-type"] as GraphPresetId[]).map((pid) => {
									const def = graphPresets[pid];
									return (
										<div key={pid} className="ivh-graph-preset-card">
											<div className="ivh-graph-preset-head">
												<strong>
													{pid === "by-publisher"
														? t("graph.preset.byPublisher")
														: t("graph.preset.byWorkType")}
												</strong>
												<button
													type="button"
													className="ivh-btn ivh-btn-primary ivh-btn-xs"
													disabled={applyingGraph}
													onClick={() => {
														setApplyingGraph(true);
														void onApplyGraphPreset(pid).finally(() =>
															setApplyingGraph(false)
														);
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
					) : null}

					{showCharEditor && onSaveCharacter ? (
						<div className="ivh-panel-box ivh-list-meta-editor">
							<div className="ivh-sc-card-head">
								<h3>
									{editingCharPath
										? `✎ ${t("characters.editTitle")}`
										: `+ ${t("characters.newBtn")}`}
								</h3>
								<button
									type="button"
									className="ivh-btn ivh-btn-xs"
									onClick={() => setShowCharEditor(false)}
								>
									×
								</button>
							</div>
							<div className="ivh-form-grid">
								<label className="ivh-field ivh-span-2">
									<span>{t("characters.field.name")}</span>
									<input
										type="text"
										className="ivh-input"
										autoFocus
										placeholder={L(
											"Ex.: Mulher-Maravilha ou Mulher-Maravilha (Absolute)",
											"e.g., Wonder Woman or Wonder Woman (Absolute)"
										)}
										value={charName}
										onChange={(e) => {
											const val = e.target.value;
											setCharName(val);
											const parsed = parseCharacterVariantSyntax(val);
											if (parsed.isVariant) {
												setCharIsVariant(true);
												if (!charBase) setCharBase(parsed.baseName);
												if (!charLine) setCharLine(parsed.variantTag);
											}
										}}
									/>
								</label>
								<label className="ivh-field">
									<span>{t("characters.field.publisher")}</span>
									<input
										type="text"
										className="ivh-input"
										placeholder="DC, Marvel, Kodansha..."
										value={charPublisher}
										onChange={(e) => setCharPublisher(e.target.value)}
									/>
								</label>
								<label className="ivh-field">
									<span>{t("characters.field.affiliation")}</span>
									<input
										type="text"
										className="ivh-input"
										placeholder={L(
											"Liga da Justiça, Amazonas (vírgula)",
											"Justice League, Avengers (comma)"
										)}
										value={charAffiliation}
										onChange={(e) => setCharAffiliation(e.target.value)}
									/>
								</label>
								<div className="ivh-field ivh-span-2">
									<label className="ivh-check-inline">
										<input
											type="checkbox"
											checked={charIsVariant}
											onChange={(e) => setCharIsVariant(e.target.checked)}
										/>
										<span>💠 {t("characters.field.isVariant")}</span>
									</label>
								</div>
								{charIsVariant ? (
									<>
										<label className="ivh-field">
											<span>{t("characters.field.baseName")}</span>
											<input
												type="text"
												className="ivh-input"
												placeholder="Mulher-Maravilha"
												value={charBase}
												onChange={(e) => setCharBase(e.target.value)}
											/>
										</label>
										<label className="ivh-field">
											<span>{t("characters.field.variantLine")}</span>
											<input
												type="text"
												className="ivh-input"
												placeholder="Absolute, Ultimate 2024, Miles Morales..."
												value={charLine}
												onChange={(e) => setCharLine(e.target.value)}
											/>
										</label>
										<label className="ivh-field">
											<span>{t("characters.field.universe")}</span>
											<input
												type="text"
												className="ivh-input"
												placeholder="Universo Absolute..."
												value={charUniverse}
												onChange={(e) => setCharUniverse(e.target.value)}
											/>
										</label>
										<label className="ivh-field">
											<span>{t("characters.field.earth")}</span>
											<input
												type="text"
												className="ivh-input"
												placeholder="Terra-6160, Terra-Alfa..."
												value={charEarth}
												onChange={(e) => setCharEarth(e.target.value)}
											/>
										</label>
									</>
								) : null}
								<label className="ivh-field ivh-span-2">
									<span>{t("characters.field.desc")}</span>
									<input
										type="text"
										className="ivh-input"
										placeholder={L(
											"Resumo rápido do personagem ou variante...",
											"Short summary of this character or variant..."
										)}
										value={charDesc}
										onChange={(e) => setCharDesc(e.target.value)}
									/>
								</label>
							</div>
							<div className="ivh-list-meta-footer">
								<span className="ivh-sc-muted">{t("characters.autoBaseHint")}</span>
								<div className="ivh-list-detail-actions">
									<button
										type="button"
										className="ivh-btn"
										onClick={() => setShowCharEditor(false)}
									>
										{t("modal.cancel")}
									</button>
									<button
										type="button"
										className="ivh-btn ivh-btn-primary"
										disabled={savingChar || !charName.trim()}
										onClick={() => void handleSubmitCharacter()}
									>
										✓ {t("modal.save")}
									</button>
								</div>
							</div>
						</div>
					) : null}

					{visibleCharacters.length === 0 ? (
						<div className="ivh-panel-box ivh-list-empty-box">
							<p>{t("characters.emptyState")}</p>
						</div>
					) : (
						<div className="ivh-char-grid">
							{visibleCharacters.map((group) => (
								<article key={group.key} className="ivh-panel-box ivh-char-card">
									<div className="ivh-char-card-top">
										{group.previewCoverUrl ? (
											<img
												src={group.previewCoverUrl}
												alt={group.nome}
												className="ivh-char-avatar"
											/>
										) : (
											<div className="ivh-char-avatar ivh-cover-fallback">🌟</div>
										)}
										<div className="ivh-char-head-info">
											<div className="ivh-char-title-row">
												<h3>🌟 {group.nome}</h3>
												{group.avgRating !== null ? (
													<span className="ivh-star-pill">★ {group.avgRating}</span>
												) : null}
											</div>
											<div className="ivh-sc-muted">
												{group.editora ? `${group.editora} · ` : ""}
												{group.totalWorks} {L("obra(s)", "work(s)")}
												{group.variants.length > 0
													? ` · ${group.variants.length} ${L("variante(s)", "variant(s)")}`
													: ""}
											</div>
											{group.afiliacao.length > 0 ? (
												<div className="ivh-char-aff-row">
													{group.afiliacao.slice(0, 3).map((af) => (
														<span key={af} className="ivh-neutral-pill">
															{af}
														</span>
													))}
												</div>
											) : null}
										</div>
									</div>

									{group.descricao ? (
										<p className="ivh-char-desc">{group.descricao}</p>
									) : null}

									{group.variants.length > 0 ? (
										<div className="ivh-char-variants-box">
											<span className="ivh-char-variants-label">
												💠 {t("characters.variantsLabel")}
											</span>
											<div className="ivh-char-variants-list">
												{group.variants.map((v) => (
													<div key={v.nome} className="ivh-char-variant-chip-wrap">
														<button
															type="button"
															className="ivh-char-variant-chip"
															onClick={() =>
																onOpenCharacterInLibrary?.(v.nome, false)
															}
															title={
																[v.universo, v.terra]
																	.filter(Boolean)
																	.join(" · ") || v.nome
															}
														>
															<span>💠 {v.linhaVariante}</span>
															<strong>{v.workCount}</strong>
														</button>
														{v.record && onSaveCharacter ? (
															<button
																type="button"
																className="ivh-char-mini-edit"
																title={t("characters.editTitle")}
																onClick={() => openEditCharacterForm(v.record!)}
															>
																✎
															</button>
														) : null}
													</div>
												))}
											</div>
										</div>
									) : null}

									<div className="ivh-char-card-footer">
										<div className="ivh-series-footer-actions">
											{group.record && onSaveCharacter ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-xs"
													onClick={() => openEditCharacterForm(group.record!)}
												>
													✎ {t("modal.edit")}
												</button>
											) : null}
											{group.record && onOpenNote ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-xs"
													onClick={() => onOpenNote(group.record!.filePath)}
												>
													📄
												</button>
											) : null}
											{onSaveCharacter ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-xs"
													onClick={() => openNewCharacterForm(group.nome)}
												>
													+ 💠 {t("characters.addVariantBtn")}
												</button>
											) : null}
										</div>

										<button
											type="button"
											className="ivh-btn ivh-btn-subtle ivh-btn-xs"
											onClick={() => onOpenCharacterInLibrary?.(group.nome, true)}
										>
											{L("Ver obras", "View works")} ↗
										</button>
									</div>
								</article>
							))}
						</div>
					)}
				</div>
			)}
		</div>
	);
};
