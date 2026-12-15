import type { TranslationKey } from "./pt-BR";

export const en: Record<TranslationKey, string> = {
	"plugin.name": "Ink Vault Hub",
	"plugin.ribbonTooltip": "Open Ink Vault Hub",
	"plugin.openCommand": "Open Ink Vault Hub",
	"plugin.openSettingsCommand": "Open Ink Vault Hub Settings",

	"settings.title": "Ink Vault Hub",
	"settings.subtitle": "Markdown-first visual hub for Comics, Manga, and Books",
	"settings.layout.tabs": "Tabs",
	"settings.layout.list": "List",

	"settings.tab.general": "General",
	"settings.tab.integrations": "Integrations",
	"settings.tab.about": "About",

	"settings.general.section.locale": "Language & Currency",
	"settings.general.language.label": "Interface language",
	"settings.general.language.desc": "Sets the language for views, filters, and reports. Auto follows Obsidian's language ({detected}).",
	"settings.general.language.auto": "Auto (Obsidian)",
	"settings.general.currency.label": "Currency",
	"settings.general.currency.desc": "Currency displayed for cover price, amount paid, savings, and subscriptions.",
	"settings.general.currency.auto": "Auto (by language)",

	"settings.general.section.folders": "Vault Folders & Structure",
	"settings.general.worksFolder.label": "Main library folder",
	"settings.general.worksFolder.desc": "Stable root folder where work notes live (ownership and reading statuses stay in YAML frontmatter, no file moves needed).",
	"settings.general.subfolderRule.label": "Subfolder organization",
	"settings.general.subfolderRule.desc": "How new notes are organized inside the main library folder.",
	"settings.general.subfolderRule.type": "By type (Comics / Manga / Books)",
	"settings.general.subfolderRule.series": "By series / collection",
	"settings.general.subfolderRule.flat": "Flat (all in root folder)",
	"settings.general.subscriptionsFolder.label": "Subscriptions folder",
	"settings.general.subscriptionsFolder.desc": "Dedicated folder for subscription notes (installments, shipping frequency, and contracted volumes).",
	"settings.general.listsFolder.label": "Lists & reading orders folder",
	"settings.general.listsFolder.desc": "Folder storing curated lists, rankings, shelves, and saga reading orders.",
	"settings.general.coversFolder.label": "Covers folder",
	"settings.general.coversFolder.desc": "Where downloaded or uploaded covers are saved locally (recommended in .gitignore).",

	"settings.general.section.appearance": "Appearance",
	"settings.general.accent.label": "Default accent color",
	"settings.general.accent.desc": "Primary accent color used across the showcase, active controls, and All/Lists modes.",
	"settings.general.dynamicTheme.label": "Dynamic theme by category/publisher",
	"settings.general.dynamicTheme.desc": "Subtly adapts the visual accent to the selected publisher or work type (DC, Marvel, Manga, Books, etc.).",

	"settings.integrations.banner": "All integrations are 100% optional and free. Your keys are stored only in your local data.json (ignored by Git) and are omitted from backups by default.",
	"settings.integrations.zeroConfigTitle": "Zero-Config Providers (ready out of the box, no key needed)",
	"settings.integrations.zeroConfigDesc": "Work automatically as soon as the plugin is installed — click Test to verify connectivity.",
	"settings.integrations.keysTitle": "Free API Keys & Accounts (optional)",
	"settings.integrations.keysDesc": "Paste your tokens below; they are automatically saved to Obsidian's local data.json.",

	"settings.integrations.googleBooks.title": "Google Books API",
	"settings.integrations.googleBooks.desc": "Search books, manga, and collected editions by title, author, or ISBN. Free key (no credit card) via Google Cloud → Credentials → Public data.",
	"settings.integrations.googleBooks.keyLabel": "Google Books API Key",
	"settings.integrations.googleBooks.keyPlaceholder": "AIzaSy...",

	"settings.integrations.metron.title": "Metron (Western Comics)",
	"settings.integrations.metron.desc": "Modern comic database for DC, Marvel, Image, Skybound, and indies (splits Writer, Artist, Colorist, arcs, and issues). Free account at metron.cloud (5,000 req/day).",
	"settings.integrations.metron.userLabel": "Metron Username (optional — password auth only)",
	"settings.integrations.metron.userPlaceholder": "Leave blank when using an API Token",
	"settings.integrations.metron.passLabel": "Metron API Token (Bearer) or Password",
	"settings.integrations.metron.passPlaceholder": "Paste the API Token generated at metron.cloud",

	"settings.integrations.comicVine.title": "Comic Vine (Classic Comics & Collected Editions)",
	"settings.integrations.comicVine.desc": "Deepest historical database for comics, volumes, and story arcs (great companion to Metron). Free key at comicvine.gamespot.com/api/ (200 req/hour).",
	"settings.integrations.comicVine.keyLabel": "Comic Vine API Key",
	"settings.integrations.comicVine.keyPlaceholder": "40-character hex key...",

	"settings.integrations.brasilApi.desc": "Brazilian ISBN-13 aggregator (CBL + Mercado Editorial + Google Books + Open Library).",
	"settings.integrations.anilist.desc": "Manga & Light Novels via GraphQL (HD covers, volumes, staff, and genres).",
	"settings.integrations.jikan.desc": "MyAnimeList fallback for manga and light novels.",
	"settings.integrations.openLibrary.desc": "Internet Archive open catalog for books and ISBN lookups.",

	"settings.integrations.badgeReady": "Ready · No key",
	"settings.integrations.badgeConfigured": "Configured",
	"settings.integrations.badgeOptional": "Optional",
	"settings.integrations.testBtn": "Test connection",
	"settings.integrations.testing": "Testing...",
	"settings.integrations.show": "Show",
	"settings.integrations.hide": "Hide",
	"settings.integrations.clear": "Clear",
	"settings.integrations.saved": "Auto-saved to data.json",

	"settings.about.version": "Version",
	"settings.about.repo": "Repository",
	"settings.about.philosophy": "100% Markdown-first, bilingual (PT-BR / English), offline-first, and BRAT-ready.",
	"settings.about.status": "Initial stage (Bootstrap & Integrations) — ready to host Showcase, Library, Series (Gap Tracker), Lists & Reading Orders, Goals, Analytics v2, Wrapped, and Subscriptions.",

	"shell.title": "Ink Vault Hub",
	"shell.subtitle": "Foundation ready for your Comics, Manga, and Books vault",
	"shell.body": "The plugin is active! You can configure and test your API tokens right now under Settings → Ink Vault Hub → Integrations. Next up we will build the 4 core tabs: Showcase, Library, Series, and Lists.",
	"shell.openSettings": "Open Settings → Integrations",
	"shell.configuredCount": "{count} of 3 keyed integrations configured (+ 4 zero-config providers ready)",

	"provider.googleBooks.ok": "Connected to Google Books API! (Sample: {sample})",
	"provider.googleBooks.okPublic": "Connected in public mode (no key). Sample: {sample}",
	"provider.googleBooks.invalidKey": "Invalid Google Books API Key or Books API not enabled on project (HTTP {status}).",
	"provider.googleBooks.error": "Failed to reach Google Books API (HTTP {status}).",

	"provider.metron.missing": "Enter your Metron username and password (or API Token) before testing.",
	"provider.metron.ok": "Connected to Metron API! (Sample: {sample})",
	"provider.metron.invalid": "Invalid Metron credentials (HTTP {status}). Check username and password/token.",
	"provider.metron.error": "Failed to reach Metron API (HTTP {status}).",

	"provider.comicVine.missing": "Enter your Comic Vine API Key before testing.",
	"provider.comicVine.ok": "Connected to Comic Vine API! (Sample: {sample})",
	"provider.comicVine.invalid": "Invalid Comic Vine API Key (HTTP {status} / status_code {code}).",
	"provider.comicVine.error": "Failed to reach Comic Vine API (HTTP {status}).",

	"provider.brasilApi.ok": "BrasilAPI ISBN online! (Akira Vol. 1 probe: {sample})",
	"provider.brasilApi.error": "Failed to query BrasilAPI ISBN (HTTP {status}).",

	"provider.anilist.ok": "AniList GraphQL online! (Probe: {sample})",
	"provider.anilist.error": "Failed to query AniList GraphQL (HTTP {status}).",

	"provider.jikan.ok": "Jikan (MAL) online! (Probe: {sample})",
	"provider.jikan.error": "Failed to query Jikan API (HTTP {status}).",

	"provider.openLibrary.ok": "Open Library online! (Probe: {sample})",
	"provider.openLibrary.error": "Failed to query Open Library (HTTP {status}).",

	"provider.networkError": "Network error: {message}",
};
