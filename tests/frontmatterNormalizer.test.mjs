import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const norm = await importTs("src/data/frontmatterNormalizer.ts");

test("clamps 0-5 ratings in 0.5 steps and cleans anomalies", () => {
	assert.equal(norm.normalizeRatingFive(5.5), 5);
	assert.equal(norm.normalizeRatingFive(3.4), 3.5);
	assert.equal(norm.normalizeRatingFive(0), null);
	assert.equal(norm.normalizeRatingFive(4.5), 4.5);
});

test("reads legacy Acervo de Leitura frontmatter and splits DC/Panini into seloOriginal + editora", () => {
	const rec = norm.normalizeWorkFromFrontmatter(
		{
			Situação: "Finalizado",
			Chegou: true,
			Editora: ["DC", "Panini"],
			Formato: ["Capa Cartão"],
			Coleção: ["Universo Absolute", "Batman"],
			Páginas: 176,
			"Status de Leitura": "Lido",
			Avaliação: 4.5,
			"Vezes que Li": 1,
			valor: 34.93,
			Roteiro: ["Scott Snyder"],
			Arte: ["Nick Dragotta"],
			tags: ["Quadrinho"],
		},
		{ path: "Acervo/HQs/Absolute Batman 01.md", basename: "Absolute Batman 01", mtime: 1, ctime: 1 }
	);

	assert.equal(rec.tipoObra, "HQ");
	assert.equal(rec.serie, "Absolute Batman");
	assert.equal(rec.volume, "1");
	assert.deepEqual(rec.seloOriginal, ["DC"]);
	assert.deepEqual(rec.editora, ["Panini"]);
	assert.equal(rec.posse, "Na Estante");
	assert.equal(rec.statusLeitura, "Lido");
	assert.equal(rec.paginaAtual, 176);
	assert.equal(rec.readProgressPct, 100);
	assert.equal(rec.nota, 4.5);
	assert.equal(rec.valorPago, 34.93);
});

test("buildCanonicalFrontmatter omits empty fields and preserves canonical schema", () => {
	const fm = norm.buildCanonicalFrontmatter({
		titulo: "Duna",
		tipoObra: "Livro",
		serie: "Duna",
		volume: "1",
		totalVolumesSerie: 6,
		colecoes: [],
		universo: "",
		autores: ["Frank Herbert"],
		roteiro: [],
		arte: [],
		cores: [],
		tradutor: [],
		editora: ["Aleph"],
		seloOriginal: [],
		formato: "Capa dura",
		midia: "Física",
		paginas: 680,
		isbn: "9788576573135",
		edicoesOriginais: "",
		dataPublicacao: "2017-01-01",
		idiomaEdicao: "PT-BR",
		posse: "Na Estante",
		emprestadoPara: "",
		pegarEmPromocao: false,
		planejoPegarEm: "",
		assinatura: false,
		loja: "Amazon",
		valorCapa: 89.9,
		valorPago: 54.9,
		dataCompra: "2026-01-10",
		dataEntrega: "2026-01-12",
		ensacadoEm: "",
		localizacao: "Estante 1",
		statusLeitura: "Lido",
		paginaAtual: 680,
		dataInicio: "",
		dataFim: "",
		ultimaLeitura: "2026-02-01",
		vezesLido: 1,
		nota: 5,
		favorito: true,
		revisado: false,
		generos: ["Ficção Científica"],
		moods: ["Épico"],
		ritmo: "Denso",
		caderno: false,
		cover: "assets/covers/duna.webp",
		hero: "",
		arquivoLeitura: "",
		galeria: [],
		listas: [],
		tags: ["obra", "livro"],
		observacoes: "",
	});

	assert.equal(fm.type, "obra");
	assert.equal(fm.revisado, false);
	assert.equal(fm.formato, "Capa Dura");
	assert.equal("roteiro" in fm, false);
	assert.equal("ensacado_em" in fm, false);
	assert.equal(fm.nota, 5);
});
