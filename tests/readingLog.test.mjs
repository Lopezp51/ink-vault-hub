import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const log = await importTs("src/data/readingLog.ts");

test("parses both clean Ink Vault Hub bullets and legacy Dataview reading logs", () => {
	const md = `---
type: obra
titulo: "Absolute Mulher-Maravilha 05"
---

## Diário de Leitura

- 📖 **2026-07-18** · pág. 48 — Ver a pequena Diana sempre enche meu coração de alegria.
- [data:: 2026-07-10] | [pagina:: 24] | [obs:: Começo excelente!]
`;
	const entries = log.parseReadingLog(md);
	assert.equal(entries.length, 2);
	assert.equal(entries[0].date, "2026-07-18");
	assert.equal(entries[0].page, 48);
	assert.match(entries[0].obs, /pequena Diana/);
	assert.equal(entries[1].date, "2026-07-10");
	assert.equal(entries[1].page, 24);
});

test("sorts out-of-order logs newest-first by date DESC then page DESC", () => {
	const md = `---
type: obra
---

## Diário de Leitura

- 📖 **2026-11-16** · pág. 85 — Skrulls
- 📖 **2026-11-15** · pág. 27 — Primeira história
- 📖 **2026-11-17** · pág. 111 — Namor
- 📖 **2026-11-20** · pág. 120 — Parte 1 do Destino
- 📖 **2026-11-20** · pág. 161 — Primeira aparição do Destino
`;
	const entries = log.parseReadingLog(md);
	assert.deepEqual(
		entries.map((e) => `${e.date}:${e.page}`),
		[
			"2026-11-20:161",
			"2026-11-20:120",
			"2026-11-17:111",
			"2026-11-16:85",
			"2026-11-15:27",
		]
	);
	assert.equal(log.getLatestReadingDate("2026-11-16", entries), "2026-11-20");
});

test("appendReadingLogEntry prepends under existing section or creates one cleanly", () => {
	const base = `---
type: obra
---
`;
	const after1 = log.appendReadingLogEntry(
		base,
		{ date: "2026-12-14", page: 32, obs: "Começo incrível!" },
		"pt-BR"
	);
	assert.match(after1, /## Diário de Leitura/);
	assert.match(after1, /- 📖 \*\*2026-12-14\*\* · pág\. 32 — Começo incrível!/);

	const after2 = log.appendReadingLogEntry(
		after1,
		{ date: "2026-12-15", page: 64, obs: "Final sensacional!" },
		"pt-BR"
	);
	const entries = log.parseReadingLog(after2);
	assert.equal(entries.length, 2);
	assert.equal(entries[0].page, 64);
	assert.equal(entries[1].page, 32);

	const removed = log.removeReadingLogLine(after2, entries[0].rawLine);
	assert.equal(log.parseReadingLog(removed).length, 1);
});

test("getLocalTodayIso formats YYYY-MM-DD using local date components", () => {
	const dt = new Date(2026, 11, 15, 23, 30, 0);
	assert.equal(log.getLocalTodayIso(dt), "2026-12-15");
});
