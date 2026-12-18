import fs from "fs";
import path from "path";

const DEFAULT_SOURCE = "D:\\Obsidian\\Acervo de Leitura";
const DEFAULT_TARGET = "D:\\Obsidian\\Ink Vault";

const args = process.argv.slice(2);
const isAll = args.includes("--all");
const overwriteExisting = args.includes("--overwrite");
const pilotIdx = args.indexOf("--pilot");
const pilotLimit = pilotIdx >= 0 ? Math.max(1, Number(args[pilotIdx + 1]) || 30) : 30;
const srcIdx = args.indexOf("--source");
const tgtIdx = args.indexOf("--target");
const sourceRoot = srcIdx >= 0 && args[srcIdx + 1] ? args[srcIdx + 1] : DEFAULT_SOURCE;
const targetRoot = tgtIdx >= 0 && args[tgtIdx + 1] ? args[tgtIdx + 1] : DEFAULT_TARGET;

const PUBLISHER_MAP = {
	"dc comics": "DC",
	dc: "DC",
	"marvel comics": "Marvel",
	marvel: "Marvel",
	panini: "Panini",
	"panini comics": "Panini",
	jbc: "JBC",
	"pipoca e nanquim": "Pipoca & Nanquim",
	"pipoca & nanquim": "Pipoca & Nanquim",
	darkside: "DarkSide",
	newpop: "NewPOP",
	image: "Image",
	skybound: "Skybound",
	vertigo: "Vertigo",
	"dark horse": "Dark Horse",
	devir: "Devir",
	conrad: "Conrad",
	"comix zone": "Comix Zone",
	"viz media": "VIZ Media",
};

const IMPRINTS = new Set([
	"DC",
	"Marvel",
	"Image",
	"Skybound",
	"Vertigo",
	"Dark Horse",
	"IDW",
	"Dynamite",
]);

const FORMAT_MAP = {
	"capa dura": "Capa Dura",
	"capa cartao": "Capa Cartão",
	"capa cartão": "Capa Cartão",
	"edicoes de luxo": "Edição de Luxo",
	"edições de luxo": "Edição de Luxo",
	tankobon: "Tankobon",
	grampo: "Grampo",
	omnibus: "Omnibus",
	brochura: "Brochura",
};

function stripAccents(s) {
	return String(s ?? "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

function normPub(raw) {
	const clean = String(raw ?? "").trim();
	if (!clean) return "";
	return PUBLISHER_MAP[stripAccents(clean)] ?? clean;
}

function normFmt(raw) {
	const clean = String(raw ?? "").trim();
	if (!clean) return "";
	return FORMAT_MAP[stripAccents(clean)] ?? clean;
}

function walkMd(dir) {
	const out = [];
	if (!fs.existsSync(dir)) return out;
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		if (e.isDirectory()) out.push(...walkMd(p));
		else if (e.isFile() && e.name.toLowerCase().endsWith(".md")) out.push(p);
	}
	return out;
}

function parseSimpleYaml(yamlText) {
	const obj = {};
	const lines = yamlText.split(/\r?\n/);
	let currentKey = null;
	let blockScalar = false;
	for (const line of lines) {
		const km = line.match(/^([^:\s][^:]*?)\s*:\s*(.*)$/);
		if (km && !line.startsWith(" ")) {
			currentKey = km[1].trim();
			blockScalar = false;
			const val = km[2].trim();
			if (val === "[]") {
				obj[currentKey] = [];
			} else if (val === "" || val === ">" || val === ">-" || val === "|" || val === "|-") {
				obj[currentKey] = "";
				if (val !== "") blockScalar = true;
			} else {
				obj[currentKey] = val.replace(/^["']|["']$/g, "");
			}
		} else if (
			currentKey &&
			!blockScalar &&
			(obj[currentKey] === "" || Array.isArray(obj[currentKey])) &&
			/^\s*-\s+(.+)$/.test(line)
		) {
			const item = line
				.match(/^\s*-\s+(.+)$/)[1]
				.trim()
				.replace(/^["']|["']$/g, "");
			if (!Array.isArray(obj[currentKey])) {
				obj[currentKey] = [];
			}
			obj[currentKey].push(item);
		} else if (currentKey && /^\s+\S/.test(line)) {
			const cont = line.trim().replace(/^["']|["']$/g, "");
			if (Array.isArray(obj[currentKey])) {
				if (obj[currentKey].length > 0) {
					obj[currentKey][obj[currentKey].length - 1] =
						`${obj[currentKey][obj[currentKey].length - 1]} ${cont}`.trim();
				}
			} else {
				obj[currentKey] = obj[currentKey] ? `${obj[currentKey]} ${cont}` : cont;
			}
		}
	}
	return obj;
}

function asArray(v) {
	if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
	if (typeof v === "string" && v.trim()) return [v.trim()];
	return [];
}

function asNum(v) {
	if (v === undefined || v === null || v === "") return null;
	const n = Number(String(v).replace(",", ".").trim());
	return Number.isFinite(n) ? n : null;
}

function asBool(v) {
	return v === true || String(v ?? "").trim().toLowerCase() === "true";
}

function cleanDate(v) {
	const s = String(v ?? "").trim();
	if (!s || s === "null") return "";
	const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
	if (iso) return iso[1];
	const ym = s.match(/^(\d{4}-\d{2})$/);
	if (ym) return ym[1];
	return "";
}

function inferSeriesAndVolume(title) {
	const clean = title.trim();
	if (/^(?:DC de Bolso|Marvel de Bolso|Grandes Heróis DC Os Novos 52)\b|-\s*Fac-Símile\b/i.test(clean)) {
		return { serie: "", volume: "" };
	}
	const energon = clean.match(/^Universo Energon\s+(\d+)\s*[|∣｜]/i);
	if (energon) {
		return { serie: "Universo Energon", volume: String(Number(energon[1])) };
	}
	const stripped = clean
		.replace(/\s*-\s*Capa Variante(?:\s+\d+)?$/i, "")
		.replace(/\s*\((?:Capa Exclusiva[^)]*|Tarot|JBC|de\s+\d+)\)\s*$/i, "")
		.replace(/\bVol\s+\.(\d+)/i, "Vol. $1")
		.trim();
	const patterns = [
		/^(.*?)\s*[-–—:]?\s*(?:vol\.?|volume|v\.?|edição|ed\.?|#)\s*(\d+(?:\s*[-–]\s*\d+)?)\s*$/i,
		/^(.*?)\s+Vol\.?\s*(\d+)\s*[-–—]\s+.+$/i,
		/^(.*?)\s+(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*$/,
	];
	for (const re of patterns) {
		const m = stripped.match(re);
		if (m && m[1].trim().length >= 2) {
			return {
				serie: m[1].replace(/[-–—:\s]+$/, "").trim(),
				volume: m[2].replace(/\s+/g, "").replace(/^0+(?=\d)/, ""),
			};
		}
	}
	return { serie: "", volume: "" };
}

function extractReadingLogs(body) {
	const logs = [];
	const re = /\[data::\s*([^\]]+)\]\s*\|\s*\[pagina::\s*([^\]]+)\](?:\s*\|\s*\[obs::\s*([^\]]*)\])?/gi;
	let m;
	while ((m = re.exec(body)) !== null) {
		const date = cleanDate(m[1]);
		const page = asNum(m[2]);
		const obs = (m[3] ?? "").trim();
		if (date || page !== null || obs) {
			logs.push({ date, page, obs });
		}
	}
	return logs;
}

function yamlScalar(v) {
	if (typeof v === "boolean" || typeof v === "number") return String(v);
	const s = String(v);
	if (/[:#[\]{},&*?|>!%@`"'\n]/.test(s) || /^\s|\s$/.test(s) || s === "") {
		return JSON.stringify(s);
	}
	return s;
}

function serializeYaml(obj) {
	const lines = ["---"];
	for (const [k, v] of Object.entries(obj)) {
		if (v === undefined || v === null || v === "") continue;
		if (Array.isArray(v)) {
			if (v.length === 0) continue;
			lines.push(`${k}:`);
			for (const item of v) {
				lines.push(`  - ${yamlScalar(item)}`);
			}
		} else {
			lines.push(`${k}: ${yamlScalar(v)}`);
		}
	}
	lines.push("---");
	return lines.join("\n");
}

function slugifyFile(name) {
	return name
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-zA-Z0-9._-]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "")
		.toLowerCase();
}

function parseSourceWork(filePath) {
	const raw = fs.readFileSync(filePath, "utf8");
	const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
	if (!m) return null;
	const fm = parseSimpleYaml(m[1]);
	const body = raw.slice(m[0].length);
	const basename = path.basename(filePath, ".md").trim();
	const tags = asArray(fm.tags);
	const universo = String(fm.Universo ?? "").trim();
	const tipoRaw = String(fm.Tipo ?? fm.Nexo ?? "").trim();

	let tipoObra = "HQ";
	if (
		stripAccents(tipoRaw) === "livro" ||
		stripAccents(universo) === "livro" ||
		tags.some((t) => stripAccents(t) === "livro")
	) {
		tipoObra = "Livro";
	} else if (tags.some((t) => stripAccents(t) === "manga")) {
		tipoObra = "Manga";
	}

	const rawPubs = asArray(fm.Editora).map(normPub).filter(Boolean);
	const imprints = rawPubs.filter((p) => IMPRINTS.has(p));
	const locals = rawPubs.filter((p) => !IMPRINTS.has(p));
	const editora = locals.length > 0 ? locals : rawPubs;
	const seloOriginal = locals.length > 0 ? imprints : [];

	const situacao = stripAccents(fm["Situação"]);
	const chegou = asBool(fm["Chegou"]);
	const emprestado = asBool(fm["Emprestado"]);
	const dataEntrega = cleanDate(fm["Data de Entrega"]);
	const ensacadoEm = cleanDate(fm["Colocado no saquinho"]);

	const slRaw = stripAccents(fm["Status de Leitura"]);
	let statusLeitura = "Não Iniciado";
	if (slRaw === "lido") statusLeitura = "Lido";
	else if (slRaw === "lendo") statusLeitura = "Lendo";
	else if (slRaw === "dropado" || slRaw === "abandonado") statusLeitura = "Abandonado";

	const arrived =
		chegou ||
		Boolean(dataEntrega) ||
		Boolean(ensacadoEm) ||
		statusLeitura === "Lido" ||
		statusLeitura === "Lendo";

	let posse = "Na Estante";
	if (situacao === "desejado") posse = "Wishlist";
	else if (arrived) posse = "Na Estante";
	else if (situacao === "pre venda" || situacao === "pre-venda") posse = "Pré-Venda";
	else if (situacao === "faturado" || situacao === "pendente") posse = "Em Trânsito";
	else if (emprestado && !chegou) posse = "Emprestado (Peguei)";
	else posse = "Na Estante";

	const paginas = asNum(fm["Páginas"]);
	const logs = extractReadingLogs(body).sort((a, b) => {
		const dateDiff = (b.date || "").localeCompare(a.date || "");
		if (dateDiff !== 0) return dateDiff;
		return (b.page ?? -1) - (a.page ?? -1);
	});
	const maxLoggedPage = logs.reduce((acc, l) => (l.page && l.page > acc ? l.page : acc), 0);
	const maxLoggedDate = logs.reduce((acc, l) => (l.date && l.date > acc ? l.date : acc), "");
	let paginaAtual = statusLeitura === "Lido" && paginas ? Math.round(paginas) : Math.round(maxLoggedPage);
	if (paginas && paginaAtual > paginas) paginaAtual = Math.round(paginas);
	const rawUltimaLeitura = cleanDate(fm["Última Leitura"]);
	const ultimaLeitura =
		maxLoggedDate && maxLoggedDate > rawUltimaLeitura ? maxLoggedDate : rawUltimaLeitura;

	const rawNota = asNum(fm["Avaliação"]);
	const nota =
		rawNota !== null && rawNota > 0
			? Math.round(Math.min(5, Math.max(0.5, rawNota)) * 2) / 2
			: null;

	const rawVezes = asNum(fm["Vezes que Li"]);
	const vezesLido =
		rawVezes !== null && rawVezes >= 0 ? Math.round(rawVezes) : statusLeitura === "Lido" ? 1 : 0;

	const colecoes = asArray(fm["Coleção"]);
	const { serie, volume } = inferSeriesAndVolume(basename, colecoes);
	const formato = normFmt(asArray(fm["Formato"])[0] ?? "");
	const valorPago = asNum(fm["valor"]);

	const autores = asArray(fm["Equipe Criativa Geral"]).map((s) => s.replace(/\s*\(Autor\)\s*/i, "").trim());
	const roteiro = asArray(fm["Roteiro"]);
	const arte = asArray(fm["Arte"]);
	const cores = asArray(fm["Cores"]);

	return {
		sourcePath: filePath,
		basename,
		tipoObra,
		serie,
		volume,
		colecoes,
		universo: universo && stripAccents(universo) !== "livro" ? universo : "",
		autores,
		roteiro,
		arte,
		cores,
		editora,
		seloOriginal,
		formato,
		paginas: paginas && paginas > 0 ? Math.round(paginas) : null,
		dataPublicacao: cleanDate(fm["Data de Publicação"]),
		posse,
		pegarEmPromocao: asBool(fm["Pegar em promoção"]),
		planejoPegarEm: cleanDate(fm["Planejo pegar em"]),
		assinatura: asBool(fm["Assinatura"]),
		valorPago: valorPago !== null && valorPago > 0 ? valorPago : null,
		dataCompra: cleanDate(fm["Processado em"]),
		dataEntrega,
		ensacadoEm,
		statusLeitura,
		paginaAtual,
		ultimaLeitura,
		vezesLido,
		nota,
		favorito: asBool(fm["Favorito"]),
		imagem: String(fm.imagem ?? "").trim(),
		logs,
	};
}

function selectPilotWorks(allWorks, limit) {
	const picked = [];
	const seen = new Set();
	const add = (w) => {
		if (!w || seen.has(w.sourcePath) || picked.length >= limit) return false;
		seen.add(w.sourcePath);
		picked.push(w);
		return true;
	};

	const pickMatching = (pred, max) => {
		let count = 0;
		for (const w of allWorks) {
			if (count >= max || picked.length >= limit) break;
			if (!seen.has(w.sourcePath) && pred(w)) {
				if (add(w)) count++;
			}
		}
	};

	// Diverse, realistic collector sample (~30 works)
	pickMatching((w) => w.statusLeitura === "Lendo", 4);
	pickMatching((w) => w.tipoObra === "Livro", 4);
	pickMatching((w) => w.posse === "Pré-Venda", 3);
	pickMatching((w) => w.posse === "Em Trânsito", 3);
	pickMatching((w) => w.posse === "Emprestado (Peguei)", 2);
	pickMatching((w) => w.serie === "Absolute Batman" || w.colecoes.includes("Universo Absolute"), 4);
	pickMatching((w) => w.tipoObra === "Manga" && (w.serie === "Berserk" || w.colecoes.includes("Berserk")), 3);
	pickMatching((w) => w.editora.includes("Pipoca & Nanquim"), 2);
	pickMatching((w) => w.seloOriginal.includes("Marvel") && w.statusLeitura === "Lido", 2);
	pickMatching((w) => w.posse === "Wishlist" && w.pegarEmPromocao, 2);
	pickMatching((w) => w.ensacadoEm !== "" && w.logs.length > 0, 2);
	pickMatching((w) => w.logs.length > 0 && w.favorito, limit);
	pickMatching(() => true, limit);

	return picked;
}

function resolveSourceImagePath(rawImage) {
	const cleaned = String(rawImage ?? "")
		.trim()
		.replace(/^!?\[\[|\]\]$/g, "")
		.split("|")[0]
		.trim();
	if (!cleaned || cleaned === "null") return null;

	const direct = path.join(sourceRoot, cleaned);
	if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;

	if (!path.extname(direct)) {
		for (const ext of [".webp", ".jpg", ".jpeg", ".png"]) {
			const candidate = `${direct}${ext}`;
			if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
				return candidate;
			}
		}
	}
	return null;
}

function collectExistingBasenames(dir) {
	const names = new Set();
	for (const f of walkMd(dir)) {
		names.add(path.basename(f, ".md").trim().toLowerCase());
	}
	return names;
}

function migrateWork(w, coversOutDir, existingWorkNames) {
	const folderMap = {
		HQ: "HQs",
		Manga: "Mangás",
		Livro: "Livros",
	};
	const sub = folderMap[w.tipoObra] ?? "HQs";
	const outDir = path.join(targetRoot, "Acervo", sub);
	const destMd = path.join(outDir, `${w.basename}.md`);
	const alreadyExists =
		fs.existsSync(destMd) || existingWorkNames.has(w.basename.trim().toLowerCase());

	if (alreadyExists && !overwriteExisting) {
		return { destMd, skipped: true, hasCover: false, logs: 0 };
	}

	fs.mkdirSync(outDir, { recursive: true });

	let coverRel = "";
	const srcImg = resolveSourceImagePath(w.imagem);
	if (srcImg) {
		fs.mkdirSync(coversOutDir, { recursive: true });
		const ext = path.extname(srcImg) || ".webp";
		const destName = `${slugifyFile(w.basename)}${ext.toLowerCase()}`;
		const destImg = path.join(coversOutDir, destName);
		if (!fs.existsSync(destImg)) {
			fs.copyFileSync(srcImg, destImg);
		}
		coverRel = `assets/covers/${destName}`;
	}

	const fmObj = {
		type: "obra",
		titulo: w.basename,
		tipo_obra: w.tipoObra,
		revisado: false,
		serie: w.serie,
		volume: w.volume,
		colecoes: w.colecoes,
		universo: w.universo,
		autores: w.autores,
		roteiro: w.roteiro,
		arte: w.arte,
		cores: w.cores,
		editora: w.editora,
		selo_original: w.seloOriginal,
		formato: w.formato,
		midia: "Física",
		paginas: w.paginas,
		data_publicacao: w.dataPublicacao,
		idioma_edicao: "PT-BR",
		posse: w.posse,
		pegar_em_promocao: w.pegarEmPromocao ? true : undefined,
		planejo_pegar_em: w.planejoPegarEm,
		assinatura: w.assinatura ? true : undefined,
		valor_pago: w.valorPago,
		data_compra: w.dataCompra,
		data_entrega: w.dataEntrega,
		ensacado_em: w.ensacadoEm,
		status_leitura: w.statusLeitura,
		pagina_atual: w.paginaAtual > 0 ? w.paginaAtual : undefined,
		ultima_leitura: w.ultimaLeitura,
		vezes_lido: w.vezesLido > 0 ? w.vezesLido : undefined,
		nota: w.nota,
		favorito: w.favorito ? true : undefined,
		caderno: w.logs.length > 0 ? true : undefined,
		cover: coverRel,
		tags: ["obra", w.tipoObra === "Manga" ? "manga" : w.tipoObra === "Livro" ? "livro" : "hq"],
	};

	const parts = [serializeYaml(fmObj), ""];
	if (w.logs.length > 0) {
		parts.push("## Diário de Leitura", "");
		for (const entry of w.logs) {
			const meta = [
				entry.date ? `**${entry.date}**` : "",
				entry.page !== null ? `pág. ${entry.page}` : "",
			]
				.filter(Boolean)
				.join(" · ");
			const text = entry.obs ? ` — ${entry.obs}` : "";
			parts.push(`- 📖 ${meta}${text}`);
		}
		parts.push("");
	}

	fs.writeFileSync(destMd, parts.join("\n"), "utf8");
	existingWorkNames.add(w.basename.trim().toLowerCase());
	return { destMd, skipped: false, hasCover: Boolean(coverRel), logs: w.logs.length };
}

function migrateSubscriptions(limit, coversOutDir) {
	const srcDir = path.join(sourceRoot, "Assinaturas");
	if (!fs.existsSync(srcDir)) return { migrated: 0, skipped: 0 };
	const files = fs
		.readdirSync(srcDir)
		.filter((f) => f.endsWith(".md"))
		.slice(0, limit);

	const outDir = path.join(targetRoot, "Assinaturas");
	fs.mkdirSync(outDir, { recursive: true });
	let migrated = 0;
	let skipped = 0;

	for (const f of files) {
		const destSubPath = path.join(outDir, f);
		if (fs.existsSync(destSubPath) && !overwriteExisting) {
			skipped++;
			continue;
		}
		const raw = fs.readFileSync(path.join(srcDir, f), "utf8");
		const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
		if (!m) continue;
		const fm = parseSimpleYaml(m[1]);
		const base = path.basename(f, ".md");

		let coverRel = "";
		const srcImg = resolveSourceImagePath(fm.imagem);
		if (srcImg) {
			fs.mkdirSync(coversOutDir, { recursive: true });
			const ext = path.extname(srcImg) || ".webp";
			const destName = `sub-${slugifyFile(base)}${ext.toLowerCase()}`;
			const destImg = path.join(coversOutDir, destName);
			if (!fs.existsSync(destImg)) fs.copyFileSync(srcImg, destImg);
			coverRel = `assets/covers/${destName}`;
		}

		const outFm = {
			type: "assinatura",
			titulo: String(fm["Título"] || base).trim(),
			editora: asArray(fm["Editora"]).map(normPub),
			status: String(fm["Status"] || "Ativa").trim(),
			envio: String(fm["Envio"] || "Mensal").trim(),
			parcelas: asNum(fm["Parcelas"]),
			valor_original: asNum(fm["Valor Original"]),
			desconto: String(fm["Desconto"] || "").trim(),
			valor_total: asNum(fm["Valor Total"]),
			valor_mensal: asNum(fm["Valor Mensal"]),
			inicio: cleanDate(fm["Início"]),
			inicio_pagamento: cleanDate(fm["Início Pagamento"]),
			fim_pagamento: cleanDate(fm["Fim Pagamento"]),
			status_pagamento: String(fm["Status Pagamento"] || "Em Pagamento").trim(),
			termino: cleanDate(fm["Término"]),
			volume_inicial: asNum(fm["Volume Inicial"]) ?? 1,
			volume_final: asNum(fm["Volume Final Contratado"]),
			volume_recebido: asNum(fm["Volume Atual Recebido"]) ?? 0,
			cover: coverRel,
			tags: ["assinatura"],
		};

		fs.writeFileSync(destSubPath, `${serializeYaml(outFm)}\n`, "utf8");
		migrated++;
	}
	return { migrated, skipped };
}

// Run
const acervoSrc = path.join(sourceRoot, "Acervo");
const allFiles = walkMd(acervoSrc);
const parsed = allFiles.map(parseSourceWork).filter(Boolean);
const selected = isAll ? parsed : selectPilotWorks(parsed, pilotLimit);

const coversOutDir = path.join(targetRoot, "assets", "covers");
const existingWorkNames = collectExistingBasenames(path.join(targetRoot, "Acervo"));
let migratedWorks = 0;
let skippedExistingWorks = 0;
let coversCopied = 0;
let logsMigrated = 0;
const byType = {};
const byPosse = {};

for (const w of selected) {
	const res = migrateWork(w, coversOutDir, existingWorkNames);
	if (res.skipped) {
		skippedExistingWorks++;
		continue;
	}
	migratedWorks++;
	if (res.hasCover) coversCopied++;
	if (res.logs > 0) logsMigrated++;
	byType[w.tipoObra] = (byType[w.tipoObra] || 0) + 1;
	byPosse[w.posse] = (byPosse[w.posse] || 0) + 1;
}

const subRes = migrateSubscriptions(isAll ? 999 : 5, coversOutDir);

console.log(
	JSON.stringify(
		{
			mode: isAll ? "all" : `pilot (${pilotLimit})`,
			overwriteExisting,
			sourceRoot,
			targetRoot,
			scannedSourceWorks: parsed.length,
			migratedWorks,
			skippedExistingWorks,
			migratedSubscriptions: subRes.migrated,
			skippedExistingSubscriptions: subRes.skipped,
			coversCopied,
			worksWithReadingLogs: logsMigrated,
			byType,
			byPosse,
		},
		null,
		2
	)
);
