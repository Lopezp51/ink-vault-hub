import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	OWNERSHIP_STATUSES,
	READING_STATUSES,
	WORK_FORMATS,
	WORK_TYPES,
	inferSeriesAndVolume,
} from "../../data/publishersAndTypes";
import { candidateToWorkDraft } from "../../providers/normalizeCandidate";
import {
	enrichComicVineCandidate,
	lookupByIsbn,
	searchBooks,
	searchComics,
	searchManga,
} from "../../providers/searchProviders";
import type { SearchModeId, WorkSearchCandidate } from "../../providers/types";
import type {
	CanonicalWorkType,
	CharacterRecord,
	InkVaultSettings,
	OwnershipStatus,
	ReadingStatus,
	WorkEditableFields,
	WorkMedia,
} from "../../types/work";
import { createEmptyWorkDraft } from "./WorkDetailModal";
import { CharacterChipsInput } from "./CharacterChipsInput";

interface AddWorkModalProps {
	settings: InkVaultSettings;
	knownCharacters?: CharacterRecord[];
	onClose: () => void;
	onOpenSettings: () => void;
	onUploadImage: (
		file: Blob & { name?: string },
		kind: "cover" | "hero",
		titleHint: string
	) => Promise<{ vaultPath: string; previewUrl: string }>;
	onCreateWork: (
		fields: WorkEditableFields,
		options: { downloadCover: boolean }
	) => Promise<void>;
}

function parseCsv(val: string): string[] {
	return val
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

export const AddWorkModal: React.FC<AddWorkModalProps> = ({
	settings,
	knownCharacters = [],
	onClose,
	onOpenSettings,
	onUploadImage,
	onCreateWork,
}) => {
	const {
		t,
		L,
		getWorkTypeLabel,
		getOwnershipLabel,
		getReadingStatusLabel,
		getMediaLabel,
	} = useI18n();

	const [mode, setMode] = useState<SearchModeId>("isbn");
	const [query, setQuery] = useState("");
	const [bookSource, setBookSource] = useState<"google-books" | "open-library">("google-books");
	const [mangaSource, setMangaSource] = useState<"anilist" | "jikan">("anilist");
	const [comicSource, setComicSource] = useState<"comic-vine" | "metron">("comic-vine");
	const [comicResource, setComicResource] = useState<"volume" | "issue">("volume");

	const [searching, setSearching] = useState(false);
	const [enriching, setEnriching] = useState(false);
	const [errorMsg, setErrorMsg] = useState<string | null>(null);
	const [warnings, setWarnings] = useState<string[]>([]);
	const [results, setResults] = useState<WorkSearchCandidate[]>([]);
	const [hasSearched, setHasSearched] = useState(false);

	const [step, setStep] = useState<"search" | "review">("search");
	const [selectedSourceLabel, setSelectedSourceLabel] = useState<string>("");
	const [draft, setDraft] = useState<WorkEditableFields>(() => createEmptyWorkDraft());
	const [coverPreviewUrl, setCoverPreviewUrl] = useState<string>("");
	const [uploadingCover, setUploadingCover] = useState(false);
	const [isDraggingCover, setIsDraggingCover] = useState(false);
	const [downloadCover, setDownloadCover] = useState(true);
	const [saving, setSaving] = useState(false);
	const fileInputRef = useRef<HTMLInputElement | null>(null);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const handleLocalCoverFile = async (file: Blob & { name?: string }) => {
		setUploadingCover(true);
		setErrorMsg(null);
		try {
			const { vaultPath, previewUrl } = await onUploadImage(
				file,
				"cover",
				draft.titulo || "capa"
			);
			setDraft((prev) => ({ ...prev, cover: vaultPath }));
			setCoverPreviewUrl(previewUrl);
			setDownloadCover(false);
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : String(err));
		} finally {
			setUploadingCover(false);
		}
	};

	// Allow Ctrl+V pasting an image directly when on the review/manual step
	useEffect(() => {
		if (step !== "review") return;
		const onPaste = (e: ClipboardEvent) => {
			const items = e.clipboardData?.items;
			if (!items) return;
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item.type.startsWith("image/")) {
					const blob = item.getAsFile();
					if (blob) {
						e.preventDefault();
						void handleLocalCoverFile(blob);
						return;
					}
				}
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [step, draft.titulo]);

	const switchMode = (next: SearchModeId) => {
		setMode(next);
		setErrorMsg(null);
		setWarnings([]);
		setResults([]);
		setHasSearched(false);
		if (next === "manual") {
			setSelectedSourceLabel("");
			setDraft(createEmptyWorkDraft());
			setCoverPreviewUrl("");
			setStep("review");
		} else {
			setStep("search");
		}
	};

	const runSearch = async () => {
		const trimmed = query.trim();
		if (!trimmed) return;
		setSearching(true);
		setErrorMsg(null);
		setWarnings([]);
		setHasSearched(true);

		try {
			const res =
				mode === "isbn"
					? await lookupByIsbn(trimmed, settings)
					: mode === "books"
						? await searchBooks(trimmed, settings, bookSource)
						: mode === "manga"
							? await searchManga(trimmed, mangaSource)
							: await searchComics(trimmed, settings, {
									source: comicSource,
									resource: comicResource,
								});

			setResults(res.candidates);
			setWarnings(res.warnings);
		} catch (err) {
			setResults([]);
			setErrorMsg(err instanceof Error ? err.message : String(err));
		} finally {
			setSearching(false);
		}
	};

	const handleSelectCandidate = async (candidate: WorkSearchCandidate) => {
		setEnriching(true);
		setErrorMsg(null);
		try {
			const finalCandidate =
				candidate.source === "comic-vine" && candidate.detailUrl
					? await enrichComicVineCandidate(candidate, settings.comicVineApiKey)
					: candidate;
			setDraft(candidateToWorkDraft(finalCandidate));
			setCoverPreviewUrl(finalCandidate.coverUrl);
			setSelectedSourceLabel(finalCandidate.sourceLabel);
			setDownloadCover(Boolean(finalCandidate.coverUrl));
			setStep("review");
		} finally {
			setEnriching(false);
		}
	};

	const handleSubmit = async () => {
		if (!draft.titulo.trim()) return;
		setSaving(true);
		try {
			await onCreateWork(
				{ ...draft, revisado: false },
				{ downloadCover: downloadCover && /^https?:\/\//i.test(draft.cover.trim()) }
			);
			onClose();
		} catch (err) {
			setErrorMsg(err instanceof Error ? err.message : String(err));
		} finally {
			setSaving(false);
		}
	};

	const placeholders: Record<Exclude<SearchModeId, "manual">, string> = {
		isbn: t("addWork.placeholder.isbn"),
		books: t("addWork.placeholder.books"),
		manga: t("addWork.placeholder.manga"),
		comics: t("addWork.placeholder.comics"),
	};

	const showComicKeyHint =
		mode === "comics" && comicSource === "comic-vine" && !settings.comicVineApiKey.trim();

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div
				className="ivh-modal ivh-modal-add"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Header */}
				<div className="ivh-add-header">
					<div>
						<span className="ivh-panel-kicker">✨ {t("addWork.kicker")}</span>
						<h2 className="ivh-add-title">{t("addWork.title")}</h2>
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

				{/* Mode Tabs */}
				<div className="ivh-add-modes" role="tablist">
					{(
						[
							["isbn", "🏷️", t("addWork.mode.isbn")],
							["books", "📖", t("addWork.mode.books")],
							["manga", "🇯🇵", t("addWork.mode.manga")],
							["comics", "🦸", t("addWork.mode.comics")],
							["manual", "✍️", t("addWork.mode.manual")],
						] as Array<[SearchModeId, string, string]>
					).map(([id, icon, label]) => (
						<button
							key={id}
							type="button"
							role="tab"
							aria-selected={mode === id}
							className={`ivh-add-mode-btn ${mode === id ? "is-active" : ""}`}
							onClick={() => switchMode(id)}
						>
							<span>{icon}</span>
							<span>{label}</span>
						</button>
					))}
				</div>

				{/* Body */}
				<div className="ivh-add-body">
					{step === "search" && mode !== "manual" ? (
						<div className="ivh-add-search-pane">
							<div className="ivh-add-search-bar">
								<input
									type="text"
									className="ivh-input ivh-add-search-input"
									value={query}
									placeholder={placeholders[mode]}
									autoFocus
									onChange={(e) => setQuery(e.target.value)}
									onKeyDown={(e) => {
										if (e.key === "Enter") {
											e.preventDefault();
											void runSearch();
										}
									}}
								/>

								{mode === "books" ? (
									<select
										className="ivh-select"
										value={bookSource}
										onChange={(e) =>
											setBookSource(
												e.target.value as "google-books" | "open-library"
											)
										}
									>
										<option value="google-books">Google Books</option>
										<option value="open-library">Open Library</option>
									</select>
								) : null}

								{mode === "manga" ? (
									<select
										className="ivh-select"
										value={mangaSource}
										onChange={(e) =>
											setMangaSource(e.target.value as "anilist" | "jikan")
										}
									>
										<option value="anilist">AniList (GraphQL)</option>
										<option value="jikan">Jikan (MAL)</option>
									</select>
								) : null}

								{mode === "comics" ? (
									<>
										<select
											className="ivh-select"
											value={comicSource}
											onChange={(e) =>
												setComicSource(
													e.target.value as "comic-vine" | "metron"
												)
											}
										>
											<option value="comic-vine">Comic Vine</option>
											<option value="metron">Metron</option>
										</select>
										{comicSource === "comic-vine" ? (
											<select
												className="ivh-select"
												value={comicResource}
												onChange={(e) =>
													setComicResource(
														e.target.value as "volume" | "issue"
													)
												}
											>
												<option value="volume">
													{L("Séries / Volumes", "Series / Volumes")}
												</option>
												<option value="issue">
													{L("Edições avulsas (#)", "Single Issues (#)")}
												</option>
											</select>
										) : null}
									</>
								) : null}

								<button
									type="button"
									className="ivh-btn ivh-btn-primary ivh-btn-strong"
									disabled={searching || !query.trim()}
									onClick={() => void runSearch()}
								>
									{searching ? t("addWork.searching") : t("addWork.searchBtn")}
								</button>
							</div>

							{showComicKeyHint ? (
								<div className="ivh-info-banner">
									<span>🔑</span>
									<span>
										{t("addWork.comicVineKeyHint")}{" "}
										<button
											type="button"
											className="ivh-link-inline"
											onClick={() => {
												onClose();
												onOpenSettings();
											}}
										>
											{t("addWork.openIntegrations")} ↗
										</button>
									</span>
								</div>
							) : null}

							{errorMsg ? (
								<div className="ivh-test-result is-err">
									<span>✕</span>
									<span>{errorMsg}</span>
								</div>
							) : null}

							{warnings.length > 0 ? (
								<div className="ivh-info-banner">
									<span>ℹ️</span>
									<span>{warnings.join(" · ")}</span>
								</div>
							) : null}

							{enriching ? (
								<div className="ivh-add-empty">
									{L("Carregando equipe criativa e detalhes...", "Loading credits and details...")}
								</div>
							) : results.length > 0 ? (
								<div className="ivh-add-results-grid">
									{results.map((item) => (
										<button
											key={item.id}
											type="button"
											className="ivh-add-result-card"
											onClick={() => void handleSelectCandidate(item)}
										>
											<div className="ivh-add-res-cover">
												{item.coverUrl ? (
													<img src={item.coverUrl} alt={item.titulo} loading="lazy" />
												) : (
													<div className="ivh-cover-fallback">{item.titulo}</div>
												)}
												<span className="ivh-add-source-pill">
													{item.sourceLabel}
												</span>
											</div>
											<div className="ivh-add-res-info">
												<strong title={item.titulo}>{item.titulo}</strong>
												<span className="ivh-add-res-meta">
													{[
														...item.seloOriginal,
														...item.editora,
														item.dataPublicacao ? item.dataPublicacao.slice(0, 4) : "",
														item.paginas ? `${item.paginas}p` : "",
														item.totalVolumesSerie ? `${item.totalVolumesSerie} vols` : "",
													]
														.filter(Boolean)
														.slice(0, 3)
														.join(" · ")}
												</span>
												{item.autores.length > 0 || item.roteiro.length > 0 ? (
													<span className="ivh-add-res-creators">
														{[...item.roteiro, ...item.arte, ...item.autores]
															.slice(0, 2)
															.join(", ")}
													</span>
												) : null}
											</div>
										</button>
									))}
								</div>
							) : hasSearched && !searching ? (
								<div className="ivh-add-empty">
									<p>{t("addWork.noResults")}</p>
									<button
										type="button"
										className="ivh-btn ivh-btn-subtle"
										onClick={() => switchMode("manual")}
									>
										✍️ {t("addWork.switchManual")}
									</button>
								</div>
							) : (
								<div className="ivh-add-empty">
									<p>
										{mode === "isbn"
											? L(
													"Digite ou cole um ISBN-10 ou ISBN-13 (ex.: 9788545702870). A busca consulta BrasilAPI (CBL) + Google Books + Open Library automaticamente.",
													"Enter an ISBN-10 or ISBN-13. Automatically cascades BrasilAPI (CBL) + Google Books + Open Library."
												)
											: mode === "books"
												? L(
														"Busque por título ou autor no Google Books (com fallback automático no Open Library).",
														"Search by title or author on Google Books (with automatic Open Library fallback)."
													)
												: mode === "manga"
													? L(
															"Busque mangás e light novels no AniList GraphQL (zero-config, capas HD, volumes e equipe).",
															"Search manga and light novels on AniList GraphQL (zero-config, HD covers, volumes and staff)."
														)
													: L(
															"Busque séries ou edições avulsas de HQs no Comic Vine (ou Metron).",
															"Search comic series or single issues on Comic Vine (or Metron)."
														)}
									</p>
								</div>
							)}
						</div>
					) : (
						/* STEP 2: REVIEW & CREATE */
						<div className="ivh-add-review-grid">
							<aside className="ivh-add-review-left">
								<input
									ref={fileInputRef}
									type="file"
									accept="image/*"
									style={{ display: "none" }}
									onChange={(e) => {
										const f = e.target.files?.[0];
										if (f) void handleLocalCoverFile(f);
										e.target.value = "";
									}}
								/>

								<div
									className={`ivh-add-preview-poster is-clickable ${
										isDraggingCover ? "is-dragover" : ""
									}`}
									role="button"
									tabIndex={0}
									title={L(
										"Clique para escolher imagem, arraste um arquivo ou pressione Ctrl+V",
										"Click to browse image, drag a file, or press Ctrl+V"
									)}
									onClick={() => fileInputRef.current?.click()}
									onKeyDown={(e) => {
										if (e.key === "Enter" || e.key === " ") {
											e.preventDefault();
											fileInputRef.current?.click();
										}
									}}
									onDragOver={(e) => {
										e.preventDefault();
										setIsDraggingCover(true);
									}}
									onDragLeave={() => setIsDraggingCover(false)}
									onDrop={(e) => {
										e.preventDefault();
										setIsDraggingCover(false);
										const f = e.dataTransfer.files?.[0];
										if (f && f.type.startsWith("image/")) {
											void handleLocalCoverFile(f);
										}
									}}
								>
									{coverPreviewUrl || /^https?:\/\//i.test(draft.cover) ? (
										<img
											src={coverPreviewUrl || draft.cover}
											alt={draft.titulo || "Preview"}
										/>
									) : (
										<div className="ivh-cover-fallback ivh-cover-drop-hint">
											<span>📁</span>
											<strong>
												{uploadingCover
													? L("Salvando...", "Saving...")
													: L("Escolher capa", "Choose cover")}
											</strong>
											<small>
												{L(
													"Clique, arraste ou Ctrl+V",
													"Click, drop, or Ctrl+V"
												)}
											</small>
										</div>
									)}
								</div>

								<div className="ivh-cover-picker-actions">
									<button
										type="button"
										className="ivh-btn ivh-btn-subtle"
										disabled={uploadingCover}
										onClick={() => fileInputRef.current?.click()}
									>
										📁{" "}
										{uploadingCover
											? L("Salvando...", "Saving...")
											: L("Escolher imagem", "Choose image")}
									</button>
									{draft.cover ? (
										<button
											type="button"
											className="ivh-btn ivh-btn-subtle"
											onClick={() => {
												setDraft({ ...draft, cover: "" });
												setCoverPreviewUrl("");
											}}
											title={L("Remover capa", "Remove cover")}
										>
											✕
										</button>
									) : null}
								</div>

								{selectedSourceLabel ? (
									<div className="ivh-add-source-badge">
										✓ {t("addWork.importedFrom", { source: selectedSourceLabel })}
									</div>
								) : null}

								<label className="ivh-form-field">
									<span>
										{L("Ou cole URL / caminho", "Or paste URL / path")}
									</span>
									<input
										type="text"
										className="ivh-input"
										value={draft.cover}
										placeholder="https://... ou assets/covers/..."
										onChange={(e) => {
											const val = e.target.value;
											setDraft({ ...draft, cover: val });
											setCoverPreviewUrl(/^https?:\/\//i.test(val.trim()) ? val.trim() : "");
										}}
									/>
								</label>

								{/^https?:\/\//i.test(draft.cover.trim()) ? (
									<label className="ivh-check-inline">
										<input
											type="checkbox"
											checked={downloadCover}
											onChange={(e) => setDownloadCover(e.target.checked)}
										/>
										<span>
											{t("addWork.downloadCoverLocal", {
												folder: settings.coversFolder,
											})}
										</span>
									</label>
								) : null}

								<div className="ivh-add-revisado-note">
									🏷️ <code>revisado: false</code> —{" "}
									{L(
										"salvo automaticamente para revisão/enriquecimento futuro.",
										"saved automatically for future review/enrichment."
									)}
								</div>
							</aside>

							<section className="ivh-add-review-form">
								<div className="ivh-edit-section">
									<div className="ivh-panel-kicker">
										{L("IDENTIFICAÇÃO & SÉRIE", "IDENTITY & SERIES")}
									</div>
									<div className="ivh-form-grid">
										<label className="ivh-form-field ivh-span-2">
											<span>{L("Título *", "Title *")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.titulo}
												autoFocus={mode === "manual"}
												onChange={(e) => {
													const nextTitle = e.target.value;
													const inf = inferSeriesAndVolume(nextTitle);
													setDraft((prev) => ({
														...prev,
														titulo: nextTitle,
														serie:
															mode === "manual" && !prev.serie && inf.volume
																? inf.serie
																: prev.serie,
														volume:
															mode === "manual" && !prev.volume && inf.volume
																? inf.volume
																: prev.volume,
													}));
												}}
											/>
										</label>

										<label className="ivh-form-field">
											<span>{L("Tipo de Obra", "Work Type")}</span>
											<select
												className="ivh-select"
												value={draft.tipoObra}
												onChange={(e) =>
													setDraft({
														...draft,
														tipoObra: e.target.value as CanonicalWorkType,
													})
												}
											>
												{WORK_TYPES.filter((w) => w.canonical).map((w) => (
													<option key={w.id} value={w.canonical!}>
														{getWorkTypeLabel(w.id)}
													</option>
												))}
											</select>
										</label>

										<label className="ivh-form-field">
											<span>{L("Série", "Series")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.serie}
												onChange={(e) =>
													setDraft({ ...draft, serie: e.target.value })
												}
											/>
										</label>

										<div className="ivh-form-row-2">
											<label className="ivh-form-field">
												<span>{L("Volume (ex: 1 ou 1-3)", "Volume")}</span>
												<input
													type="text"
													className="ivh-input"
													value={draft.volume}
													onChange={(e) =>
														setDraft({ ...draft, volume: e.target.value })
													}
												/>
											</label>
											<label className="ivh-form-field">
												<span>{L("Total Vols.", "Total Vols.")}</span>
												<input
													type="number"
													className="ivh-input"
													value={draft.totalVolumesSerie ?? ""}
													onChange={(e) =>
														setDraft({
															...draft,
															totalVolumesSerie: e.target.value
																? Number(e.target.value)
																: null,
														})
													}
												/>
											</label>
										</div>

										<label className="ivh-form-field">
											<span>
												{L("Coleções / Sagas (vírgula)", "Collections / Sagas")}
											</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.colecoes.join(", ")}
												onChange={(e) =>
													setDraft({
														...draft,
														colecoes: parseCsv(e.target.value),
													})
												}
											/>
										</label>

										<div className="ivh-form-field ivh-span-2">
											<span>👤 {t("characters.field.workCharacters")}</span>
											<CharacterChipsInput
												value={draft.personagens}
												knownCharacters={knownCharacters}
												onChange={(personagens) =>
													setDraft({ ...draft, personagens })
												}
											/>
										</div>
									</div>
								</div>

								<div className="ivh-edit-section">
									<div className="ivh-panel-kicker">
										{L("EDITORA, EQUIPE & EDIÇÃO", "PUBLISHER, CREDITS & EDITION")}
									</div>
									<div className="ivh-form-grid">
										<label className="ivh-form-field">
											<span>{L("Selo Original (DC, Marvel...)", "Original Imprint")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.seloOriginal.join(", ")}
												onChange={(e) =>
													setDraft({
														...draft,
														seloOriginal: parseCsv(e.target.value),
													})
												}
											/>
										</label>
										<label className="ivh-form-field">
											<span>{L("Editora BR (Panini, JBC...)", "Publisher")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.editora.join(", ")}
												onChange={(e) =>
													setDraft({
														...draft,
														editora: parseCsv(e.target.value),
													})
												}
											/>
										</label>

										<label className="ivh-form-field">
											<span>{L("Autores (Livros)", "Authors")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.autores.join(", ")}
												onChange={(e) =>
													setDraft({
														...draft,
														autores: parseCsv(e.target.value),
													})
												}
											/>
										</label>
										<label className="ivh-form-field">
											<span>{L("Roteiro", "Writer")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.roteiro.join(", ")}
												onChange={(e) =>
													setDraft({
														...draft,
														roteiro: parseCsv(e.target.value),
													})
												}
											/>
										</label>

										<label className="ivh-form-field">
											<span>{L("Arte", "Art")}</span>
											<input
												type="text"
												className="ivh-input"
												value={draft.arte.join(", ")}
												onChange={(e) =>
													setDraft({ ...draft, arte: parseCsv(e.target.value) })
												}
											/>
										</label>
										<label className="ivh-form-field">
											<span>{L("Formato", "Format")}</span>
											<select
												className="ivh-select"
												value={draft.formato}
												onChange={(e) =>
													setDraft({ ...draft, formato: e.target.value })
												}
											>
												<option value="">—</option>
												{WORK_FORMATS.map((f) => (
													<option key={f} value={f}>
														{f}
													</option>
												))}
											</select>
										</label>

										<div className="ivh-form-row-2">
											<label className="ivh-form-field">
												<span>{L("Páginas", "Pages")}</span>
												<input
													type="number"
													className="ivh-input"
													value={draft.paginas ?? ""}
													onChange={(e) =>
														setDraft({
															...draft,
															paginas: e.target.value
																? Number(e.target.value)
																: null,
														})
													}
												/>
											</label>
											<label className="ivh-form-field">
												<span>ISBN</span>
												<input
													type="text"
													className="ivh-input"
													value={draft.isbn}
													onChange={(e) =>
														setDraft({ ...draft, isbn: e.target.value })
													}
												/>
											</label>
										</div>

										<label className="ivh-form-field">
											<span>{L("Data de Publicação", "Publication Date")}</span>
											<input
												type="date"
												className="ivh-input"
												value={draft.dataPublicacao}
												onChange={(e) =>
													setDraft({
														...draft,
														dataPublicacao: e.target.value,
													})
												}
											/>
										</label>
									</div>
								</div>

								<div className="ivh-edit-section">
									<div className="ivh-panel-kicker">
										{L("POSSE, COMPRA & LEITURA", "OWNERSHIP, PURCHASE & READING")}
									</div>
									<div className="ivh-form-grid">
										<label className="ivh-form-field">
											<span>{L("Posse / Situação", "Ownership")}</span>
											<select
												className="ivh-select"
												value={draft.posse}
												onChange={(e) =>
													setDraft({
														...draft,
														posse: e.target.value as OwnershipStatus,
													})
												}
											>
												{OWNERSHIP_STATUSES.map((st) => (
													<option key={st} value={st}>
														{getOwnershipLabel(st)}
													</option>
												))}
											</select>
										</label>

										<label className="ivh-form-field">
											<span>{L("Status de Leitura", "Reading Status")}</span>
											<select
												className="ivh-select"
												value={draft.statusLeitura}
												onChange={(e) =>
													setDraft({
														...draft,
														statusLeitura: e.target.value as ReadingStatus,
													})
												}
											>
												{READING_STATUSES.map((st) => (
													<option key={st} value={st}>
														{getReadingStatusLabel(st)}
													</option>
												))}
											</select>
										</label>

										<label className="ivh-form-field">
											<span>{L("Mídia", "Media")}</span>
											<select
												className="ivh-select"
												value={draft.midia}
												onChange={(e) =>
													setDraft({
														...draft,
														midia: e.target.value as WorkMedia,
													})
												}
											>
												<option value="Física">{getMediaLabel("Física")}</option>
												<option value="Digital">{getMediaLabel("Digital")}</option>
											</select>
										</label>

										<div className="ivh-form-row-2">
											<label className="ivh-form-field">
												<span>{L("Valor Pago", "Price Paid")}</span>
												<input
													type="number"
													step="0.01"
													className="ivh-input"
													value={draft.valorPago ?? ""}
													onChange={(e) =>
														setDraft({
															...draft,
															valorPago: e.target.value
																? Number(e.target.value)
																: null,
														})
													}
												/>
											</label>
											<label className="ivh-form-field">
												<span>{L("Data Compra", "Purchase Date")}</span>
												<input
													type="date"
													className="ivh-input"
													value={draft.dataCompra}
													onChange={(e) =>
														setDraft({
															...draft,
															dataCompra: e.target.value,
														})
													}
												/>
											</label>
										</div>

										<div className="ivh-checks-row ivh-span-2">
											<label className="ivh-check-inline">
												<input
													type="checkbox"
													checked={draft.capaVariante}
													onChange={(e) =>
														setDraft({
															...draft,
															capaVariante: e.target.checked,
														})
													}
												/>
												<span>✦ {t("variants.editFormCheckbox")}</span>
											</label>
										</div>
									</div>
								</div>

								{errorMsg ? (
									<div className="ivh-test-result is-err">
										<span>✕</span>
										<span>{errorMsg}</span>
									</div>
								) : null}
							</section>
						</div>
					)}
				</div>

				{/* Footer */}
				<div className="ivh-add-footer">
					{step === "review" && mode !== "manual" ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={() => setStep("search")}
						>
							← {t("addWork.backToResults")}
						</button>
					) : (
						<span className="ivh-sc-muted">
							{L(
								"Pastas estáveis: salvo automaticamente em Acervo/{Tipo}/",
								"Stable folders: saved automatically to Acervo/{Type}/"
							)}
						</span>
					)}

					<div className="ivh-add-footer-right">
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={onClose}
						>
							{t("modal.cancel")}
						</button>
						{step === "review" ? (
							<button
								type="button"
								className="ivh-btn ivh-btn-primary ivh-btn-strong"
								disabled={saving || !draft.titulo.trim()}
								onClick={() => void handleSubmit()}
							>
								{saving ? t("addWork.creating") : `✓ ${t("addWork.createBtn")}`}
							</button>
						) : null}
					</div>
				</div>
			</div>
		</div>
	);
};
