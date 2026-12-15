import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const norm = await importTs("src/data/frontmatterNormalizer.ts");
const fsMod = await importTs("src/data/filterAndSort.ts");
const workTypes = await importTs("src/types/work.ts");

const sampleWorks = [
	norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Absolute Batman 01",
			tipo_obra: "HQ",
			selo_original: ["DC"],
			editora: ["Panini"],
			posse: "Na Estante",
			status_leitura: "Lido",
			nota: 5,
			favorito: true,
			paginas: 64,
		},
		{ path: "Acervo/HQs/Absolute Batman 01.md", basename: "Absolute Batman 01", mtime: 2, ctime: 2 }
	),
	norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Berserk Vol. 01",
			tipo_obra: "Manga",
			editora: ["Panini"],
			posse: "Na Estante",
			status_leitura: "Não Iniciado",
			paginas: 224,
		},
		{ path: "Acervo/Mangás/Berserk Vol. 01.md", basename: "Berserk Vol. 01", mtime: 3, ctime: 3 }
	),
	norm.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Duna",
			tipo_obra: "Livro",
			editora: ["Aleph"],
			posse: "Wishlist",
			pegar_em_promocao: true,
			status_leitura: "Não Iniciado",
			paginas: 680,
		},
		{ path: "Acervo/Livros/Duna.md", basename: "Duna", mtime: 1, ctime: 1 }
	),
];

test("filters by workType, publisher, unreadOwned and favorites", () => {
	const base = workTypes.DEFAULT_FILTER_STATE;
	assert.equal(fsMod.applyFiltersAndSort(sampleWorks, { ...base, workType: "manga" }).length, 1);
	assert.equal(fsMod.applyFiltersAndSort(sampleWorks, { ...base, publisher: "Panini" }).length, 2);
	assert.equal(
		fsMod.applyFiltersAndSort(sampleWorks, { ...base, onlyUnreadOwned: true })[0].titulo,
		"Berserk Vol. 01"
	);
	assert.equal(
		fsMod.applyFiltersAndSort(sampleWorks, { ...base, onlyOnSaleWatch: true })[0].titulo,
		"Duna"
	);
});

test("computes workTypeCounts and publisherCounts", () => {
	const counts = fsMod.computeWorkTypeCounts(sampleWorks);
	assert.equal(counts.all, 3);
	assert.equal(counts.hq, 1);
	assert.equal(counts.manga, 1);
	assert.equal(counts.livro, 1);
	const pubs = fsMod.computePublisherCounts(sampleWorks, "all");
	assert.equal(pubs[0].name, "Panini");
	assert.equal(pubs[0].count, 2);
});
