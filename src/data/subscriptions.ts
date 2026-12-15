import type { SubscriptionRecord, SubscriptionStatus } from "../types/work";
import type { AssetResolver, VaultFileMeta } from "./frontmatterNormalizer";
import { normalizePublisherName } from "./publishersAndTypes";

export interface SubscriptionPaymentState {
	isPaidOff: boolean;
	label: string;
	currentInstallment: number;
	totalInstallments: number;
}

export interface SubscriptionComputed extends SubscriptionRecord {
	payment: SubscriptionPaymentState;
	totalContractedVolumes: number;
	receivedCount: number;
	progressPct: number;
}

export interface SubscriptionsSummary {
	total: number;
	activeCount: number;
	completedCount: number;
	paidOffReceivingCount: number;
	monthlyActiveSpend: number;
	totalReceivedVolumes: number;
	totalContractedVolumes: number;
	activeItems: SubscriptionComputed[];
	archivedItems: SubscriptionComputed[];
}

function first(fm: Record<string, unknown>, keys: string[]): unknown {
	for (const k of keys) {
		if (fm[k] !== undefined && fm[k] !== null && fm[k] !== "") return fm[k];
	}
	return undefined;
}

function asStr(v: unknown): string {
	if (typeof v === "string") return v.trim();
	if (typeof v === "number" && Number.isFinite(v)) return String(v);
	return "";
}

function asNum(v: unknown): number | null {
	if (typeof v === "number" && Number.isFinite(v)) return v;
	if (typeof v === "string") {
		const c = v.trim().replace(/^R\$\s*/i, "").replace(",", ".");
		if (!c) return null;
		const n = Number(c);
		return Number.isFinite(n) ? n : null;
	}
	return null;
}

function asArr(v: unknown): string[] {
	if (Array.isArray(v)) return v.map((x) => asStr(x)).filter(Boolean);
	const s = asStr(v);
	return s ? s.split(",").map((x) => x.trim()).filter(Boolean) : [];
}

function normalizeStatus(raw: unknown): SubscriptionStatus {
	const s = asStr(raw).toLowerCase();
	if (s.startsWith("conclu")) return "Concluída";
	if (s.startsWith("paus")) return "Pausada";
	if (s.startsWith("cancel")) return "Cancelada";
	return "Ativa";
}

export function normalizeSubscriptionFromFrontmatter(
	fm: Record<string, unknown>,
	fileMeta: VaultFileMeta,
	resolveAsset?: AssetResolver
): SubscriptionRecord {
	const titulo = asStr(first(fm, ["titulo", "Título", "title"])) || fileMeta.basename;
	const editora = asArr(first(fm, ["editora", "Editora"])).map(normalizePublisherName).filter(Boolean);
	const status = normalizeStatus(first(fm, ["status", "Status"]));
	const envio = asStr(first(fm, ["envio", "Envio"])) || "Mensal";
	const parcelas = Math.max(0, Math.round(asNum(first(fm, ["parcelas", "Parcelas"])) ?? 0));
	const valorOriginal = asNum(first(fm, ["valor_original", "Valor Original"]));
	const desconto = asStr(first(fm, ["desconto", "Desconto"]));
	const valorTotal = asNum(first(fm, ["valor_total", "Valor Total"]));
	const valorMensal = asNum(first(fm, ["valor_mensal", "Valor Mensal"]));
	const inicio = asStr(first(fm, ["inicio", "Início"]));
	const inicioPagamento = asStr(first(fm, ["inicio_pagamento", "Início Pagamento"]));
	const fimPagamento = asStr(first(fm, ["fim_pagamento", "Fim Pagamento"]));
	const statusPagamento = asStr(first(fm, ["status_pagamento", "Status Pagamento"])) || "Em Pagamento";
	const termino = asStr(first(fm, ["termino", "Término"]));
	const volumeInicial = Math.max(1, Math.round(asNum(first(fm, ["volume_inicial", "Volume Inicial"])) ?? 1));
	const volFinalRaw = asNum(first(fm, ["volume_final", "Volume Final Contratado"]));
	const volumeFinal = volFinalRaw !== null && volFinalRaw > 0 ? Math.round(volFinalRaw) : null;
	const volumeRecebido = Math.max(
		0,
		Math.round(asNum(first(fm, ["volume_recebido", "Volume Atual Recebido"])) ?? 0)
	);
	const cover = asStr(first(fm, ["cover", "imagem"]));
	const coverUrl = cover && resolveAsset ? resolveAsset(cover, fileMeta.path) : null;

	return {
		filePath: fileMeta.path,
		fileName: fileMeta.basename,
		titulo,
		editora,
		status,
		envio,
		parcelas,
		valorOriginal,
		desconto,
		valorTotal,
		valorMensal,
		inicio,
		inicioPagamento,
		fimPagamento,
		statusPagamento,
		termino,
		volumeInicial,
		volumeFinal,
		volumeRecebido,
		cover,
		coverUrl,
	};
}

function parseYearMonthIndex(raw: string): number | null {
	const m = raw.trim().match(/^(\d{4})-(\d{2})/);
	if (!m) return null;
	return Number(m[1]) * 12 + Number(m[2]);
}

export function computeSubscriptionPaymentState(
	sub: SubscriptionRecord,
	now: Date = new Date()
): SubscriptionPaymentState {
	const stPag = sub.statusPagamento.toLowerCase();
	const total = sub.parcelas;

	if (stPag === "quitado" || stPag === "pago" || stPag === "paid") {
		return { isPaidOff: true, label: "Quitado", currentInstallment: total, totalInstallments: total };
	}
	if (sub.status === "Concluída" || sub.status === "Cancelada") {
		return { isPaidOff: true, label: "Quitado", currentInstallment: total, totalInstallments: total };
	}

	const curYm = now.getFullYear() * 12 + (now.getMonth() + 1);
	const endYm = parseYearMonthIndex(sub.fimPagamento);
	if (endYm !== null && curYm > endYm) {
		return { isPaidOff: true, label: "Quitado", currentInstallment: total, totalInstallments: total };
	}

	const startYm = parseYearMonthIndex(sub.inicioPagamento || sub.inicio);
	if (startYm !== null && total > 0) {
		const elapsed = curYm - startYm + 1;
		if (elapsed > total) {
			return { isPaidOff: true, label: "Quitado", currentInstallment: total, totalInstallments: total };
		}
		if (elapsed >= 1) {
			return {
				isPaidOff: false,
				label: `${elapsed}/${total}x`,
				currentInstallment: elapsed,
				totalInstallments: total,
			};
		}
		return {
			isPaidOff: false,
			label: `0/${total}x`,
			currentInstallment: 0,
			totalInstallments: total,
		};
	}

	return {
		isPaidOff: false,
		label: total > 0 ? `${total}x` : "Em Pagamento",
		currentInstallment: 0,
		totalInstallments: total,
	};
}

export function computeSubscriptionsSummary(
	subs: SubscriptionRecord[],
	now: Date = new Date()
): SubscriptionsSummary {
	const computed: SubscriptionComputed[] = subs.map((s) => {
		const payment = computeSubscriptionPaymentState(s, now);
		const totalContractedVolumes =
			s.volumeFinal !== null ? Math.max(1, s.volumeFinal - s.volumeInicial + 1) : Math.max(1, s.volumeRecebido);
		// Handle both absolute volume number (e.g. received 12 of 10..12) and relative count (e.g. received 1 of 1..5)
		const receivedCount =
			s.volumeInicial > 1 && s.volumeRecebido >= s.volumeInicial
				? Math.min(totalContractedVolumes, s.volumeRecebido - s.volumeInicial + 1)
				: Math.min(totalContractedVolumes, s.volumeRecebido);
		const progressPct = Math.min(100, Math.round((receivedCount / totalContractedVolumes) * 100));

		return {
			...s,
			payment,
			totalContractedVolumes,
			receivedCount,
			progressPct,
		};
	});

	const activeItems = computed
		.filter((s) => s.status === "Ativa")
		.sort((a, b) => a.titulo.localeCompare(b.titulo));
	const archivedItems = computed
		.filter((s) => s.status !== "Ativa")
		.sort((a, b) => b.inicio.localeCompare(a.inicio) || a.titulo.localeCompare(b.titulo));

	let monthlyActiveSpend = 0;
	let paidOffReceivingCount = 0;
	let totalReceivedVolumes = 0;
	let totalContractedVolumes = 0;

	for (const s of activeItems) {
		if (s.payment.isPaidOff) {
			paidOffReceivingCount++;
		} else if (s.valorMensal && s.valorMensal > 0) {
			monthlyActiveSpend += s.valorMensal;
		}
		totalReceivedVolumes += s.receivedCount;
		totalContractedVolumes += s.totalContractedVolumes;
	}

	return {
		total: computed.length,
		activeCount: activeItems.length,
		completedCount: archivedItems.filter((s) => s.status === "Concluída").length,
		paidOffReceivingCount,
		monthlyActiveSpend: Math.round(monthlyActiveSpend * 100) / 100,
		totalReceivedVolumes,
		totalContractedVolumes,
		activeItems,
		archivedItems,
	};
}
