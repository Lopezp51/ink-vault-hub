import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const qt = await importTs("src/data/quickTriage.ts");

function makeWork(overrides = {}) {
	return {
		filePath: "Acervo/HQs/Obra.md",
		fileName: "Obra.md",
		titulo: "Obra",
		serie: "Batman",
		colecoes: ["DC"],
		seloOriginal: ["DC"],
		editora: ["Panini"],
		allPublishers: ["DC", "Panini"],
		posse: "Na Estante",
		statusLeitura: "Não Iniciado",
		nota: null,
		favorito: false,
		revisado: false,
		cover: "assets/covers/obra.jpg",
		...overrides,
	};
}

test("computeTriagePresetCounts and buildTriageQueue classify presets and push skipped items to the end", () => {
	const works = [
		makeWork({ filePath: "a.md", titulo: "A Obra", revisado: false, serie: "", colecoes: [] }),
		makeWork({
			filePath: "b.md",
			titulo: "B Obra",
			revisado: true,
			statusLeitura: "Lido",
			nota: null,
			cover: "",
		}),
		makeWork({
			filePath: "c.md",
			titulo: "C Obra",
			revisado: false,
			statusLeitura: "Lido",
			nota: 4.5,
		}),
	];

	const counts = qt.computeTriagePresetCounts(works, [works[0]]);
	assert.equal(counts.unreviewed, 2);
	assert.equal(counts.missingRatingRead, 1);
	assert.equal(counts.missingSeries, 1);
	assert.equal(counts.missingCover, 1);
	assert.equal(counts.currentFilter, 1);

	const skipped = new Set(["a.md"]);
	const queue = qt.buildTriageQueue(works, works, "unreviewed", "", skipped);
	assert.deepEqual(
		queue.map((w) => w.filePath),
		["c.md", "a.md"]
	);
});

test("planBulkWorkPatches builds exact before/after diffs with additive collections and lossless undo", () => {
	const w1 = makeWork({
		filePath: "a.md",
		titulo: "Absolute Batman 01",
		colecoes: ["DC"],
		revisado: false,
		nota: null,
	});
	const w2 = makeWork({
		filePath: "b.md",
		titulo: "Absolute Superman 01",
		colecoes: ["Universo Absolute"],
		revisado: true,
		nota: 4,
	});

	const draft = {
		...qt.createEmptyBulkWorkDraft(),
		colecaoAdd: "Universo Absolute",
		revisado: true,
		nota: 4.5,
	};

	const patches = qt.planBulkWorkPatches([w1, w2], draft);
	assert.equal(patches.length, 2);

	// w1 gets colecoes appended + revisado + nota
	assert.deepEqual(patches[0].before.colecoes, ["DC"]);
	assert.deepEqual(patches[0].after.colecoes, ["DC", "Universo Absolute"]);
	assert.equal(patches[0].before.revisado, false);
	assert.equal(patches[0].after.revisado, true);
	assert.equal(patches[0].after.nota, 4.5);

	// w2 already had "Universo Absolute" and revisado=true, so only nota changes!
	assert.equal(patches[1].after.colecoes, undefined);
	assert.equal(patches[1].after.revisado, undefined);
	assert.equal(patches[1].before.nota, 4);
	assert.equal(patches[1].after.nota, 4.5);

	const undo = qt.buildUndoPatches(patches);
	assert.deepEqual(undo[0].after.colecoes, ["DC"]);
	assert.equal(undo[0].after.revisado, false);
	assert.equal(undo[1].after.nota, 4);
});
