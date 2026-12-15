import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const i18n = await importTs("src/i18n/index.ts");

test("pt-BR and en dictionaries have 100% key and placeholder parity", () => {
	const ptKeys = Object.keys(i18n.ptBR).sort();
	const enKeys = Object.keys(i18n.en).sort();
	assert.deepEqual(enKeys, ptKeys);

	const placeholderRe = /\{[a-zA-Z0-9_]+\}/g;
	for (const key of ptKeys) {
		const ptPlaceholders = (i18n.ptBR[key].match(placeholderRe) ?? []).sort();
		const enPlaceholders = (i18n.en[key].match(placeholderRe) ?? []).sort();
		assert.deepEqual(enPlaceholders, ptPlaceholders, `Placeholder mismatch for key: ${key}`);
	}
});

test("resolveLocale and resolveCurrency honor auto and explicit overrides", () => {
	assert.equal(i18n.resolveLocale("auto", "pt-BR"), "pt-BR");
	assert.equal(i18n.resolveLocale("auto", "en-US"), "en");
	assert.equal(i18n.resolveLocale("en", "pt-BR"), "en");
	assert.equal(i18n.resolveCurrency("auto", "pt-BR"), "BRL");
	assert.equal(i18n.resolveCurrency("auto", "en"), "USD");
	assert.equal(i18n.resolveCurrency("EUR", "pt-BR"), "EUR");
});
