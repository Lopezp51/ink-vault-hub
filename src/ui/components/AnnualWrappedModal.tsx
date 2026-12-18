import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	computeReadingWrapped,
	getAvailableWrappedYears,
	type ReadingWrappedReport,
	type WrappedScope,
} from "../../data/annualWrapped";
import type { ReadingSessionInput } from "../../data/showcase";
import { StarRating } from "./StarRating";
import type { WorkRecord } from "../../types/work";

interface AnnualWrappedModalProps {
	works: WorkRecord[];
	sessionsByWork: Record<string, ReadingSessionInput[]>;
	onSelectWork: (work: WorkRecord) => void;
	onExportMarkdown: (report: ReadingWrappedReport) => Promise<void>;
	onClose: () => void;
}

export const AnnualWrappedModal: React.FC<AnnualWrappedModalProps> = ({
	works,
	sessionsByWork,
	onSelectWork,
	onExportMarkdown,
	onClose,
}) => {
	const { t, L, locale, formatCurrency, formatNumber } = useI18n();
	const currentYear = new Date().getFullYear();

	const availableYears = useMemo(() => {
		const found = getAvailableWrappedYears(works, sessionsByWork);
		if (!found.includes(currentYear)) return [currentYear, ...found].sort((a, b) => b - a);
		return found;
	}, [works, sessionsByWork, currentYear]);

	const [scope, setScope] = useState<WrappedScope>(() => availableYears[0] ?? currentYear);
	const [exporting, setExporting] = useState(false);

	const report = useMemo(
		() => computeReadingWrapped(works, scope, locale, sessionsByWork),
		[works, scope, locale, sessionsByWork]
	);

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

	const yearIndex = scope === "all" ? -1 : availableYears.indexOf(scope);
	// Natural direction: "<" goes to older year (yearIndex + 1), ">" goes to newer year (yearIndex - 1)
	const canGoOlder = scope !== "all" && yearIndex >= 0 && yearIndex < availableYears.length - 1;
	const canGoNewer = scope !== "all" && yearIndex > 0;

	const maxMonthCount = Math.max(1, ...report.months.map((m) => m.count));
	const maxYearCount = Math.max(1, ...report.yearlyTrend.map((y) => y.finishedCount));

	const handleExport = async () => {
		if (exporting) return;
		setExporting(true);
		try {
			await onExportMarkdown(report);
		} finally {
			setExporting(false);
		}
	};

	const medals = ["🥇", "🥈", "🥉", "#4", "#5"];

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div className="ivh-modal ivh-modal-wrapped" onClick={(e) => e.stopPropagation()}>
				{/* Top Bar with inline < Year > + All selector */}
				<div className="ivh-triage-header">
					<div className="ivh-triage-header-title">
						<span className="ivh-add-kicker">✨ {t("wrapped.kicker")}</span>
						<h2>
							Reading Wrapped · {report.label}
						</h2>
					</div>

					<div className="ivh-triage-header-controls">
						<div className="ivh-wrapped-scope-nav">
							<button
								type="button"
								className="ivh-btn ivh-btn-xs"
								disabled={!canGoOlder}
								onClick={() => {
									if (canGoOlder) setScope(availableYears[yearIndex + 1]);
								}}
								aria-label={L("Ano anterior", "Previous year")}
							>
								‹
							</button>
							<select
								className="ivh-select ivh-wrapped-year-select"
								value={scope === "all" ? "all" : String(scope)}
								onChange={(e) =>
									setScope(e.target.value === "all" ? "all" : Number(e.target.value))
								}
							>
								{availableYears.map((y) => (
									<option key={y} value={String(y)}>
										{y}
									</option>
								))}
								<option value="all">{t("wrapped.allTime")}</option>
							</select>
							<button
								type="button"
								className="ivh-btn ivh-btn-xs"
								disabled={!canGoNewer}
								onClick={() => {
									if (canGoNewer) setScope(availableYears[yearIndex - 1]);
								}}
								aria-label={L("Próximo ano", "Next year")}
							>
								›
							</button>
							<button
								type="button"
								className={`ivh-btn ivh-btn-xs ${scope === "all" ? "ivh-btn-primary" : ""}`}
								onClick={() =>
									setScope(scope === "all" ? (availableYears[0] ?? currentYear) : "all")
								}
							>
								{t("wrapped.allTime")}
							</button>
						</div>

						<button
							type="button"
							className="ivh-btn ivh-btn-primary"
							disabled={exporting}
							onClick={() => void handleExport()}
						>
							📝 {exporting ? t("modal.saving") : t("wrapped.exportBtn")}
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

				{/* Scrollable Steam-Replay Body */}
				<div className="ivh-wrapped-body">
					{/* Hero KPIs */}
					<div className="ivh-stats-kpi-grid">
						<div className="ivh-panel-box ivh-wrapped-kpi">
							<span>📚 {t("wrapped.kpi.finished")}</span>
							<strong>{formatNumber(report.kpis.finishedCount)}</strong>
							<small>
								{report.kpis.favoriteCount} {L("favorito(s)", "favorite(s)")}
							</small>
						</div>
						<div className="ivh-panel-box ivh-wrapped-kpi">
							<span>📄 {t("wrapped.kpi.pages")}</span>
							<strong>{formatNumber(report.kpis.totalPagesRead)}</strong>
							<small>
								{report.kpis.activeReadingCount} {L("obra(s) ativas", "active works")}
							</small>
						</div>
						<div className="ivh-panel-box ivh-wrapped-kpi">
							<span>★ {t("wrapped.kpi.avgRating")}</span>
							<strong>
								{report.kpis.averageRating !== null ? `★ ${report.kpis.averageRating}` : "—"}
							</strong>
							<small>
								{report.kpis.ratedCount} {L("avaliada(s)", "rated")}
							</small>
						</div>
						<div className="ivh-panel-box ivh-wrapped-kpi">
							<span>🛍️ {t("wrapped.kpi.purchases")}</span>
							<strong>{formatCurrency(report.kpis.totalPaid)}</strong>
							<small>
								{report.kpis.purchasedCount} {L("compra(s)", "purchases")}
								{report.kpis.totalSavings > 0
									? ` · ${L("economia", "saved")} ${formatCurrency(report.kpis.totalSavings)}`
									: ""}
							</small>
						</div>
					</div>

					{/* Section 1: Podium Top 5 */}
					<div className="ivh-panel-box ivh-wrapped-section">
						<div className="ivh-sc-card-head">
							<h3>🏆 {t("wrapped.podiumTitle")}</h3>
							<span className="ivh-sc-muted">{report.label}</span>
						</div>
						{report.podium.length === 0 ? (
							<span className="ivh-sc-muted">{t("wrapped.emptyPeriod")}</span>
						) : (
							<div className="ivh-wrapped-podium-grid">
								{report.podium.map((w, idx) => (
									<button
										key={w.filePath}
										type="button"
										className={`ivh-wrapped-podium-card ${idx === 0 ? "is-first" : ""}`}
										onClick={() => {
											onClose();
											onSelectWork(w);
										}}
									>
										<span className="ivh-wrapped-medal">{medals[idx]}</span>
										{w.coverUrl ? (
											<img src={w.coverUrl} alt={w.titulo} />
										) : (
											<div className="ivh-cover-fallback">{w.titulo}</div>
										)}
										<div className="ivh-wrapped-podium-info">
											<strong>{w.titulo}</strong>
											{w.nota !== null ? (
												<StarRating rating={w.nota} size="xs" />
											) : null}
										</div>
									</button>
								))}
							</div>
						)}
					</div>

					{/* Section 2: Alternating Left/Right — Timeline + Creators */}
					<div className="ivh-sc-dual-grid">
						<div className="ivh-panel-box ivh-wrapped-section">
							<div className="ivh-sc-card-head">
								<h3>
									📅{" "}
									{scope === "all"
										? t("wrapped.yearlyTrendTitle")
										: t("wrapped.monthlyTimelineTitle")}
								</h3>
								{scope !== "all" && report.peakMonth ? (
									<span className="ivh-neutral-pill">
										🔥 {t("wrapped.peakMonth")}: {report.peakMonth.fullLabel} (
										{report.peakMonth.count})
									</span>
								) : null}
							</div>

							{scope === "all" ? (
								report.yearlyTrend.length === 0 ? (
									<span className="ivh-sc-muted">{t("analytics.noData")}</span>
								) : (
									<div className="ivh-stats-year-bars">
										{report.yearlyTrend.map((yr) => (
											<div key={yr.year} className="ivh-stats-year-col">
												<span className="ivh-month-val">{yr.finishedCount}</span>
												<div className="ivh-month-bar-track">
													<div
														className="ivh-month-bar-fill"
														style={{
															height: `${Math.max(8, Math.round((yr.finishedCount / maxYearCount) * 100))}%`,
														}}
													/>
												</div>
												<span className="ivh-month-lbl">{yr.year}</span>
											</div>
										))}
									</div>
								)
							) : (
								<div className="ivh-month-chart">
									{report.months.map((m) => {
										const isPeak = report.peakMonth?.month === m.month && m.count > 0;
										const pct =
											m.count > 0
												? Math.max(10, Math.round((m.count / maxMonthCount) * 100))
												: 0;
										return (
											<div
												key={m.month}
												className={`ivh-wrapped-month-col ${isPeak ? "is-peak" : ""}`}
												title={`${m.fullLabel}: ${m.count} (${m.pages}p)`}
											>
												<span className="ivh-month-val">{m.count || ""}</span>
												<div className="ivh-month-bar-track">
													<div
														className="ivh-month-bar-fill"
														style={{ height: `${pct}%` }}
													/>
												</div>
												<span className="ivh-month-lbl">{m.shortLabel}</span>
											</div>
										);
									})}
								</div>
							)}
						</div>

						<div className="ivh-panel-box ivh-wrapped-section">
							<h3>🧬 {t("wrapped.creatorsTitle")}</h3>
							{report.topWriters.length === 0 && report.topArtists.length === 0 ? (
								<span className="ivh-sc-muted">{t("analytics.noData")}</span>
							) : (
								<div className="ivh-wrapped-creators-split">
									{report.topWriters.length > 0 ? (
										<div className="ivh-wrapped-creator-group">
											<span className="ivh-panel-kicker">
												✍️ {t("analytics.dna.writers")} / {t("analytics.dna.authors")}
											</span>
											{report.topWriters.map((c, idx) => (
												<div key={c.name} className="ivh-wrapped-creator-row">
													<span className="ivh-rank-num">#{idx + 1}</span>
													<strong>{c.name}</strong>
													<span className="ivh-sc-muted">
														{c.count} {c.avgRating ? `· ★ ${c.avgRating}` : ""}
													</span>
												</div>
											))}
										</div>
									) : null}

									{report.topArtists.length > 0 ? (
										<div className="ivh-wrapped-creator-group">
											<span className="ivh-panel-kicker">
												🎨 {t("analytics.dna.artists")}
											</span>
											{report.topArtists.map((c, idx) => (
												<div key={c.name} className="ivh-wrapped-creator-row">
													<span className="ivh-rank-num">#{idx + 1}</span>
													<strong>{c.name}</strong>
													<span className="ivh-sc-muted">
														{c.count} {c.avgRating ? `· ★ ${c.avgRating}` : ""}
													</span>
												</div>
											))}
										</div>
									) : null}
								</div>
							)}
						</div>
					</div>

					{/* Section 3: DNA Distributions + Records */}
					<div className="ivh-sc-dual-grid">
						<div className="ivh-panel-box ivh-wrapped-section">
							<h3>🎨 {t("wrapped.dnaTitle")}</h3>
							{report.byPublisher.length === 0 && report.byWorkType.length === 0 ? (
								<span className="ivh-sc-muted">{t("analytics.noData")}</span>
							) : (
								<div className="ivh-goal-rows">
									{report.byWorkType.map((item) => (
										<div key={item.key} className="ivh-goal-item">
											<div className="ivh-goal-top">
												<span>{item.label}</span>
												<strong>
													{item.count} ({item.percent}%)
												</strong>
											</div>
											<div className="ivh-kpi-bar">
												<div
													className="ivh-kpi-bar-fill"
													style={{ width: `${item.percent}%` }}
												/>
											</div>
										</div>
									))}
									{report.byPublisher.slice(0, 4).map((item) => (
										<div key={`pub-${item.key}`} className="ivh-goal-item">
											<div className="ivh-goal-top">
												<span>🏛️ {item.label}</span>
												<strong>
													{item.count} ({item.percent}%)
												</strong>
											</div>
											<div className="ivh-kpi-bar">
												<div
													className="ivh-kpi-bar-fill is-green"
													style={{ width: `${item.percent}%` }}
												/>
											</div>
										</div>
									))}
								</div>
							)}
						</div>

						<div className="ivh-panel-box ivh-wrapped-section">
							<h3>🏅 {t("wrapped.recordsTitle")}</h3>
							<div className="ivh-wrapped-records-grid">
								{report.records.thickestRead ? (
									<button
										type="button"
										className="ivh-wrapped-record-tile"
										title={report.records.thickestRead.work.titulo}
										onClick={() => {
											onClose();
											onSelectWork(report.records.thickestRead!.work);
										}}
									>
										<span>🧱 {t("wrapped.record.thickest")}</span>
										<strong>{report.records.thickestRead.work.titulo}</strong>
										<small>{report.records.thickestRead.pages}p</small>
									</button>
								) : null}

								{report.records.quickestRead ? (
									<button
										type="button"
										className="ivh-wrapped-record-tile"
										title={report.records.quickestRead.work.titulo}
										onClick={() => {
											onClose();
											onSelectWork(report.records.quickestRead!.work);
										}}
									>
										<span>⚡ {t("wrapped.record.quickest")}</span>
										<strong>{report.records.quickestRead.work.titulo}</strong>
										<small>{report.records.quickestRead.pages}p</small>
									</button>
								) : null}

								{report.records.bestCostPerPage ? (
									<button
										type="button"
										className="ivh-wrapped-record-tile"
										title={report.records.bestCostPerPage.work.titulo}
										onClick={() => {
											onClose();
											onSelectWork(report.records.bestCostPerPage!.work);
										}}
									>
										<span>💎 {t("wrapped.record.bestValue")}</span>
										<strong>{report.records.bestCostPerPage.work.titulo}</strong>
										<small>
											{formatCurrency(report.records.bestCostPerPage.costPerPage)}/p
										</small>
									</button>
								) : null}

								{report.records.oldestPublishedRead ? (
									<button
										type="button"
										className="ivh-wrapped-record-tile"
										title={report.records.oldestPublishedRead.work.titulo}
										onClick={() => {
											onClose();
											onSelectWork(report.records.oldestPublishedRead!.work);
										}}
									>
										<span>🕰️ {t("wrapped.record.oldest")}</span>
										<strong>{report.records.oldestPublishedRead.work.titulo}</strong>
										<small>{report.records.oldestPublishedRead.pubYear}</small>
									</button>
								) : null}

								{!report.records.thickestRead &&
								!report.records.quickestRead &&
								!report.records.bestCostPerPage &&
								!report.records.oldestPublishedRead ? (
									<span className="ivh-sc-muted">{t("analytics.noData")}</span>
								) : null}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
};
