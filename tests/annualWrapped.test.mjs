import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const aw = await importTs("src/data/annualWrapped.ts");

function makeWork(overrides = {}) {
	return {
		filePath: "Acervo/HQs/Obra.md",
		fileName: "Obra.md",
		titulo: "Obra",
		workTypeId: "hq",
		posse: "Na Estante",
		statusLeitura: "Lido",
		paginas: 100,
		paginaAtual: 100,
		nota: 4,
		favorito: false,
		valorCapa: 30,
		valorPago: 20,
		dataInicio: "",
		dataFim: "2026-03-10",
		ultimaLeitura: "2026-03-10",
		dataCompra: "2026-02-15",
		pubYear: 2025,
		roteiro: ["Kelly Thompson"],
		arte: ["Hayden Sherman"],
		autores: [],
		allPublishers: ["DC", "Panini"],
		generos: ["Ação"],
		...overrides,
	};
}

test("getAvailableWrappedYears and computeReadingWrapped build podium, peakMonth, records, and Markdown", () => {
	const works = [
		makeWork({
			filePath: "a.md",
			fileName: "Absolute Mulher-Maravilha 01.md",
			titulo: "Absolute Mulher-Maravilha 01",
			paginas: 64,
			nota: 5,
			favorito: true,
			dataFim: "2026-03-15",
			valorPago: 15,
			valorCapa: 25,
			pubYear: 2025,
		}),
		makeWork({
			filePath: "b.md",
			fileName: "Quarteto Definitiva.md",
			titulo: "Quarteto Definitiva",
			paginas: 456,
			nota: 4.5,
			dataFim: "2026-03-22",
			valorPago: 120,
			valorCapa: 180,
			pubYear: 1962,
			roteiro: ["Stan Lee"],
			arte: ["Jack Kirby"],
		}),
		makeWork({
			filePath: "c.md",
			fileName: "Vagabond Vol. 01.md",
			titulo: "Vagabond Vol. 01",
			workTypeId: "manga",
			paginas: 250,
			nota: 4,
			dataFim: "2025-11-10",
			ultimaLeitura: "2025-11-10",
			dataCompra: "2025-10-01",
			pubYear: 2016,
		}),
	];

	const years = aw.getAvailableWrappedYears(works);
	assert.deepEqual(years, [2026, 2025]);

	const rep2026 = aw.computeReadingWrapped(works, 2026, "pt-BR");
	assert.equal(rep2026.kpis.finishedCount, 2);
	assert.equal(rep2026.kpis.totalPagesRead, 520);
	assert.equal(rep2026.podium[0].titulo, "Absolute Mulher-Maravilha 01");
	assert.equal(rep2026.peakMonth?.month, 3);
	assert.equal(rep2026.records.thickestRead?.pages, 456);
	assert.equal(rep2026.records.quickestRead?.pages, 64);
	assert.equal(rep2026.records.oldestPublishedRead?.pubYear, 1962);

	const repAll = aw.computeReadingWrapped(works, "all", "pt-BR");
	assert.equal(repAll.kpis.finishedCount, 3);
	assert.equal(repAll.yearlyTrend.length, 2);

	const md = aw.buildReadingWrappedMarkdown(
		rep2026,
		(v) => (v !== null ? `R$ ${v.toFixed(2)}` : "—"),
		"pt-BR"
	);
	assert.ok(md.includes("type: retrospectiva"));
	assert.ok(md.includes("[[Absolute Mulher-Maravilha 01]]"));
	assert.ok(md.includes("[[Quarteto Definitiva]]"));
});
