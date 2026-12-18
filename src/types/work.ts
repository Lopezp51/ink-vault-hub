import type { CurrencyPreference, LanguagePreference } from "../i18n/types";

export type WorkTypeId =
	| "all"
	| "hq"
	| "manga"
	| "livro"
	| "light-novel"
	| "graphic-novel"
	| "artbook";

export type CanonicalWorkType =
	| "HQ"
	| "Manga"
	| "Livro"
	| "Light Novel"
	| "Graphic Novel"
	| "Artbook";

export type OwnershipStatus =
	| "Na Estante"
	| "Em Trânsito"
	| "Pré-Venda"
	| "Wishlist"
	| "Emprestado (Peguei)"
	| "Emprestado (Emprestei)"
	| "Vendido";

export type ReadingStatus =
	| "Não Iniciado"
	| "Lendo"
	| "Lido"
	| "Relendo"
	| "Pausado"
	| "Abandonado";

export type WorkPace = "" | "Rápido" | "Médio" | "Denso";
export type WorkMedia = "Física" | "Digital";
export type HeroFitMode = "cover" | "contain";

export interface SeriesBannerConfig {
	hero: string;
	heroPosition: number;
	heroFit: HeroFitMode;
}

export interface VariantCoverEntry {
	path: string;
	rotulo: string;
	artista: string;
	tipo: string;
}

export interface ResolvedVariantCover extends VariantCoverEntry {
	url: string | null;
}

export interface CoverShowcaseItem {
	id: string;
	path: string;
	url: string;
	label: string;
	artist: string;
	type: string;
	isPrimary: boolean;
	isActive: boolean;
}

export type CuratedListMode = "ranking" | "shelf" | "reading-order";

export interface CuratedListWorkEntry {
	id: string;
	kind: "work";
	linkTarget: string;
	note: string;
}

export interface CuratedListDividerEntry {
	id: string;
	kind: "divider";
	label: string;
}

export type CuratedListEntry = CuratedListWorkEntry | CuratedListDividerEntry;

export interface CuratedListDraft {
	titulo: string;
	descricao: string;
	icone: string;
	modo: CuratedListMode;
	destaque: boolean;
	entries: CuratedListEntry[];
}

export interface CuratedListRecord extends CuratedListDraft {
	filePath: string;
	fileName: string;
	mtime: number;
	criadoEm: string;
	atualizadoEm: string;
}

export type HubTabId = "showcase" | "library" | "series" | "lists";
export type ShowcaseLensId =
	| "overview"
	| "progress"
	| "queue"
	| "releases"
	| "purchases"
	| "tracking"
	| "wishlist"
	| "subscriptions";
export type SeriesModeId = "series" | "sagas" | "characters";
export type GraphPresetId = "by-publisher" | "by-work-type";

export interface CharacterEditableFields {
	nome: string;
	variante: boolean;
	personagemBase: string; // Clean base character name (stored as "[[Base]]" in YAML)
	linhaVariante: string; // e.g. "Absolute", "Ultimate 2024", "Miles Morales"
	universo: string;
	terra: string;
	editora: string;
	afiliacao: string[];
	avatar: string;
	descricao: string;
}

export interface CharacterRecord extends CharacterEditableFields {
	filePath: string;
	fileName: string;
	mtime: number;
	avatarUrl: string | null;
}
export type SubscriptionStatus = "Ativa" | "Concluída" | "Pausada" | "Cancelada";
export type ViewMode = "grid" | "horizontal" | "list";
export type GridSizingMode = "width" | "columns";
export type CardClickAction = "modal" | "note";
export type SubfolderRule = "type" | "series" | "flat";
export type SettingsLayoutMode = "tabs" | "list";
export type SettingsTabId = "general" | "cards" | "library" | "integrations" | "data" | "about";

export type SortOption =
	| "title-asc"
	| "title-desc"
	| "volume-asc"
	| "rating-desc"
	| "last-read-desc"
	| "pub-desc"
	| "pub-asc"
	| "pages-desc"
	| "paid-desc"
	| "recent-added";

export interface SubscriptionRecord {
	filePath: string;
	fileName: string;
	titulo: string;
	editora: string[];
	status: SubscriptionStatus;
	envio: string;
	parcelas: number;
	valorOriginal: number | null;
	desconto: string;
	valorTotal: number | null;
	valorMensal: number | null;
	inicio: string;
	inicioPagamento: string;
	fimPagamento: string;
	statusPagamento: string;
	termino: string;
	volumeInicial: number;
	volumeFinal: number | null;
	volumeRecebido: number;
	cover: string;
	coverUrl: string | null;
}

export interface ConnectionTestResult {
	ok: boolean;
	message: string;
}

export interface WorkEditableFields {
	titulo: string;
	tipoObra: CanonicalWorkType;
	serie: string;
	volume: string;
	totalVolumesSerie: number | null;
	colecoes: string[];
	universo: string;
	personagens: string[];

	autores: string[];
	roteiro: string[];
	arte: string[];
	cores: string[];
	tradutor: string[];

	editora: string[];
	seloOriginal: string[];
	formato: string;
	midia: WorkMedia;
	paginas: number | null;
	isbn: string;
	edicoesOriginais: string;
	dataPublicacao: string;
	idiomaEdicao: string;

	posse: OwnershipStatus;
	emprestadoPara: string;
	pegarEmPromocao: boolean;
	planejoPegarEm: string;
	assinatura: boolean;
	loja: string;
	valorCapa: number | null;
	valorPago: number | null;
	dataCompra: string;
	dataEntrega: string;
	ensacadoEm: string;
	localizacao: string;

	statusLeitura: ReadingStatus;
	paginaAtual: number;
	dataInicio: string;
	dataFim: string;
	ultimaLeitura: string;
	vezesLido: number;
	nota: number | null;
	favorito: boolean;
	revisado: boolean;
	generos: string[];
	moods: string[];
	ritmo: WorkPace;
	caderno: boolean;

	cover: string;
	capaVariante: boolean;
	capaAtiva: string;
	capasVariantes: VariantCoverEntry[];
	hero: string;
	heroPosition: number;
	heroFit: HeroFitMode;
	arquivoLeitura: string;
	galeria: string[];
	listas: string[];
	tags: string[];
	observacoes: string;
}

export interface WorkRecord extends WorkEditableFields {
	filePath: string;
	fileName: string;
	mtime: number;
	ctime: number;
	type: string;
	workTypeId: Exclude<WorkTypeId, "all">;
	pubYear: number | null;
	readProgressPct: number;
	volumeNumber: number | null;
	allPublishers: string[];
	allCreators: string[];
	coverUrl: string | null;
	primaryCoverUrl: string | null;
	variantCovers: ResolvedVariantCover[];
	activeVariantCover: ResolvedVariantCover | null;
	heroUrl: string | null;
	heroInheritedFromSeries: boolean;
	galleryUrls: Array<{ path: string; url: string }>;
}

export interface FilterState {
	search: string;
	workType: WorkTypeId;
	publisher: string | null;
	ownership: OwnershipStatus[];
	readingStatuses: ReadingStatus[];
	format: string | null;
	media: WorkMedia | null;
	series: string | null;
	collection: string | null;
	creator: string | null;
	character: string | null;
	includeCharacterVariants: boolean;
	genre: string | null;
	mood: string | null;
	onlyFavorites: boolean;
	onlyOnSaleWatch: boolean;
	onlySubscription: boolean;
	onlyMissingCover: boolean;
	onlyMissingRating: boolean;
	onlyUnreadOwned: boolean;
	onlyUnreviewed: boolean;
	onlyVariantCovers: boolean;
	minRating: number | null;
	sort: SortOption;
}

export const DEFAULT_FILTER_STATE: FilterState = {
	search: "",
	workType: "all",
	publisher: null,
	ownership: [],
	readingStatuses: [],
	format: null,
	media: null,
	series: null,
	collection: null,
	creator: null,
	character: null,
	includeCharacterVariants: true,
	genre: null,
	mood: null,
	onlyFavorites: false,
	onlyOnSaleWatch: false,
	onlySubscription: false,
	onlyMissingCover: false,
	onlyMissingRating: false,
	onlyUnreadOwned: false,
	onlyUnreviewed: false,
	onlyVariantCovers: false,
	minRating: null,
	sort: "title-asc",
};

export interface InkVaultSettings {
	// Free optional API credentials (stored only in local data.json)
	googleBooksApiKey: string;
	metronUsername: string;
	metronPassword: string;
	comicVineApiKey: string;

	// Vault folders (stable organization — status lives in YAML frontmatter)
	worksFolder: string;
	subfolderRule: SubfolderRule;
	subscriptionsFolder: string;
	listsFolder: string;
	charactersFolder: string;
	coversFolder: string;
	galleryFolder: string;
	indexAllTypeObra: boolean;

	// Shared non-destructive Series Banners (keyed by normalized series name)
	seriesBanners: Record<string, SeriesBannerConfig>;

	// Series keys hidden from the Series & Gap Tracker view (reversible 1-click)
	hiddenSeries: string[];

	// Reading goals (monthly & yearly)
	goalPagesMonth: number;
	goalTitlesMonth: number;
	goalPagesYear: number;
	goalTitlesYear: number;

	// Localization & currency
	language: LanguagePreference;
	currency: CurrencyPreference;

	// Appearance & UX
	accentColor: string;
	dynamicPublisherTheme: boolean;
	modalHeroHeightPx: number;
	openInShowcase: boolean;
	defaultViewMode: ViewMode;
	gridSizingMode: GridSizingMode;
	cardWidthPx: number;
	gridColumns: number;
	gridGapPx: number;
	cardBorderRadius: number;
	cardClickAction: CardClickAction;
	hideEmptyPublishers: boolean;
	showStatusBadge: boolean;
	showOwnershipBadge: boolean;
	showRatingBadge: boolean;
	showPublisherBadge: boolean;
	showProgressBar: boolean;
	showFavoriteBadge: boolean;
	settingsLayoutMode: SettingsLayoutMode;
}

export const DEFAULT_SETTINGS: InkVaultSettings = {
	googleBooksApiKey: "",
	metronUsername: "",
	metronPassword: "",
	comicVineApiKey: "",

	worksFolder: "Acervo",
	subfolderRule: "type",
	subscriptionsFolder: "Assinaturas",
	listsFolder: "Listas",
	charactersFolder: "Personagens",
	coversFolder: "assets/covers",
	galleryFolder: "assets/gallery",
	indexAllTypeObra: true,

	seriesBanners: {},
	hiddenSeries: [],

	goalPagesMonth: 3000,
	goalTitlesMonth: 20,
	goalPagesYear: 36000,
	goalTitlesYear: 200,

	language: "auto",
	currency: "auto",

	accentColor: "#c88a5a",
	dynamicPublisherTheme: true,
	modalHeroHeightPx: 220,
	openInShowcase: false,
	defaultViewMode: "grid",
	gridSizingMode: "width",
	cardWidthPx: 176,
	gridColumns: 5,
	gridGapPx: 16,
	cardBorderRadius: 12,
	cardClickAction: "modal",
	hideEmptyPublishers: true,
	showStatusBadge: true,
	showOwnershipBadge: true,
	showRatingBadge: true,
	showPublisherBadge: true,
	showProgressBar: true,
	showFavoriteBadge: true,
	settingsLayoutMode: "tabs",
};
