import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const norm = await importTs("src/providers/normalizeCandidate.ts");

test("cleanIsbn validates and normalizes ISBN-10 and ISBN-13", () => {
	assert.equal(norm.cleanIsbn("978-85-457-0287-0"), "9788545702870");
	assert.equal(norm.cleanIsbn("0-306-40615-x"), "030640615X");
	assert.equal(norm.cleanIsbn("12345"), "");
});

test("mergeIsbnCandidates combines BrasilAPI CBL data with Google Books HD cover and synopsis", () => {
	const br = norm.normalizeBrasilApiIsbn(
		{
			isbn: "9788545702870",
			title: "Akira Vol. 1",
			authors: ["Katsuhiro Otomo"],
			publisher: "Editora JBC",
			year: 2017,
			page_count: 364,
			subjects: ["Mangá", "Ficção Científica"],
			format: "PHYSICAL",
		},
		"9788545702870"
	);

	const gb = norm.normalizeGoogleBooksItem({
		id: "abc123",
		volumeInfo: {
			title: "Akira",
			authors: ["Katsuhiro Otomo"],
			publisher: "JBC",
			publishedDate: "2017-06-15",
			description: "<p>Clássico cyberpunk em Neo-Tóquio.</p>",
			industryIdentifiers: [{ type: "ISBN_13", identifier: "9788545702870" }],
			imageLinks: { thumbnail: "http://books.google.com/cover.jpg&edge=curl" },
			language: "pt",
		},
	});

	const merged = norm.mergeIsbnCandidates(br, gb, null);
	assert.ok(merged);
	assert.equal(merged.titulo, "Akira Vol. 1");
	assert.equal(merged.tipoObra, "Manga");
	assert.equal(merged.serie, "Akira");
	assert.equal(merged.volume, "1");
	assert.equal(merged.paginas, 364);
	assert.equal(merged.dataPublicacao, "2017-06-15");
	assert.equal(merged.coverUrl, "https://books.google.com/cover.jpg");
	assert.equal(merged.observacoes, "Clássico cyberpunk em Neo-Tóquio.");
});

test("normalizeAniListMedia maps MANGA vs NOVEL and separates Story/Art staff", () => {
	const manga = norm.normalizeAniListMedia({
		id: 118586,
		format: "MANGA",
		volumes: 14,
		genres: ["Adventure", "Fantasy"],
		title: { english: "Frieren: Beyond Journey's End", romaji: "Sousou no Frieren" },
		startDate: { year: 2020, month: 4, day: 28 },
		coverImage: { extraLarge: "https://s4.anilist.co/frieren.jpg" },
		staff: {
			edges: [
				{ role: "Story", node: { name: { full: "Kanehito Yamada" } } },
				{ role: "Art", node: { name: { full: "Tsukasa Abe" } } },
			],
		},
	});

	assert.ok(manga);
	assert.equal(manga.tipoObra, "Manga");
	assert.equal(manga.totalVolumesSerie, 14);
	assert.deepEqual(manga.roteiro, ["Kanehito Yamada"]);
	assert.deepEqual(manga.arte, ["Tsukasa Abe"]);
	assert.equal(manga.formato, "Tankobon");

	const novel = norm.normalizeAniListMedia({
		id: 999,
		format: "NOVEL",
		title: { english: "Spice and Wolf" },
	});
	assert.equal(novel.tipoObra, "Light Novel");
});

test("normalizeComicVineItem splits DC/Marvel into seloOriginal and maps credits", () => {
	const issue = norm.normalizeComicVineItem(
		{
			id: 101,
			name: "The Beginning",
			issue_number: "1",
			volume: { name: "Absolute Wonder Woman" },
			publisher: { name: "DC Comics" },
			cover_date: "2024-10-23",
			image: { super_url: "https://comicvine.gamespot.com/a/uploads/scale_large/aww1.jpg" },
			person_credits: [
				{ name: "Kelly Thompson", role: "writer" },
				{ name: "Hayden Sherman", role: "artist, penciler" },
				{ name: "Jordie Bellaire", role: "colorist" },
			],
		},
		"issue"
	);

	assert.ok(issue);
	assert.equal(issue.tipoObra, "HQ");
	assert.equal(issue.serie, "Absolute Wonder Woman");
	assert.equal(issue.volume, "1");
	assert.deepEqual(issue.seloOriginal, ["DC"]);
	assert.deepEqual(issue.roteiro, ["Kelly Thompson"]);
	assert.deepEqual(issue.arte, ["Hayden Sherman"]);
	assert.deepEqual(issue.cores, ["Jordie Bellaire"]);

	const draft = norm.candidateToWorkDraft(issue);
	assert.equal(draft.revisado, false);
	assert.equal(draft.posse, "Na Estante");
	assert.equal(draft.statusLeitura, "Não Iniciado");
});
