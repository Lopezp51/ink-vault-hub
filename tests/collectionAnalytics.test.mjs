import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const ca = await importTs("src/data/collectionAnalytics.ts");

function makeWork(overrides = {}) {
	return {
		filePath: "Acervo/HQs/Obra.md",
		fileName: "Obra.md",
		titulo: "Obra",
		workTypeId: "hq",
		posse: "Na Estante",
		statusLeitura: "Não Iniciado",
		paginas: 100,
		paginaAtual: 0,
		vezesLido: 0,
		nota: null,
		favorito: false,
		valorCapa: null,
		valorPago: null,
		loja: "",
		dataFim: "",
		ultimaLeitura: "",
		dataCompra: "",
		roteiro: [],
		arte: [],
		autores: [],
		allPublishers: ["DC", "Panini"],
		seloOriginal: ["DC"],
		editora: ["Panini"],
		generos: [],
		moods: [],
		...overrides,
	};
}

test("classifyPageBucket and isShamePileWork classify works accurately", () => {
	assert.equal(ca.classifyPageBucket(64), "quick");
	assert.equal(ca.classifyPageBucket(80), "quick");
	assert.equal(ca.classifyPageBucket(180), "medium");
	assert.equal(ca.classifyPageBucket(456), "brick");
	assert.equal(ca.classifyPageBucket(null), null);

	assert.equal(
		ca.isShamePileWork({ posse: "Na Estante", statusLeitura: "Não Iniciado", valorPago: 50 }),
		true
	);
	assert.equal(
		ca.isShamePileWork({ posse: "Na Estante", statusLeitura: "Lido", valorPago: 50 }),
		false
	);
	assert.equal(
		ca.isShamePileWork({ posse: "Wishlist", statusLeitura: "Não Iniciado", valorPago: 50 }),
		false
	);
});

test("computeCollectionAnalytics computes financial savings, shame pile, TBR buckets, and creator DNA", () => {
	const works = [
		makeWork({
			filePath: "a.md",
			titulo: "Absolute Mulher-Maravilha 01",
			statusLeitura: "Lido",
			paginas: 64,
			vezesLido: 1,
			nota: 5,
			valorCapa: 24.9,
			valorPago: 14.9,
			loja: "Panini",
			dataFim: "2026-01-10",
			roteiro: ["Kelly Thompson"],
			arte: ["Hayden Sherman"],
			generos: ["Ação", "Fantasia"],
		}),
		makeWork({
			filePath: "b.md",
			titulo: "Quarteto Fantástico Definitiva Vol. 01",
			statusLeitura: "Não Iniciado",
			posse: "Na Estante",
			paginas: 456,
			valorCapa: 179.9,
			valorPago: 125.25,
			loja: "Amazon",
			seloOriginal: ["Marvel"],
			allPublishers: ["Marvel", "Panini"],
			roteiro: ["Stan Lee"],
			arte: ["Jack Kirby"],
		}),
		makeWork({
			filePath: "c.md",
			titulo: "Berserk Vol. 01",
			workTypeId: "manga",
			statusLeitura: "Não Iniciado",
			posse: "Na Estante",
			paginas: 224,
			valorPago: 34.9,
			loja: "Amazon",
			seloOriginal: [],
			allPublishers: ["Panini"],
		}),
		makeWork({
			filePath: "d.md",
			titulo: "Edição Rápida",
			statusLeitura: "Não Iniciado",
			posse: "Na Estante",
			paginas: 48,
			valorPago: 12,
			loja: "Panini",
		}),
	];

	const res = ca.computeCollectionAnalytics(works);
	assert.equal(res.overview.totalWorks, 4);
	assert.equal(res.overview.readCount, 1);
	assert.equal(res.overview.totalPagesRead, 64);
	assert.equal(res.overview.avgRating, 5);

	// Financial: savings on a (10) + b (54.65) = 64.65
	assert.equal(res.financial.totalSavings, 64.65);
	assert.equal(res.financial.shamePileCount, 3);
	assert.equal(res.financial.shamePileTopExpensive[0].work.titulo, "Quarteto Fantástico Definitiva Vol. 01");
	assert.equal(res.financial.bestValueWorks.length, 1);
	assert.equal(res.financial.byStore[0].name, "Amazon");

	// TBR Health: 1 quick (48p), 1 medium (224p), 1 brick (456p)
	assert.equal(res.tbrHealth.totalTbr, 3);
	assert.equal(res.tbrHealth.buckets.find((b) => b.id === "quick")?.count, 1);
	assert.equal(res.tbrHealth.buckets.find((b) => b.id === "medium")?.count, 1);
	assert.equal(res.tbrHealth.buckets.find((b) => b.id === "brick")?.count, 1);
	assert.equal(res.tbrHealth.quickWins[0].work.titulo, "Edição Rápida");

	// DNA
	assert.equal(res.dna.writers[0].count, 1);
	assert.equal(res.dna.genres.length, 2);
});
