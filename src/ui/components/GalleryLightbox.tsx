import React, { useEffect, useState } from "react";
import { useI18n } from "../../i18n/react";

export interface GalleryLightboxImage {
	path: string;
	url: string;
}

interface GalleryLightboxProps {
	workTitle: string;
	items: GalleryLightboxImage[];
	activeIndex: number;
	onChangeIndex: (index: number) => void;
	onClose: () => void;
}

export const GalleryLightbox: React.FC<GalleryLightboxProps> = ({
	workTitle,
	items,
	activeIndex,
	onChangeIndex,
	onClose,
}) => {
	const { L } = useI18n();
	const [zoomed, setZoomed] = useState(false);

	const total = items.length;
	const safeIndex = Math.max(0, Math.min(activeIndex, total - 1));
	const current = items[safeIndex];

	useEffect(() => {
		setZoomed(false);
	}, [safeIndex]);

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				onClose();
			} else if (e.key === "ArrowLeft" && total > 1) {
				e.preventDefault();
				e.stopPropagation();
				onChangeIndex((safeIndex - 1 + total) % total);
			} else if (e.key === "ArrowRight" && total > 1) {
				e.preventDefault();
				e.stopPropagation();
				onChangeIndex((safeIndex + 1) % total);
			}
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [safeIndex, total, onChangeIndex, onClose]);

	if (!current) return null;

	const fileName = current.path.split("/").pop() ?? current.path;

	return (
		<div
			className="ivh-lightbox-backdrop"
			onClick={(e) => {
				e.stopPropagation();
				onClose();
			}}
		>
			<div
				className="ivh-lightbox-shell"
				role="dialog"
				aria-modal="true"
				aria-label={`${workTitle} — ${L("Galeria", "Gallery")}`}
				onClick={(e) => e.stopPropagation()}
			>
				<div className="ivh-lightbox-top">
					<div className="ivh-lightbox-meta">
						<span className="ivh-lightbox-counter">
							{safeIndex + 1} / {total}
						</span>
						<strong className="ivh-lightbox-title">{workTitle}</strong>
						<span className="ivh-lightbox-filename">{fileName}</span>
					</div>
					<div className="ivh-lightbox-actions">
						<button
							type="button"
							className="ivh-hero-btn"
							onClick={() => setZoomed((z) => !z)}
						>
							{zoomed ? L("Ajustar à tela", "Fit to screen") : L("Zoom 100%", "Zoom 100%")}
						</button>
						<button
							type="button"
							className="ivh-hero-btn ivh-hero-close"
							onClick={onClose}
							aria-label={L("Fechar", "Close")}
						>
							×
						</button>
					</div>
				</div>

				<div className={`ivh-lightbox-stage ${zoomed ? "is-zoomed" : ""}`}>
					{total > 1 ? (
						<button
							type="button"
							className="ivh-lightbox-nav is-prev"
							onClick={() => onChangeIndex((safeIndex - 1 + total) % total)}
							aria-label={L("Anterior", "Previous")}
						>
							‹
						</button>
					) : null}

					<img
						src={current.url}
						alt={fileName}
						className={`ivh-lightbox-img ${zoomed ? "is-zoomed" : ""}`}
						onClick={() => setZoomed((z) => !z)}
					/>

					{total > 1 ? (
						<button
							type="button"
							className="ivh-lightbox-nav is-next"
							onClick={() => onChangeIndex((safeIndex + 1) % total)}
							aria-label={L("Próxima", "Next")}
						>
							›
						</button>
					) : null}
				</div>
			</div>
		</div>
	);
};
