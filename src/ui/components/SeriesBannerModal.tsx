import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import type { SavedBannerItem } from "../../data/coverDownloader";
import type { HeroFitMode, SeriesBannerConfig } from "../../types/work";

interface SeriesBannerModalProps {
	seriesName: string;
	currentConfig: SeriesBannerConfig | null;
	currentPreviewUrl: string | null;
	modalHeroHeightPx: number;
	onListSavedBanners: () => Promise<SavedBannerItem[]>;
	onUploadBannerFile: (
		file: Blob & { name?: string },
		seriesName: string
	) => Promise<{ vaultPath: string; previewUrl: string }>;
	onSaveSeriesBanner: (
		seriesName: string,
		config: SeriesBannerConfig | null
	) => Promise<void>;
	onClose: () => void;
}

export const SeriesBannerModal: React.FC<SeriesBannerModalProps> = ({
	seriesName,
	currentConfig,
	currentPreviewUrl,
	modalHeroHeightPx,
	onListSavedBanners,
	onUploadBannerFile,
	onSaveSeriesBanner,
	onClose,
}) => {
	const { t, L } = useI18n();
	const [heroPath, setHeroPath] = useState<string>(currentConfig?.hero ?? "");
	const [previewUrl, setPreviewUrl] = useState<string>(currentPreviewUrl ?? "");
	const [heroPosition, setHeroPosition] = useState<number>(currentConfig?.heroPosition ?? 50);
	const [heroFit, setHeroFit] = useState<HeroFitMode>(currentConfig?.heroFit ?? "cover");
	const [savedBanners, setSavedBanners] = useState<SavedBannerItem[]>([]);
	const [uploading, setUploading] = useState(false);
	const [saving, setSaving] = useState(false);
	const [dragging, setDragging] = useState(false);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		let cancelled = false;
		void onListSavedBanners().then((items) => {
			if (!cancelled) {
				setSavedBanners(items);
				if (!previewUrl && heroPath) {
					const found = items.find((i) => i.vaultPath === heroPath);
					if (found) setPreviewUrl(found.previewUrl);
				}
			}
		});
		return () => {
			cancelled = true;
		};
	}, [onListSavedBanners, heroPath, previewUrl]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				e.stopPropagation();
				onClose();
			}
		};
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [onClose]);

	const handleUploadFile = async (file: Blob & { name?: string }) => {
		setUploading(true);
		try {
			const res = await onUploadBannerFile(file, seriesName);
			setHeroPath(res.vaultPath);
			setPreviewUrl(res.previewUrl);
			const refreshed = await onListSavedBanners();
			setSavedBanners(refreshed);
		} finally {
			setUploading(false);
		}
	};

	useEffect(() => {
		const onPaste = (e: ClipboardEvent) => {
			const items = e.clipboardData?.items;
			if (!items) return;
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item.type.startsWith("image/")) {
					const blob = item.getAsFile();
					if (blob) {
						e.preventDefault();
						void handleUploadFile(blob);
						return;
					}
				}
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [seriesName]);

	const handleSave = async () => {
		setSaving(true);
		try {
			const clean = heroPath.trim();
			await onSaveSeriesBanner(
				seriesName,
				clean ? { hero: clean, heroPosition, heroFit } : null
			);
			onClose();
		} finally {
			setSaving(false);
		}
	};

	const handleClearLink = async () => {
		setSaving(true);
		try {
			await onSaveSeriesBanner(seriesName, null);
			onClose();
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div
				className="ivh-modal ivh-modal-series-banner"
				onClick={(e) => e.stopPropagation()}
			>
				<div className="ivh-add-header">
					<div>
						<span className="ivh-panel-kicker">🖼️ {t("seriesBanner.kicker")}</span>
						<h2 className="ivh-add-title">{seriesName}</h2>
					</div>
					<button
						type="button"
						className="ivh-hero-btn ivh-hero-close"
						onClick={onClose}
						aria-label={t("modal.close")}
					>
						×
					</button>
				</div>

				<div className="ivh-add-body ivh-sbm-body">
					<p className="ivh-sc-muted ivh-sbm-desc">{t("seriesBanner.desc")}</p>

					<input
						ref={fileInputRef}
						type="file"
						accept="image/*"
						style={{ display: "none" }}
						onChange={(e) => {
							const f = e.target.files?.[0];
							if (f) void handleUploadFile(f);
							e.target.value = "";
						}}
					/>

					{/* Live Banner Preview + Drop Zone */}
					<div
						className={`ivh-hero-preview-box ivh-sbm-preview ${
							dragging ? "is-dragover" : ""
						}`}
						style={{ height: `${Math.min(240, modalHeroHeightPx)}px` }}
						onDragOver={(e) => {
							e.preventDefault();
							setDragging(true);
						}}
						onDragLeave={() => setDragging(false)}
						onDrop={(e) => {
							e.preventDefault();
							setDragging(false);
							const f = e.dataTransfer.files?.[0];
							if (f && f.type.startsWith("image/")) {
								void handleUploadFile(f);
							}
						}}
					>
						{previewUrl || /^https?:\/\//i.test(heroPath) ? (
							<img
								src={previewUrl || heroPath}
								alt={seriesName}
								className={`ivh-hero-preview-img ${
									heroFit === "contain" ? "is-contain" : ""
								}`}
								style={{ objectPosition: `center ${heroPosition}%` }}
							/>
						) : (
							<div className="ivh-sbm-empty-preview">
								<span>🖼️</span>
								<strong>
									{L(
										"Arraste um banner aqui, pressione Ctrl+V ou escolha um arquivo",
										"Drag a banner here, press Ctrl+V, or browse a file"
									)}
								</strong>
							</div>
						)}
					</div>

					<div className="ivh-file-input-row">
						<input
							type="text"
							className="ivh-input"
							value={heroPath}
							placeholder="assets/covers/heroes/..."
							onChange={(e) => {
								const v = e.target.value;
								setHeroPath(v);
								if (/^https?:\/\//i.test(v.trim())) setPreviewUrl(v.trim());
							}}
						/>
						<button
							type="button"
							className="ivh-btn ivh-btn-primary ivh-btn-strong"
							disabled={uploading}
							onClick={() => fileInputRef.current?.click()}
						>
							📁{" "}
							{uploading
								? L("Salvando...", "Saving...")
								: L("Enviar novo banner", "Upload new banner")}
						</button>
					</div>

					{/* Framing controls */}
					<div className="ivh-form-grid">
						<div className="ivh-form-field">
							<span>
								{L(
									`Enquadramento vertical (${heroPosition}%)`,
									`Vertical framing (${heroPosition}%)`
								)}
							</span>
							<input
								type="range"
								min={0}
								max={100}
								step={1}
								value={heroPosition}
								onChange={(e) => setHeroPosition(Number(e.target.value))}
							/>
						</div>
						<label className="ivh-form-field">
							<span>{L("Ajuste do banner", "Banner fit")}</span>
							<select
								className="ivh-select"
								value={heroFit}
								onChange={(e) => setHeroFit(e.target.value as HeroFitMode)}
							>
								<option value="cover">
									{L("Preencher largura (cover)", "Fill width (cover)")}
								</option>
								<option value="contain">
									{L("Mostrar imagem inteira (contain)", "Show full image (contain)")}
								</option>
							</select>
						</label>
					</div>

					{/* Saved banners history picker (non-destructive library) */}
					{savedBanners.length > 0 ? (
						<div className="ivh-sbm-saved-section">
							<span className="ivh-panel-kicker">
								{t("seriesBanner.savedLibrary", { count: savedBanners.length })}
							</span>
							<div className="ivh-sbm-saved-grid">
								{savedBanners.map((item) => (
									<button
										key={item.vaultPath}
										type="button"
										className={`ivh-sbm-saved-tile ${
											heroPath === item.vaultPath ? "is-selected" : ""
										}`}
										title={item.fileName}
										onClick={() => {
											setHeroPath(item.vaultPath);
											setPreviewUrl(item.previewUrl);
										}}
									>
										<img src={item.previewUrl} alt={item.fileName} loading="lazy" />
										<span>{item.fileName}</span>
									</button>
								))}
							</div>
						</div>
					) : null}
				</div>

				<div className="ivh-add-footer">
					{currentConfig ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							disabled={saving}
							onClick={() => void handleClearLink()}
						>
							{t("seriesBanner.removeLink")}
						</button>
					) : (
						<span className="ivh-sc-muted">
							{L(
								"Banners antigos são sempre mantidos em assets/covers/heroes/",
								"Past banners are always preserved in assets/covers/heroes/"
							)}
						</span>
					)}
					<div className="ivh-add-footer-right">
						<button type="button" className="ivh-btn ivh-btn-subtle" onClick={onClose}>
							{t("modal.cancel")}
						</button>
						<button
							type="button"
							className="ivh-btn ivh-btn-primary ivh-btn-strong"
							disabled={saving || !heroPath.trim()}
							onClick={() => void handleSave()}
						>
							{saving ? t("modal.saving") : `✓ ${t("seriesBanner.applyBtn")}`}
						</button>
					</div>
				</div>
			</div>
		</div>
	);
};
