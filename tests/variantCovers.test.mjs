import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const vc = await importTs("src/data/variantCovers.ts");
const norm = await importTs("src/data/frontmatterNormalizer.ts");
const fsMod = await importTs("src/data/filterAndSort.ts");
const workTypes = await importTs("src/types/work.ts");

test("normalizeVariantCovers parses PT-BR objects, EN aliases, plain strings, and deduplicates", () => {
	const parsed = vc.normalizeVariantCovers([
		{
			path: "[[assets/covers/variants/batman-01/peach.jpg]]",
			rotulo: "Capa B — Peach Momoko",
			artista: "Peach Momoko",
			tipo: "Capa B",
		},
		{
			url: "assets/covers/variants/batman-01/incentive.webp",
			label: "1:25 Incentive",
			artist: "Jim Lee",
			ratio: "1:25 Incentive",
		},
		"assets/covers/variants/batman-01/ccxp.png",
		// Duplicate of first entry with different casing/slashes
		"assets\\covers\\variants\\batman-01\\PEACH.jpg",
	]);

	assert.equal(parsed.length, 3);
	assert.deepEqual(parsed[0], {
		path: "assets/covers/variants/batman-01/peach.jpg",
		rotulo: "Capa B — Peach Momoko",
		artista: "Peach Momoko",
		tipo: "Capa B",
	});
	assert.deepEqual(parsed[1], {
		path: "assets/covers/variants/batman-01/incentive.webp",
		rotulo: "1:25 Incentive",
		artista: "Jim Lee",
		tipo: "1:25 Incentive",
	});
	assert.deepEqual(parsed[2], {
		path: "assets/covers/variants/batman-01/ccxp.png",
		rotulo: "",
		artista: "",
		tipo: "",
	});
});

test("serializeVariantCoversForYaml omits empty optional keys", () => {
	const out = vc.serializeVariantCoversForYaml([
		{ path: "assets/covers/variants/a.jpg", rotulo: "Capa B", artista: "", tipo: "" },
		{
			path: "assets/covers/variants/b.jpg",
			rotulo: "",
			artista: "Peach Momoko",
			tipo: "1:25 Incentive",
		},
	]);

	assert.deepEqual(out, [
		{ path: "assets/covers/variants/a.jpg", rotulo: "Capa B" },
		{
			path: "assets/covers/variants/b.jpg",
			artista: "Peach Momoko",
			tipo: "1:25 Incentive",
		},
	]);
});

test("resolveActiveCoverSelection activates matching variant, falls back to primary, or first variant", () => {
	const variants = [
		{ path: "assets/v1.jpg", rotulo: "Capa B", artista: "Peach Momoko", tipo: "Capa B" },
		{ path: "assets/v2.jpg", rotulo: "CCXP", artista: "Rafael Grampá", tipo: "Exclusiva" },
	];

	const activeVar = vc.resolveActiveCoverSelection("assets/main.jpg", "assets/v2.jpg", variants);
	assert.equal(activeVar.activePath, "assets/v2.jpg");
	assert.equal(activeVar.activeVariant?.rotulo, "CCXP");

	const activePrimary = vc.resolveActiveCoverSelection("assets/main.jpg", "", variants);
	assert.equal(activePrimary.activePath, "assets/main.jpg");
	assert.equal(activePrimary.activeVariant, null);

	const fallbackFirst = vc.resolveActiveCoverSelection("", "", variants);
	assert.equal(fallbackFirst.activePath, "assets/v1.jpg");
	assert.equal(fallbackFirst.activeVariant?.rotulo, "Capa B");
});

test("removeVariantCoverFromList clears capaAtiva when active variant is removed", () => {
	const variants = [
		{ path: "assets/v1.jpg", rotulo: "Capa B", artista: "", tipo: "" },
		{ path: "assets/v2.jpg", rotulo: "Capa C", artista: "", tipo: "" },
	];

	const removedActive = vc.removeVariantCoverFromList(variants, "assets/v1.jpg", "assets/v1.jpg");
	assert.equal(removedActive.capasVariantes.length, 1);
	assert.equal(removedActive.capaAtiva, "");

	const removedOther = vc.removeVariantCoverFromList(variants, "assets/v1.jpg", "assets/v2.jpg");
	assert.equal(removedOther.capasVariantes.length, 1);
	assert.equal(removedOther.capaAtiva, "assets/v1.jpg");
});

test("frontmatterNormalizer resolves active variant coverUrl and round-trips canonical fields", () => {
	const resolveAsset = (p) => `app://local/${p}`;
	const rec = norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Absolute Batman 01",
			tipo_obra: "HQ",
			cover: "assets/covers/absolute-batman-01.jpg",
			capa_variante: true,
			capa_ativa: "assets/covers/variants/ab01/peach.jpg",
			capas_variantes: [
				{
					path: "assets/covers/variants/ab01/peach.jpg",
					rotulo: "Capa B — Peach Momoko",
					artista: "Peach Momoko",
					tipo: "1:25 Incentive",
				},
			],
		},
		{ path: "Acervo/HQs/Absolute Batman 01.md", basename: "Absolute Batman 01", mtime: 1, ctime: 1 },
		resolveAsset
	);

	assert.equal(rec.capaVariante, true);
	assert.equal(rec.primaryCoverUrl, "app://local/assets/covers/absolute-batman-01.jpg");
	assert.equal(rec.coverUrl, "app://local/assets/covers/variants/ab01/peach.jpg");
	assert.equal(rec.activeVariantCover?.artista, "Peach Momoko");

	const showcase = vc.buildCoverShowcaseItems(rec, "Capa Principal");
	assert.equal(showcase.length, 2);
	assert.equal(showcase[0].isPrimary, true);
	assert.equal(showcase[0].isActive, false);
	assert.equal(showcase[1].isPrimary, false);
	assert.equal(showcase[1].isActive, true);

	const canonical = norm.buildCanonicalFrontmatter(rec);
	assert.equal(canonical.capa_variante, true);
	assert.equal(canonical.capa_ativa, "assets/covers/variants/ab01/peach.jpg");
	assert.equal(canonical.capas_variantes.length, 1);
});

test("filterAndSort filters by onlyVariantCovers and searches variant cover artist/label", () => {
	const variantWork = norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Absolute Wonder Woman 01",
			tipo_obra: "HQ",
			capa_variante: true,
			capas_variantes: [
				{
					path: "assets/covers/variants/aww/momoko.jpg",
					rotulo: "Capa Exclusiva CCXP",
					artista: "Peach Momoko",
					tipo: "Exclusiva",
				},
			],
		},
		{ path: "Acervo/HQs/Absolute Wonder Woman 01.md", basename: "Absolute Wonder Woman 01", mtime: 1, ctime: 1 }
	);
	const standardWork = norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Duna",
			tipo_obra: "Livro",
			cover: "assets/covers/duna.jpg",
		},
		{ path: "Acervo/Livros/Duna.md", basename: "Duna", mtime: 1, ctime: 1 }
	);

	const works = [variantWork, standardWork];
	const base = workTypes.DEFAULT_FILTER_STATE;

	const onlyVars = fsMod.applyFiltersAndSort(works, { ...base, onlyVariantCovers: true });
	assert.equal(onlyVars.length, 1);
	assert.equal(onlyVars[0].titulo, "Absolute Wonder Woman 01");
	assert.equal(fsMod.countActiveAdvancedFilters({ ...base, onlyVariantCovers: true }), 1);

	const byArtist = fsMod.applyFiltersAndSort(works, { ...base, search: "Peach Momoko" });
	assert.equal(byArtist.length, 1);
	assert.equal(byArtist[0].titulo, "Absolute Wonder Woman 01");

	const byLabel = fsMod.applyFiltersAndSort(works, { ...base, search: "CCXP" });
	assert.equal(byLabel.length, 1);

	// Variant-only work without main `cover` should NOT be flagged as missing cover
	const missingCover = fsMod.applyFiltersAndSort(works, { ...base, onlyMissingCover: true });
	assert.equal(missingCover.length, 0);
});
