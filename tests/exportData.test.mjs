import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const exportData = await importTs("src/data/exportData.ts");

function makeSampleWork(overrides = {}) {
	return {
		...exportData.createFallbackPreviewWork(),
		...overrides,
	};
}

test("escapeCsvCell handles commas, quotes, newlines, arrays, booleans, and nulls", () => {
	assert.equal(exportData.escapeCsvCell(null), "");
	assert.equal(exportData.escapeCsvCell(undefined), "");
	assert.equal(exportData.escapeCsvCell(true), "true");
	assert.equal(exportData.escapeCsvCell(false), "false");
	assert.equal(exportData.escapeCsvCell(["Panini", "DC"]), "Panini; DC");
	assert.equal(exportData.escapeCsvCell('Batman: "Ano Um", Ed. Especial'), '"Batman: ""Ano Um"", Ed. Especial"');
	assert.equal(exportData.escapeCsvCell("Linha 1\nLinha 2"), '"Linha 1\nLinha 2"');
});

test("exportWorksToCsv emits UTF-8 BOM, headers, and escaped rows", () => {
	const w1 = makeSampleWork({
		titulo: 'Berserk, Vol. "01"',
		editora: ["Panini", "JBC"],
		paginas: 224,
		nota: 5,
		favorito: true,
	});
	const csv = exportData.exportWorksToCsv([w1], true);
	assert.ok(csv.startsWith("\uFEFFtitulo,tipo_obra,serie,"));
	assert.ok(csv.includes('"Berserk, Vol. ""01"""'));
	assert.ok(csv.includes("Panini; JBC"));
	assert.ok(csv.includes(",224,"));

	const noBom = exportData.exportWorksToCsv([w1], false);
	assert.ok(noBom.startsWith("titulo,tipo_obra,serie,"));
});

test("exportWorksToJson creates portable snapshot without runtime app:// resource URLs", () => {
	const w1 = makeSampleWork({
		cover: "assets/covers/ab-01.webp",
		coverUrl: "app://local/assets/covers/ab-01.webp",
		heroUrl: "app://local/assets/covers/heroes/ab.webp",
	});
	const json = exportData.exportWorksToJson([w1], "0.9.0", "2026-12-18T18:00:00.000Z");
	const parsed = JSON.parse(json);

	assert.equal(parsed.schema, exportData.WORKS_EXPORT_SCHEMA);
	assert.equal(parsed.version, exportData.WORKS_EXPORT_VERSION);
	assert.equal(parsed.totalWorks, 1);
	assert.equal(parsed.works[0].cover, "assets/covers/ab-01.webp");
	assert.equal("coverUrl" in parsed.works[0], false);
	assert.equal("heroUrl" in parsed.works[0], false);
});

test("selectPreviewWork returns fallback when empty and prefers richest real work when present", () => {
	const fallback = exportData.selectPreviewWork([]);
	assert.ok(fallback.titulo.length > 0);

	const plain = makeSampleWork({
		filePath: "Acervo/plain.md",
		titulo: "Plain",
		coverUrl: null,
		nota: null,
		favorito: false,
		statusLeitura: "Não Iniciado",
	});
	const rich = makeSampleWork({
		filePath: "Acervo/rich.md",
		titulo: "Rich Work",
		coverUrl: "app://local/cover.webp",
		nota: 5,
		favorito: true,
		statusLeitura: "Lendo",
	});

	assert.equal(exportData.selectPreviewWork([plain, rich]).filePath, "Acervo/rich.md");
});
