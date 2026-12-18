import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const nb = await importTs("src/data/workNotebook.ts");

const BASE_NOTE = `---
type: obra
titulo: Absolute Mulher-Maravilha 01
revisado: false
---

## Diário de Leitura

- 📖 **2025-12-18** · pág. 64 — Começo fenomenal!
`;

test("appendQuoteEntry, parseQuotes, and removeQuoteLine preserve existing Diário de Leitura", () => {
	const after1 = nb.appendQuoteEntry(
		BASE_NOTE,
		{ text: "Eu fui forjada no inferno.", page: 24, speaker: "Diana" },
		"pt-BR"
	);
	const after2 = nb.appendQuoteEntry(
		after1,
		{ text: "A verdade nunca se dobra.", page: 48, speaker: "" },
		"pt-BR"
	);

	assert.ok(after2.includes("## Diário de Leitura"));
	assert.ok(after2.includes("Começo fenomenal!"));

	const parsed = nb.parseQuotes(after2);
	assert.equal(parsed.length, 2);
	assert.equal(parsed[0].text, "A verdade nunca se dobra.");
	assert.equal(parsed[0].page, 48);
	assert.equal(parsed[1].text, "Eu fui forjada no inferno.");
	assert.equal(parsed[1].page, 24);
	assert.equal(parsed[1].speaker, "Diana");

	const afterDel = nb.removeQuoteLine(after2, parsed[0].rawLine);
	const remaining = nb.parseQuotes(afterDel);
	assert.equal(remaining.length, 1);
	assert.equal(remaining[0].speaker, "Diana");
});

test("upsertReviewSection creates and updates ## Resenha idempotently without touching other sections", () => {
	const withReview = nb.upsertReviewSection(
		BASE_NOTE,
		"Arte absurda do Hayden Sherman e roteiro afiado.",
		"pt-BR"
	);
	assert.equal(
		nb.parseReviewSection(withReview),
		"Arte absurda do Hayden Sherman e roteiro afiado."
	);
	assert.ok(withReview.includes("Começo fenomenal!"));

	const updated = nb.upsertReviewSection(
		withReview,
		"Atualizado: uma das melhores estreias da DC.",
		"pt-BR"
	);
	assert.equal(
		nb.parseReviewSection(updated),
		"Atualizado: uma das melhores estreias da DC."
	);
	// Should not duplicate the heading
	assert.equal(updated.match(/## Resenha/g)?.length, 1);
});
