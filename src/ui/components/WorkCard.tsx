import React from "react";
import { useI18n } from "../../i18n/react";
import {
	OWNERSHIP_STATUS_COLORS,
	READING_STATUS_COLORS,
} from "../../data/publishersAndTypes";
import {
	countWorkCovers,
	formatVariantCoverLabel,
	workHasVariantFlagOrCovers,
} from "../../data/variantCovers";
import type { InkVaultSettings, ViewMode, WorkRecord } from "../../types/work";
import { StarRating } from "./StarRating";

interface WorkCardProps {
	work: WorkRecord;
	viewMode: ViewMode;
	settings: InkVaultSettings;
	onSelect: (work: WorkRecord) => void;
	onToggleFavorite: (work: WorkRecord) => void;
}

export const WorkCard: React.FC<WorkCardProps> = React.memo(
	({ work, viewMode, settings, onSelect, onToggleFavorite }) => {
		const {
			t,
			formatCurrency,
			getOwnershipLabel,
			getReadingStatusLabel,
			getWorkTypeLabel,
		} = useI18n();

		const statusColor = READING_STATUS_COLORS[work.statusLeitura] ?? "#94a3b8";
		const ownershipColor = OWNERSHIP_STATUS_COLORS[work.posse] ?? "#94a3b8";
		const isUnarrivedOwnership =
			work.posse === "Wishlist" ||
			work.posse === "Pré-Venda" ||
			work.posse === "Em Trânsito";
		const hideRedundantUnread =
			isUnarrivedOwnership && work.statusLeitura === "Não Iniciado";
		const showReadingPill = settings.showStatusBadge && !hideRedundantUnread;
		const showOwnershipPill =
			settings.showOwnershipBadge && work.posse !== "Na Estante";
		const isReading = work.statusLeitura === "Lendo" || work.statusLeitura === "Relendo";
		const showProgress =
			settings.showProgressBar && isReading && work.paginas && work.paginas > 0;
		const publisherLabel = work.allPublishers.slice(0, 2).join(" · ");
		const isVariantWork = workHasVariantFlagOrCovers(work);
		const totalCovers = countWorkCovers(work);
		const variantTooltip = work.activeVariantCover
			? formatVariantCoverLabel(work.activeVariantCover)
			: t("variants.editionFlagTitle");

		if (viewMode === "list") {
			return (
				<div
					className="ivh-list-row"
					role="button"
					tabIndex={0}
					onClick={() => onSelect(work)}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							onSelect(work);
						}
					}}
				>
					<div className="ivh-list-main">
						{work.coverUrl ? (
							<img
								src={work.coverUrl}
								alt=""
								className="ivh-list-thumb"
								loading="lazy"
							/>
						) : (
							<div className="ivh-list-thumb ivh-thumb-empty">
								{work.titulo.slice(0, 2).toUpperCase()}
							</div>
						)}
						<div className="ivh-list-titles">
							<div className="ivh-list-title">
								{work.favorito ? <span className="ivh-fav-inline">♥</span> : null}
								{isVariantWork ? (
									<span
										className="ivh-variant-inline-star"
										title={variantTooltip}
									>
										✦
									</span>
								) : null}
								<span>{work.titulo}</span>
							</div>
							<div className="ivh-list-sub">
								{[work.serie, work.formato].filter(Boolean).join(" · ")}
							</div>
						</div>
					</div>
					<div className="ivh-list-cell">
						{publisherLabel || getWorkTypeLabel(work.workTypeId)}
					</div>
					<div className="ivh-list-cell">
						<span
							className="ivh-dot-pill"
							style={{ ["--pill-color" as string]: ownershipColor }}
						>
							{getOwnershipLabel(work.posse)}
						</span>
					</div>
					<div className="ivh-list-cell">
						<span
							className="ivh-dot-pill"
							style={{ ["--pill-color" as string]: statusColor }}
						>
							{getReadingStatusLabel(work.statusLeitura)}
						</span>
					</div>
					<div className="ivh-list-cell ivh-num-cell">
						{work.paginas ? `${work.paginaAtual}/${work.paginas}` : "—"}
					</div>
					<div className="ivh-list-cell ivh-num-cell">
						{work.nota !== null ? <StarRating rating={work.nota} size="xs" /> : "—"}
					</div>
					<div className="ivh-list-cell ivh-num-cell">
						{work.valorPago !== null && work.valorPago > 0
							? formatCurrency(work.valorPago)
							: "—"}
					</div>
				</div>
			);
		}

		if (viewMode === "horizontal") {
			return (
				<article
					className={`ivh-hcard ${work.favorito ? "is-favorite" : ""}`}
					role="button"
					tabIndex={0}
					onClick={() => onSelect(work)}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							onSelect(work);
						}
					}}
				>
					<div className="ivh-hcard-cover">
						{work.coverUrl ? (
							<img src={work.coverUrl} alt={work.titulo} loading="lazy" />
						) : (
							<div className="ivh-cover-fallback">
								<span>{work.titulo}</span>
							</div>
						)}
					</div>
					<div className="ivh-hcard-body">
						<div className="ivh-hcard-top">
							<h3 className="ivh-hcard-title">{work.titulo}</h3>
							<button
								type="button"
								className={`ivh-fav-btn ${work.favorito ? "is-fav" : ""}`}
								onClick={(e) => {
									e.stopPropagation();
									onToggleFavorite(work);
								}}
								aria-label="Favorite"
							>
								♥
							</button>
						</div>
						<div className="ivh-hcard-meta">
							{[
								getWorkTypeLabel(work.workTypeId),
								publisherLabel,
								work.formato,
								work.paginas ? t("modal.pagesOnly", { total: work.paginas }) : "",
							]
								.filter(Boolean)
								.join(" · ")}
						</div>
						{work.allCreators.length > 0 ? (
							<div className="ivh-hcard-creators">
								{work.allCreators.slice(0, 3).join(", ")}
							</div>
						) : null}
						<div className="ivh-hcard-pills">
							{showReadingPill ? (
								<span
									className="ivh-dot-pill"
									style={{ ["--pill-color" as string]: statusColor }}
								>
									{getReadingStatusLabel(work.statusLeitura)}
								</span>
							) : null}
							{showOwnershipPill ? (
								<span
									className="ivh-dot-pill"
									style={{ ["--pill-color" as string]: ownershipColor }}
								>
									{getOwnershipLabel(work.posse)}
								</span>
							) : null}
							{work.nota !== null ? (
								<span className="ivh-star-pill">
									<StarRating rating={work.nota} size="xs" />
								</span>
							) : null}
							{isVariantWork ? (
								<span className="ivh-variant-mini-pill" title={variantTooltip}>
									✦{" "}
									{totalCovers > 1
										? t("variants.coverCount", { count: totalCovers })
										: t("variants.badgeShort")}
								</span>
							) : null}
						</div>
						{showProgress ? (
							<div className="ivh-progress-bar">
								<div
									className="ivh-progress-fill"
									style={{ width: `${work.readProgressPct}%` }}
								/>
							</div>
						) : null}
					</div>
				</article>
			);
		}

		// Full-bleed 2:3 Poster Card (Game Vault Hub aesthetic)
		const cardClasses = [
			"ivh-card",
			work.favorito ? "is-favorite" : "",
			work.statusLeitura === "Lido" ? "is-read" : "",
		]
			.filter(Boolean)
			.join(" ");

		return (
			<article
				className={cardClasses}
				role="button"
				tabIndex={0}
				onClick={() => onSelect(work)}
				onKeyDown={(e) => {
					if (e.key === "Enter" || e.key === " ") {
						e.preventDefault();
						onSelect(work);
					}
				}}
			>
				<div className="ivh-poster-frame">
					{work.coverUrl ? (
						<img
							src={work.coverUrl}
							alt={work.titulo}
							className="ivh-poster-img"
							loading="lazy"
						/>
					) : (
						<div className="ivh-cover-fallback">
							<span className="ivh-fallback-type">
								{getWorkTypeLabel(work.workTypeId)}
							</span>
							<span className="ivh-fallback-title">{work.titulo}</span>
						</div>
					)}

					{/* Top Badges */}
					<div className="ivh-poster-top-left">
						{showReadingPill ? (
							<span
								className="ivh-poster-pill"
								style={{ ["--pill-color" as string]: statusColor }}
							>
								<span className="ivh-pill-dot" />
								{getReadingStatusLabel(work.statusLeitura)}
							</span>
						) : null}
						{showOwnershipPill ? (
							<span
								className={`ivh-poster-pill ${showReadingPill ? "ivh-poster-pill-sub" : ""}`}
								style={{ ["--pill-color" as string]: ownershipColor }}
							>
								<span className="ivh-pill-dot" />
								{getOwnershipLabel(work.posse)}
							</span>
						) : null}
						{work.favorito && settings.showFavoriteBadge ? (
							<span className="ivh-poster-fav-pill">♥</span>
						) : null}
					</div>

					<div className="ivh-poster-top-right">
						{isVariantWork ? (
							<span className="ivh-poster-variant-pill" title={variantTooltip}>
								✦ {totalCovers > 1 ? totalCovers : t("variants.badgeShort")}
							</span>
						) : null}
						{settings.showFavoriteBadge ? (
							<button
								type="button"
								className={`ivh-poster-fav-hover ${work.favorito ? "is-fav" : ""}`}
								onClick={(e) => {
									e.stopPropagation();
									onToggleFavorite(work);
								}}
								aria-label="Favorite"
							>
								♥
							</button>
						) : null}
					</div>

					{/* Bottom Full-Bleed Overlay (Game Vault Hub style) */}
					<div className="ivh-poster-overlay">
						{settings.showPublisherBadge ? (
							<div className="ivh-overlay-chips">
								{work.allPublishers.slice(0, 2).map((pub) => (
									<span key={pub} className="ivh-micro-chip">
										{pub}
									</span>
								))}
								{work.allPublishers.length === 0 ? (
									<span className="ivh-micro-chip">
										{getWorkTypeLabel(work.workTypeId)}
									</span>
								) : null}
							</div>
						) : null}

						<div className="ivh-overlay-title" title={work.titulo}>
							{work.titulo}
						</div>

						<div className="ivh-overlay-meta">
							<span>{work.pubYear ?? work.formato ?? ""}</span>
							<span>
								{work.paginas
									? isReading
										? `${work.paginaAtual}/${work.paginas}p`
										: `${work.paginas}p`
									: ""}
							</span>
						</div>

						{settings.showRatingBadge && work.nota !== null ? (
							<div className="ivh-overlay-stars">
								<StarRating rating={work.nota} size="xs" />
							</div>
						) : null}

						{showProgress ? (
							<div className="ivh-overlay-progress">
								<div
									className="ivh-overlay-progress-fill"
									style={{ width: `${work.readProgressPct}%` }}
								/>
							</div>
						) : null}
					</div>
				</div>
			</article>
		);
	}
);
