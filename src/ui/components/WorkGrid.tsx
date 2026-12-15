import React from "react";
import { useI18n } from "../../i18n/react";
import type { InkVaultSettings, ViewMode, WorkRecord } from "../../types/work";
import { WorkCard } from "./WorkCard";

interface WorkGridProps {
	works: WorkRecord[];
	totalVaultCount: number;
	viewMode: ViewMode;
	settings: InkVaultSettings;
	onSelect: (work: WorkRecord) => void;
	onToggleFavorite: (work: WorkRecord) => void;
	onResetFilters: () => void;
	onNewWork: () => void;
}

export const WorkGrid: React.FC<WorkGridProps> = React.memo(
	({
		works,
		totalVaultCount,
		viewMode,
		settings,
		onSelect,
		onToggleFavorite,
		onResetFilters,
		onNewWork,
	}) => {
		const { t } = useI18n();

		if (totalVaultCount === 0) {
			return (
				<div className="ivh-empty-state">
					<h3>{t("hub.emptyVault.title")}</h3>
					<p>{t("hub.emptyVault.desc")}</p>
					<button type="button" className="ivh-btn ivh-btn-primary" onClick={onNewWork}>
						+ {t("hub.newWork")}
					</button>
				</div>
			);
		}

		if (works.length === 0) {
			return (
				<div className="ivh-empty-state">
					<h3>{t("hub.emptyFilter.title")}</h3>
					<p>{t("hub.emptyFilter.desc")}</p>
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={onResetFilters}
					>
						{t("hub.clearFilters")}
					</button>
				</div>
			);
		}

		if (viewMode === "list") {
			return (
				<div className="ivh-list-table">
					<div className="ivh-list-header">
						<span>{t("hub.list.col.title")}</span>
						<span>{t("hub.list.col.type")}</span>
						<span>{t("hub.list.col.ownership")}</span>
						<span>{t("hub.list.col.status")}</span>
						<span className="ivh-num-cell">{t("hub.list.col.pages")}</span>
						<span className="ivh-num-cell">{t("hub.list.col.rating")}</span>
						<span className="ivh-num-cell">{t("hub.list.col.paid")}</span>
					</div>
					{works.map((w) => (
						<WorkCard
							key={w.filePath}
							work={w}
							viewMode="list"
							settings={settings}
							onSelect={onSelect}
							onToggleFavorite={onToggleFavorite}
						/>
					))}
				</div>
			);
		}

		if (viewMode === "horizontal") {
			return (
				<div
					className="ivh-hgrid"
					style={{ ["--ivh-grid-gap" as string]: `${settings.gridGapPx}px` }}
				>
					{works.map((w) => (
						<WorkCard
							key={w.filePath}
							work={w}
							viewMode="horizontal"
							settings={settings}
							onSelect={onSelect}
							onToggleFavorite={onToggleFavorite}
						/>
					))}
				</div>
			);
		}

		const gridStyle: React.CSSProperties = {
			["--ivh-card-width" as string]: `${settings.cardWidthPx}px`,
			["--ivh-grid-gap" as string]: `${settings.gridGapPx}px`,
			["--ivh-card-radius" as string]: `${settings.cardBorderRadius}px`,
			gridTemplateColumns:
				settings.gridSizingMode === "columns"
					? `repeat(${settings.gridColumns}, minmax(0, 1fr))`
					: `repeat(auto-fill, minmax(${settings.cardWidthPx}px, 1fr))`,
		};

		return (
			<div className="ivh-poster-grid" style={gridStyle}>
				{works.map((w) => (
					<WorkCard
						key={w.filePath}
						work={w}
						viewMode="grid"
						settings={settings}
						onSelect={onSelect}
						onToggleFavorite={onToggleFavorite}
					/>
				))}
			</div>
		);
	}
);
