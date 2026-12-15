import type { CurrencyPreference, LanguagePreference } from "../i18n/types";

export type WorkTypeId =
	| "all"
	| "hq"
	| "manga"
	| "livro"
	| "light-novel"
	| "graphic-novel"
	| "artbook";

export type HubTabId = "showcase" | "library" | "series" | "lists";
export type ViewMode = "grid" | "horizontal" | "list";
export type SubfolderRule = "type" | "series" | "flat";
export type SettingsLayoutMode = "tabs" | "list";
export type SettingsTabId = "general" | "integrations" | "about";

export interface ConnectionTestResult {
	ok: boolean;
	message: string;
}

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
	coversFolder: string;
	galleryFolder: string;

	// Localization & currency
	language: LanguagePreference;
	currency: CurrencyPreference;

	// Appearance & UX
	accentColor: string;
	dynamicPublisherTheme: boolean;
	openInShowcase: boolean;
	defaultViewMode: ViewMode;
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
	coversFolder: "assets/covers",
	galleryFolder: "assets/gallery",

	language: "auto",
	currency: "auto",

	accentColor: "#c88a5a",
	dynamicPublisherTheme: true,
	openInShowcase: true,
	defaultViewMode: "grid",
	settingsLayoutMode: "tabs",
};
