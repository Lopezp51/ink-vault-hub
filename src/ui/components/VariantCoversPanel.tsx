import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	VARIANT_COVER_TYPES,
	buildCoverShowcaseItems,
} from "../../data/variantCovers";
import type { AddVariantCoverMeta } from "../../data/workWriter";
import type { VariantCoverEntry, WorkRecord } from "../../types/work";

interface VariantCoversPanelProps {
	work: WorkRecord;
	onAddVariantCover?: (
		work: WorkRecord,
		source:
			| { kind: "file"; file: Blob & { name?: string } }
			| { kind: "url"; url: string },
		meta: AddVariantCoverMeta
	) => Promise<void>;
	onSetActiveCover?: (work: WorkRecord, variantPathOrEmpty: string) => Promise<void>;
	onUpdateVariantMeta?: (
		work: WorkRecord,
		targetPath: string,
		patch: Partial<Pick<VariantCoverEntry, "rotulo" | "artista" | "tipo">>
	) => Promise<void>;
	onRemoveVariantCover?: (work: WorkRecord, variantPath: string) => Promise<void>;
	onToggleVariantFlag?: (work: WorkRecord) => Promise<void>;
	onOpenCoverLightbox: (index: number) => void;
}

export const VariantCoversPanel: React.FC<VariantCoversPanelProps> = ({
	work,
	onAddVariantCover,
	onSetActiveCover,
	onUpdateVariantMeta,
	onRemoveVariantCover,
	onToggleVariantFlag,
	onOpenCoverLightbox,
}) => {
	const { t, L } = useI18n();
	const [rotulo, setRotulo] = useState("");
	const [artista, setArtista] = useState("");
	const [tipo, setTipo] = useState("Capa Variante");
	const [setAsActive, setSetAsActive] = useState(true);
	const [markEdition, setMarkEdition] = useState(true);
	const [remoteUrl, setRemoteUrl] = useState("");
	const [uploading, setUploading] = useState(false);
	const [dragging, setDragging] = useState(false);
	const [confirmDeletePath, setConfirmDeletePath] = useState<string | null>(null);
	const [editingPath, setEditingPath] = useState<string | null>(null);
	const [editRotulo, setEditRotulo] = useState("");
	const [editArtista, setEditArtista] = useState("");
	const [editTipo, setEditTipo] = useState("");
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	const showcaseItems = buildCoverShowcaseItems(work, t("variants.primaryCover"));

	useEffect(() => {
		if (!confirmDeletePath) return;
		const id = window.setTimeout(() => setConfirmDeletePath(null), 4500);
		return () => window.clearTimeout(id);
	}, [confirmDeletePath]);

	const buildCurrentMeta = (): AddVariantCoverMeta => ({
		rotulo: rotulo.trim(),
		artista: artista.trim(),
		tipo: tipo.trim(),
		setAsActive,
		markAsVariantEdition: markEdition,
	});

	const handleUploadFiles = async (files: FileList | File[]) => {
		if (!onAddVariantCover) return;
		const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
		if (arr.length === 0) return;
		setUploading(true);
		try {
			for (let i = 0; i < arr.length; i++) {
				const meta = buildCurrentMeta();
				// If uploading multiple at once, only set the last one active if checked
				await onAddVariantCover(
					work,
					{ kind: "file", file: arr[i] },
					{
						...meta,
						setAsActive: meta.setAsActive && i === arr.length - 1,
					}
				);
			}
			setRotulo("");
			setArtista("");
		} finally {
			setUploading(false);
		}
	};

	const handleDownloadUrl = async () => {
		if (!onAddVariantCover || !remoteUrl.trim()) return;
		setUploading(true);
		try {
			await onAddVariantCover(
				work,
				{ kind: "url", url: remoteUrl.trim() },
				buildCurrentMeta()
			);
			setRemoteUrl("");
			setRotulo("");
			setArtista("");
		} finally {
			setUploading(false);
		}
	};

	// Allow Ctrl+V image upload directly while viewing the Covers tab
	useEffect(() => {
		if (!onAddVariantCover) return;
		const onPaste = (e: ClipboardEvent) => {
			const items = e.clipboardData?.items;
			if (!items) return;
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item.type.startsWith("image/")) {
					const blob = item.getAsFile();
					if (blob) {
						e.preventDefault();
						setUploading(true);
						void onAddVariantCover(
							work,
							{ kind: "file", file: blob },
							{
								rotulo: rotulo.trim(),
								artista: artista.trim(),
								tipo: tipo.trim(),
								setAsActive,
								markAsVariantEdition: markEdition,
							}
						)
							.then(() => {
								setRotulo("");
								setArtista("");
							})
							.finally(() => setUploading(false));
						return;
					}
				}
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [onAddVariantCover, work, rotulo, artista, tipo, setAsActive, markEdition]);

	const startEditingVariant = (path: string) => {
		const found = work.capasVariantes.find((v) => v.path === path);
		if (!found) return;
		setEditingPath(path);
		setEditRotulo(found.rotulo);
		setEditArtista(found.artista);
		setEditTipo(found.tipo);
	};

	const saveEditingVariant = async () => {
		if (!editingPath || !onUpdateVariantMeta) return;
		await onUpdateVariantMeta(work, editingPath, {
			rotulo: editRotulo,
			artista: editArtista,
			tipo: editTipo,
		});
		setEditingPath(null);
	};

	return (
		<div className="ivh-variants-panel">
			{/* Top Edition Flag & Carousel Header */}
			<div className="ivh-panel-box ivh-variants-flag-bar">
				<div className="ivh-variants-flag-info">
					<div className="ivh-variants-flag-head">
						<span className={`ivh-variant-pill ${work.capaVariante ? "is-on" : ""}`}>
							✦ {t("variants.editionFlagTitle")}
						</span>
						{showcaseItems.length > 0 ? (
							<span className="ivh-variants-count-tag">
								{showcaseItems.length === 1
									? L("1 capa", "1 cover")
									: t("variants.coverCount", { count: showcaseItems.length })}
							</span>
						) : null}
					</div>
					<span className="ivh-sc-muted">{t("variants.editionFlagDesc")}</span>
				</div>

				<div className="ivh-variants-flag-actions">
					{onToggleVariantFlag ? (
						<button
							type="button"
							className={`ivh-btn ${work.capaVariante ? "ivh-btn-primary" : "ivh-btn-subtle"}`}
							onClick={() => void onToggleVariantFlag(work)}
						>
							{work.capaVariante ? `✓ ${t("variants.badgeShort")}` : `+ ${t("variants.badgeShort")}`}
						</button>
					) : null}
					{showcaseItems.length > 0 ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={() => {
								const activeIdx = Math.max(
									0,
									showcaseItems.findIndex((i) => i.isActive)
								);
								onOpenCoverLightbox(activeIdx);
							}}
						>
							🔍 {t("variants.carouselBtn", { count: showcaseItems.length })}
						</button>
					) : null}
				</div>
			</div>

			{/* Upload / Drag & Drop / Ctrl+V / URL Composer */}
			{onAddVariantCover ? (
				<div className="ivh-panel-box ivh-variants-composer">
					<div className="ivh-panel-kicker">✦ {t("variants.addTitle")}</div>

					<div className="ivh-variants-form-row">
						<label className="ivh-form-field">
							<span>{t("variants.labelField")}</span>
							<input
								type="text"
								className="ivh-input"
								value={rotulo}
								placeholder={t("variants.labelPlaceholder")}
								onChange={(e) => setRotulo(e.target.value)}
							/>
						</label>
						<label className="ivh-form-field">
							<span>{t("variants.artistField")}</span>
							<input
								type="text"
								className="ivh-input"
								value={artista}
								placeholder={t("variants.artistPlaceholder")}
								onChange={(e) => setArtista(e.target.value)}
							/>
						</label>
						<label className="ivh-form-field">
							<span>{t("variants.typeField")}</span>
							<input
								type="text"
								list="ivh-variant-types-datalist"
								className="ivh-input"
								value={tipo}
								placeholder={t("variants.typePlaceholder")}
								onChange={(e) => setTipo(e.target.value)}
							/>
							<datalist id="ivh-variant-types-datalist">
								{VARIANT_COVER_TYPES.map((vt) => (
									<option key={vt} value={vt} />
								))}
							</datalist>
						</label>
					</div>

					<div className="ivh-variants-checks">
						<label className="ivh-check-inline">
							<input
								type="checkbox"
								checked={setAsActive}
								onChange={(e) => setSetAsActive(e.target.checked)}
							/>
							<span>{t("variants.setActiveOnAdd")}</span>
						</label>
						<label className="ivh-check-inline">
							<input
								type="checkbox"
								checked={markEdition}
								onChange={(e) => setMarkEdition(e.target.checked)}
							/>
							<span>{t("variants.markEditionOnAdd")}</span>
						</label>
					</div>

					<input
						ref={fileInputRef}
						type="file"
						accept="image/*"
						multiple
						style={{ display: "none" }}
						onChange={(e) => {
							if (e.target.files) void handleUploadFiles(e.target.files);
							e.target.value = "";
						}}
					/>

					<div
						className={`ivh-gallery-dropzone ivh-variants-dropzone ${
							dragging ? "is-dragover" : ""
						}`}
						role="button"
						tabIndex={0}
						onClick={() => fileInputRef.current?.click()}
						onKeyDown={(e) => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault();
								fileInputRef.current?.click();
							}
						}}
						onDragOver={(e) => {
							e.preventDefault();
							setDragging(true);
						}}
						onDragLeave={() => setDragging(false)}
						onDrop={(e) => {
							e.preventDefault();
							setDragging(false);
							if (e.dataTransfer.files) {
								void handleUploadFiles(e.dataTransfer.files);
							}
						}}
					>
						<span>🎨</span>
						<strong>{uploading ? t("variants.saving") : `+ ${t("variants.dropBtn")}`}</strong>
						<small>{t("variants.dropHint")}</small>
					</div>

					<div className="ivh-variants-url-row">
						<input
							type="url"
							className="ivh-input"
							value={remoteUrl}
							placeholder={t("variants.urlPlaceholder")}
							onChange={(e) => setRemoteUrl(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && remoteUrl.trim() && !uploading) {
									e.preventDefault();
									void handleDownloadUrl();
								}
							}}
						/>
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							disabled={uploading || !remoteUrl.trim()}
							onClick={() => void handleDownloadUrl()}
						>
							⬇ {t("variants.urlBtn")}
						</button>
					</div>
				</div>
			) : null}

			{/* Covers Grid (Primary + All Variant Covers) */}
			{showcaseItems.length > 0 ? (
				<div className="ivh-variants-grid">
					{showcaseItems.map((item, idx) => {
						const isEditingThis = !item.isPrimary && editingPath === item.path;
						return (
							<article
								key={item.id}
								className={`ivh-variant-card ${item.isActive ? "is-active" : ""}`}
							>
								<div className="ivh-variant-thumb-wrap">
									<button
										type="button"
										className="ivh-variant-thumb-btn"
										onClick={() => onOpenCoverLightbox(idx)}
										title={t("variants.openLightboxHint")}
									>
										<img src={item.url} alt={item.label} loading="lazy" />
									</button>
									{item.isActive ? (
										<span className="ivh-variant-active-badge">
											✓ {t("variants.activeBadge")}
										</span>
									) : null}
									{item.type ? (
										<span className="ivh-variant-type-badge">{item.type}</span>
									) : null}
								</div>

								<div className="ivh-variant-card-body">
									{isEditingThis ? (
										<div className="ivh-variant-inline-edit">
											<input
												type="text"
												className="ivh-input"
												value={editRotulo}
												placeholder={t("variants.labelField")}
												onChange={(e) => setEditRotulo(e.target.value)}
											/>
											<input
												type="text"
												className="ivh-input"
												value={editArtista}
												placeholder={t("variants.artistField")}
												onChange={(e) => setEditArtista(e.target.value)}
											/>
											<input
												type="text"
												list="ivh-variant-types-datalist"
												className="ivh-input"
												value={editTipo}
												placeholder={t("variants.typeField")}
												onChange={(e) => setEditTipo(e.target.value)}
											/>
											<div className="ivh-variant-inline-edit-btns">
												<button
													type="button"
													className="ivh-btn ivh-btn-primary ivh-btn-xs"
													onClick={() => void saveEditingVariant()}
												>
													✓ {t("variants.saveMetaBtn")}
												</button>
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle ivh-btn-xs"
													onClick={() => setEditingPath(null)}
												>
													{t("variants.cancelMetaBtn")}
												</button>
											</div>
										</div>
									) : (
										<>
											<strong className="ivh-variant-card-label" title={item.label}>
												{item.label}
											</strong>
											{item.artist ? (
												<span className="ivh-variant-card-artist">
													✎ {item.artist}
												</span>
											) : null}
											<div className="ivh-variant-card-actions">
												{onSetActiveCover ? (
													<button
														type="button"
														className={`ivh-btn ivh-btn-xs ${
															item.isActive ? "ivh-btn-primary" : "ivh-btn-subtle"
														}`}
														disabled={item.isActive}
														onClick={() =>
															void onSetActiveCover(
																work,
																item.isPrimary ? "" : item.path
															)
														}
													>
														{item.isActive
															? `✓ ${t("variants.activeBadge")}`
															: t("variants.setActiveBtn")}
													</button>
												) : null}

												{!item.isPrimary && onUpdateVariantMeta ? (
													<button
														type="button"
														className="ivh-btn ivh-btn-subtle ivh-btn-xs"
														title={t("variants.editMetaBtn")}
														onClick={() => startEditingVariant(item.path)}
													>
														✎
													</button>
												) : null}

												{!item.isPrimary && onRemoveVariantCover ? (
													confirmDeletePath === item.path ? (
														<button
															type="button"
															className="ivh-log-confirm-btn"
															onClick={() => {
																setConfirmDeletePath(null);
																void onRemoveVariantCover(work, item.path);
															}}
														>
															{t("variants.removeConfirm")}
														</button>
													) : (
														<button
															type="button"
															className="ivh-btn ivh-btn-subtle ivh-btn-xs"
															title={t("variants.removeTitle")}
															onClick={() => setConfirmDeletePath(item.path)}
														>
															×
														</button>
													)
												) : null}
											</div>
										</>
									)}
								</div>
							</article>
						);
					})}
				</div>
			) : (
				<div className="ivh-log-empty">{t("variants.emptyHint")}</div>
			)}

			{showcaseItems.length === 1 && work.capasVariantes.length === 0 ? (
				<div className="ivh-log-empty">{t("variants.emptyHint")}</div>
			) : null}
		</div>
	);
};
