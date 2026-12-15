import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const helpers = await importTs("src/data/settingsHelpers.ts");

test("normalizeSettings trims secrets, cleans folders, and applies safe defaults", () => {
	const s = helpers.normalizeSettings({
		googleBooksApiKey: "  AIzaTest  ",
		metronUsername: "  pedro ",
		metronPassword: " secret ",
		comicVineApiKey: " abc123 ",
		worksFolder: "\\Acervo\\/",
		accentColor: "invalid",
	});
	assert.equal(s.googleBooksApiKey, "AIzaTest");
	assert.equal(s.metronUsername, "pedro");
	assert.equal(s.metronPassword, "secret");
	assert.equal(s.comicVineApiKey, "abc123");
	assert.equal(s.worksFolder, "Acervo");
	assert.equal(s.accentColor, "#c88a5a");
	assert.equal(helpers.countConfiguredIntegrations(s), 3);
});

test("sanitizeSettingsForExport strips API keys and credentials by default", () => {
	const s = helpers.normalizeSettings({
		googleBooksApiKey: "AIzaSecret",
		metronUsername: "user",
		metronPassword: "pass",
		comicVineApiKey: "cvkey",
	});
	const exported = helpers.sanitizeSettingsForExport(s);
	assert.equal("googleBooksApiKey" in exported, false);
	assert.equal("metronUsername" in exported, false);
	assert.equal("metronPassword" in exported, false);
	assert.equal("comicVineApiKey" in exported, false);
	assert.equal(exported.worksFolder, "Acervo");
});
