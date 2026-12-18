import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const ch = await importTs("src/data/characters.ts");
const fn = await importTs("src/data/frontmatterNormalizer.ts");

function makeWork(overrides = {}) {
	return {
		filePath: "Acervo/HQs/Obra.md",
		fileName: "Obra.md",
		titulo: "Obra",
		workTypeId: "hq",
		posse: "Na Estante",
		statusLeitura: "Não Iniciado",
		nota: null,
		favorito: false,
		allPublishers: ["DC", "Panini"],
		personagens: [],
		coverUrl: "app://local/cover.jpg",
		...overrides,
	};
}

test("parseCharacterVariantSyntax distinguishes Base Characters from Variant syntax", () => {
	const base = ch.parseCharacterVariantSyntax("[[Mulher-Maravilha]]");
	assert.equal(base.nome, "Mulher-Maravilha");
	assert.equal(base.isVariant, false);
	assert.equal(base.baseName, "");

	const variant = ch.parseCharacterVariantSyntax("[[Mulher-Maravilha (Absolute)]]");
	assert.equal(variant.nome, "Mulher-Maravilha (Absolute)");
	assert.equal(variant.isVariant, true);
	assert.equal(variant.baseName, "Mulher-Maravilha");
	assert.equal(variant.variantTag, "Absolute");
});

test("buildCharacterGroups groups Base + Variants and workMatchesCharacterFilter handles includeVariants", () => {
	const chars = [
		ch.normalizeCharacterFromFrontmatter(
			{ type: "personagem", nome: "Mulher-Maravilha", variante: false, editora: "DC" },
			{ path: "Personagens/Mulher-Maravilha.md", basename: "Mulher-Maravilha", mtime: 1, ctime: 1 }
		),
		ch.normalizeCharacterFromFrontmatter(
			{
				type: "personagem",
				nome: "Mulher-Maravilha (Absolute)",
				variante: true,
				personagem_base: "[[Mulher-Maravilha]]",
				linha_variante: "Absolute",
				universo: "Universo Absolute",
				terra: "Terra-Alfa",
				editora: "DC",
			},
			{
				path: "Personagens/Mulher-Maravilha (Absolute).md",
				basename: "Mulher-Maravilha (Absolute)",
				mtime: 2,
				ctime: 2,
			}
		),
	];

	const wMain = makeWork({
		filePath: "Acervo/HQs/Mulher-Maravilha Direito de Nascenca.md",
		titulo: "Mulher-Maravilha: Direito de Nascença",
		personagens: ["Mulher-Maravilha"],
		statusLeitura: "Lido",
		nota: 4.5,
	});
	const wAbs = makeWork({
		filePath: "Acervo/HQs/Absolute Mulher-Maravilha 01.md",
		titulo: "Absolute Mulher-Maravilha 01",
		personagens: ["Mulher-Maravilha (Absolute)"],
		statusLeitura: "Lido",
		nota: 5,
	});

	const groups = ch.buildCharacterGroups(chars, [wMain, wAbs]);
	assert.equal(groups.length, 1);
	assert.equal(groups[0].nome, "Mulher-Maravilha");
	assert.equal(groups[0].totalWorks, 2);
	assert.equal(groups[0].variants.length, 1);
	assert.equal(groups[0].variants[0].linhaVariante, "Absolute");
	assert.equal(groups[0].avgRating, 4.8);

	// Base filter with includeVariants = true matches both works
	assert.equal(ch.workMatchesCharacterFilter(wAbs, "Mulher-Maravilha", true, chars), true);
	// Base filter with includeVariants = false matches only main continuity
	assert.equal(ch.workMatchesCharacterFilter(wAbs, "Mulher-Maravilha", false, chars), false);
	assert.equal(ch.workMatchesCharacterFilter(wMain, "Mulher-Maravilha", false, chars), true);
	// Variant filter matches strictly the variant
	assert.equal(
		ch.workMatchesCharacterFilter(wMain, "Mulher-Maravilha (Absolute)", true, chars),
		false
	);
	assert.equal(
		ch.workMatchesCharacterFilter(wAbs, "Mulher-Maravilha (Absolute)", true, chars),
		true
	);
});

test("frontmatterNormalizer round-trips personagens as wikilinks for Graph View", () => {
	const rec = fn.normalizeWorkFromFrontmatter(
		{
			type: "obra",
			titulo: "Absolute Batman 01",
			tipo_obra: "HQ",
			personagens: ["[[Batman (Absolute)]]", "[[Coringa (Absolute)]]"],
		},
		{ path: "Acervo/HQs/Absolute Batman 01.md", basename: "Absolute Batman 01", mtime: 1, ctime: 1 }
	);
	assert.deepEqual(rec.personagens, ["Batman (Absolute)", "Coringa (Absolute)"]);

	const fmOut = fn.buildCanonicalFrontmatter(rec);
	assert.deepEqual(fmOut.personagens, ["[[Batman (Absolute)]]", "[[Coringa (Absolute)]]"]);
});
