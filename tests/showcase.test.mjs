import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const norm = await importTs("src/data/frontmatterNormalizer.ts");
const showcase = await importTs("src/data/showcase.ts");

function makeWork(fm, name) {
	return norm.normalizeWorkFromFrontmatter(fm, {
		path: `Acervo/HQs/${name}.md`,
		basename: name,
		ctime: 1700000000000,
		mtime: 1700000000000,
	});
}

test("computeReadingProgressDashboard calculates goals, monthly record, and streak", () => {
	const works = [
		makeWork(
			{
				titulo: "HQ Dez 1",
				tipo_obra: "HQs",
				status_leitura: "Lido",
				paginas: 120,
				pagina_atual: 120,
				ultima_leitura: "2026-12-10",
				nota: 5,
				colecoes: ["Universo Absolute"],
			},
			"hq1"
		),
		makeWork(
			{
				titulo: "HQ Dez 2",
				tipo_obra: "HQs",
				status_leitura: "Lido",
				paginas: 80,
				pagina_atual: 80,
				ultima_leitura: "2026-12-11",
				nota: 4.5,
				colecoes: ["Universo Absolute"],
			},
			"hq2"
		),
		makeWork(
			{
				titulo: "Mangá Nov Recorde",
				tipo_obra: "Mangás",
				status_leitura: "Lido",
				paginas: 400,
				pagina_atual: 400,
				ultima_leitura: "2026-11-05",
				nota: 4,
				colecoes: ["Berserk"],
			},
			"manga1"
		),
	];

	const dash = showcase.computeReadingProgressDashboard(
		works,
		{
			goalPagesMonth: 400,
			goalTitlesMonth: 4,
			goalPagesYear: 1200,
			goalTitlesYear: 12,
		},
		{ todayIso: "2026-12-15", focusYear: 2026, focusMonth: 12 }
	);

	assert.equal(dash.monthPages, 200);
	assert.equal(dash.monthTitles, 2);
	assert.equal(dash.goalMonthPagesPct, 50);
	assert.equal(dash.goalMonthTitlesPct, 50);
	assert.equal(dash.yearPages, 600);
	assert.equal(dash.yearTitles, 3);
	assert.equal(dash.goalYearPagesPct, 50);
	assert.equal(dash.longestStreakDays, 2);
	assert.equal(dash.activeDaysInYear, 3);
	assert.equal(dash.monthlyBars[10].isRecordMonth, true); // Nov (index 10)
	assert.equal(dash.monthlyBars[11].isCurrentMonth, true); // Dec (index 11)
	assert.equal(dash.topCollections[0].name, "Universo Absolute");
});

test("computeShowcaseLogistics computes tracking daysWaiting, wishlist slices, and TBR queue", () => {
	const works = [
		makeWork(
			{
				titulo: "Lendo Agora",
				posse: "Na Estante",
				status_leitura: "Lendo",
				paginas: 200,
				pagina_atual: 90,
				ultima_leitura: "2026-12-14",
			},
			"lendo"
		),
		makeWork(
			{
				titulo: "Na Fila TBR",
				posse: "Na Estante",
				status_leitura: "Não Iniciado",
				data_entrega: "2026-12-01",
				valor_pago: 50,
			},
			"tbr"
		),
		makeWork(
			{
				titulo: "Em Trânsito Atrasado",
				posse: "Em Trânsito",
				status_leitura: "Não Iniciado",
				data_compra: "2026-11-01",
				valor_pago: 100,
			},
			"transit"
		),
		makeWork(
			{
				titulo: "Pré-Venda Já Lançou",
				posse: "Pré-Venda",
				status_leitura: "Não Iniciado",
				data_compra: "2026-12-01",
				data_publicacao: "2026-12-10",
				valor_pago: 40,
			},
			"pre"
		),
		makeWork(
			{
				titulo: "Wishlist Lançada Promo",
				posse: "Wishlist",
				status_leitura: "Não Iniciado",
				data_publicacao: "2026-11-20",
				pegar_em_promocao: true,
				planejo_pegar_em: "2027-01",
			},
			"wish1"
		),
		makeWork(
			{
				titulo: "Wishlist Futura Assinatura",
				posse: "Wishlist",
				status_leitura: "Não Iniciado",
				data_publicacao: "2027-02-15",
				assinatura: true,
			},
			"wish2"
		),
	];

	const log = showcase.computeShowcaseLogistics(works, "2026-12-15");

	assert.equal(log.currentlyReading.length, 1);
	assert.equal(log.readingQueue.length, 1);
	assert.equal(log.trackingItems.length, 2);
	assert.equal(log.inTransitCount, 1);
	assert.equal(log.preOrderCount, 1);
	// Em Trânsito comes first, 44 days waiting (Nov 1 -> Dec 15)
	assert.equal(log.trackingItems[0].work.titulo, "Em Trânsito Atrasado");
	assert.equal(log.trackingItems[0].daysWaiting, 44);
	assert.equal(log.trackingItems[1].isOverdueRelease, true);
	// Wishlist slices
	assert.equal(log.wishlistAll.length, 2);
	assert.equal(log.wishlistReleased.length, 1);
	assert.equal(log.wishlistPromo.length, 1);
	assert.equal(log.wishlistSubscription.length, 1);
	assert.equal(log.upcomingReleases.length, 1);
	assert.equal(log.totalSpend, 190);
});

test("groupWorksByPublicationYear and groupWorksByPurchaseYear group all works by year with filters", () => {
	const works = [
		makeWork(
			{
				titulo: "HQ 2026 A",
				tipo_obra: "HQs",
				posse: "Na Estante",
				data_publicacao: "2026-12-07",
				data_compra: "2026-12-08",
				valor_pago: 19.05,
				nota: 5,
			},
			"a"
		),
		makeWork(
			{
				titulo: "HQ 2025 B",
				tipo_obra: "HQs",
				posse: "Na Estante",
				data_publicacao: "2025-11-15",
				data_compra: "2025-11-20",
				valor_pago: 36.64,
				nota: 4.5,
			},
			"b"
		),
		makeWork(
			{
				titulo: "Wishlist 2026",
				tipo_obra: "Mangás",
				posse: "Wishlist",
				data_publicacao: "2026-06-01",
			},
			"c"
		),
	];

	const pubAll = showcase.groupWorksByPublicationYear(works, { year: "all" });
	assert.deepEqual(pubAll.availableYears, [2026, 2025]);
	assert.equal(pubAll.totalCount, 3);
	assert.equal(pubAll.groups.length, 2);
	assert.equal(pubAll.groups[0].year, 2026);
	assert.equal(pubAll.groups[0].works.length, 2);

	const pub2025 = showcase.groupWorksByPublicationYear(works, { year: 2025 });
	assert.equal(pub2025.totalCount, 1);
	assert.equal(pub2025.groups[0].works[0].titulo, "HQ 2025 B");

	const buyAll = showcase.groupWorksByPurchaseYear(works, { year: "all" });
	assert.equal(buyAll.totalCount, 2); // Wishlist excluded
	assert.equal(buyAll.totalSpend, 55.69);
	assert.equal(buyAll.groups[0].year, 2026);
	assert.equal(buyAll.groups[0].totalSpend, 19.05);
});

test("computeReadingProgressDashboard lights up all reading log session days and calculates streak", () => {
	const work = makeWork(
		{
			titulo: "Quarteto Fantástico Vol. 01",
			tipo_obra: "HQs",
			status_leitura: "Lendo",
			paginas: 456,
			pagina_atual: 161,
			ultima_leitura: "2026-11-20",
		},
		"ff1"
	);

	const dash = showcase.computeReadingProgressDashboard(
		[work],
		{
			goalPagesMonth: 3000,
			goalTitlesMonth: 20,
			goalPagesYear: 30000,
			goalTitlesYear: 200,
		},
		{
			todayIso: "2026-12-15",
			focusYear: 2026,
			focusMonth: 11,
			sessionsByWork: {
				[work.filePath]: [
					{ date: "2026-11-15", page: 27 },
					{ date: "2026-11-16", page: 95 },
					{ date: "2026-11-17", page: 111 },
					{ date: "2026-11-20", page: 161 },
				],
			},
		}
	);

	assert.equal(dash.activeDaysInYear, 4);
	assert.equal(dash.longestStreakDays, 3); // Nov 15, 16, 17
	assert.equal(dash.monthPages, 161);
	assert.equal(dash.heatmapMonths.length, 12);
	assert.equal(dash.heatmapMonths[10].activeDays, 4); // Nov (index 10)
	assert.equal(dash.heatmapMonths[10].totalPages, 161);
});
