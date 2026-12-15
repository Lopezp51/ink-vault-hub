import test from "node:test";
import assert from "node:assert/strict";
import { importTs } from "./_loader.mjs";

const subs = await importTs("src/data/subscriptions.ts");

test("normalizeSubscriptionFromFrontmatter handles legacy and canonical fields", () => {
	const rec = subs.normalizeSubscriptionFromFrontmatter(
		{
			Título: "Absolute Batman (Assinatura)",
			Editora: ["DC", "Panini"],
			Status: "Ativa",
			Envio: "Mensal",
			Parcelas: 6,
			"Valor Original": "R$ 240,00",
			Desconto: "25%",
			"Valor Total": 180,
			"Valor Mensal": 30,
			"Início Pagamento": "2026-10",
			"Fim Pagamento": "2027-03",
			"Volume Inicial": 1,
			"Volume Final Contratado": 12,
			"Volume Atual Recebido": 4,
		},
		{ path: "Assinaturas/Absolute Batman.md", basename: "Absolute Batman" }
	);

	assert.equal(rec.titulo, "Absolute Batman (Assinatura)");
	assert.deepEqual(rec.editora, ["DC", "Panini"]);
	assert.equal(rec.status, "Ativa");
	assert.equal(rec.parcelas, 6);
	assert.equal(rec.valorOriginal, 240);
	assert.equal(rec.valorMensal, 30);
	assert.equal(rec.volumeInicial, 1);
	assert.equal(rec.volumeFinal, 12);
	assert.equal(rec.volumeRecebido, 4);
});

test("computeSubscriptionPaymentState distinguishes active installments vs Quitado", () => {
	const now = new Date(2026, 11, 15); // Dec 2026
	const paying = subs.normalizeSubscriptionFromFrontmatter(
		{
			titulo: "Ativa Parcelada",
			status: "Ativa",
			parcelas: 6,
			valor_mensal: 45,
			inicio_pagamento: "2026-10",
			fim_pagamento: "2027-03",
			volume_inicial: 1,
			volume_final: 12,
			volume_recebido: 3,
		},
		{ path: "Assinaturas/a.md", basename: "a" }
	);

	const paidOff = subs.normalizeSubscriptionFromFrontmatter(
		{
			titulo: "Quitada Recebendo",
			status: "Ativa",
			parcelas: 3,
			valor_mensal: 60,
			inicio_pagamento: "2026-06",
			fim_pagamento: "2026-08",
			volume_inicial: 10,
			volume_final: 15,
			volume_recebido: 12,
		},
		{ path: "Assinaturas/b.md", basename: "b" }
	);

	const completed = subs.normalizeSubscriptionFromFrontmatter(
		{
			titulo: "Antiga Concluída",
			status: "Concluída",
			parcelas: 4,
			valor_mensal: 50,
			volume_inicial: 1,
			volume_final: 6,
			volume_recebido: 6,
		},
		{ path: "Assinaturas/c.md", basename: "c" }
	);

	const st1 = subs.computeSubscriptionPaymentState(paying, now);
	assert.equal(st1.isPaidOff, false);
	assert.equal(st1.label, "3/6x");

	const st2 = subs.computeSubscriptionPaymentState(paidOff, now);
	assert.equal(st2.isPaidOff, true);
	assert.equal(st2.label, "Quitado");

	const summary = subs.computeSubscriptionsSummary([paying, paidOff, completed], now);
	assert.equal(summary.activeCount, 2);
	assert.equal(summary.completedCount, 1);
	assert.equal(summary.paidOffReceivingCount, 1);
	// Only the still-paying active subscription counts in monthly active spend
	assert.equal(summary.monthlyActiveSpend, 45);
	// paying: 3/12, paidOff: vol 10..15 -> 6 contracted, received vol 12 -> 3 received => total 6/18
	assert.equal(summary.totalReceivedVolumes, 6);
	assert.equal(summary.totalContractedVolumes, 18);
});
