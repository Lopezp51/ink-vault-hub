import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const norm = await importTs("src/data/frontmatterNormalizer.ts");
const tracker = await importTs("src/data/seriesTracker.ts");

function makeWork(fm, name) {
	return norm.normalizeWorkFromFrontmatter(fm, {
		path: `Acervo/Mangás/${name}.md`,
		basename: name,
		ctime: 1700000000000,
		mtime: 1700000000000,
	});
}

test("expandVolumeRange handles single numbers, omnibus ranges, and lists", () => {
	assert.deepEqual(tracker.expandVolumeRange("03"), [3]);
	assert.deepEqual(tracker.expandVolumeRange("1-3"), [1, 2, 3]);
	assert.deepEqual(tracker.expandVolumeRange("4–6"), [4, 5, 6]);
	assert.deepEqual(tracker.expandVolumeRange("1, 2, 5"), [1, 2, 5]);
	assert.deepEqual(tracker.expandVolumeRange(""), []);
});

test("buildSeriesGroups detects volume gaps and avoids false gaps on Omnibus ranges", () => {
	const works = [
		// Berserk with gaps: 1, 2, 3, 5 -> missing 4
		makeWork(
			{ titulo: "Berserk Vol. 1", serie: "Berserk", volume: "1", posse: "Na Estante", status_leitura: "Lido", nota: 5 },
			"b1"
		),
		makeWork(
			{ titulo: "Berserk Vol. 2", serie: "Berserk", volume: "2", posse: "Na Estante", status_leitura: "Lido", nota: 4.5 },
			"b2"
		),
		makeWork(
			{ titulo: "Berserk Vol. 3", serie: "Berserk", volume: "3", posse: "Na Estante", status_leitura: "Lendo" },
			"b3"
		),
		makeWork(
			{ titulo: "Berserk Vol. 5", serie: "Berserk", volume: "5", posse: "Pré-Venda", status_leitura: "Não Iniciado" },
			"b5"
		),
		// Omnibus series covering 1-3 and 4-6 -> zero gaps!
		makeWork(
			{ titulo: "Vagabond 3-em-1 Vol. 1", serie: "Vagabond Omnibus", volume: "1-3", posse: "Na Estante", status_leitura: "Lido" },
			"v1"
		),
		makeWork(
			{ titulo: "Vagabond 3-em-1 Vol. 2", serie: "Vagabond Omnibus", volume: "4-6", posse: "Na Estante", status_leitura: "Não Iniciado" },
			"v2"
		),
	];

	const groups = tracker.buildSeriesGroups(works);
	const berserk = groups.find((g) => g.name === "Berserk");
	const vagabond = groups.find((g) => g.name === "Vagabond Omnibus");

	assert.ok(berserk);
	assert.equal(berserk.hasGaps, true);
	assert.deepEqual(berserk.missingVolumes, [4]);
	assert.equal(berserk.ownedCount, 3);
	assert.equal(berserk.readCount, 2);
	assert.equal(berserk.totalKnownVolumes, 5);
	assert.equal(berserk.avgRating, 4.8);

	assert.ok(vagabond);
	assert.equal(vagabond.hasGaps, false);
	assert.deepEqual(vagabond.missingVolumes, []);
	assert.equal(vagabond.totalKnownVolumes, 6);
	assert.equal(vagabond.ownedCount, 6);
	assert.equal(vagabond.readCount, 3);
	assert.equal(vagabond.isCompleteOwned, true);
	assert.equal(vagabond.isCompleteRead, false);
});

test("buildSagaGroups aggregates collections with ownership and reading progress", () => {
	const works = [
		makeWork(
			{ titulo: "Absolute Batman 01", colecoes: ["Universo Absolute"], posse: "Na Estante", status_leitura: "Lido", nota: 5 },
			"ab1"
		),
		makeWork(
			{ titulo: "Absolute Mulher-Maravilha 01", colecoes: ["Universo Absolute"], posse: "Wishlist", status_leitura: "Não Iniciado" },
			"am1"
		),
	];

	const sagas = tracker.buildSagaGroups(works);
	assert.equal(sagas.length, 1);
	assert.equal(sagas[0].name, "Universo Absolute");
	assert.equal(sagas[0].totalCount, 2);
	assert.equal(sagas[0].ownedCount, 1);
	assert.equal(sagas[0].readCount, 1);
	assert.equal(sagas[0].ownedPct, 50);
	assert.equal(sagas[0].readPct, 50);
});

test("buildSeriesGroups hides wishlist-only series but includes upcoming wishlist volumes in owned series", () => {
	const works = [
		// Followed series (Frieren: owns vol 1, vol 2 is wishlist)
		makeWork(
			{ titulo: "Frieren Vol. 1", serie: "Frieren", volume: "1", posse: "Na Estante", status_leitura: "Lido" },
			"f1"
		),
		makeWork(
			{ titulo: "Frieren Vol. 2", serie: "Frieren", volume: "2", posse: "Wishlist", status_leitura: "Não Iniciado" },
			"f2"
		),
		// Unstarted wishlist-only series (should be excluded by default)
		makeWork(
			{ titulo: "Série Só Wishlist Vol. 1", serie: "Só Wishlist", volume: "1", posse: "Wishlist", status_leitura: "Não Iniciado" },
			"w1"
		),
		makeWork(
			{ titulo: "Série Só Wishlist Vol. 2", serie: "Só Wishlist", volume: "2", posse: "Wishlist", status_leitura: "Não Iniciado" },
			"w2"
		),
	];

	const followed = tracker.buildSeriesGroups(works);
	assert.equal(followed.length, 1);
	assert.equal(followed[0].name, "Frieren");
	assert.equal(followed[0].slots.length, 2);
	assert.equal(followed[0].slots[0].status, "read");
	assert.equal(followed[0].slots[1].status, "wishlist");

	const allIncludingWishlist = tracker.buildSeriesGroups(works, { includeWishlistOnly: true });
	assert.equal(allIncludingWishlist.length, 2);
});

test("buildSeriesGroups unifies hyphen/en-dash variants, hides single-work series by default, and respects hiddenSeriesKeys", () => {
	const works = [
		// Jojo Part 7 with mixed hyphen vs en-dash
		makeWork(
			{ titulo: "Jojo Vol. 1", serie: "Jojo's Bizarre Adventure - Parte 7 - Steel Ball Run", volume: "1", posse: "Na Estante", status_leitura: "Lido" },
			"j1"
		),
		makeWork(
			{ titulo: "Jojo Vol. 2", serie: "Jojo's Bizarre Adventure – Parte 7 – Steel Ball Run", volume: "2", posse: "Na Estante", status_leitura: "Lido" },
			"j2"
		),
		// Single-work standalone without total_volumes_serie
		makeWork(
			{ titulo: "Supergirl - Mulher do Amanhã", serie: "Supergirl", volume: "", posse: "Na Estante", status_leitura: "Lido" },
			"sg1"
		),
		// Single-work series that explicitly declares total_volumes_serie > 1
		makeWork(
			{ titulo: "Minissérie Vol. 1", serie: "Minissérie Nova", volume: "1", total_volumes_serie: 4, posse: "Na Estante", status_leitura: "Lendo" },
			"ms1"
		),
		// Loose US series to hide via hiddenSeriesKeys
		makeWork(
			{ titulo: "Absolute Wonder Woman 16", serie: "Absolute Wonder Woman", volume: "16", posse: "Na Estante", status_leitura: "Lido" },
			"aww16"
		),
		makeWork(
			{ titulo: "Absolute Wonder Woman 19", serie: "Absolute Wonder Woman", volume: "19", posse: "Na Estante", status_leitura: "Lido" },
			"aww19"
		),
	];

	// Default: unifies Jojo, excludes single-work Supergirl, keeps Minissérie Nova (total=4), hides Absolute Wonder Woman
	const groups = tracker.buildSeriesGroups(works, {
		hiddenSeriesKeys: ["Absolute Wonder Woman"],
	});
	assert.equal(groups.length, 2);
	const jojo = groups.find((g) => g.key.includes("steel ball run"));
	assert.ok(jojo);
	assert.equal(jojo.works.length, 2);
	assert.equal(jojo.hasGaps, false);
	assert.equal(groups.some((g) => g.name === "Minissérie Nova"), true);
	assert.equal(groups.some((g) => g.name === "Supergirl"), false);
	assert.equal(groups.some((g) => g.name === "Absolute Wonder Woman"), false);

	// Revealing single works & hidden series
	const all = tracker.buildSeriesGroups(works, {
		includeSingleWorks: true,
		hiddenSeriesKeys: ["Absolute Wonder Woman"],
		includeHidden: true,
	});
	assert.equal(all.length, 4);
	assert.equal(all.find((g) => g.name === "Supergirl")?.isSingleWork, true);
	assert.equal(all.find((g) => g.name === "Absolute Wonder Woman")?.isHidden, true);
});
