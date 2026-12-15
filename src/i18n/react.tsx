import React, { createContext, useContext, useMemo } from "react";
import type {
	CurrencyPreference,
	LanguagePreference,
	ResolvedCurrency,
	ResolvedLocale,
	TranslationKey,
	TranslationParams,
} from "./index";
import {
	bi,
	configureI18n,
	formatCurrency,
	formatNumber,
	getCurrencySymbol,
	t,
} from "./index";

export interface I18nContextValue {
	locale: ResolvedLocale;
	currency: ResolvedCurrency;
	currencySymbol: string;
	isPt: boolean;
	t: (key: TranslationKey, params?: TranslationParams) => string;
	L: (pt: string, en: string) => string;
	formatCurrency: (value: number) => string;
	formatNumber: (value: number, maxDecimals?: number) => string;
}

function buildContextValue(
	locale: ResolvedLocale,
	currency: ResolvedCurrency
): I18nContextValue {
	return {
		locale,
		currency,
		currencySymbol: getCurrencySymbol(currency),
		isPt: locale === "pt-BR",
		t: (key, params) => t(key, params, locale),
		L: (pt, enText) => bi(pt, enText, locale),
		formatCurrency: (val) => formatCurrency(val, currency, locale),
		formatNumber: (val, maxDec) => formatNumber(val, maxDec, locale),
	};
}

const I18nContext = createContext<I18nContextValue>(buildContextValue("pt-BR", "BRL"));

export interface I18nProviderProps {
	language: LanguagePreference;
	currency: CurrencyPreference;
	systemLanguage?: string;
	children?: React.ReactNode;
}

export const I18nProvider: React.FC<I18nProviderProps> = ({
	language,
	currency,
	systemLanguage,
	children,
}) => {
	const value = useMemo(() => {
		const resolved = configureI18n(language, currency, systemLanguage);
		return buildContextValue(resolved.locale, resolved.currency);
	}, [language, currency, systemLanguage]);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
	return useContext(I18nContext);
}
