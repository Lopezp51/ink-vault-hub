import type { HeroFitMode, SeriesBannerConfig } from "../types/work";

export function normalizeSeriesBannerKey(seriesName: string | undefined | null): string {
	if (!seriesName) return "";
	return seriesName
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

export interface ResolvedWorkBanner {
	heroPath: string;
	heroPosition: number;
	heroFit: HeroFitMode;
	isInheritedFromSeries: boolean;
}

/**
 * Resolves the effective Hero Banner for a work using the precedence:
 * 1. Explicit per-work `hero` in YAML frontmatter (individual override)
 * 2. Shared series banner in `settings.seriesBanners[normalizedSeries]`
 * 3. Empty (UI falls back to blurred cover)
 */
export function resolveWorkBanner(
	workHero: string,
	workHeroPosition: number,
	workHeroFit: HeroFitMode,
	seriesName: string,
	seriesBanners: Record<string, SeriesBannerConfig> | undefined
): ResolvedWorkBanner {
	const cleanWorkHero = workHero.trim();
	if (cleanWorkHero) {
		return {
			heroPath: cleanWorkHero,
			heroPosition: Math.min(100, Math.max(0, Math.round(workHeroPosition))),
			heroFit: workHeroFit === "contain" ? "contain" : "cover",
			isInheritedFromSeries: false,
		};
	}

	const key = normalizeSeriesBannerKey(seriesName);
	const shared = key && seriesBanners ? seriesBanners[key] : undefined;
	if (shared && shared.hero.trim()) {
		return {
			heroPath: shared.hero.trim(),
			heroPosition: Math.min(100, Math.max(0, Math.round(shared.heroPosition ?? 50))),
			heroFit: shared.heroFit === "contain" ? "contain" : "cover",
			isInheritedFromSeries: true,
		};
	}

	return {
		heroPath: "",
		heroPosition: Math.min(100, Math.max(0, Math.round(workHeroPosition))),
		heroFit: workHeroFit === "contain" ? "contain" : "cover",
		isInheritedFromSeries: false,
	};
}

export function getSeriesBannerForName(
	seriesName: string,
	seriesBanners: Record<string, SeriesBannerConfig> | undefined
): SeriesBannerConfig | null {
	const key = normalizeSeriesBannerKey(seriesName);
	if (!key || !seriesBanners) return null;
	const cfg = seriesBanners[key];
	if (!cfg || !cfg.hero.trim()) return null;
	return {
		hero: cfg.hero.trim(),
		heroPosition: Math.min(100, Math.max(0, Math.round(cfg.heroPosition ?? 50))),
		heroFit: cfg.heroFit === "contain" ? "contain" : "cover",
	};
}
