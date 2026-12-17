import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const gp = await importTs("src/data/graphPresets.ts");

test("hexToObsidianRgb converts 6-digit hex colors to Obsidian RGB integers", () => {
	assert.equal(gp.hexToObsidianRgb("#3b82f6"), 0x3b82f6);
	assert.equal(gp.hexToObsidianRgb("#f59e0b"), 0xf59e0b);
	assert.equal(gp.hexToObsidianRgb("ef4444"), 0xef4444);
});

test("mergeGraphConfigWithPreset preserves unrelated fields and writes colorGroups for both presets", () => {
	const existing = {
		scale: 1.35,
		showArrow: true,
		customUserFlag: "keep-me",
		showTags: true,
		showAttachments: true,
		colorGroups: [],
	};

	const mergedPub = gp.mergeGraphConfigWithPreset(existing, "by-publisher", {
		charactersFolder: "Personagens",
		listsFolder: "Listas",
		subscriptionsFolder: "Assinaturas",
	});

	assert.equal(mergedPub.customUserFlag, "keep-me");
	assert.equal(mergedPub.scale, 1.35);
	assert.equal(mergedPub.showTags, false);
	assert.equal(mergedPub.showAttachments, false);
	assert.equal(mergedPub["collapse-color-groups"], false);
	assert.ok(Array.isArray(mergedPub.colorGroups));
	assert.ok(mergedPub.colorGroups.length >= 8);
	assert.ok(mergedPub.colorGroups[0].query.includes('path:"Personagens"'));

	const mergedType = gp.mergeGraphConfigWithPreset(existing, "by-work-type");
	assert.ok(Array.isArray(mergedType.colorGroups));
	assert.equal(mergedType.colorGroups.length, 7);
});
