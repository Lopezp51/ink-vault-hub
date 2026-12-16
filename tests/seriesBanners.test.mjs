import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const banners = await importTs("src/data/seriesBanners.ts");

test("normalizeSeriesBannerKey strips accents, case, and whitespace", () => {
	assert.equal(
		banners.normalizeSeriesBannerKey("  Quarteto Fantástico - Edição Definitiva "),
		"quarteto fantastico - edicao definitiva"
	);
	assert.equal(banners.normalizeSeriesBannerKey(""), "");
});

test("resolveWorkBanner prioritizes individual work override over series banner", () => {
	const map = {
		"absolute mulher-maravilha": {
			hero: "assets/covers/heroes/amm-20261216.jpg",
			heroPosition: 35,
			heroFit: "cover",
		},
	};

	// Inherited from series when work has no individual hero
	const inherited = banners.resolveWorkBanner(
		"",
		50,
		"cover",
		"Absolute Mulher-Maravilha",
		map
	);
	assert.equal(inherited.heroPath, "assets/covers/heroes/amm-20261216.jpg");
	assert.equal(inherited.heroPosition, 35);
	assert.equal(inherited.heroFit, "cover");
	assert.equal(inherited.isInheritedFromSeries, true);

	// Per-work override wins over series banner
	const override = banners.resolveWorkBanner(
		"assets/covers/heroes/custom-vol-5.jpg",
		72,
		"contain",
		"Absolute Mulher-Maravilha",
		map
	);
	assert.equal(override.heroPath, "assets/covers/heroes/custom-vol-5.jpg");
	assert.equal(override.heroPosition, 72);
	assert.equal(override.heroFit, "contain");
	assert.equal(override.isInheritedFromSeries, false);

	// Fallback when neither exists
	const empty = banners.resolveWorkBanner("", 22, "cover", "Série Sem Banner", map);
	assert.equal(empty.heroPath, "");
	assert.equal(empty.isInheritedFromSeries, false);
});
