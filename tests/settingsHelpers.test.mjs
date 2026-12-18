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

test("buildSettingsBackupJson wraps sanitized settings and omits secrets by default", () => {
	const s = helpers.normalizeSettings({
		googleBooksApiKey: "AIzaSecret",
		comicVineApiKey: "cvSecret",
		cardWidthPx: 204,
		gridGapPx: 20,
		openInShowcase: true,
	});
	const jsonStr = helpers.buildSettingsBackupJson(s, "0.9.0", false, "2026-12-18T18:00:00.000Z");
	const parsed = JSON.parse(jsonStr);

	assert.equal(parsed.schema, helpers.SETTINGS_BACKUP_SCHEMA);
	assert.equal(parsed.version, helpers.SETTINGS_BACKUP_VERSION);
	assert.equal(parsed.pluginVersion, "0.9.0");
	assert.equal(parsed.includesSecrets, false);
	assert.equal("googleBooksApiKey" in parsed.settings, false);
	assert.equal("comicVineApiKey" in parsed.settings, false);
	assert.equal(parsed.settings.cardWidthPx, 204);
	assert.equal(parsed.settings.openInShowcase, true);

	const withSecrets = JSON.parse(helpers.buildSettingsBackupJson(s, "0.9.0", true));
	assert.equal(withSecrets.includesSecrets, true);
	assert.equal(withSecrets.settings.googleBooksApiKey, "AIzaSecret");
});

test("parseSettingsBackupJson restores envelope and preserves local secrets when backup omits them", () => {
	const current = helpers.normalizeSettings({
		googleBooksApiKey: "LOCAL_GBOOKS",
		comicVineApiKey: "LOCAL_CV",
		cardWidthPx: 176,
	});
	const backupJson = helpers.buildSettingsBackupJson(
		helpers.normalizeSettings({
			cardWidthPx: 220,
			cardBorderRadius: 18,
			showRatingBadge: false,
			goalPagesMonth: 4500,
		}),
		"0.9.0",
		false
	);

	const res = helpers.parseSettingsBackupJson(backupJson, current);
	assert.equal(res.ok, true);
	assert.equal(res.preservedLocalSecrets, true);
	assert.equal(res.includesSecrets, false);
	assert.equal(res.settings.cardWidthPx, 220);
	assert.equal(res.settings.cardBorderRadius, 18);
	assert.equal(res.settings.showRatingBadge, false);
	assert.equal(res.settings.goalPagesMonth, 4500);
	assert.equal(res.settings.googleBooksApiKey, "LOCAL_GBOOKS");
	assert.equal(res.settings.comicVineApiKey, "LOCAL_CV");
});

test("parseSettingsBackupJson accepts raw partial JSON and rejects invalid payloads", () => {
	const current = helpers.normalizeSettings({});
	const rawPartial = JSON.stringify({ accentColor: "#2b7de9", gridColumns: 6 });
	const res = helpers.parseSettingsBackupJson(rawPartial, current);
	assert.equal(res.ok, true);
	assert.equal(res.settings.accentColor, "#2b7de9");
	assert.equal(res.settings.gridColumns, 6);

	assert.deepEqual(helpers.parseSettingsBackupJson("{not json", current), {
		ok: false,
		errorCode: "invalid-json",
	});
	assert.deepEqual(helpers.parseSettingsBackupJson(JSON.stringify({ unrelated: 1 }), current), {
		ok: false,
		errorCode: "invalid-shape",
	});
});

test("resetSettingsToDefaults preserves secrets and seriesBanners by default", () => {
	const current = helpers.normalizeSettings({
		googleBooksApiKey: "MY_KEY",
		cardWidthPx: 240,
		accentColor: "#10b981",
		seriesBanners: {
			"absolute batman": { hero: "assets/covers/heroes/ab.webp", heroPosition: 35, heroFit: "cover" },
		},
		hiddenSeries: ["Absolute Wonder Woman", "absolute wonder woman", "  Jojo – Parte 7  "],
	});

	assert.deepEqual(current.hiddenSeries, ["absolute wonder woman", "jojo - parte 7"]);

	const kept = helpers.resetSettingsToDefaults(current);
	assert.equal(kept.cardWidthPx, 176);
	assert.equal(kept.accentColor, "#c88a5a");
	assert.equal(kept.googleBooksApiKey, "MY_KEY");
	assert.equal(Object.keys(kept.seriesBanners).length, 1);
	assert.equal(kept.hiddenSeries.length, 2);

	const wiped = helpers.resetSettingsToDefaults(current, {
		preserveSecrets: false,
		preserveSeriesBanners: false,
	});
	assert.equal(wiped.googleBooksApiKey, "");
	assert.equal(Object.keys(wiped.seriesBanners).length, 0);
	assert.equal(wiped.hiddenSeries.length, 0);
});
