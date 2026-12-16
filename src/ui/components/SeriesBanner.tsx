import React, { useMemo } from "react";
import { useI18n } from "../../i18n/react";
import { buildSagaGroups, buildSeriesGroups } from "../../data/seriesTracker";
import { getSeriesBannerForName } from "../../data/seriesBanners";
import type { SeriesBannerConfig, SortOption, WorkRecord } from "../../types/work";

interface SeriesBannerProps {
	allWorks: WorkRecord[];
	seriesName: string | null;
	collectionName: string | null;
	seriesBanners?: Record<string, SeriesBannerConfig>;
	resolveBannerUrl?: (path: string) => string | null;
	currentSort: SortOption;
	onSortByVolume: () => void;
	onEditSeriesBanner?: (seriesName: string) => void;
	onClear: () => void;
}

export const SeriesBanner: React.FC<SeriesBannerProps> = ({
	allWorks,
	seriesName,
	collectionName,
	seriesBanners,
	resolveBannerUrl,
	currentSort,
	onSortByVolume,
	onEditSeriesBanner,
	onClear,
}) => {
	const { L } = useI18n();

	const seriesInfo = useMemo(() => {
		if (!seriesName) return null;
		const norm = seriesName.trim().toLowerCase();
		return (
			buildSeriesGroups(allWorks, { includeWishlistOnly: true }).find(
				(g) => g.name.trim().toLowerCase() === norm
			) ?? null
		);
	}, [allWorks, seriesName]);

	const sagaInfo = useMemo(() => {
		if (seriesName || !collectionName) return null;
		const norm = collectionName.trim().toLowerCase();
		return (
			buildSagaGroups(allWorks, { includeWishlistOnly: true }).find(
				(g) => g.name.trim().toLowerCase() === norm
			) ?? null
		);
	}, [allWorks, seriesName, collectionName]);

	if (!seriesInfo && !sagaInfo) return null;

	const title = seriesInfo ? seriesInfo.name : `#${sagaInfo!.name}`;
	const ownedCount = seriesInfo ? seriesInfo.ownedCount : sagaInfo!.ownedCount;
	const readCount = seriesInfo ? seriesInfo.readCount : sagaInfo!.readCount;
	const total = seriesInfo ? seriesInfo.totalKnownVolumes : sagaInfo!.totalCount;
	const ownedPct = seriesInfo ? seriesInfo.ownedPct : sagaInfo!.ownedPct;
	const readPct = seriesInfo ? seriesInfo.readPct : sagaInfo!.readPct;
	const avgRating = seriesInfo ? seriesInfo.avgRating : sagaInfo!.avgRating;

	const bannerCfg = seriesInfo ? getSeriesBannerForName(seriesInfo.name, seriesBanners) : null;
	const bannerImgUrl =
		bannerCfg && resolveBannerUrl ? resolveBannerUrl(bannerCfg.hero) : null;

	return (
		<div className={`ivh-series-banner ${bannerImgUrl ? "has-banner-bg" : ""}`}>
			{bannerImgUrl ? (
				<>
					<img
						src={bannerImgUrl}
						alt=""
						className="ivh-sb-bg"
						style={{ objectPosition: `center ${bannerCfg?.heroPosition ?? 50}%` }}
					/>
					<div className="ivh-sb-scrim" />
				</>
			) : null}
			<div className="ivh-sb-left">
				<span className="ivh-panel-kicker">
					{seriesInfo ? `📚 ${L("SÉRIE", "SERIES")}` : `🌌 ${L("SAGA / COLEÇÃO", "SAGA / COLLECTION")}`}
				</span>
				<h2 className="ivh-sb-title">{title}</h2>
				<div className="ivh-sb-metrics">
					<span>
						{L("Posse:", "Owned:")} <strong>{ownedCount}/{total}</strong> ({ownedPct}%)
					</span>
					<span>
						{L("Lidos:", "Read:")} <strong>{readCount}/{total}</strong> ({readPct}%)
					</span>
					{avgRating !== null ? <span>★ {avgRating}</span> : null}
					{seriesInfo && seriesInfo.hasGaps ? (
						<span className="ivh-gap-badge">
							{L(
								`Buracos: ${seriesInfo.missingVolumes.slice(0, 8).join(", ")}${
									seriesInfo.missingVolumes.length > 8 ? "..." : ""
								}`,
								`Missing: ${seriesInfo.missingVolumes.slice(0, 8).join(", ")}${
									seriesInfo.missingVolumes.length > 8 ? "..." : ""
								}`
							)}
						</span>
					) : null}
				</div>
			</div>

			<div className="ivh-sb-actions">
				{seriesInfo && onEditSeriesBanner ? (
					<button
						type="button"
						className="ivh-btn ivh-btn-subtle"
						onClick={() => onEditSeriesBanner(seriesInfo.name)}
					>
						🖼️ Banner
					</button>
				) : null}
				{seriesInfo ? (
					<button
						type="button"
						className={`ivh-btn ${
							currentSort === "volume-asc" ? "ivh-btn-primary" : "ivh-btn-subtle"
						}`}
						onClick={onSortByVolume}
					>
						1→N {L("Ordem de volumes", "Volume order")}
					</button>
				) : null}
				<button type="button" className="ivh-btn ivh-btn-subtle" onClick={onClear}>
					× {L("Limpar", "Clear")}
				</button>
			</div>
		</div>
	);
};
