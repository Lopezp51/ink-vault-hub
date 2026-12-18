import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	computeCollectionAnalytics,
	type DnaRankingItem,
	type TbrPageBucketId,
} from "../../data/collectionAnalytics";
import type { WorkRecord, WorkTypeId } from "../../types/work";

type StatsTabId = "overview" | "financial" | "tbr" | "dna";

interface StatsPanelProps {
	works: WorkRecord[];
	onSelectWork: (work: WorkRecord) => void;
	onFilterByWorkType: (workType: WorkTypeId) => void;
	onFilterByPublisher: (publisher: string) => void;
	onFilterByCreator: (creator: string) => void;
	onFilterByGenre: (genre: string) => void;
	onFilterByMood: (mood: string) => void;
	onFilterShamePile: () => void;
	onOpenWrapped: () => void;
	onClose: () => void;
}

export const StatsPanel: React.FC<StatsPanelProps> = ({
	works,
	onSelectWork,
	onFilterByWorkType,
	onFilterByPublisher,
	onFilterByCreator,
	onFilterByGenre,
	onFilterByMood,
	onFilterShamePile,
	onOpenWrapped,
	onClose,
}) => {
	const { t, L, formatCurrency, formatNumber, getWorkTypeLabel } = useI18n();
	const [activeTab, setActiveTab] = useState<StatsTabId>("overview");

	const analytics = useMemo(() => computeCollectionAnalytics(works), [works]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				onClose();
			}
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [onClose]);

	const bucketLabel = (id: TbrPageBucketId): { title: string; range: string } => {
		if (id === "quick") return { title: t("analytics.tbr.quick"), range: "≤ 80p" };
		if (id === "medium") return { title: t("analytics.tbr.medium"), range: "81–240p" };
		return { title: t("analytics.tbr.brick"), range: "241p+" };
	};

	const renderDnaCard = (
		title: string,
		icon: string,
		items: DnaRankingItem[],
		onClickItem: (name: string) => void
	) => (
		<div className="ivh-panel-box ivh-stats-card">
			<div className="ivh-sc-card-head">
				<h3>
					{icon} {title}
				</h3>
				<span className="ivh-sc-muted">{items.length}</span>
			</div>
			{items.length === 0 ? (
				<span className="ivh-sc-muted">{t("analytics.noData")}</span>
			) : (
				<div className="ivh-stats-rank-list">
					{items.map((item, idx) => (
						<button
							key={item.name}
							type="button"
							className="ivh-stats-rank-row"
							onClick={() => {
								onClose();
								onClickItem(item.name);
							}}
						>
							<span className="ivh-rank-num">#{idx + 1}</span>
							<strong>{item.name}</strong>
							<span className="ivh-sc-muted">
								{item.count} {L("obra(s)", "work(s)")}
								{item.avgRating !== null ? ` · ★ ${item.avgRating}` : ""}
							</span>
						</button>
					))}
				</div>
			)}
		</div>
	);

	const maxYearRead = Math.max(
		1,
		...analytics.overview.yearlyReadTrend.map((y) => y.readCount)
	);
	const maxRatingBucket = Math.max(
		1,
		...analytics.tbrHealth.ratingCurve.map((r) => r.count)
	);

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div className="ivh-modal ivh-modal-stats" onClick={(e) => e.stopPropagation()}>
				{/* Header */}
				<div className="ivh-triage-header">
					<div className="ivh-triage-header-title">
						<span className="ivh-add-kicker">📊 {t("analytics.kicker")}</span>
						<h2>{t("analytics.title")}</h2>
					</div>
					<div className="ivh-triage-header-controls">
						<button
							type="button"
							className="ivh-btn ivh-btn-primary"
							onClick={() => {
								onClose();
								onOpenWrapped();
							}}
						>
							✨ {t("wrapped.openBtn")}
						</button>
						<button
							type="button"
							className="ivh-btn"
							onClick={onClose}
							aria-label={t("modal.close")}
						>
							×
						</button>
					</div>
				</div>

				{/* 4 Tabs */}
				<div className="ivh-stats-tabs-bar">
					{(
						[
							{ id: "overview", icon: "📊", label: t("analytics.tab.overview") },
							{ id: "financial", icon: "💰", label: t("analytics.tab.financial") },
							{ id: "tbr", icon: "📚", label: t("analytics.tab.tbr") },
							{ id: "dna", icon: "🧬", label: t("analytics.tab.dna") },
						] as Array<{ id: StatsTabId; icon: string; label: string }>
					).map((tab) => (
						<button
							key={tab.id}
							type="button"
							className={`ivh-sc-lens-btn ${activeTab === tab.id ? "is-active" : ""}`}
							onClick={() => setActiveTab(tab.id)}
						>
							{tab.icon} {tab.label}
						</button>
					))}
				</div>

				{/* Body */}
				<div className="ivh-stats-body">
					{/* TAB 1: OVERVIEW */}
					{activeTab === "overview" ? (
						<div className="ivh-stats-stack">
							<div className="ivh-stats-kpi-grid">
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.kpi.totalWorks")}</span>
									<strong>{formatNumber(analytics.overview.totalWorks)}</strong>
									<small>
										{analytics.overview.ownedCount} {L("na estante", "owned")} ·{" "}
										{analytics.overview.wishlistCount} Wishlist
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.kpi.readWorks")}</span>
									<strong>{formatNumber(analytics.overview.readCount)}</strong>
									<small>
										{analytics.overview.readingCount} {L("em leitura", "reading")}
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.kpi.pagesRead")}</span>
									<strong>{formatNumber(analytics.overview.totalPagesRead)}</strong>
									<small>{L("páginas acumuladas", "cumulative pages")}</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.kpi.avgRating")}</span>
									<strong>
										{analytics.overview.avgRating !== null
											? `★ ${analytics.overview.avgRating}`
											: "—"}
									</strong>
									<small>
										{analytics.overview.ratedCount} {L("avaliada(s)", "rated")}
									</small>
								</div>
							</div>

							<div className="ivh-sc-dual-grid">
								<div className="ivh-panel-box ivh-stats-card">
									<h3>📚 {t("analytics.overview.byType")}</h3>
									<div className="ivh-goal-rows">
										{analytics.overview.byWorkType.map((row) => (
											<button
												key={row.workTypeId}
												type="button"
												className="ivh-stats-bar-btn"
												onClick={() => {
													onClose();
													onFilterByWorkType(row.workTypeId);
												}}
											>
												<div className="ivh-goal-top">
													<span>{getWorkTypeLabel(row.workTypeId)}</span>
													<strong>
														{row.count} ({row.sharePct}%) · {row.readCount}{" "}
														{L("lidas", "read")}
													</strong>
												</div>
												<div className="ivh-kpi-bar">
													<div
														className="ivh-kpi-bar-fill"
														style={{ width: `${row.sharePct}%` }}
													/>
												</div>
											</button>
										))}
									</div>
								</div>

								<div className="ivh-panel-box ivh-stats-card">
									<h3>📈 {t("analytics.overview.yearlyTrend")}</h3>
									{analytics.overview.yearlyReadTrend.length === 0 ? (
										<span className="ivh-sc-muted">{t("analytics.noData")}</span>
									) : (
										<div className="ivh-stats-year-bars">
											{analytics.overview.yearlyReadTrend.map((yr) => {
												const pct = Math.max(
													8,
													Math.round((yr.readCount / maxYearRead) * 100)
												);
												return (
													<div key={yr.year} className="ivh-stats-year-col">
														<span className="ivh-month-val">{yr.readCount}</span>
														<div className="ivh-month-bar-track">
															<div
																className="ivh-month-bar-fill"
																style={{ height: `${pct}%` }}
															/>
														</div>
														<span className="ivh-month-lbl">{yr.year}</span>
													</div>
												);
											})}
										</div>
									)}
								</div>
							</div>
						</div>
					) : null}

					{/* TAB 2: FINANCIAL & SHAME PILE */}
					{activeTab === "financial" ? (
						<div className="ivh-stats-stack">
							<div className="ivh-stats-kpi-grid">
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.fin.totalPaid")}</span>
									<strong>{formatCurrency(analytics.financial.totalPaid)}</strong>
									<small>
										{analytics.financial.paidWorksCount}{" "}
										{L("obra(s) com valor", "priced works")}
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.fin.realSavings")}</span>
									<strong className="is-green-text">
										{formatCurrency(analytics.financial.totalSavings)}
									</strong>
									<small>
										{analytics.financial.avgDiscountPct !== null
											? `${analytics.financial.avgDiscountPct}% ${L("desconto médio", "avg discount")}`
											: L("adicione valor de capa", "add cover price")}
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.fin.costPerPage")}</span>
									<strong>
										{analytics.financial.avgCostPerPageRead !== null
											? `${formatCurrency(analytics.financial.avgCostPerPageRead)}/p`
											: "—"}
									</strong>
									<small>
										{formatNumber(analytics.financial.totalPagesReadPaid)}{" "}
										{L("páginas lidas pagas", "paid pages read")}
									</small>
								</div>
								<button
									type="button"
									className="ivh-panel-box ivh-stats-kpi is-clickable"
									onClick={() => {
										onClose();
										onFilterShamePile();
									}}
								>
									<span>🔥 {t("analytics.fin.shamePile")}</span>
									<strong className="is-warn-text">
										{formatCurrency(analytics.financial.shamePileTotalPaid)}
									</strong>
									<small>
										{analytics.financial.shamePileCount}{" "}
										{L("na estante sem iniciar · filtrar ↗", "unread owned · filter ↗")}
									</small>
								</button>
							</div>

							<div className="ivh-sc-dual-grid">
								<div className="ivh-panel-box ivh-stats-card">
									<h3>💎 {t("analytics.fin.bestValue")}</h3>
									{analytics.financial.bestValueWorks.length === 0 ? (
										<span className="ivh-sc-muted">{t("analytics.noData")}</span>
									) : (
										<div className="ivh-stats-rank-list">
											{analytics.financial.bestValueWorks.map((item, idx) => (
												<button
													key={item.work.filePath}
													type="button"
													className="ivh-stats-rank-row"
													onClick={() => {
														onClose();
														onSelectWork(item.work);
													}}
												>
													<span className="ivh-rank-num">#{idx + 1}</span>
													<strong>{item.work.titulo}</strong>
													<span className="ivh-sc-muted">
														{formatCurrency(item.costPerPage)}/p ({item.pages}p)
													</span>
												</button>
											))}
										</div>
									)}
								</div>

								<div className="ivh-panel-box ivh-stats-card">
									<div className="ivh-sc-card-head">
										<h3>🔥 {t("analytics.fin.shamePileTop")}</h3>
										{analytics.financial.shamePileCount > 0 ? (
											<button
												type="button"
												className="ivh-btn ivh-btn-xs"
												onClick={() => {
													onClose();
													onFilterShamePile();
												}}
											>
												{L("Ver na Biblioteca", "Filter in Library")} ↗
											</button>
										) : null}
									</div>
									{analytics.financial.shamePileTopExpensive.length === 0 ? (
										<span className="ivh-sc-muted">
											{t("analytics.fin.shamePileEmpty")}
										</span>
									) : (
										<div className="ivh-stats-rank-list">
											{analytics.financial.shamePileTopExpensive.map((item) => (
												<button
													key={item.work.filePath}
													type="button"
													className="ivh-stats-rank-row"
													onClick={() => {
														onClose();
														onSelectWork(item.work);
													}}
												>
													<strong>{item.work.titulo}</strong>
													<span className="is-warn-text">
														{formatCurrency(item.paid)}
													</span>
												</button>
											))}
										</div>
									)}
								</div>
							</div>

							<div className="ivh-sc-dual-grid">
								<div className="ivh-panel-box ivh-stats-card">
									<h3>🏷️ {t("analytics.fin.byPublisher")}</h3>
									{analytics.financial.byPublisher.length === 0 ? (
										<span className="ivh-sc-muted">{t("analytics.noData")}</span>
									) : (
										<div className="ivh-goal-rows">
											{analytics.financial.byPublisher.map((row) => (
												<button
													key={row.name}
													type="button"
													className="ivh-stats-bar-btn"
													onClick={() => {
														onClose();
														onFilterByPublisher(row.name);
													}}
												>
													<div className="ivh-goal-top">
														<span>
															{row.name} ({row.count})
														</span>
														<strong>
															{formatCurrency(row.totalPaid)} ({row.sharePct}%)
														</strong>
													</div>
													<div className="ivh-kpi-bar">
														<div
															className="ivh-kpi-bar-fill"
															style={{ width: `${row.sharePct}%` }}
														/>
													</div>
												</button>
											))}
										</div>
									)}
								</div>

								<div className="ivh-panel-box ivh-stats-card">
									<h3>🛒 {t("analytics.fin.byStore")}</h3>
									{analytics.financial.byStore.length === 0 ? (
										<span className="ivh-sc-muted">{t("analytics.noData")}</span>
									) : (
										<div className="ivh-goal-rows">
											{analytics.financial.byStore.map((row) => (
												<div key={row.name} className="ivh-goal-item">
													<div className="ivh-goal-top">
														<span>
															{row.name} ({row.count})
														</span>
														<strong>
															{formatCurrency(row.totalPaid)} ({row.sharePct}%)
														</strong>
													</div>
													<div className="ivh-kpi-bar">
														<div
															className="ivh-kpi-bar-fill is-green"
															style={{ width: `${row.sharePct}%` }}
														/>
													</div>
												</div>
											))}
										</div>
									)}
								</div>
							</div>
						</div>
					) : null}

					{/* TAB 3: TBR HEALTH & COMPLETION */}
					{activeTab === "tbr" ? (
						<div className="ivh-stats-stack">
							<div className="ivh-stats-kpi-grid">
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.tbr.totalQueue")}</span>
									<strong>{formatNumber(analytics.tbrHealth.totalTbr)}</strong>
									<small>{L("obras na estante não lidas", "unread works on shelf")}</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.tbr.totalPages")}</span>
									<strong>{formatNumber(analytics.tbrHealth.totalTbrPages)}</strong>
									<small>
										{analytics.tbrHealth.avgTbrPages !== null
											? `${L("média", "avg")} ${analytics.tbrHealth.avgTbrPages}p / ${L("obra", "work")}`
											: t("analytics.noData")}
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.tbr.completionRate")}</span>
									<strong className="is-green-text">
										{analytics.tbrHealth.completionRate !== null
											? `${analytics.tbrHealth.completionRate}%`
											: "—"}
									</strong>
									<small>
										{analytics.tbrHealth.finishedCount} {L("lidas", "read")} ·{" "}
										{analytics.tbrHealth.pausedCount} {L("pausadas", "paused")} ·{" "}
										{analytics.tbrHealth.abandonedCount} {L("abandonadas", "dropped")}
									</small>
								</div>
								<div className="ivh-panel-box ivh-stats-kpi">
									<span>{t("analytics.tbr.missingPages")}</span>
									<strong>{analytics.tbrHealth.withoutPagesCount}</strong>
									<small>{L("obras na fila sem nº de págs.", "queued works missing pages")}</small>
								</div>
							</div>

							<div className="ivh-stats-buckets-grid">
								{analytics.tbrHealth.buckets.map((b) => {
									const info = bucketLabel(b.id);
									return (
										<div key={b.id} className="ivh-panel-box ivh-stats-bucket-card">
											<div className="ivh-goal-top">
												<strong>{info.title}</strong>
												<span className="ivh-neutral-pill">{info.range}</span>
											</div>
											<div className="ivh-stats-bucket-num">
												<strong>{b.count}</strong>
												<span>
													{L("obra(s)", "work(s)")} · {formatNumber(b.totalPages)}p
												</span>
											</div>
											<div className="ivh-kpi-bar">
												<div
													className="ivh-kpi-bar-fill"
													style={{ width: `${b.sharePct}%` }}
												/>
											</div>
										</div>
									);
								})}
							</div>

							<div className="ivh-sc-dual-grid">
								<div className="ivh-panel-box ivh-stats-card">
									<h3>⚡ {t("analytics.tbr.quickWins")}</h3>
									{analytics.tbrHealth.quickWins.length === 0 ? (
										<span className="ivh-sc-muted">{t("analytics.noData")}</span>
									) : (
										<div className="ivh-stats-rank-list">
											{analytics.tbrHealth.quickWins.map((item) => (
												<button
													key={item.work.filePath}
													type="button"
													className="ivh-stats-rank-row"
													onClick={() => {
														onClose();
														onSelectWork(item.work);
													}}
												>
													<strong>{item.work.titulo}</strong>
													<span className="ivh-neutral-pill">{item.pages}p</span>
												</button>
											))}
										</div>
									)}
								</div>

								<div className="ivh-panel-box ivh-stats-card">
									<h3>★ {t("analytics.tbr.ratingCurve")}</h3>
									<div className="ivh-goal-rows">
										{analytics.tbrHealth.ratingCurve.map((r) => (
											<div key={r.id} className="ivh-goal-item">
												<div className="ivh-goal-top">
													<span>{r.label}</span>
													<strong>{r.count}</strong>
												</div>
												<div className="ivh-kpi-bar">
													<div
														className="ivh-kpi-bar-fill"
														style={{
															width: `${Math.round((r.count / maxRatingBucket) * 100)}%`,
															background: r.color,
														}}
													/>
												</div>
											</div>
										))}
									</div>
								</div>
							</div>
						</div>
					) : null}

					{/* TAB 4: CREATORS & DNA */}
					{activeTab === "dna" ? (
						<div className="ivh-stats-dna-grid">
							{renderDnaCard(
								t("analytics.dna.writers"),
								"✍️",
								analytics.dna.writers,
								onFilterByCreator
							)}
							{renderDnaCard(
								t("analytics.dna.artists"),
								"🎨",
								analytics.dna.artists,
								onFilterByCreator
							)}
							{renderDnaCard(
								t("analytics.dna.authors"),
								"📖",
								analytics.dna.authors,
								onFilterByCreator
							)}
							{renderDnaCard(
								t("analytics.dna.publishers"),
								"🏛️",
								analytics.dna.publishers,
								onFilterByPublisher
							)}
							{renderDnaCard(
								t("analytics.dna.genres"),
								"🏷️",
								analytics.dna.genres,
								onFilterByGenre
							)}
							{renderDnaCard(
								t("analytics.dna.moods"),
								"✦",
								analytics.dna.moods,
								onFilterByMood
							)}
						</div>
					) : null}
				</div>
			</div>
		</div>
	);
};
