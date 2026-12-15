import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const theme = await importTs("src/data/publisherTheme.ts");

test("resolves publisher accent over work type and returns default when disabled", () => {
	const dc = theme.resolveDynamicAccent(true, "#c88a5a", "hq", "DC");
	assert.equal(dc.isDynamic, true);
	assert.equal(dc.accent, "#2b7de9");

	const manga = theme.resolveDynamicAccent(true, "#c88a5a", "manga", null);
	assert.equal(manga.isDynamic, true);
	assert.equal(manga.accent, "#c056d8");

	const off = theme.resolveDynamicAccent(false, "#c88a5a", "hq", "Marvel");
	assert.equal(off.isDynamic, false);
	assert.equal(off.accent, "#c88a5a");
});

test("computes high-contrast WCAG foreground color", () => {
	assert.equal(theme.computeContrastForeground("#ffffff"), "#141414");
	assert.equal(theme.computeContrastForeground("#111111"), "#ffffff");
});
