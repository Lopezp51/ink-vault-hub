import type {
	OwnershipStatus,
	ReadingStatus,
	WorkMedia,
	WorkPace,
	WorkTypeId,
} from "../types/work";
import type {
	CurrencyPreference,
	LanguagePreference,
	ResolvedCurrency,
	ResolvedLocale,
	TranslationParams,
} from "./types";
import { ptBR, type TranslationKey } from "./locales/pt-BR";
import { en } from "./locales/en";

export type {
	CurrencyPreference,
	LanguagePreference,
	ResolvedCurrency,
	ResolvedLocale,
	TranslationParams,
} from "./types";
export type { TranslationKey } from "./locales/pt-BR";
export { ptBR, en };

const DICTIONARIES: Record<ResolvedLocale, Record<TranslationKey, string>> = {
	"pt-BR": ptBR,
	en,
};

let currentLocale: ResolvedLocale = "pt-BR";
let currentCurrency: ResolvedCurrency = "BRL";
let currentSystemLanguage = "en";

export function resolveLocale(
	pref: LanguagePreference | undefined,
	systemLang?: string
): ResolvedLocale {
	if (pref === "pt-BR" || pref === "en") return pref;
	const raw = (systemLang ?? currentSystemLanguage ?? "en").trim().toLowerCase();
	if (raw === "pt" || raw.startsWith("pt-") || raw.startsWith("pt_")) {
		return "pt-BR";
	}
	return "en";
}

export function resolveCurrency(
	pref: CurrencyPreference | undefined,
	locale: ResolvedLocale
): ResolvedCurrency {
	if (pref === "BRL" || pref === "USD" || pref === "EUR") return pref;
	return locale === "pt-BR" ? "BRL" : "USD";
}

export function getCurrencySymbol(currency: ResolvedCurrency): string {
	if (currency === "BRL") return "R$";
	if (currency === "EUR") return "€";
	return "$";
}

export function setSystemLanguage(lang: string | undefined | null): void {
	if (typeof lang === "string" && lang.trim()) {
		currentSystemLanguage = lang.trim();
	}
}

export function getSystemLanguage(): string {
	return currentSystemLanguage;
}

export function configureI18n(
	languagePref: LanguagePreference | undefined,
	currencyPref: CurrencyPreference | undefined,
	systemLang?: string
): { locale: ResolvedLocale; currency: ResolvedCurrency } {
	if (systemLang !== undefined) {
		setSystemLanguage(systemLang);
	}
	currentLocale = resolveLocale(languagePref, currentSystemLanguage);
	currentCurrency = resolveCurrency(currencyPref, currentLocale);
	return { locale: currentLocale, currency: currentCurrency };
}

export function getActiveLocale(): ResolvedLocale {
	return currentLocale;
}

export function getActiveCurrency(): ResolvedCurrency {
	return currentCurrency;
}

export function getIntlLocale(locale: ResolvedLocale = currentLocale): string {
	return locale === "pt-BR" ? "pt-BR" : "en-US";
}

export function t(
	key: TranslationKey,
	params?: TranslationParams,
	locale: ResolvedLocale = currentLocale
): string {
	const dict = DICTIONARIES[locale] ?? DICTIONARIES.en;
	let text = dict[key] ?? DICTIONARIES["pt-BR"][key] ?? key;
	if (params) {
		for (const [k, v] of Object.entries(params)) {
			text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
		}
	}
	return text;
}

export function bi(pt: string, enText: string, locale: ResolvedLocale = currentLocale): string {
	return locale === "pt-BR" ? pt : enText;
}

export function formatCurrency(
	value: number,
	currency: ResolvedCurrency = currentCurrency,
	locale: ResolvedLocale = currentLocale
): string {
	const safe = Number.isFinite(value) ? value : 0;
	try {
		return new Intl.NumberFormat(getIntlLocale(locale), {
			style: "currency",
			currency,
			minimumFractionDigits: 2,
			maximumFractionDigits: 2,
		}).format(safe);
	} catch {
		return `${getCurrencySymbol(currency)} ${safe.toFixed(2)}`;
	}
}

export function formatNumber(
	value: number,
	maxDecimals = 0,
	locale: ResolvedLocale = currentLocale
): string {
	const safe = Number.isFinite(value) ? value : 0;
	return new Intl.NumberFormat(getIntlLocale(locale), {
		maximumFractionDigits: maxDecimals,
	}).format(safe);
}

export function formatIsoDate(
	iso: string | undefined | null,
	locale: ResolvedLocale = currentLocale
): string {
	if (!iso) return "";
	const trimmed = iso.trim();
	const full = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
	if (full) {
		const dt = new Date(Number(full[1]), Number(full[2]) - 1, Number(full[3]));
		return new Intl.DateTimeFormat(getIntlLocale(locale), {
			day: "2-digit",
			month: "short",
			year: "numeric",
		}).format(dt);
	}
	const ym = trimmed.match(/^(\d{4})-(\d{2})$/);
	if (ym) {
		const dt = new Date(Number(ym[1]), Number(ym[2]) - 1, 1);
		return new Intl.DateTimeFormat(getIntlLocale(locale), {
			month: "short",
			year: "numeric",
		}).format(dt);
	}
	return trimmed;
}

export function getWorkTypeLabel(
	id: WorkTypeId,
	locale: ResolvedLocale = currentLocale
): string {
	const pt = locale === "pt-BR";
	switch (id) {
		case "all":
			return pt ? "Todos" : "All";
		case "hq":
			return pt ? "HQs" : "Comics";
		case "manga":
			return pt ? "Mangás" : "Manga";
		case "livro":
			return pt ? "Livros" : "Books";
		case "light-novel":
			return "Light Novels";
		case "graphic-novel":
			return "Graphic Novels";
		case "artbook":
			return "Artbooks";
	}
}

export function getReadingStatusLabel(
	status: ReadingStatus | string,
	locale: ResolvedLocale = currentLocale
): string {
	if (locale === "pt-BR") return status;
	switch (status) {
		case "Lendo":
			return "Reading";
		case "Não Iniciado":
			return "Unread (TBR)";
		case "Lido":
			return "Read";
		case "Relendo":
			return "Rereading";
		case "Pausado":
			return "Paused";
		case "Abandonado":
			return "Dropped";
		default:
			return status;
	}
}

export function getOwnershipLabel(
	status: OwnershipStatus | string,
	locale: ResolvedLocale = currentLocale
): string {
	if (locale === "pt-BR") return status;
	switch (status) {
		case "Na Estante":
			return "Owned";
		case "Em Trânsito":
			return "In Transit";
		case "Pré-Venda":
			return "Pre-Order";
		case "Wishlist":
			return "Wishlist";
		case "Emprestado (Peguei)":
			return "Borrowed";
		case "Emprestado (Emprestei)":
			return "Lent Out";
		case "Vendido":
			return "Sold / Donated";
		default:
			return status;
	}
}

export function getMediaLabel(
	media: WorkMedia | string,
	locale: ResolvedLocale = currentLocale
): string {
	if (locale === "pt-BR") return media;
	return media === "Física" ? "Physical" : media === "Digital" ? "Digital" : media;
}

export function getMonthShortNames(locale: ResolvedLocale = currentLocale): string[] {
	return locale === "pt-BR"
		? ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
		: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
}

export function getMonthLongNames(locale: ResolvedLocale = currentLocale): string[] {
	return locale === "pt-BR"
		? [
				"Janeiro",
				"Fevereiro",
				"Março",
				"Abril",
				"Maio",
				"Junho",
				"Julho",
				"Agosto",
				"Setembro",
				"Outubro",
				"Novembro",
				"Dezembro",
			]
		: [
				"January",
				"February",
				"March",
				"April",
				"May",
				"June",
				"July",
				"August",
				"September",
				"October",
				"November",
				"December",
			];
}

export function getPaceLabel(
	pace: WorkPace | string,
	locale: ResolvedLocale = currentLocale
): string {
	if (locale === "pt-BR") return pace;
	if (pace === "Rápido") return "Fast";
	if (pace === "Médio") return "Medium";
	if (pace === "Denso") return "Dense / Slow";
	return pace;
}
