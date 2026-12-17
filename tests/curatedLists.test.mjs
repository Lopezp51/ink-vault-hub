import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const cl = await importTs("src/data/curatedLists.ts");

function makeWork(overrides = {}) {
	return {
		filePath: "Acervo/HQs/Obra.md",
		fileName: "Obra.md",
		titulo: "Obra",
		posse: "Na Estante",
		statusLeitura: "Não Iniciado",
		coverUrl: "app://local/cover.jpg",
		...overrides,
	};
}

test("serializeCuratedListMarkdown and parseCuratedListMarkdown preserve reading-order mode, dividers, and notes", () => {
	const draft = {
		titulo: "Universo Absolute DC",
		descricao: "Cronologia oficial dos lançamentos Absolute.",
		icone: "🗺️",
		modo: "reading-order",
		destaque: true,
		entries: [
			{ id: "d1", kind: "divider", label: "Fase 1: Estreias" },
			{ id: "w1", kind: "work", linkTarget: "Absolute Batman 01", note: "Começar por Gotham" },
			{ id: "w2", kind: "work", linkTarget: "Absolute Mulher-Maravilha 01", note: "" },
			{ id: "d2", kind: "divider", label: "Fase 2: Expansão" },
			{ id: "w3", kind: "work", linkTarget: "Absolute Superman 01", note: "Aguardando entrega" },
			// Duplicate work must be deduplicated cleanly
			{ id: "w4", kind: "work", linkTarget: "Absolute Batman 01", note: "Duplicado" },
		],
	};

	const md = cl.serializeCuratedListMarkdown(draft, {
		criadoEm: "2026-12-16",
		atualizadoEm: "2026-12-16",
	});
	assert.ok(md.includes("type: lista"));
	assert.ok(md.includes("modo: reading-order"));
	assert.ok(md.includes("### Fase 1: Estreias"));
	assert.ok(md.includes("1. [[Absolute Batman 01]] — Começar por Gotham"));
	assert.ok(md.includes("### Fase 2: Expansão"));
	assert.ok(md.includes("3. [[Absolute Superman 01]] — Aguardando entrega"));

	const parsed = cl.parseCuratedListMarkdown(md, {
		filePath: "Listas/Universo Absolute DC.md",
		fileName: "Universo Absolute DC.md",
		mtime: 1000,
	});
	assert.equal(parsed.titulo, "Universo Absolute DC");
	assert.equal(parsed.modo, "reading-order");
	assert.equal(parsed.destaque, true);
	assert.equal(parsed.entries.length, 5);
	assert.equal(parsed.entries[0].kind, "divider");
	assert.equal(parsed.entries[0].label, "Fase 1: Estreias");
	assert.equal(parsed.entries[1].kind, "work");
	assert.equal(parsed.entries[1].note, "Começar por Gotham");
	assert.equal(parsed.entries[4].linkTarget, "Absolute Superman 01");
});

test("resolveCuratedListEntries computes progress and identifies nextToRead in reading-order", () => {
	const works = [
		makeWork({
			filePath: "Acervo/HQs/Absolute Batman 01.md",
			fileName: "Absolute Batman 01.md",
			titulo: "Absolute Batman 01",
			statusLeitura: "Lido",
			posse: "Na Estante",
		}),
		makeWork({
			filePath: "Acervo/HQs/Absolute Mulher-Maravilha 01.md",
			fileName: "Absolute Mulher-Maravilha 01.md",
			titulo: "Absolute Mulher-Maravilha 01",
			statusLeitura: "Não Iniciado",
			posse: "Na Estante",
		}),
		makeWork({
			filePath: "Acervo/HQs/Absolute Flash 01.md",
			fileName: "Absolute Flash 01.md",
			titulo: "Absolute Flash 01",
			statusLeitura: "Não Iniciado",
			posse: "Wishlist",
		}),
	];

	const summary = cl.resolveCuratedListEntries(
		{
			modo: "reading-order",
			entries: [
				{ id: "d1", kind: "divider", label: "Fase 1" },
				{ id: "w1", kind: "work", linkTarget: "Absolute Batman 01", note: "" },
				{ id: "w2", kind: "work", linkTarget: "Absolute Mulher-Maravilha 01", note: "" },
				{ id: "w3", kind: "work", linkTarget: "Absolute Flash 01", note: "" },
				{ id: "w4", kind: "work", linkTarget: "Obra Inexistente", note: "" },
			],
		},
		works
	);

	assert.equal(summary.totalWorks, 4);
	assert.equal(summary.resolvedWorks, 3);
	assert.equal(summary.missingWorks, 1);
	assert.equal(summary.readWorks, 1);
	assert.equal(summary.ownedWorks, 2);
	assert.equal(summary.wishlistWorks, 1);
	assert.equal(summary.progressPct, 25);
	assert.equal(summary.nextToRead?.titulo, "Absolute Mulher-Maravilha 01");
	assert.equal(summary.previewCovers.length, 3);
});

test("toggleWorkInListEntries and reorderListEntries update entries cleanly", () => {
	const work = makeWork({
		fileName: "Berserk Vol. 01.md",
		titulo: "Berserk Vol. 01",
	});
	const initial = [{ id: "d1", kind: "divider", label: "Favoritos" }];
	const addedRes = cl.toggleWorkInListEntries(initial, work);
	assert.equal(addedRes.added, true);
	assert.equal(addedRes.entries.length, 2);

	const reordered = cl.reorderListEntries(addedRes.entries, 1, 0);
	assert.equal(reordered[0].kind, "work");
	assert.equal(reordered[1].kind, "divider");

	const removedRes = cl.toggleWorkInListEntries(reordered, work);
	assert.equal(removedRes.added, false);
	assert.equal(removedRes.entries.length, 1);
	assert.equal(removedRes.entries[0].kind, "divider");
});
