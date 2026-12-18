import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	OWNERSHIP_STATUSES,
	OWNERSHIP_STATUS_COLORS,
	READING_STATUSES,
	READING_STATUS_COLORS,
	WORK_FORMATS,
	WORK_TYPES,
} from "../../data/publishersAndTypes";
import { resolveDynamicAccent } from "../../data/publisherTheme";
import { workRecordToEditable, type AddVariantCoverMeta } from "../../data/workWriter";
import {
	getLatestReadingDate,
	getLocalTodayIso,
	type ReadingLogEntry,
} from "../../data/readingLog";
import {
	enrichComicVineCandidate,
	lookupByIsbn,
	searchBooks,
	searchComics,
	searchManga,
} from "../../providers/searchProviders";
import type { WorkSearchCandidate } from "../../providers/types";
import type { SavedBannerItem } from "../../data/coverDownloader";
import { detectDigitalFormat } from "../../data/digitalReader";
import type { WorkNotebookData } from "../../data/workNotebook";
import { findListsContainingWork, listContainsWork } from "../../data/curatedLists";
import { parseCharacterVariantSyntax } from "../../data/characters";
import { buildCoverShowcaseItems, formatVariantCoverLabel } from "../../data/variantCovers";
import { StarRating } from "./StarRating";
import { WorkNotebookPanel } from "./WorkNotebookPanel";
import { GalleryLightbox } from "./GalleryLightbox";
import { CharacterChipsInput } from "./CharacterChipsInput";
import { VariantCoversPanel } from "./VariantCoversPanel";
import type {
	CanonicalWorkType,
	CharacterRecord,
	CuratedListMode,
	CuratedListRecord,
	HeroFitMode,
	InkVaultSettings,
	OwnershipStatus,
	ReadingStatus,
	SeriesBannerConfig,
	VariantCoverEntry,
	WorkEditableFields,
	WorkMedia,
	WorkPace,
	WorkRecord,
} from "../../types/work";

type EditTabId = "general" | "edition" | "ownership" | "media";
type CenterTabId = "diary" | "notes" | "covers" | "gallery";

const RATING_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export function createEmptyWorkDraft(): WorkEditableFields {
	return {
		titulo: "",
		tipoObra: "HQ",
		serie: "",
		volume: "",
		totalVolumesSerie: null,
		colecoes: [],
		universo: "",
		personagens: [],
		autores: [],
		roteiro: [],
		arte: [],
		cores: [],
		tradutor: [],
		editora: [],
		seloOriginal: [],
		formato: "",
		midia: "Física",
		paginas: null,
		isbn: "",
		edicoesOriginais: "",
		dataPublicacao: "",
		idiomaEdicao: "PT-BR",
		posse: "Na Estante",
		emprestadoPara: "",
		pegarEmPromocao: false,
		planejoPegarEm: "",
		assinatura: false,
		loja: "",
		valorCapa: null,
		valorPago: null,
		dataCompra: "",
		dataEntrega: "",
		ensacadoEm: "",
		localizacao: "",
		statusLeitura: "Não Iniciado",
		paginaAtual: 0,
		dataInicio: "",
		dataFim: "",
		ultimaLeitura: "",
		vezesLido: 0,
		nota: null,
		favorito: false,
		revisado: false,
		generos: [],
		moods: [],
		ritmo: "",
		caderno: false,
		cover: "",
		capaVariante: false,
		capaAtiva: "",
		capasVariantes: [],
		hero: "",
		heroPosition: 50,
		heroFit: "cover",
		arquivoLeitura: "",
		galeria: [],
		listas: [],
		tags: [],
		observacoes: "",
	};
}

function parseCsv(val: string): string[] {
	return val
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);
}

/**
 * Interactive 5-star widget supporting 0.5-star increments directly inside the KPI card.
 */
const InlineStarRating: React.FC<{
	value: number | null;
	onChange: (next: number | null) => void;
	labelClear: string;
	hint: string;
}> = ({ value, onChange, labelClear, hint }) => {
	const [hoverVal, setHoverVal] = useState<number | null>(null);
	const display = hoverVal ?? value ?? 0;

	return (
		<div
			className="ivh-inline-stars-wrap"
			onMouseLeave={() => setHoverVal(null)}
			title={hint}
		>
			<div className="ivh-inline-stars" role="radiogroup" aria-label={hint}>
				{[1, 2, 3, 4, 5].map((star) => {
					const fill =
						display >= star ? "full" : display >= star - 0.5 ? "half" : "empty";
					return (
						<span key={star} className={`ivh-star-slot is-${fill}`}>
							<button
								type="button"
								className="ivh-star-half-hit is-left"
								aria-label={`${star - 0.5} / 5`}
								onMouseEnter={() => setHoverVal(star - 0.5)}
								onClick={() =>
									onChange(value === star - 0.5 ? null : star - 0.5)
								}
							/>
							<button
								type="button"
								className="ivh-star-half-hit is-right"
								aria-label={`${star} / 5`}
								onMouseEnter={() => setHoverVal(star)}
								onClick={() => onChange(value === star ? null : star)}
							/>
							<svg
								viewBox="0 0 24 24"
								className="ivh-star-svg"
								aria-hidden="true"
							>
								<defs>
									<linearGradient id={`ivh-half-${star}`}>
										<stop offset="50%" stopColor="#fbbf24" />
										<stop offset="50%" stopColor="rgba(148,163,184,0.28)" />
									</linearGradient>
								</defs>
								<path
									d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"
									fill={
										fill === "full"
											? "#fbbf24"
											: fill === "half"
												? `url(#ivh-half-${star})`
												: "rgba(148,163,184,0.26)"
									}
								/>
							</svg>
						</span>
					);
				})}
			</div>
			{value !== null ? (
				<button
					type="button"
					className="ivh-star-clear"
					title={labelClear}
					onClick={() => onChange(null)}
				>
					×
				</button>
			) : null}
		</div>
	);
};

interface WorkDetailModalProps {
	work: WorkRecord | null;
	isCreateMode?: boolean;
	settings?: InkVaultSettings;
	defaultAccent: string;
	dynamicThemeEnabled: boolean;
	modalHeroHeightPx: number;
	onClose: () => void;
	onSave: (fields: WorkEditableFields, existingPath?: string) => Promise<void>;
	onToggleFavorite?: (work: WorkRecord) => Promise<void>;
	onQuickRate?: (work: WorkRecord, nextRating: number | null) => Promise<void>;
	onLoadReadingLog?: (filePath: string) => Promise<ReadingLogEntry[]>;
	onAddReadingLog?: (
		work: WorkRecord,
		entry: { date: string; page: number | null; obs: string }
	) => Promise<ReadingLogEntry[]>;
	onDeleteReadingLog?: (work: WorkRecord, rawLine: string) => Promise<ReadingLogEntry[]>;
	onOpenNote?: (filePath: string) => void;
	onUploadImage?: (
		file: Blob & { name?: string },
		kind: "cover" | "hero",
		titleHint: string
	) => Promise<{ vaultPath: string; previewUrl: string }>;
	onDownloadCoverUrl?: (
		imageUrl: string,
		titleHint: string
	) => Promise<{ vaultPath: string; previewUrl: string } | null>;
	onListSavedBanners?: () => Promise<SavedBannerItem[]>;
	onSaveSeriesBanner?: (seriesName: string, config: SeriesBannerConfig | null) => Promise<void>;
	onLoadNotebook?: (filePath: string) => Promise<WorkNotebookData>;
	onAddQuote?: (
		work: WorkRecord,
		entry: { text: string; page: number | null; speaker: string }
	) => Promise<WorkNotebookData>;
	onDeleteQuote?: (work: WorkRecord, rawLine: string) => Promise<WorkNotebookData>;
	onSaveReview?: (work: WorkRecord, reviewText: string) => Promise<WorkNotebookData>;
	onAddGalleryImage?: (work: WorkRecord, file: Blob & { name?: string }) => Promise<void>;
	onRemoveGalleryImage?: (work: WorkRecord, vaultPath: string) => Promise<void>;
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
	onOpenDigitalFile?: (work: WorkRecord) => Promise<void>;
	onRenderMarkdown?: (markdown: string, el: HTMLElement, sourcePath: string) => Promise<void>;
	curatedLists?: CuratedListRecord[];
	knownCharacters?: CharacterRecord[];
	onToggleWorkInList?: (list: CuratedListRecord, work: WorkRecord) => Promise<void>;
	onQuickCreateListWithWork?: (
		title: string,
		mode: CuratedListMode,
		work: WorkRecord
	) => Promise<void>;
	onOpenList?: (filePath: string) => void;
	onFilterBySeries?: (series: string) => void;
	onFilterByCollection?: (collection: string) => void;
	onFilterByCreator?: (creator: string) => void;
	onFilterByCharacter?: (characterName: string, includeVariants: boolean) => void;
}

export const WorkDetailModal: React.FC<WorkDetailModalProps> = ({
	work,
	isCreateMode = false,
	settings,
	defaultAccent,
	dynamicThemeEnabled,
	modalHeroHeightPx,
	onClose,
	onSave,
	onToggleFavorite,
	onQuickRate,
	onLoadReadingLog,
	onAddReadingLog,
	onDeleteReadingLog,
	onOpenNote,
	onUploadImage,
	onDownloadCoverUrl,
	onListSavedBanners,
	onSaveSeriesBanner,
	onLoadNotebook,
	onAddQuote,
	onDeleteQuote,
	onSaveReview,
	onAddGalleryImage,
	onRemoveGalleryImage,
	onAddVariantCover,
	onSetActiveCover,
	onUpdateVariantMeta,
	onRemoveVariantCover,
	onToggleVariantFlag,
	onOpenDigitalFile,
	onRenderMarkdown,
	curatedLists = [],
	knownCharacters = [],
	onToggleWorkInList,
	onQuickCreateListWithWork,
	onOpenList,
	onFilterBySeries,
	onFilterByCollection,
	onFilterByCreator,
	onFilterByCharacter,
}) => {
	const {
		t,
		L,
		formatCurrency,
		formatIsoDate,
		getOwnershipLabel,
		getReadingStatusLabel,
		getMediaLabel,
		getPaceLabel,
		getWorkTypeLabel,
	} = useI18n();

	const [isEditing, setIsEditing] = useState(isCreateMode);
	const [editTab, setEditTab] = useState<EditTabId>("general");
	const [centerTab, setCenterTab] = useState<CenterTabId>("diary");
	const [draft, setDraft] = useState<WorkEditableFields>(() =>
		work ? workRecordToEditable(work) : createEmptyWorkDraft()
	);
	const [saving, setSaving] = useState(false);
	const [uploadingKind, setUploadingKind] = useState<"cover" | "hero" | null>(null);
	const [uploadedHeroPreview, setUploadedHeroPreview] = useState<string | null>(null);
	const [savedBanners, setSavedBanners] = useState<SavedBannerItem[]>([]);
	const [applyingSeriesBanner, setApplyingSeriesBanner] = useState(false);
	const coverFileInputRef = useRef<HTMLInputElement | null>(null);
	const heroFileInputRef = useRef<HTMLInputElement | null>(null);
	const digitalFileInputRef = useRef<HTMLInputElement | null>(null);
	const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

	// Notebook (Quotes & Review) & Gallery Lightbox state
	const [notebook, setNotebook] = useState<WorkNotebookData>({
		quotes: [],
		review: "",
	});
	const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
	const [coverLightboxIdx, setCoverLightboxIdx] = useState<number | null>(null);
	const [uploadingGallery, setUploadingGallery] = useState(false);
	const [draggingGallery, setDraggingGallery] = useState(false);
	const [confirmDeleteGalleryPath, setConfirmDeleteGalleryPath] = useState<string | null>(null);

	// Quick Lists popover state
	const [showListsPopover, setShowListsPopover] = useState(false);
	const [quickListTitle, setQuickListTitle] = useState("");
	const [quickListMode, setQuickListMode] = useState<CuratedListMode>("reading-order");
	const [savingQuickList, setSavingQuickList] = useState(false);

	const memberLists = useMemo(
		() => (work ? findListsContainingWork(curatedLists, work) : []),
		[curatedLists, work]
	);

	// Inline API cover/metadata enrichment drawer inside Edit Mode
	const [showLookup, setShowLookup] = useState(false);
	const [lookupMode, setLookupMode] = useState<"isbn" | "books" | "manga" | "comics">("books");
	const [lookupQuery, setLookupQuery] = useState("");
	const [lookupBusy, setLookupBusy] = useState(false);
	const [lookupApplyingId, setLookupApplyingId] = useState<string | null>(null);
	const [lookupError, setLookupError] = useState<string | null>(null);
	const [lookupResults, setLookupResults] = useState<WorkSearchCandidate[]>([]);
	const [lookupFeedback, setLookupFeedback] = useState<string | null>(null);

	// Inline Reading Log state
	const [logEntries, setLogEntries] = useState<ReadingLogEntry[]>([]);
	const [logPage, setLogPage] = useState<string>(() =>
		work && work.paginaAtual > 0 ? String(work.paginaAtual) : ""
	);
	const [logDate, setLogDate] = useState<string>(() => getLocalTodayIso());
	const [logObs, setLogObs] = useState<string>("");
	const [loggingEntry, setLoggingEntry] = useState(false);
	const [confirmDeleteLine, setConfirmDeleteLine] = useState<string | null>(null);
	const [hasMoreLogScroll, setHasMoreLogScroll] = useState(false);
	const timelineRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		setDraft(work ? workRecordToEditable(work) : createEmptyWorkDraft());
		setLogPage(work && work.paginaAtual > 0 ? String(work.paginaAtual) : "");
		setLogDate(getLocalTodayIso());
		setLogObs("");
		setConfirmDeleteLine(null);
		setIsEditing(isCreateMode);
		setEditTab("general");
		setCenterTab("diary");
		setUploadedHeroPreview(null);
		setLightboxIdx(null);
		setCoverLightboxIdx(null);
		setConfirmDeleteGalleryPath(null);
		setShowLookup(false);
		setLookupResults([]);
		setLookupError(null);
		setLookupFeedback(null);
	}, [work?.filePath, isCreateMode]);

	// Load notebook (Quotes & Review)
	useEffect(() => {
		let cancelled = false;
		if (!work || isCreateMode || !onLoadNotebook) {
			setNotebook({ quotes: [], review: "" });
			return;
		}
		void onLoadNotebook(work.filePath).then((data) => {
			if (!cancelled) setNotebook(data);
		});
		return () => {
			cancelled = true;
		};
	}, [work?.filePath, work?.mtime, isCreateMode, onLoadNotebook]);

	// Load saved banners library when opening Media edit tab
	useEffect(() => {
		let cancelled = false;
		if (!isEditing || editTab !== "media" || !onListSavedBanners) return;
		void onListSavedBanners().then((items) => {
			if (!cancelled) setSavedBanners(items);
		});
		return () => {
			cancelled = true;
		};
	}, [isEditing, editTab, onListSavedBanners]);

	// Reset 2-click delete confirmation for gallery items
	useEffect(() => {
		if (!confirmDeleteGalleryPath) return;
		const id = window.setTimeout(() => setConfirmDeleteGalleryPath(null), 4500);
		return () => window.clearTimeout(id);
	}, [confirmDeleteGalleryPath]);

	// Allow Ctrl+V image upload when viewing the Gallery tab
	useEffect(() => {
		if (isEditing || centerTab !== "gallery" || !work || !onAddGalleryImage) return;
		const onPaste = (e: ClipboardEvent) => {
			const items = e.clipboardData?.items;
			if (!items) return;
			for (let i = 0; i < items.length; i++) {
				const item = items[i];
				if (item.type.startsWith("image/")) {
					const blob = item.getAsFile();
					if (blob) {
						e.preventDefault();
						setUploadingGallery(true);
						void onAddGalleryImage(work, blob).finally(() => setUploadingGallery(false));
						return;
					}
				}
			}
		};
		window.addEventListener("paste", onPaste);
		return () => window.removeEventListener("paste", onPaste);
	}, [isEditing, centerTab, work, onAddGalleryImage]);

	const openLookupDrawer = () => {
		const nextMode: "isbn" | "books" | "manga" | "comics" = draft.isbn.trim()
			? "isbn"
			: draft.tipoObra === "Manga" || draft.tipoObra === "Light Novel"
				? "manga"
				: draft.tipoObra === "HQ" || draft.tipoObra === "Graphic Novel"
					? "comics"
					: "books";
		setLookupMode(nextMode);
		setLookupQuery(draft.isbn.trim() || draft.titulo || work?.titulo || "");
		setLookupError(null);
		setLookupFeedback(null);
		setShowLookup((v) => !v);
	};

	const runInlineLookup = async () => {
		const q = lookupQuery.trim();
		if (!q || !settings) return;
		setLookupBusy(true);
		setLookupError(null);
		setLookupFeedback(null);
		try {
			const res =
				lookupMode === "isbn"
					? await lookupByIsbn(q, settings)
					: lookupMode === "books"
						? await searchBooks(q, settings)
						: lookupMode === "manga"
							? await searchManga(q)
							: await searchComics(q, settings, { source: "comic-vine", resource: "volume" });
			setLookupResults(res.candidates);
			if (res.candidates.length === 0) {
				setLookupError(
					res.warnings[0] || L("Nenhum resultado encontrado.", "No results found.")
				);
			}
		} catch (err) {
			setLookupError(err instanceof Error ? err.message : String(err));
		} finally {
			setLookupBusy(false);
		}
	};

	const applyLookupCandidate = async (
		candidate: WorkSearchCandidate,
		modeApply: "cover-only" | "fill-empty"
	) => {
		setLookupApplyingId(candidate.id);
		setLookupError(null);
		setLookupFeedback(null);
		try {
			const finalCand =
				modeApply === "fill-empty" &&
				candidate.source === "comic-vine" &&
				candidate.detailUrl &&
				settings?.comicVineApiKey
					? await enrichComicVineCandidate(candidate, settings.comicVineApiKey)
					: candidate;

			const noteTitleSeed = work?.fileName || draft.titulo || finalCand.titulo;
			let nextCoverPath = draft.cover;
			if (finalCand.coverUrl && onDownloadCoverUrl) {
				const downloaded = await onDownloadCoverUrl(finalCand.coverUrl, noteTitleSeed);
				nextCoverPath = downloaded ? downloaded.vaultPath : finalCand.coverUrl;
			} else if (finalCand.coverUrl) {
				nextCoverPath = finalCand.coverUrl;
			}

			if (modeApply === "cover-only") {
				setDraft((prev) => ({ ...prev, cover: nextCoverPath }));
				setLookupFeedback(
					L(
						"Capa baixada com o nome da nota! Clique em Salvar para confirmar.",
						"Cover downloaded with note name! Click Save to apply."
					)
				);
			} else {
				setDraft((prev) => ({
					...prev,
					cover: nextCoverPath || prev.cover,
					serie: prev.serie || finalCand.serie,
					volume: prev.volume || finalCand.volume,
					totalVolumesSerie: prev.totalVolumesSerie ?? finalCand.totalVolumesSerie,
					autores: prev.autores.length > 0 ? prev.autores : finalCand.autores,
					roteiro: prev.roteiro.length > 0 ? prev.roteiro : finalCand.roteiro,
					arte: prev.arte.length > 0 ? prev.arte : finalCand.arte,
					cores: prev.cores.length > 0 ? prev.cores : finalCand.cores,
					editora: prev.editora.length > 0 ? prev.editora : finalCand.editora,
					seloOriginal:
						prev.seloOriginal.length > 0 ? prev.seloOriginal : finalCand.seloOriginal,
					formato: prev.formato || finalCand.formato,
					paginas: prev.paginas ?? finalCand.paginas,
					isbn: prev.isbn || finalCand.isbn,
					dataPublicacao: prev.dataPublicacao || finalCand.dataPublicacao,
					generos: prev.generos.length > 0 ? prev.generos : finalCand.generos,
					observacoes: prev.observacoes || finalCand.observacoes,
				}));
				setLookupFeedback(
					L(
						"Campos vazios preenchidos e capa baixada! Clique em Salvar para confirmar.",
						"Empty fields filled and cover downloaded! Click Save to apply."
					)
				);
			}
		} catch (err) {
			setLookupError(err instanceof Error ? err.message : String(err));
		} finally {
			setLookupApplyingId(null);
		}
	};

	const handleUploadMediaFile = async (
		file: Blob & { name?: string },
		kind: "cover" | "hero"
	) => {
		if (!onUploadImage) return;
		setUploadingKind(kind);
		try {
			const noteTitleSeed = work?.fileName || draft.titulo || "obra";
			const hint = kind === "hero" ? `${draft.serie || noteTitleSeed}-banner` : noteTitleSeed;
			const { vaultPath, previewUrl } = await onUploadImage(file, kind, hint);
			if (kind === "cover") {
				setDraft((prev) => ({ ...prev, cover: vaultPath }));
			} else {
				setDraft((prev) => ({ ...prev, hero: vaultPath }));
				setUploadedHeroPreview(previewUrl);
				if (onListSavedBanners) {
					const refreshed = await onListSavedBanners();
					setSavedBanners(refreshed);
				}
			}
		} finally {
			setUploadingKind(null);
		}
	};

	const handleApplyHeroToSeries = async () => {
		if (!onSaveSeriesBanner || !draft.serie.trim() || !draft.hero.trim()) return;
		setApplyingSeriesBanner(true);
		try {
			await onSaveSeriesBanner(draft.serie.trim(), {
				hero: draft.hero.trim(),
				heroPosition: draft.heroPosition,
				heroFit: draft.heroFit,
			});
		} finally {
			setApplyingSeriesBanner(false);
		}
	};

	const handleGalleryFilesUpload = async (files: FileList | File[]) => {
		if (!work || !onAddGalleryImage) return;
		const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
		if (arr.length === 0) return;
		setUploadingGallery(true);
		try {
			for (const f of arr) {
				await onAddGalleryImage(work, f);
			}
		} finally {
			setUploadingGallery(false);
		}
	};

	useEffect(() => {
		let cancelled = false;
		if (!work || isCreateMode || !onLoadReadingLog) {
			setLogEntries([]);
			return;
		}
		void onLoadReadingLog(work.filePath).then((entries) => {
			if (!cancelled) setLogEntries(entries);
		});
		return () => {
			cancelled = true;
		};
	}, [work?.filePath, work?.mtime, isCreateMode, onLoadReadingLog]);

	const syncScrollFade = useCallback(() => {
		const el = timelineRef.current;
		if (!el) {
			setHasMoreLogScroll(false);
			return;
		}
		const remaining = el.scrollHeight - el.scrollTop - el.clientHeight;
		setHasMoreLogScroll(remaining > 8);
	}, []);

	useEffect(() => {
		syncScrollFade();
		const id = window.setTimeout(syncScrollFade, 60);
		return () => window.clearTimeout(id);
	}, [logEntries, isEditing, syncScrollFade]);

	useEffect(() => {
		if (!confirmDeleteLine) return;
		const timer = window.setTimeout(() => setConfirmDeleteLine(null), 4500);
		return () => window.clearTimeout(timer);
	}, [confirmDeleteLine]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				if (confirmDeleteLine) {
					setConfirmDeleteLine(null);
				} else {
					onClose();
				}
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose, confirmDeleteLine]);

	const modalAccent = useMemo(() => {
		const primaryPub = work?.seloOriginal[0] ?? work?.editora[0] ?? null;
		const wtId = work?.workTypeId ?? "all";
		return resolveDynamicAccent(dynamicThemeEnabled, defaultAccent, wtId, primaryPub);
	}, [work, dynamicThemeEnabled, defaultAccent]);

	const modalStyle = useMemo(
		() =>
			({
				["--ivh-accent" as string]: modalAccent.accent,
				["--ivh-accent-fg" as string]: modalAccent.accentFg,
				["--ivh-accent-soft" as string]: `color-mix(in srgb, ${modalAccent.accent} 16%, transparent)`,
				["--ivh-accent-border" as string]: `color-mix(in srgb, ${modalAccent.accent} 44%, transparent)`,
			}) as React.CSSProperties,
		[modalAccent]
	);

	// Deduplicate collections against serie
	const distinctCollections = useMemo(() => {
		if (!work) return [];
		const sNorm = work.serie.trim().toLowerCase();
		return work.colecoes.filter((c) => c.trim().toLowerCase() !== sNorm);
	}, [work]);

	const effectiveLastRead = useMemo(() => {
		if (!work) return "";
		return getLatestReadingDate(work.ultimaLeitura, logEntries);
	}, [work, logEntries]);

	const savingsInfo = useMemo(() => {
		if (!work || !work.valorCapa || !work.valorPago || work.valorCapa <= work.valorPago) {
			return null;
		}
		const saved = work.valorCapa - work.valorPago;
		const pct = Math.round((saved / work.valorCapa) * 100);
		return { saved, pct };
	}, [work]);

	const handleSave = async () => {
		if (!draft.titulo.trim()) return;
		setSaving(true);
		try {
			await onSave(draft, work?.filePath);
			if (isCreateMode) {
				onClose();
			} else {
				setIsEditing(false);
			}
		} finally {
			setSaving(false);
		}
	};

	const handleSubmitReadingLog = async (markFinished = false) => {
		if (!work || !onAddReadingLog) return;
		const parsedPage = markFinished
			? work.paginas ?? (logPage ? Number(logPage) : null)
			: logPage.trim() !== ""
				? Number(logPage)
				: null;

		if (parsedPage === null && !logObs.trim()) return;

		setLoggingEntry(true);
		try {
			const updated = await onAddReadingLog(work, {
				date: logDate || getLocalTodayIso(),
				page: parsedPage !== null && Number.isFinite(parsedPage) ? parsedPage : null,
				obs: logObs.trim(),
			});
			setLogEntries(updated);
			setLogObs("");
			if (parsedPage !== null) setLogPage(String(parsedPage));
			if (timelineRef.current) timelineRef.current.scrollTop = 0;
		} finally {
			setLoggingEntry(false);
		}
	};

	const handleConfirmDeleteLog = async (rawLine: string) => {
		if (!work || !onDeleteReadingLog) return;
		const updated = await onDeleteReadingLog(work, rawLine);
		setLogEntries(updated);
		setConfirmDeleteLine(null);
	};

	const hasCustomHero = Boolean(uploadedHeroPreview || work?.heroUrl);
	const heroImage = uploadedHeroPreview ?? work?.heroUrl ?? work?.coverUrl ?? null;
	const activeHeroPosition = isEditing ? draft.heroPosition : work?.heroPosition ?? 50;
	const activeHeroFit = isEditing ? draft.heroFit : work?.heroFit ?? "cover";
	const resolvedHeroHeight = isEditing
		? 106
		: hasCustomHero
			? modalHeroHeightPx
			: 124;
	const breadcrumbParts = work
		? [
				getWorkTypeLabel(work.workTypeId),
				...work.allPublishers.slice(0, 2),
				work.dataPublicacao ? formatIsoDate(work.dataPublicacao) : "",
			].filter(Boolean)
		: [];
	const subtitleParts = work
		? [
				work.serie ? `${work.serie}${work.volume ? ` #${work.volume}` : ""}` : "",
				work.allCreators.slice(0, 3).join(", "),
			].filter(Boolean)
		: [];

	const hasCollectionCardData = Boolean(
		work &&
			(work.valorPago ||
				work.valorCapa ||
				work.loja ||
				work.ensacadoEm ||
				work.localizacao ||
				work.emprestadoPara)
	);

	const coverShowcaseItems = useMemo(
		() => (work ? buildCoverShowcaseItems(work, t("variants.primaryCover")) : []),
		[work, t]
	);

	const activeVariantBadgeLabel = useMemo(() => {
		if (!work) return "";
		if (work.activeVariantCover) {
			return formatVariantCoverLabel(work.activeVariantCover);
		}
		if (work.capaVariante) {
			return t("variants.editionFlagTitle");
		}
		return "";
	}, [work, t]);

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div
				className="ivh-modal ivh-modal-studio"
				style={modalStyle}
				onClick={(e) => e.stopPropagation()}
			>
				{/* Cinematic Hero Header (compact atmospheric when cover-only, full height when custom HD hero) */}
				<div
					className={`ivh-modal-hero ${isEditing ? "is-compact" : ""} ${
						hasCustomHero ? "has-custom-hero" : "is-cover-only"
					}`}
					style={{ minHeight: `${resolvedHeroHeight}px` }}
				>
					{heroImage ? (
						<img
							src={heroImage}
							alt=""
							className={`ivh-modal-hero-bg ${work?.heroUrl ? "is-hd" : "is-blur"} ${
								activeHeroFit === "contain" ? "is-contain" : ""
							}`}
							style={{
								objectPosition: `center ${activeHeroPosition}%`,
							}}
						/>
					) : null}
					<div className="ivh-modal-hero-scrim" />

					<div className="ivh-modal-hero-top">
						<div className="ivh-modal-breadcrumb">
							{isCreateMode
								? L("Nova Obra · Ink Vault", "New Work · Ink Vault")
								: breadcrumbParts.join("  /  ")}
							{!isCreateMode && work?.heroInheritedFromSeries ? (
								<span className="ivh-hero-series-pill">
									🖼️ {t("seriesBanner.inheritedBadge")}
								</span>
							) : null}
						</div>
						<div className="ivh-modal-actions">
							{!isCreateMode && work && onOpenNote ? (
								<button
									type="button"
									className="ivh-hero-btn"
									onClick={() => onOpenNote(work.filePath)}
								>
									{t("modal.openNote")}
								</button>
							) : null}
							{!isEditing ? (
								<button
									type="button"
									className="ivh-hero-btn ivh-hero-btn-accent"
									onClick={() => setIsEditing(true)}
								>
									✎ {t("modal.edit")}
								</button>
							) : (
								<>
									<button
										type="button"
										className="ivh-hero-btn"
										onClick={() => {
											if (isCreateMode) {
												onClose();
											} else {
												if (work) setDraft(workRecordToEditable(work));
												setIsEditing(false);
											}
										}}
									>
										{t("modal.cancel")}
									</button>
									<button
										type="button"
										className="ivh-hero-btn ivh-hero-btn-accent"
										disabled={saving || !draft.titulo.trim()}
										onClick={() => void handleSave()}
									>
										✓ {t("modal.save")}
									</button>
								</>
							)}
							<button
								type="button"
								className="ivh-hero-btn ivh-hero-close"
								onClick={onClose}
								aria-label={t("modal.close")}
							>
								×
							</button>
						</div>
					</div>

					<div className="ivh-modal-hero-bottom">
						<div className="ivh-modal-hero-titles">
							<h2 className="ivh-modal-hero-title">
								{isCreateMode
									? L("Nova Obra", "New Work")
									: work?.titulo ?? draft.titulo}
							</h2>
							{!isCreateMode && subtitleParts.length > 0 ? (
								<div className="ivh-modal-hero-sub">
									{subtitleParts.join(" · ")}
								</div>
							) : null}
						</div>

						{!isCreateMode && work ? (
							<div className="ivh-modal-hero-badges">
								<span
									className="ivh-dot-pill ivh-hero-status"
									style={{
										["--pill-color" as string]:
											READING_STATUS_COLORS[work.statusLeitura],
									}}
								>
									{getReadingStatusLabel(work.statusLeitura)}
								</span>
								{work.nota !== null ? (
									<span className="ivh-hero-rating">
										<StarRating rating={work.nota} size="sm" showNumber />
									</span>
								) : null}
							</div>
						) : null}
					</div>
				</div>

				{/* Body */}
				<div className="ivh-modal-body">
					{!isEditing && work ? (
						<div className="ivh-studio-grid">
							{/* LEFT COLUMN — CLEAN FRAMELESS POSTER & QUICK STATUS */}
							<aside className="ivh-studio-left">
								<div className="ivh-poster-showcase">
									{work.coverUrl ? (
										<button
											type="button"
											className="ivh-poster-zoom-btn"
											title={t("variants.openLightboxHint")}
											onClick={() => {
												const activeIdx = Math.max(
													0,
													coverShowcaseItems.findIndex((i) => i.isActive)
												);
												if (coverShowcaseItems.length > 0) {
													setCoverLightboxIdx(activeIdx);
												}
											}}
										>
											<img
												src={work.coverUrl}
												alt={work.titulo}
												className="ivh-studio-poster"
											/>
											{coverShowcaseItems.length > 1 ? (
												<span className="ivh-poster-covers-pill">
													🎨 {coverShowcaseItems.length}
												</span>
											) : null}
										</button>
									) : (
										<div className="ivh-studio-poster ivh-cover-fallback">
											<span className="ivh-fallback-type">
												{getWorkTypeLabel(work.workTypeId)}
											</span>
											<span className="ivh-fallback-title">
												{work.titulo}
											</span>
										</div>
									)}

									{activeVariantBadgeLabel ? (
										<button
											type="button"
											className="ivh-poster-variant-caption"
											onClick={() => setCenterTab("covers")}
											title={activeVariantBadgeLabel}
										>
											<span>✦</span>
											<span>{activeVariantBadgeLabel}</span>
										</button>
									) : null}

									{coverShowcaseItems.length > 1 ? (
										<div
											className="ivh-poster-switcher"
											role="group"
											aria-label={t("variants.tab")}
										>
											{coverShowcaseItems.slice(0, 5).map((item, idx) => (
												<button
													key={item.id}
													type="button"
													className={`ivh-poster-switcher-thumb ${
														item.isActive ? "is-active" : ""
													}`}
													title={
														item.artist
															? `${item.label} — ${item.artist}`
															: item.label
													}
													onClick={() => {
														if (item.isActive) {
															setCoverLightboxIdx(idx);
														} else if (onSetActiveCover) {
															void onSetActiveCover(
																work,
																item.isPrimary ? "" : item.path
															);
														}
													}}
												>
													<img src={item.url} alt={item.label} loading="lazy" />
												</button>
											))}
											{coverShowcaseItems.length > 5 ? (
												<button
													type="button"
													className="ivh-poster-switcher-more"
													onClick={() => setCenterTab("covers")}
													title={t("variants.carouselBtn", {
														count: coverShowcaseItems.length,
													})}
												>
													+{coverShowcaseItems.length - 5}
												</button>
											) : null}
										</div>
									) : null}
								</div>

								<div className="ivh-panel-box ivh-quick-toggles">
									<button
										type="button"
										className={`ivh-toggle-tile ${
											work.favorito ? "is-fav-on" : ""
										}`}
										onClick={() => void onToggleFavorite?.(work)}
									>
										<span className="ivh-tile-icon">♥</span>
										<div>
											<strong>{L("Favorito", "Favorite")}</strong>
											<span>
												{work.favorito
													? L("Marcado na coleção", "Marked as favorite")
													: L("Clique para favoritar", "Click to favorite")}
											</span>
										</div>
									</button>

									<div className="ivh-toggle-tile is-static">
										<span
											className="ivh-tile-dot"
											style={{
												background: OWNERSHIP_STATUS_COLORS[work.posse],
											}}
										/>
										<div>
											<strong>{getOwnershipLabel(work.posse)}</strong>
											<span>
												{work.assinatura
													? L("Via assinatura", "Subscription")
													: work.pegarEmPromocao
														? L("Alerta de promoção", "On-sale watch")
														: getMediaLabel(work.midia)}
											</span>
										</div>
									</div>

									{onToggleWorkInList ? (
										<div className="ivh-work-lists-wrap">
											<button
												type="button"
												className={`ivh-toggle-tile ${
													memberLists.length > 0 ? "is-lists-on" : ""
												}`}
												onClick={() => setShowListsPopover((v) => !v)}
											>
												<span className="ivh-tile-icon">📚</span>
												<div>
													<strong>
														{t("lists.quickBtn")}
														{memberLists.length > 0
															? ` (${memberLists.length})`
															: ""}
													</strong>
													<span>
														{memberLists.length > 0
															? memberLists
																	.slice(0, 2)
																	.map((l) => l.titulo)
																	.join(", ")
															: t("lists.quickEmpty")}
													</span>
												</div>
											</button>

											{showListsPopover ? (
												<div className="ivh-work-lists-popover">
													<div className="ivh-work-lists-popover-head">
														<strong>📚 {t("lists.quickTitle")}</strong>
														<button
															type="button"
															className="ivh-btn ivh-btn-xs"
															onClick={() => setShowListsPopover(false)}
														>
															×
														</button>
													</div>

													{curatedLists.length > 0 ? (
														<div className="ivh-work-lists-check-list">
															{curatedLists.map((list) => {
																const checked = listContainsWork(list, work);
																return (
																	<div
																		key={list.filePath}
																		className="ivh-work-lists-check-row"
																	>
																		<label className="ivh-check-inline">
																			<input
																				type="checkbox"
																				checked={checked}
																				onChange={() =>
																					void onToggleWorkInList(list, work)
																				}
																			/>
																			<span>
																				{list.icone} {list.titulo}
																			</span>
																		</label>
																		{onOpenList ? (
																			<button
																				type="button"
																				className="ivh-btn ivh-btn-xs"
																				title={t("lists.openList")}
																				onClick={() => {
																					setShowListsPopover(false);
																					onOpenList(list.filePath);
																				}}
																			>
																				↗
																			</button>
																		) : null}
																	</div>
																);
															})}
														</div>
													) : (
														<span className="ivh-sc-muted">
															{t("lists.noListsYet")}
														</span>
													)}

													{onQuickCreateListWithWork ? (
														<div className="ivh-work-lists-quick-create">
															<input
																type="text"
																className="ivh-input"
																placeholder={t("lists.quickCreatePlaceholder")}
																value={quickListTitle}
																onChange={(e) => setQuickListTitle(e.target.value)}
																onKeyDown={(e) => {
																	if (
																		e.key === "Enter" &&
																		quickListTitle.trim() &&
																		!savingQuickList
																	) {
																		e.preventDefault();
																		setSavingQuickList(true);
																		void onQuickCreateListWithWork(
																			quickListTitle.trim(),
																			quickListMode,
																			work
																		).finally(() => {
																			setQuickListTitle("");
																			setSavingQuickList(false);
																		});
																	}
																}}
															/>
															<div className="ivh-work-lists-quick-create-row">
																<select
																	className="ivh-select"
																	value={quickListMode}
																	onChange={(e) =>
																		setQuickListMode(
																			e.target.value as CuratedListMode
																		)
																	}
																>
																	<option value="reading-order">
																		🗺️ {t("lists.mode.readingOrder")}
																	</option>
																	<option value="ranking">
																		🏆 {t("lists.mode.ranking")}
																	</option>
																	<option value="shelf">
																		📚 {t("lists.mode.shelf")}
																	</option>
																</select>
																<button
																	type="button"
																	className="ivh-btn ivh-btn-primary ivh-btn-xs"
																	disabled={
																		!quickListTitle.trim() || savingQuickList
																	}
																	onClick={() => {
																		setSavingQuickList(true);
																		void onQuickCreateListWithWork(
																			quickListTitle.trim(),
																			quickListMode,
																			work
																		).finally(() => {
																			setQuickListTitle("");
																			setSavingQuickList(false);
																		});
																	}}
																>
																	+ {t("lists.add")}
																</button>
															</div>
														</div>
													) : null}
												</div>
											) : null}
										</div>
									) : null}

									{work.arquivoLeitura && onOpenDigitalFile ? (
										<button
											type="button"
											className="ivh-toggle-tile ivh-reader-tile"
											onClick={() => void onOpenDigitalFile(work)}
										>
											<span className="ivh-tile-icon">📖</span>
											<div>
												<strong>
													{t("reader.openBtn", {
														format: detectDigitalFormat(work.arquivoLeitura),
													})}
												</strong>
												<span>
													{work.arquivoLeitura.split(/[\\/]/).pop() ?? work.arquivoLeitura}
												</span>
											</div>
										</button>
									) : null}

									<div className="ivh-left-chips">
										<span className="ivh-neutral-pill">
											{getMediaLabel(work.midia)}
										</span>
										{work.formato ? (
											<span className="ivh-neutral-pill">{work.formato}</span>
										) : null}
										{work.vezesLido > 1 ? (
											<span className="ivh-neutral-pill">
												{t("modal.rereads", { count: work.vezesLido })}
											</span>
										) : null}
									</div>
								</div>
							</aside>

							{/* CENTER COLUMN — 3 CLEAN SUB-TABS (DIARY & LOG | QUOTES & REVIEW | GALLERY) */}
							<section className="ivh-studio-center">
								<div className="ivh-center-tabs" role="tablist">
									<button
										type="button"
										role="tab"
										aria-selected={centerTab === "diary"}
										className={`ivh-center-tab ${centerTab === "diary" ? "is-active" : ""}`}
										onClick={() => setCenterTab("diary")}
									>
										<span>📖 {t("notebook.tab.diary")}</span>
										{logEntries.length > 0 ? (
											<span className="ivh-center-tab-badge">{logEntries.length}</span>
										) : null}
									</button>
									<button
										type="button"
										role="tab"
										aria-selected={centerTab === "notes"}
										className={`ivh-center-tab ${centerTab === "notes" ? "is-active" : ""}`}
										onClick={() => setCenterTab("notes")}
									>
										<span>💬 {t("notebook.tab.notes")}</span>
										{notebook.quotes.length + (notebook.review ? 1 : 0) > 0 ? (
											<span className="ivh-center-tab-badge">
												{notebook.quotes.length + (notebook.review ? 1 : 0)}
											</span>
										) : null}
									</button>
									<button
										type="button"
										role="tab"
										aria-selected={centerTab === "covers"}
										className={`ivh-center-tab ${centerTab === "covers" ? "is-active" : ""}`}
										onClick={() => setCenterTab("covers")}
									>
										<span>🎨 {t("variants.tab")}</span>
										{work.capasVariantes.length > 0 ? (
											<span className="ivh-center-tab-badge">
												{coverShowcaseItems.length}
											</span>
										) : work.capaVariante ? (
											<span className="ivh-center-tab-badge">✦</span>
										) : null}
									</button>
									<button
										type="button"
										role="tab"
										aria-selected={centerTab === "gallery"}
										className={`ivh-center-tab ${centerTab === "gallery" ? "is-active" : ""}`}
										onClick={() => setCenterTab("gallery")}
									>
										<span>🖼️ {t("notebook.tab.gallery")}</span>
										{work.galleryUrls.length > 0 ? (
											<span className="ivh-center-tab-badge">{work.galleryUrls.length}</span>
										) : null}
									</button>
								</div>

								{centerTab === "diary" ? (
									<>
								{/* Top 3 KPI Row (Zero Duplication) */}
								<div className="ivh-studio-kpis">
									<div className="ivh-panel-box ivh-kpi-card">
										<div className="ivh-kpi-kicker-row">
											<span className="ivh-panel-kicker">
												{L("SUA AVALIAÇÃO", "YOUR RATING")}
											</span>
											<span
												className={`ivh-kpi-rating-num ${
													work.nota === null ? "is-empty" : ""
												}`}
											>
												{work.nota !== null
													? `★ ${work.nota} / 5`
													: t("modal.noRating")}
											</span>
										</div>
										<InlineStarRating
											value={work.nota}
											onChange={(next) => void onQuickRate?.(work, next)}
											labelClear={L("Remover nota", "Clear rating")}
											hint={L(
												"Clique nas estrelas para avaliar (suporta meia estrela)",
												"Click stars to rate (half-stars supported)"
											)}
										/>
									</div>

									<div className="ivh-panel-box ivh-kpi-card">
										<div className="ivh-kpi-kicker-row">
											<span className="ivh-panel-kicker">
												{L("PROGRESSO DE LEITURA", "READING PROGRESS")}
											</span>
											<span
												className="ivh-kpi-pct"
												style={{
													color: READING_STATUS_COLORS[work.statusLeitura],
												}}
											>
												{work.paginas
													? `${work.readProgressPct}%`
													: getReadingStatusLabel(work.statusLeitura)}
											</span>
										</div>
										<div className="ivh-kpi-value">
											{work.paginas ? (
												<>
													{work.paginaAtual}
													<small> / {work.paginas} págs</small>
												</>
											) : (
												<span className="ivh-kpi-muted">
													{getReadingStatusLabel(work.statusLeitura)}
												</span>
											)}
										</div>
										<div className="ivh-kpi-bar">
											<div
												className="ivh-kpi-bar-fill"
												style={{ width: `${work.readProgressPct}%` }}
											/>
										</div>
									</div>

									<div className="ivh-panel-box ivh-kpi-card">
										<div className="ivh-kpi-kicker-row">
											<span className="ivh-panel-kicker">
												{L("ATIVIDADE", "ACTIVITY")}
											</span>
											{work.vezesLido > 0 ? (
												<span className="ivh-kpi-badge">
													{t("modal.rereads", { count: work.vezesLido })}
												</span>
											) : null}
										</div>
										<div className="ivh-kpi-value ivh-kpi-activity">
											{logEntries.length}{" "}
											<small>
												{logEntries.length === 1
													? L("registro", "entry")
													: L("registros", "entries")}
											</small>
										</div>
										<div className="ivh-kpi-sub">
											{effectiveLastRead
												? `${L("Última:", "Last:")} ${formatIsoDate(
														effectiveLastRead
													)}`
												: L("Nenhuma sessão registrada", "No sessions yet")}
										</div>
									</div>
								</div>

								{/* INLINE READING LOG & COMMENT COMPOSER */}
								<div className="ivh-panel-box ivh-log-panel">
									<div className="ivh-log-header">
										<div className="ivh-panel-kicker">
											📖 {L("DIÁRIO & LOG DE LEITURA", "READING LOG & NOTES")}
										</div>
										<span className="ivh-log-count">
											{logEntries.length}{" "}
											{logEntries.length === 1
												? L("registro", "entry")
												: L("registros", "entries")}
										</span>
									</div>

									<div className="ivh-log-composer">
										<div className="ivh-log-composer-top">
											<label className="ivh-log-mini-field">
												<span>{L("Até a pág.", "Up to page")}</span>
												<input
													type="number"
													min={0}
													max={work.paginas ?? 99999}
													className="ivh-input ivh-input-page"
													placeholder={
														work.paginas ? `0–${work.paginas}` : "0"
													}
													value={logPage}
													onChange={(e) => setLogPage(e.target.value)}
												/>
											</label>

											<label className="ivh-log-mini-field">
												<span>{L("Data", "Date")}</span>
												<input
													type="date"
													className="ivh-input ivh-input-date"
													value={logDate}
													onChange={(e) => setLogDate(e.target.value)}
												/>
											</label>

											<div className="ivh-log-composer-btns">
												<button
													type="button"
													className="ivh-btn ivh-btn-primary ivh-btn-strong"
													disabled={
														loggingEntry ||
														(!logPage.trim() && !logObs.trim())
													}
													onClick={() => void handleSubmitReadingLog(false)}
												>
													+ {L("Registrar log", "Add log")}
												</button>
												{work.statusLeitura !== "Lido" && work.paginas ? (
													<button
														type="button"
														className="ivh-btn ivh-btn-ghost"
														disabled={loggingEntry}
														title={L(
															"Registrar na última página e marcar como Lido",
															"Log final page and mark as Read"
														)}
														onClick={() =>
															void handleSubmitReadingLog(true)
														}
													>
														✓ {L("Finalizar", "Finish")} ({work.paginas}p)
													</button>
												) : null}
											</div>
										</div>

										<textarea
											rows={2}
											className="ivh-input ivh-log-textarea"
											value={logObs}
											placeholder={L(
												"Anote o que achou até essa página, teorias, momentos marcantes ou citações... (Ctrl+Enter salva)",
												"Jot down your thoughts up to this page, reactions, or favorite quotes... (Ctrl+Enter saves)"
											)}
											onChange={(e) => setLogObs(e.target.value)}
											onKeyDown={(e) => {
												if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
													e.preventDefault();
													void handleSubmitReadingLog(false);
												}
											}}
										/>
									</div>

									{logEntries.length > 0 ? (
										<div className="ivh-log-timeline-wrap">
											<div
												ref={timelineRef}
												className="ivh-log-timeline"
												onScroll={syncScrollFade}
											>
												{logEntries.map((entry, idx) => {
													const isConfirming =
														confirmDeleteLine === entry.rawLine;
													return (
														<div
															key={`${entry.date}-${entry.page}-${idx}`}
															className="ivh-log-entry"
														>
															<div className="ivh-log-entry-meta">
																<span className="ivh-log-date">
																	{entry.date
																		? formatIsoDate(entry.date)
																		: "—"}
																</span>
																{entry.page !== null ? (
																	<span className="ivh-log-page-pill">
																		{L("pág.", "p.")} {entry.page}
																		{work.paginas
																			? ` / ${work.paginas}`
																			: ""}
																	</span>
																) : null}

																<div className="ivh-log-entry-actions">
																	{isConfirming ? (
																		<>
																			<button
																				type="button"
																				className="ivh-log-confirm-btn"
																				onClick={() =>
																					void handleConfirmDeleteLog(
																						entry.rawLine
																					)
																				}
																			>
																				{L(
																					"Confirmar?",
																					"Confirm?"
																				)}
																			</button>
																			<button
																				type="button"
																				className="ivh-log-cancel-btn"
																				onClick={() =>
																					setConfirmDeleteLine(
																						null
																					)
																				}
																			>
																				{L("Não", "No")}
																			</button>
																		</>
																	) : (
																		<button
																			type="button"
																			className="ivh-log-del"
																			title={L(
																				"Remover registro (pede confirmação)",
																				"Delete entry (asks confirmation)"
																			)}
																			onClick={() =>
																				setConfirmDeleteLine(
																					entry.rawLine
																				)
																			}
																		>
																			×
																		</button>
																	)}
																</div>
															</div>
															{entry.obs ? (
																<p className="ivh-log-entry-obs">
																	{entry.obs}
																</p>
															) : null}
														</div>
													);
												})}
											</div>
											{hasMoreLogScroll ? (
												<div className="ivh-log-scroll-fade" />
											) : null}
										</div>
									) : (
										<div className="ivh-log-empty">
											{L(
												"Nenhum registro ainda — anote a página e suas impressões acima para construir o histórico direto na nota.",
												"No logs yet — enter a page and your impressions above to build your reading history directly in the note."
											)}
										</div>
									)}
								</div>

								{/* Dates Strip */}
								{work.dataPublicacao ||
								work.dataCompra ||
								work.dataEntrega ||
								effectiveLastRead ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L("HISTÓRICO & DATAS", "TIMELINE & DATES")}
										</div>
										<div className="ivh-dates-strip">
											<div className="ivh-date-tile">
												<span className="ivh-dt-dot is-purple" />
												<small>{L("Publicação", "Published")}</small>
												<strong>
													{work.dataPublicacao
														? formatIsoDate(work.dataPublicacao)
														: "—"}
												</strong>
											</div>
											<div className="ivh-date-tile">
												<span className="ivh-dt-dot is-blue" />
												<small>{L("Compra", "Purchased")}</small>
												<strong>
													{work.dataCompra
														? formatIsoDate(work.dataCompra)
														: "—"}
												</strong>
											</div>
											<div className="ivh-date-tile">
												<span className="ivh-dt-dot is-teal" />
												<small>{L("Entrega", "Delivered")}</small>
												<strong>
													{work.dataEntrega
														? formatIsoDate(work.dataEntrega)
														: "—"}
												</strong>
											</div>
											<div className="ivh-date-tile">
												<span className="ivh-dt-dot is-green" />
												<small>{L("Última leitura", "Last read")}</small>
												<strong>
													{effectiveLastRead
														? formatIsoDate(effectiveLastRead)
														: "—"}
												</strong>
											</div>
										</div>
									</div>
								) : null}

								{work.observacoes ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L("OBSERVAÇÕES & SINOPSE", "NOTES & SYNOPSIS")}
										</div>
										<p className="ivh-modal-notes">{work.observacoes}</p>
									</div>
								) : null}
									</>
								) : null}

								{centerTab === "notes" ? (
									<WorkNotebookPanel
										work={work}
										notebook={notebook}
										onAddQuote={async (entry) => {
											if (!onAddQuote) return;
											const updated = await onAddQuote(work, entry);
											setNotebook(updated);
										}}
										onDeleteQuote={async (rawLine) => {
											if (!onDeleteQuote) return;
											const updated = await onDeleteQuote(work, rawLine);
											setNotebook(updated);
										}}
										onSaveReview={async (text) => {
											if (!onSaveReview) return;
											const updated = await onSaveReview(work, text);
											setNotebook(updated);
										}}
										onRenderMarkdown={onRenderMarkdown}
									/>
								) : null}

								{centerTab === "covers" ? (
									<VariantCoversPanel
										work={work}
										onAddVariantCover={onAddVariantCover}
										onSetActiveCover={onSetActiveCover}
										onUpdateVariantMeta={onUpdateVariantMeta}
										onRemoveVariantCover={onRemoveVariantCover}
										onToggleVariantFlag={onToggleVariantFlag}
										onOpenCoverLightbox={(idx) => setCoverLightboxIdx(idx)}
									/>
								) : null}

								{centerTab === "gallery" ? (
									<div className="ivh-gallery-panel">
										<input
											ref={galleryFileInputRef}
											type="file"
											accept="image/*"
											multiple
											style={{ display: "none" }}
											onChange={(e) => {
												if (e.target.files) void handleGalleryFilesUpload(e.target.files);
												e.target.value = "";
											}}
										/>

										<div
											className={`ivh-gallery-dropzone ${
												draggingGallery ? "is-dragover" : ""
											}`}
											role="button"
											tabIndex={0}
											onClick={() => galleryFileInputRef.current?.click()}
											onKeyDown={(e) => {
												if (e.key === "Enter" || e.key === " ") {
													e.preventDefault();
													galleryFileInputRef.current?.click();
												}
											}}
											onDragOver={(e) => {
												e.preventDefault();
												setDraggingGallery(true);
											}}
											onDragLeave={() => setDraggingGallery(false)}
											onDrop={(e) => {
												e.preventDefault();
												setDraggingGallery(false);
												if (e.dataTransfer.files) {
													void handleGalleryFilesUpload(e.dataTransfer.files);
												}
											}}
										>
											<span>🖼️</span>
											<strong>
												{uploadingGallery
													? L("Salvando imagem...", "Saving image...")
													: `+ ${t("gallery.addImage")}`}
											</strong>
											<small>{t("gallery.dropHint")}</small>
										</div>

										{work.galleryUrls.length > 0 ? (
											<div className="ivh-gallery-grid">
												{work.galleryUrls.map((item, idx) => (
													<div key={item.path} className="ivh-gallery-tile">
														<button
															type="button"
															className="ivh-gallery-thumb-btn"
															onClick={() => setLightboxIdx(idx)}
															title={item.path.split("/").pop() ?? item.path}
														>
															<img src={item.url} alt="" loading="lazy" />
														</button>
														{onRemoveGalleryImage ? (
															<div className="ivh-gallery-tile-del">
																{confirmDeleteGalleryPath === item.path ? (
																	<button
																		type="button"
																		className="ivh-log-confirm-btn"
																		onClick={() => {
																			setConfirmDeleteGalleryPath(null);
																			void onRemoveGalleryImage(work, item.path);
																		}}
																	>
																		{L("Remover?", "Remove?")}
																	</button>
																) : (
																	<button
																		type="button"
																		className="ivh-gallery-del-btn"
																		onClick={() =>
																			setConfirmDeleteGalleryPath(item.path)
																		}
																		title={L("Remover da galeria", "Remove from gallery")}
																	>
																		×
																	</button>
																)}
															</div>
														) : null}
													</div>
												))}
											</div>
										) : null}
									</div>
								) : null}
							</section>

							{/* RIGHT SIDEBAR — SERIES, CREATORS, EDITION, PURCHASE & TAGS (Balanced Height) */}
							<aside className="ivh-studio-right">
								{work.serie || distinctCollections.length > 0 ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L("SÉRIE & SAGAS", "SERIES & SAGAS")}
										</div>
										<div className="ivh-series-stack">
											{work.serie ? (
												<button
													type="button"
													className="ivh-series-nav-link"
													onClick={() => {
														if (onFilterBySeries) {
															onFilterBySeries(work.serie);
														} else {
															onClose();
														}
													}}
												>
													<div className="ivh-series-nav-text">
														<span className="ivh-series-nav-title">
															📚 {work.serie}
														</span>
														{work.volume ? (
															<span className="ivh-series-nav-vol">
																Vol. {work.volume}
																{work.totalVolumesSerie
																	? ` / ${work.totalVolumesSerie}`
																	: ""}
															</span>
														) : null}
													</div>
													<span className="ivh-series-nav-arrow">↗</span>
												</button>
											) : null}

											{distinctCollections.length > 0 ? (
												<div className="ivh-side-chips">
													{distinctCollections.map((col) => (
														<button
															key={col}
															type="button"
															className="ivh-collection-tag"
															onClick={() => {
																if (onFilterByCollection) {
																	onFilterByCollection(col);
																} else {
																	onClose();
																}
															}}
														>
															#{col}
														</button>
													))}
												</div>
											) : null}
										</div>
									</div>
								) : null}

								{work.personagens.length > 0 ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											👤 {t("characters.sectionTitle")}
										</div>
										<div className="ivh-side-chips">
											{work.personagens.map((charName) => {
												const parsed = parseCharacterVariantSyntax(charName);
												return (
													<button
														key={charName}
														type="button"
														className={`ivh-char-chip-btn ${
															parsed.isVariant ? "is-variant" : "is-base"
														}`}
														onClick={() => {
															if (onFilterByCharacter) {
																onFilterByCharacter(charName, !parsed.isVariant);
															} else {
																onClose();
															}
														}}
													>
														{parsed.isVariant ? "💠" : "🌟"} {charName}
													</button>
												);
											})}
										</div>
									</div>
								) : null}

								{work.autores.length > 0 ||
								work.roteiro.length > 0 ||
								work.arte.length > 0 ||
								work.cores.length > 0 ||
								work.tradutor.length > 0 ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L("EQUIPE CRIATIVA", "CREATORS")}
										</div>
										<div className="ivh-side-groups">
											{[
												{ label: L("Autores", "Authors"), list: work.autores },
												{ label: L("Roteiro", "Writer"), list: work.roteiro },
												{ label: L("Arte", "Artist"), list: work.arte },
												{ label: L("Cores", "Colors"), list: work.cores },
												{
													label: L("Tradução", "Translator"),
													list: work.tradutor,
												},
											]
												.filter((g) => g.list.length > 0)
												.map((g) => (
													<div key={g.label} className="ivh-side-group">
														<span className="ivh-side-label">
															{g.label}
														</span>
														<div className="ivh-side-chips">
															{g.list.map((name) => (
																<button
																	key={name}
																	type="button"
																	className="ivh-side-chip"
																	onClick={() => {
																		if (onFilterByCreator) {
																			onFilterByCreator(name);
																		} else {
																			onClose();
																		}
																	}}
																>
																	{name}
																</button>
															))}
														</div>
													</div>
												))}
										</div>
									</div>
								) : null}

								<div className="ivh-panel-box">
									<div className="ivh-panel-kicker">
										{L("EDITORA & EDIÇÃO", "PUBLISHER & EDITION")}
									</div>
									<div className="ivh-side-groups">
										{work.seloOriginal.length > 0 ? (
											<div className="ivh-side-group">
												<span className="ivh-side-label">
													{L("Selo Original", "Original Imprint")}
												</span>
												<div className="ivh-side-chips">
													{work.seloOriginal.map((s) => (
														<span key={s} className="ivh-neutral-pill">
															{s}
														</span>
													))}
												</div>
											</div>
										) : null}
										{work.editora.length > 0 ? (
											<div className="ivh-side-group">
												<span className="ivh-side-label">
													{L("Editora", "Publisher")}
												</span>
												<div className="ivh-side-chips">
													{work.editora.map((ed) => (
														<span key={ed} className="ivh-neutral-pill">
															{ed}
														</span>
													))}
												</div>
											</div>
										) : null}
										{work.isbn ? (
											<div className="ivh-side-group">
												<span className="ivh-side-label">ISBN</span>
												<strong className="ivh-side-val">{work.isbn}</strong>
											</div>
										) : null}
										{work.edicoesOriginais ? (
											<div className="ivh-side-group">
												<span className="ivh-side-label">
													{L("Edições originais", "Collected issues")}
												</span>
												<strong className="ivh-side-val">
													{work.edicoesOriginais}
												</strong>
											</div>
										) : null}
										{work.ritmo ? (
											<div className="ivh-side-group">
												<span className="ivh-side-label">
													{L("Ritmo", "Pace")}
												</span>
												<strong className="ivh-side-val">
													{getPaceLabel(work.ritmo)}
												</strong>
											</div>
										) : null}
									</div>
								</div>

								{/* Moved here to balance Right vs Center column height */}
								{hasCollectionCardData ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L(
												"COMPRA & CONSERVAÇÃO",
												"PURCHASE & PRESERVATION"
											)}
										</div>
										<div className="ivh-side-meta-list">
											{work.valorPago !== null && work.valorPago > 0 ? (
												<div className="ivh-side-meta-row">
													<span>{L("Valor pago", "Paid")}</span>
													<strong>
														{formatCurrency(work.valorPago)}
														{work.valorCapa && work.valorCapa > 0
															? ` / ${formatCurrency(work.valorCapa)}`
															: ""}
													</strong>
												</div>
											) : null}
											{savingsInfo ? (
												<div className="ivh-side-meta-row">
													<span>{L("Economia", "Savings")}</span>
													<strong className="ivh-savings-text">
														{t("modal.savings", {
															amount: formatCurrency(
																savingsInfo.saved
															),
															pct: savingsInfo.pct,
														})}
													</strong>
												</div>
											) : null}
											{work.loja ? (
												<div className="ivh-side-meta-row">
													<span>{L("Loja", "Store")}</span>
													<strong>{work.loja}</strong>
												</div>
											) : null}
											{work.ensacadoEm ? (
												<div className="ivh-side-meta-row">
													<span>{L("Saquinho", "Bagged")}</span>
													<strong>
														{formatIsoDate(work.ensacadoEm)}
													</strong>
												</div>
											) : null}
											{work.localizacao ? (
												<div className="ivh-side-meta-row">
													<span>{L("Estante", "Shelf")}</span>
													<strong>{work.localizacao}</strong>
												</div>
											) : null}
											{work.emprestadoPara ? (
												<div className="ivh-side-meta-row">
													<span>{L("Empréstimo", "Loan")}</span>
													<strong>{work.emprestadoPara}</strong>
												</div>
											) : null}
										</div>
									</div>
								) : null}

								{work.generos.length > 0 ||
								work.moods.length > 0 ||
								work.tags.length > 0 ? (
									<div className="ivh-panel-box">
										<div className="ivh-panel-kicker">
											{L("GÊNEROS, MOODS & TAGS", "GENRES, MOODS & TAGS")}
										</div>
										<div className="ivh-side-chips">
											{work.generos.map((g) => (
												<span key={g} className="ivh-neutral-pill">
													{g}
												</span>
											))}
											{work.moods.map((m) => (
												<span key={m} className="ivh-mood-pill">
													✦ {m}
												</span>
											))}
											{work.tags.map((tag) => (
												<span key={tag} className="ivh-tag-chip">
													#{tag}
												</span>
											))}
										</div>
									</div>
								) : null}
							</aside>
						</div>
					) : (
						<div className="ivh-edit-layout">
							<div className="ivh-edit-tabs">
								{(["general", "edition", "ownership", "media"] as EditTabId[]).map(
									(tab) => (
										<button
											key={tab}
											type="button"
											className={`ivh-tab-btn ${
												editTab === tab ? "is-active" : ""
											}`}
											onClick={() => setEditTab(tab)}
										>
											{t(`modal.tab.${tab}` as const)}
										</button>
									)
								)}
								{settings ? (
									<button
										type="button"
										className={`ivh-btn ivh-btn-subtle ivh-edit-lookup-toggle ${
											showLookup ? "is-active" : ""
										}`}
										onClick={openLookupDrawer}
									>
										✨ {L("Buscar capa / metadados", "Fetch cover / metadata")}
									</button>
								) : null}
							</div>

							{showLookup && settings ? (
								<div className="ivh-edit-section ivh-lookup-drawer">
									<div className="ivh-add-search-bar">
										<select
											className="ivh-select"
											value={lookupMode}
											onChange={(e) =>
												setLookupMode(
													e.target.value as "isbn" | "books" | "manga" | "comics"
												)
											}
										>
											<option value="isbn">🏷️ ISBN</option>
											<option value="books">📖 {L("Livros", "Books")}</option>
											<option value="manga">🇯🇵 {L("Mangás", "Manga")}</option>
											<option value="comics">🦸 {L("HQs (Comic Vine)", "Comics")}</option>
										</select>
										<input
											type="text"
											className="ivh-input ivh-add-search-input"
											value={lookupQuery}
											placeholder={L("Título ou ISBN...", "Title or ISBN...")}
											onChange={(e) => setLookupQuery(e.target.value)}
											onKeyDown={(e) => {
												if (e.key === "Enter") {
													e.preventDefault();
													void runInlineLookup();
												}
											}}
										/>
										<button
											type="button"
											className="ivh-btn ivh-btn-primary ivh-btn-strong"
											disabled={lookupBusy || !lookupQuery.trim()}
											onClick={() => void runInlineLookup()}
										>
											{lookupBusy ? t("addWork.searching") : t("addWork.searchBtn")}
										</button>
									</div>

									{lookupError ? (
										<div className="ivh-test-result is-err">
											<span>✕</span>
											<span>{lookupError}</span>
										</div>
									) : null}
									{lookupFeedback ? (
										<div className="ivh-test-result is-ok">
											<span>✓</span>
											<span>{lookupFeedback}</span>
										</div>
									) : null}

									{lookupResults.length > 0 ? (
										<div className="ivh-lookup-results">
											{lookupResults.slice(0, 6).map((item) => (
												<div key={item.id} className="ivh-lookup-row">
													{item.coverUrl ? (
														<img
															src={item.coverUrl}
															alt=""
															className="ivh-lookup-thumb"
														/>
													) : null}
													<div className="ivh-lookup-info">
														<strong>{item.titulo}</strong>
														<span className="ivh-sc-muted">
															{[
																item.sourceLabel,
																...item.seloOriginal,
																...item.editora,
																item.paginas ? `${item.paginas}p` : "",
															]
																.filter(Boolean)
																.join(" · ")}
														</span>
													</div>
													<div className="ivh-lookup-actions">
														{item.coverUrl ? (
															<button
																type="button"
																className="ivh-btn ivh-btn-subtle"
																disabled={lookupApplyingId !== null}
																onClick={() =>
																	void applyLookupCandidate(item, "cover-only")
																}
															>
																🖼️ {L("Só capa", "Cover only")}
															</button>
														) : null}
														<button
															type="button"
															className="ivh-btn ivh-btn-primary"
															disabled={lookupApplyingId !== null}
															onClick={() =>
																void applyLookupCandidate(item, "fill-empty")
															}
														>
															✨ {L("Preencher + capa", "Fill + cover")}
														</button>
													</div>
												</div>
											))}
										</div>
									) : null}
								</div>
							) : null}

							{editTab === "general" ? (
								<div className="ivh-edit-sections">
									<div className="ivh-edit-section">
										<div className="ivh-panel-kicker">
											{L("IDENTIDADE & SÉRIE", "IDENTITY & SERIES")}
										</div>
										<div className="ivh-form-grid">
											<label className="ivh-form-field ivh-span-2">
												<span>{L("Título *", "Title *")}</span>
												<input
													type="text"
													className="ivh-input"
													value={draft.titulo}
													onChange={(e) =>
														setDraft({ ...draft, titulo: e.target.value })
													}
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
													<span>{L("Total Vols. Série", "Total Series Vols.")}</span>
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

											<label className="ivh-form-field ivh-span-2">
												<span>
													{L(
														"Coleções / Sagas (separadas por vírgula)",
														"Collections / Sagas (comma-separated)"
													)}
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
											{L("AVALIAÇÃO, PROGRESSO & CLIMA", "RATING, PROGRESS & MOOD")}
										</div>
										<div className="ivh-form-grid">
											<div className="ivh-form-field ivh-span-2">
												<span>
													{L("Avaliação (0 a 5 estrelas)", "Rating (0 to 5 stars)")}
												</span>
												<div className="ivh-rating-picker">
													<button
														type="button"
														className={`ivh-rate-btn ${
															draft.nota === null ? "is-active" : ""
														}`}
														onClick={() => setDraft({ ...draft, nota: null })}
													>
														—
													</button>
													{RATING_STEPS.map((r) => (
														<button
															key={r}
															type="button"
															className={`ivh-rate-btn ${
																draft.nota === r ? "is-active" : ""
															}`}
															onClick={() => setDraft({ ...draft, nota: r })}
														>
															★ {r}
														</button>
													))}
												</div>
											</div>

											<div className="ivh-form-row-2">
												<label className="ivh-form-field">
													<span>{L("Página Atual", "Current Page")}</span>
													<input
														type="number"
														min={0}
														className="ivh-input"
														value={draft.paginaAtual}
														onChange={(e) =>
															setDraft({
																...draft,
																paginaAtual: Number(e.target.value) || 0,
															})
														}
													/>
												</label>
												<label className="ivh-form-field">
													<span>{L("Total de Páginas", "Total Pages")}</span>
													<input
														type="number"
														min={0}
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
											</div>

											<div className="ivh-form-row-2">
												<label className="ivh-form-field">
													<span>{L("Última Leitura", "Last Read")}</span>
													<input
														type="date"
														className="ivh-input"
														value={draft.ultimaLeitura}
														onChange={(e) =>
															setDraft({
																...draft,
																ultimaLeitura: e.target.value,
															})
														}
													/>
												</label>
												<label className="ivh-form-field">
													<span>{L("Vezes que li", "Times read")}</span>
													<input
														type="number"
														min={0}
														className="ivh-input"
														value={draft.vezesLido}
														onChange={(e) =>
															setDraft({
																...draft,
																vezesLido: Number(e.target.value) || 0,
															})
														}
													/>
												</label>
											</div>

											<label className="ivh-form-field">
												<span>{L("Moods / Clima (vírgula)", "Moods (comma)")}</span>
												<input
													type="text"
													className="ivh-input"
													value={draft.moods.join(", ")}
													onChange={(e) =>
														setDraft({
															...draft,
															moods: parseCsv(e.target.value),
														})
													}
												/>
											</label>

											<label className="ivh-form-field">
												<span>{L("Ritmo", "Pace")}</span>
												<select
													className="ivh-select"
													value={draft.ritmo}
													onChange={(e) =>
														setDraft({
															...draft,
															ritmo: e.target.value as WorkPace,
														})
													}
												>
													<option value="">—</option>
													<option value="Rápido">{getPaceLabel("Rápido")}</option>
													<option value="Médio">{getPaceLabel("Médio")}</option>
													<option value="Denso">{getPaceLabel("Denso")}</option>
												</select>
											</label>

											<div className="ivh-checks-row ivh-span-2">
												<label className="ivh-check-inline">
													<input
														type="checkbox"
														checked={draft.favorito}
														onChange={(e) =>
															setDraft({ ...draft, favorito: e.target.checked })
														}
													/>
													<span>♥ {L("Favorito", "Favorite")}</span>
												</label>
												<label className="ivh-check-inline">
													<input
														type="checkbox"
														checked={draft.revisado}
														onChange={(e) =>
															setDraft({ ...draft, revisado: e.target.checked })
														}
													/>
													<span>
														✓ {L("Revisado (enriquecido)", "Reviewed (enriched)")}
													</span>
												</label>
											</div>
										</div>
									</div>
								</div>
							) : null}

							{editTab === "edition" ? (
								<div className="ivh-edit-sections">
									<div className="ivh-edit-section">
										<div className="ivh-panel-kicker">
											{L("EDITORA, FORMATO & CATALOGAÇÃO", "PUBLISHER, FORMAT & CATALOG")}
										</div>
										<div className="ivh-form-grid">
									<label className="ivh-form-field">
										<span>{L("Editora (vírgula)", "Publisher (comma)")}</span>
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
										<span>
											{L(
												"Selo Original (DC, Marvel...)",
												"Original Imprint"
											)}
										</span>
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
										<span>{L("Formato", "Format")}</span>
										<input
											type="text"
											list="ivh-formats-datalist"
											className="ivh-input"
											value={draft.formato}
											onChange={(e) =>
												setDraft({ ...draft, formato: e.target.value })
											}
										/>
										<datalist id="ivh-formats-datalist">
											{WORK_FORMATS.map((f) => (
												<option key={f} value={f} />
											))}
										</datalist>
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
											<option value="Digital">
												{getMediaLabel("Digital")}
											</option>
										</select>
									</label>
									<label className="ivh-form-field">
										<span>{L("Autores (Livros/Mangás)", "Authors")}</span>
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
										<span>{L("Roteiro (HQs)", "Writers")}</span>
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
										<span>{L("Arte", "Artists")}</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.arte.join(", ")}
											onChange={(e) =>
												setDraft({
													...draft,
													arte: parseCsv(e.target.value),
												})
											}
										/>
									</label>
									<label className="ivh-form-field">
										<span>{L("Cores", "Colorists")}</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.cores.join(", ")}
											onChange={(e) =>
												setDraft({
													...draft,
													cores: parseCsv(e.target.value),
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
									<label className="ivh-form-field ivh-span-2">
										<span>
											{L(
												"Edições originais coletadas (ex: Batman #1-6)",
												"Collected original issues"
											)}
										</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.edicoesOriginais}
											onChange={(e) =>
												setDraft({
													...draft,
													edicoesOriginais: e.target.value,
												})
											}
										/>
									</label>
										</div>
									</div>
								</div>
							) : null}

							{editTab === "ownership" ? (
								<div className="ivh-edit-sections">
									<div className="ivh-edit-section">
										<div className="ivh-panel-kicker">
											{L("POSSE, COMPRA & CONSERVAÇÃO", "OWNERSHIP, PURCHASE & PRESERVATION")}
										</div>
										<div className="ivh-form-grid">
									<label className="ivh-form-field">
										<span>{L("Posse / Logística", "Ownership")}</span>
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
										<span>{L("Loja", "Store")}</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.loja}
											onChange={(e) =>
												setDraft({ ...draft, loja: e.target.value })
											}
										/>
									</label>
									<label className="ivh-form-field">
										<span>{L("Valor de Capa", "Cover Price")}</span>
										<input
											type="number"
											step="0.01"
											className="ivh-input"
											value={draft.valorCapa ?? ""}
											onChange={(e) =>
												setDraft({
													...draft,
													valorCapa: e.target.value
														? Number(e.target.value)
														: null,
												})
											}
										/>
									</label>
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
										<span>{L("Data de Compra / Processado", "Purchased")}</span>
										<input
											type="date"
											className="ivh-input"
											value={draft.dataCompra}
											onChange={(e) =>
												setDraft({ ...draft, dataCompra: e.target.value })
											}
										/>
									</label>
									<label className="ivh-form-field">
										<span>{L("Data de Entrega", "Delivered")}</span>
										<input
											type="date"
											className="ivh-input"
											value={draft.dataEntrega}
											onChange={(e) =>
												setDraft({ ...draft, dataEntrega: e.target.value })
											}
										/>
									</label>
									<label className="ivh-form-field">
										<span>{L("Colocado no saquinho em", "Bagged on")}</span>
										<input
											type="date"
											className="ivh-input"
											value={draft.ensacadoEm}
											onChange={(e) =>
												setDraft({ ...draft, ensacadoEm: e.target.value })
											}
										/>
									</label>
									<label className="ivh-form-field">
										<span>
											{L(
												"Localização na Estante",
												"Shelf / Box Location"
											)}
										</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.localizacao}
											onChange={(e) =>
												setDraft({ ...draft, localizacao: e.target.value })
											}
										/>
									</label>
									<label className="ivh-form-field ivh-span-2">
										<span>
											{L(
												"Emprestado (de quem / para quem)",
												"Loaned (to / from)"
											)}
										</span>
										<input
											type="text"
											className="ivh-input"
											value={draft.emprestadoPara}
											onChange={(e) =>
												setDraft({
													...draft,
													emprestadoPara: e.target.value,
												})
											}
										/>
									</label>
									<div className="ivh-checks-row ivh-span-2">
										<label className="ivh-check-inline">
											<input
												type="checkbox"
												checked={draft.pegarEmPromocao}
												onChange={(e) =>
													setDraft({
														...draft,
														pegarEmPromocao: e.target.checked,
													})
												}
											/>
											<span>{L("Pegar em promoção", "On-sale watch")}</span>
										</label>
										<label className="ivh-check-inline">
											<input
												type="checkbox"
												checked={draft.assinatura}
												onChange={(e) =>
													setDraft({
														...draft,
														assinatura: e.target.checked,
													})
												}
											/>
											<span>{L("De assinatura", "From subscription")}</span>
										</label>
									</div>
										</div>
									</div>
								</div>
							) : null}

							{editTab === "media" ? (
								<div className="ivh-edit-sections">
									<div className="ivh-edit-section">
										<div className="ivh-panel-kicker">
											{L("CAPA, BANNER HERO & ENQUADRAMENTO", "COVER, HERO BANNER & FRAMING")}
										</div>
										<div className="ivh-form-grid">
									<input
										ref={coverFileInputRef}
										type="file"
										accept="image/*"
										style={{ display: "none" }}
										onChange={(e) => {
											const f = e.target.files?.[0];
											if (f) void handleUploadMediaFile(f, "cover");
											e.target.value = "";
										}}
									/>
									<input
										ref={heroFileInputRef}
										type="file"
										accept="image/*"
										style={{ display: "none" }}
										onChange={(e) => {
											const f = e.target.files?.[0];
											if (f) void handleUploadMediaFile(f, "hero");
											e.target.value = "";
										}}
									/>

									<div className="ivh-form-field ivh-span-2">
										<span>
											{L("Capa / Pôster (arquivo local ou URL)", "Cover / Poster (local file or URL)")}
										</span>
										<div className="ivh-file-input-row">
											<input
												type="text"
												className="ivh-input"
												value={draft.cover}
												placeholder="assets/covers/..."
												onChange={(e) =>
													setDraft({ ...draft, cover: e.target.value })
												}
											/>
											{onUploadImage ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													disabled={uploadingKind !== null}
													onClick={() => coverFileInputRef.current?.click()}
												>
													📁{" "}
													{uploadingKind === "cover"
														? L("Salvando...", "Saving...")
														: L("Escolher...", "Browse...")}
												</button>
											) : null}
											{draft.cover ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													onClick={() => setDraft({ ...draft, cover: "" })}
													title={L("Remover capa", "Remove cover")}
												>
													✕
												</button>
											) : null}
										</div>
										<label className="ivh-check-inline ivh-variant-edit-check">
											<input
												type="checkbox"
												checked={draft.capaVariante}
												onChange={(e) =>
													setDraft({ ...draft, capaVariante: e.target.checked })
												}
											/>
											<span>✦ {t("variants.editFormCheckbox")}</span>
										</label>
									</div>

									<div className="ivh-form-field ivh-span-2">
										<span>
											{L(
												"Hero Banner opcional (arquivo local ou URL)",
												"Optional Hero Banner (local file or URL)"
											)}
										</span>
										<div className="ivh-file-input-row">
											<input
												type="text"
												className="ivh-input"
												value={draft.hero}
												placeholder="assets/covers/heroes/..."
												onChange={(e) => {
													setDraft({ ...draft, hero: e.target.value });
													setUploadedHeroPreview(null);
												}}
											/>
											{onUploadImage ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													disabled={uploadingKind !== null}
													onClick={() => heroFileInputRef.current?.click()}
												>
													📁{" "}
													{uploadingKind === "hero"
														? L("Salvando...", "Saving...")
														: L("Escolher...", "Browse...")}
												</button>
											) : null}
											{draft.hero ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													onClick={() => {
														setDraft({ ...draft, hero: "" });
														setUploadedHeroPreview(null);
													}}
													title={L("Remover banner", "Remove banner")}
												>
													✕
												</button>
											) : null}
										</div>
									</div>

									<div className="ivh-form-field">
										<span>
											{L(
												`Enquadramento vertical do banner (${draft.heroPosition}%)`,
												`Banner vertical position (${draft.heroPosition}%)`
											)}
										</span>
										<input
											type="range"
											min={0}
											max={100}
											step={1}
											value={draft.heroPosition}
											onChange={(e) =>
												setDraft({
													...draft,
													heroPosition: Number(e.target.value),
												})
											}
										/>
									</div>

									<label className="ivh-form-field">
										<span>{L("Ajuste do banner", "Banner fit")}</span>
										<select
											className="ivh-select"
											value={draft.heroFit}
											onChange={(e) =>
												setDraft({
													...draft,
													heroFit: e.target.value as HeroFitMode,
												})
											}
										>
											<option value="cover">
												{L("Preencher largura (cover)", "Fill width (cover)")}
											</option>
											<option value="contain">
												{L(
													"Mostrar imagem inteira (contain)",
													"Show full image (contain)"
												)}
											</option>
										</select>
									</label>

									{draft.serie.trim() && draft.hero.trim() && onSaveSeriesBanner ? (
										<div className="ivh-form-field ivh-span-2">
											<div className="ivh-series-banner-apply-bar">
												<span className="ivh-sc-muted">
													{L(
														`Quer usar este banner em todos os volumes de "${draft.serie}"?`,
														`Use this banner for all volumes of "${draft.serie}"?`
													)}
												</span>
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													disabled={applyingSeriesBanner}
													onClick={() => void handleApplyHeroToSeries()}
												>
													🖼️ {t("seriesBanner.applyBtn")}
												</button>
											</div>
										</div>
									) : null}

									{savedBanners.length > 0 ? (
										<div className="ivh-form-field ivh-span-2">
											<span>
												{t("seriesBanner.savedLibrary", {
													count: savedBanners.length,
												})}
											</span>
											<div className="ivh-sbm-saved-grid is-compact">
												{savedBanners.slice(0, 12).map((item) => (
													<button
														key={item.vaultPath}
														type="button"
														className={`ivh-sbm-saved-tile ${
															draft.hero === item.vaultPath ? "is-selected" : ""
														}`}
														title={item.fileName}
														onClick={() => {
															setDraft({ ...draft, hero: item.vaultPath });
															setUploadedHeroPreview(item.previewUrl);
														}}
													>
														<img src={item.previewUrl} alt={item.fileName} loading="lazy" />
														<span>{item.fileName}</span>
													</button>
												))}
											</div>
										</div>
									) : null}

									{heroImage ? (
										<div className="ivh-form-field ivh-span-2">
											<span>
												{L(
													`Preview ao vivo do banner (${modalHeroHeightPx}px)`,
													`Live banner preview (${modalHeroHeightPx}px)`
												)}
											</span>
											<div
												className="ivh-hero-preview-box"
												style={{ height: `${modalHeroHeightPx}px` }}
											>
												<img
													src={heroImage}
													alt=""
													className={`ivh-hero-preview-img ${
														draft.heroFit === "contain"
															? "is-contain"
															: ""
													}`}
													style={{
														objectPosition: `center ${draft.heroPosition}%`,
													}}
												/>
											</div>
										</div>
									) : null}

									<input
										ref={digitalFileInputRef}
										type="file"
										accept=".pdf,.cbz,.cbr,.epub"
										style={{ display: "none" }}
										onChange={(e) => {
											const f = e.target.files?.[0] as (File & { path?: string }) | undefined;
											if (f) {
												const pickedPath = f.path || f.name;
												setDraft({ ...draft, arquivoLeitura: pickedPath });
											}
											e.target.value = "";
										}}
									/>
									<div className="ivh-form-field ivh-span-2">
										<span>
											{L(
												"Arquivo digital opcional (PDF, CBZ, CBR, EPUB — caminho na vault ou no PC)",
												"Optional digital file (PDF, CBZ, CBR, EPUB — vault or OS path)"
											)}
										</span>
										<div className="ivh-file-input-row">
											<input
												type="text"
												className="ivh-input"
												value={draft.arquivoLeitura}
												placeholder="Ex.: D:\Quadrinhos\Batman 01.cbz ou Acervo/PDF/livro.pdf"
												onChange={(e) =>
													setDraft({ ...draft, arquivoLeitura: e.target.value })
												}
											/>
											<button
												type="button"
												className="ivh-btn ivh-btn-subtle"
												onClick={() => digitalFileInputRef.current?.click()}
											>
												📁 {L("Escolher...", "Browse...")}
											</button>
											{draft.arquivoLeitura ? (
												<button
													type="button"
													className="ivh-btn ivh-btn-subtle"
													onClick={() => setDraft({ ...draft, arquivoLeitura: "" })}
													title={L("Remover vínculo", "Unlink file")}
												>
													✕
												</button>
											) : null}
										</div>
									</div>

									<label className="ivh-form-field ivh-span-2">
										<span>{L("Observações / Sinopse", "Notes / Synopsis")}</span>
										<textarea
											rows={4}
											className="ivh-input"
											value={draft.observacoes}
											onChange={(e) =>
												setDraft({ ...draft, observacoes: e.target.value })
											}
										/>
									</label>
										</div>
									</div>
								</div>
							) : null}
						</div>
					)}
				</div>
			</div>

			{lightboxIdx !== null && work && work.galleryUrls.length > 0 ? (
				<GalleryLightbox
					workTitle={work.titulo}
					items={work.galleryUrls}
					activeIndex={lightboxIdx}
					onChangeIndex={setLightboxIdx}
					onClose={() => setLightboxIdx(null)}
				/>
			) : null}

			{coverLightboxIdx !== null && work && coverShowcaseItems.length > 0 ? (
				<GalleryLightbox
					workTitle={work.titulo}
					modeTitle={t("variants.tab")}
					items={coverShowcaseItems.map((item) => ({
						path: item.path,
						url: item.url,
						caption: item.label,
						subtitle: item.artist,
						badge: item.type,
						isActive: item.isActive,
					}))}
					activeIndex={coverLightboxIdx}
					onChangeIndex={setCoverLightboxIdx}
					onClose={() => setCoverLightboxIdx(null)}
					onSetActive={
						onSetActiveCover
							? async (_img, idx) => {
									const target = coverShowcaseItems[idx];
									if (!target) return;
									await onSetActiveCover(
										work,
										target.isPrimary ? "" : target.path
									);
								}
							: undefined
					}
					setActiveLabel={t("variants.setActiveBtn")}
					activeBadgeLabel={t("variants.activeBadge")}
				/>
			) : null}
		</div>
	);
};
