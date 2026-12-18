import React, { useMemo } from "react";
import { useI18n } from "../../i18n/react";
import { buildSagaGroups, buildSeriesGroups } from "../../data/seriesTracker";
import { getSeriesBannerForName } from "../../data/seriesBanners";
import { parseCharacterVariantSyntax, workMatchesCharacterFilter } from "../../data/characters";
import type {
	CharacterRecord,
	SeriesBannerConfig,
	SortOption,
	WorkRecord,
} from "../../types/work";

interface SeriesBannerProps {
	allWorks: WorkRecord[];
	characters?: CharacterRecord[];
	seriesName: string | null;
	collectionName: string | null;
	characterName?: string | null;
	includeCharacterVariants?: boolean;
	onToggleIncludeVariants?: (next: boolean) => void;
	seriesBanners?: Record<string, SeriesBannerConfig>;
	resolveBannerUrl?: (path: string) => string | null;
	currentSort: SortOption;
	onSortByVolume: () => void;
	onEditSeriesBanner?: (seriesName: string) => void;
	onClear: () => void;
}

export const SeriesBanner: React.FC<SeriesBannerProps> = ({
	allWorks,
	characters = [],
	seriesName,
	collectionName,
	characterName = null,
	includeCharacterVariants = true,
	onToggleIncludeVariants,
	seriesBanners,
	resolveBannerUrl,
	currentSort,
	onSortByVolume,
	onEditSeriesBanner,
	onClear,
}) => {
	const { t, L } = useI18n();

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

	const characterInfo = useMemo(() => {
		if (seriesName || collectionName || !characterName) return null;
		const matched = allWorks.filter((w) =>
			workMatchesCharacterFilter(w, characterName, includeCharacterVariants, characters)
		);
		const ownedCount = matched.filter(
			(w) =>
				w.posse === "Na Estante" ||
				w.posse === "Emprestado (Peguei)" ||
				w.posse === "Emprestado (Emprestei)"
		).length;
		const readCount = matched.filter((w) => w.statusLeitura === "Lido").length;
		const total = matched.length;
		const rated = matched.filter((w) => w.nota !== null);
		const avgRating =
			rated.length > 0
				? Math.round(
						(rated.reduce((s, w) => s + (w.nota ?? 0), 0) / rated.length) * 10
					) / 10
				: null;
		const parsed = parseCharacterVariantSyntax(characterName);
		return {
			name: characterName,
			isVariant: parsed.isVariant,
			ownedCount,
			readCount,
			total,
			ownedPct: total > 0 ? Math.round((ownedCount / total) * 100) : 0,
			readPct: total > 0 ? Math.round((readCount / total) * 100) : 0,
			avgRating,
		};
	}, [allWorks, characters, seriesName, collectionName, characterName, includeCharacterVariants]);

	if (!seriesInfo && !sagaInfo && !characterInfo) return null;

	const title = seriesInfo
		? seriesInfo.name
		: sagaInfo
			? `#${sagaInfo.name}`
			: characterInfo!.name;
	const ownedCount = seriesInfo
		? seriesInfo.ownedCount
		: sagaInfo
			? sagaInfo.ownedCount
			: characterInfo!.ownedCount;
	const readCount = seriesInfo
		? seriesInfo.readCount
		: sagaInfo
			? sagaInfo.readCount
			: characterInfo!.readCount;
	const total = seriesInfo
		? seriesInfo.totalKnownVolumes
		: sagaInfo
			? sagaInfo.totalCount
			: characterInfo!.total;
	const ownedPct = seriesInfo
		? seriesInfo.ownedPct
		: sagaInfo
			? sagaInfo.ownedPct
			: characterInfo!.ownedPct;
	const readPct = seriesInfo
		? seriesInfo.readPct
		: sagaInfo
			? sagaInfo.readPct
			: characterInfo!.readPct;
	const avgRating = seriesInfo
		? seriesInfo.avgRating
		: sagaInfo
			? sagaInfo.avgRating
			: characterInfo!.avgRating;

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
					{seriesInfo
						? `📚 ${L("SÉRIE", "SERIES")}`
						: sagaInfo
							? `🌌 ${L("SAGA / COLEÇÃO", "SAGA / COLLECTION")}`
							: characterInfo?.isVariant
								? `💠 ${t("characters.variantBadge")}`
								: `🌟 ${t("characters.baseBadge")}`}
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
				{characterInfo && !characterInfo.isVariant && onToggleIncludeVariants ? (
					<label className="ivh-check-inline">
						<input
							type="checkbox"
							checked={includeCharacterVariants}
							onChange={(e) => onToggleIncludeVariants(e.target.checked)}
						/>
						<span>{t("characters.includeVariantsToggle")}</span>
					</label>
				) : null}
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
