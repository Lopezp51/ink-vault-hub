import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const mod = await importTs("src/data/publishersAndTypes.ts");

test("normalizes Brazilian publishers and formats", () => {
	assert.equal(mod.normalizePublisherName("Pipoca e Nanquim"), "Pipoca & Nanquim");
	assert.equal(mod.normalizePublisherName("Darkside"), "DarkSide");
	assert.equal(mod.normalizePublisherName("DC Comics"), "DC");
	assert.equal(mod.normalizeFormatName("Capa dura"), "Capa Dura");
	assert.equal(mod.normalizeFormatName("Edições de luxo"), "Edição de Luxo");
});

test("infers series and volume including omnibus ranges", () => {
	assert.deepEqual(mod.inferSeriesAndVolume("Berserk Vol. 01"), {
		serie: "Berserk",
		volume: "1",
	});
	assert.deepEqual(mod.inferSeriesAndVolume("Absolute Batman 03"), {
		serie: "Absolute Batman",
		volume: "3",
	});
	assert.deepEqual(mod.inferSeriesAndVolume("Akira Vol. 1-3"), {
		serie: "Akira",
		volume: "1-3",
	});
	assert.equal(mod.parseVolumeNumber("1-3"), 1);
});

test("maps legacy Acervo de Leitura ownership and reading statuses cleanly", () => {
	assert.equal(mod.normalizeOwnershipStatus("Finalizado", true, false), "Na Estante");
	assert.equal(mod.normalizeOwnershipStatus("Finalizado", false, true), "Emprestado (Peguei)");
	assert.equal(mod.normalizeOwnershipStatus("Faturado", false, false), "Em Trânsito");
	assert.equal(mod.normalizeOwnershipStatus("Pré Venda", false, false), "Pré-Venda");
	assert.equal(mod.normalizeOwnershipStatus("Desejado", false, false), "Wishlist");
	assert.equal(mod.normalizeReadingStatus("Dropado"), "Abandonado");
	assert.equal(mod.normalizeReadingStatus("Lido"), "Lido");
});
