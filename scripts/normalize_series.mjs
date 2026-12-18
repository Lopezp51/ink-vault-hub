import fs from "fs";
import path from "path";

const DEFAULT_VAULT = "D:\\Obsidian\\Ink Vault";
const args = process.argv.slice(2);
const applyChanges = args.includes("--apply");
const vaultIdx = args.indexOf("--vault");
const vaultRoot = vaultIdx >= 0 && args[vaultIdx + 1] ? args[vaultIdx + 1] : DEFAULT_VAULT;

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

function normKey(s) {
	return String(s ?? "")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[–—−]/g, "-")
		.replace(/[∣｜]/g, "|")
		.replace(/\s*-\s*/g, " - ")
		.replace(/\s+/g, " ")
		.toLowerCase()
		.trim();
}

function yamlScalar(v) {
	if (typeof v === "boolean" || typeof v === "number") return String(v);
	const s = String(v);
	if (/[:#[\]{},&*?|>!%@`"'\n]/.test(s) || /^\s|\s$/.test(s) || s === "") {
		return JSON.stringify(s);
	}
	return s;
}

function parseFmMap(fmText) {
	const obj = {};
	const lines = fmText.split(/\r?\n/);
	let currentKey = null;
	for (const line of lines) {
		const km = line.match(/^([^:\s][^:]*?)\s*:\s*(.*)$/);
		if (km && !line.startsWith(" ")) {
			currentKey = km[1].trim();
			const val = km[2].trim();
			if (val === "[]") obj[currentKey] = [];
			else if (val === "") obj[currentKey] = "";
			else obj[currentKey] = val.replace(/^["']|["']$/g, "");
		} else if (
			currentKey &&
			(obj[currentKey] === "" || Array.isArray(obj[currentKey])) &&
			/^\s*-\s+(.+)$/.test(line)
		) {
			const item = line.match(/^\s*-\s+(.+)$/)[1].trim().replace(/^["']|["']$/g, "");
			if (!Array.isArray(obj[currentKey])) obj[currentKey] = [];
			obj[currentKey].push(item);
		}
	}
	return obj;
}

function setOrDeleteScalar(fmText, key, value, insertAfterKeys = ["revisado", "tipo_obra", "titulo"]) {
	const re = new RegExp(`^${key}:.*$`, "m");
	if (value === undefined || value === null || value === "") {
		if (!re.test(fmText)) return fmText;
		return fmText.replace(new RegExp(`^${key}:.*(?:\\r?\\n)?`, "m"), "").replace(/\n{2,}/g, "\n").trimEnd();
	}
	const rendered = `${key}: ${yamlScalar(value)}`;
	if (re.test(fmText)) {
		return fmText.replace(re, rendered);
	}
	for (const anchor of insertAfterKeys) {
		const anchorRe = new RegExp(`^(${anchor}:.*)$`, "m");
		if (anchorRe.test(fmText)) {
			return fmText.replace(anchorRe, `$1\n${rendered}`);
		}
	}
	return `${fmText}\n${rendered}`;
}

function ensureCollectionItems(fmText, itemsToAdd) {
	const cleanToAdd = itemsToAdd.map((s) => s.trim()).filter(Boolean);
	if (cleanToAdd.length === 0) return fmText;

	const lines = fmText.split(/\r?\n/);
	const colIdx = lines.findIndex((l) => /^colecoes\s*:/.test(l));
	if (colIdx >= 0) {
		let endIdx = colIdx + 1;
		const existing = [];
		while (endIdx < lines.length && /^\s*-\s+/.test(lines[endIdx])) {
			existing.push(lines[endIdx].replace(/^\s*-\s+/, "").trim().replace(/^["']|["']$/g, ""));
			endIdx++;
		}
		const existingKeys = new Set(existing.map(normKey));
		const additions = [];
		for (const item of cleanToAdd) {
			if (!existingKeys.has(normKey(item))) {
				existingKeys.add(normKey(item));
				additions.push(`  - ${yamlScalar(item)}`);
			}
		}
		if (additions.length === 0) return fmText;
		lines.splice(endIdx, 0, ...additions);
		return lines.join("\n");
	}

	const block = ["colecoes:", ...cleanToAdd.map((i) => `  - ${yamlScalar(i)}`)].join("\n");
	const anchorRe = /^(volume:|serie:|revisado:|tipo_obra:).*$/m;
	if (anchorRe.test(fmText)) {
		return fmText.replace(anchorRe, (match) => `${match}\n${block}`);
	}
	return `${fmText}\n${block}`;
}

const ANTHOLOGY_PREFIX_RE =
	/^(?:DC de Bolso|Marvel de Bolso|Grandes Heróis DC Os Novos 52)\b|-\s*Fac-Símile\b/i;

const CANONICAL_SERIES_NAMES = new Map([
	["jojo's bizarre adventure - parte 7 - steel ball run", "Jojo's Bizarre Adventure – Parte 7 – Steel Ball Run"],
	["a saga da mulher-maravilha", "A Saga da Mulher-Maravilha"],
	["liga da justica sem limites (2025)", "Liga da Justiça Sem Limites (2025)"],
	["frieren e a jornada para o alem", "Frieren e a Jornada para o Além"],
]);

const CROSSOVER_VARIANT_ONESHOT_RE =
	/^(?:Batman e Deadpool|Homem-Aranha[∕/]Superman|Superman[∕/]Homem-Aranha)\s*-\s*Capa Variante(?:\s+\d+)?$/i;

function computeTargetMetadata(title, curFm) {
	const curSerie = String(curFm.serie ?? "").trim();
	const curVol = String(curFm.volume ?? "").trim();
	const curTotal = curFm.total_volumes_serie ? Number(curFm.total_volumes_serie) : null;
	const curVariant = String(curFm.capa_variante ?? "").toLowerCase() === "true";

	let serie = curSerie;
	let volume = curVol;
	let totalVolumes = curTotal;
	let capaVariante = curVariant;
	const addCollections = [];
	let reason = "";

	// 1. Anthology lines & Fac-Símile -> never a numbered series
	if (ANTHOLOGY_PREFIX_RE.test(title)) {
		if (serie || volume) {
			serie = "";
			volume = "";
			reason = "anthology-or-facsimile";
		}
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 2. Crossover variant one-shots (e.g. "Batman e Deadpool - Capa Variante 3")
	if (CROSSOVER_VARIANT_ONESHOT_RE.test(title)) {
		serie = "";
		volume = "";
		capaVariante = true;
		reason = "crossover-variant-oneshot";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 3. Universo Energon (single numbered series 1..11 + sub-title in colecoes)
	const energonMatch = title.match(/^Universo Energon\s+(\d+)\s*[|∣｜]\s*(.+)$/i);
	if (energonMatch) {
		serie = "Universo Energon";
		volume = String(Number(energonMatch[1]));
		const subRaw = energonMatch[2].trim();
		const subClean = subRaw
			.replace(/\s+(?:Vol\.?\s*\d+|\d+)\s*(?:[-–—].*)?$/i, "")
			.replace(/\s*[-–—].*$/, "")
			.trim();
		addCollections.push("Universo Energon");
		if (subClean) addCollections.push(subClean);
		reason = "energon-unified";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 4. Crise Nas Infinitas Terras Vol. 01..10
	const criseMatch = title.match(/^Crise Nas Infinitas Terras\s+Vol\.?\s*(\d+)\b/i);
	if (criseMatch) {
		serie = "Crise Nas Infinitas Terras";
		volume = String(Number(criseMatch[1]));
		reason = "crise-unified";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 5. Thorgal - Série Clássica (Vol. 3 de 4)
	const thorgalMatch = title.match(
		/^Thorgal\s*[-–—|∣｜]\s*Série Clássica\s*(?:\(Vol\.?\s*(\d+)\s+de\s+(\d+)\)|Vol\.?\s*(\d+))/i
	);
	if (thorgalMatch) {
		serie = "Thorgal - Série Clássica";
		volume = String(Number(thorgalMatch[1] || thorgalMatch[3]));
		if (thorgalMatch[2]) totalVolumes = Number(thorgalMatch[2]);
		reason = "thorgal-unified";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 6. Mulher-Maravilha 50 - Estado Futuro 1 de 2 / 2 de 2
	const efMatch = title.match(/^Mulher-Maravilha\s+50\s*-\s*Estado Futuro\s+(\d+)\s+de\s+(\d+)$/i);
	if (efMatch) {
		serie = "Mulher-Maravilha - Estado Futuro";
		volume = String(Number(efMatch[1]));
		totalVolumes = Number(efMatch[2]);
		reason = "estado-futuro-unified";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 7. LJA e Vingadores 01..04 (including Capa Variante)
	const ljaMatch = title.match(/^LJA e Vingadores\s+(\d+)(?:\s*-\s*(Capa Variante.*))?$/i);
	if (ljaMatch) {
		serie = "LJA e Vingadores";
		volume = String(Number(ljaMatch[1]));
		totalVolumes = 4;
		if (ljaMatch[2]) capaVariante = true;
		reason = "lja-vingadores-unified";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 8. Miniseries "(de N)" suffix e.g. "Batman & Coringa Dupla Letal 01 (de 3)"
	const ofNMatch = title.match(/^(.*?)\s+(\d+)\s*\(de\s+(\d+)\)\s*$/i);
	if (ofNMatch && ofNMatch[1].trim().length >= 3) {
		serie = ofNMatch[1].trim();
		volume = String(Number(ofNMatch[2]));
		totalVolumes = Number(ofNMatch[3]);
		reason = "miniseries-de-n";
		return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
	}

	// 9. Variant covers / special edition suffixes after volume number:
	// e.g. "Absolute Batman 01 - Capa Variante", "Absolute Mulher-Maravilha 01 (Capa Exclusiva CCXP 2025)",
	// "Berserk Vol. 42 (Tarot)", "Akira - Vol. 1 (JBC)", "Vagabond Vol .01"
	const isVariantTitle = /\bCapa Variante\b|\(Capa Exclusiva\b/i.test(title);
	if (isVariantTitle) capaVariante = true;

	const strippedForVol = title
		.replace(/\s*-\s*Capa Variante(?:\s+\d+)?$/i, "")
		.replace(/\s*\((?:Capa Exclusiva[^)]*|Tarot|JBC)\)\s*$/i, "")
		.replace(/\bVol\s+\.(\d+)/i, "Vol. $1")
		.trim();

	if (strippedForVol !== title) {
		const m =
			strippedForVol.match(/^(.*?)\s*[-–—:]?\s*(?:vol\.?|volume|v\.?|#)\s*(\d+(?:\s*[-–]\s*\d+)?)\s*$/i) ||
			strippedForVol.match(/^(.*?)\s+(\d{1,3})\s*$/);
		if (m && m[1].trim().length >= 2) {
			serie = m[1].replace(/[-–—:\s]+$/, "").trim();
			volume = m[2].replace(/\s+/g, "").replace(/^0+(?=\d)/, "");
			reason = isVariantTitle ? "variant-cover-base-series" : "suffix-stripped-volume";
		}
	}

	// 10. Book / comic series with subtitle after "Vol. X -" (e.g. "Filhos do Éden Vol. 1 - Herdeiros...")
	if (!serie || !volume) {
		const subVolMatch = title.match(/^(.*?)\s+Vol\.?\s*(\d+)\s*[-–—]\s+.+$/i);
		if (subVolMatch && subVolMatch[1].trim().length >= 3) {
			serie = subVolMatch[1].replace(/[-–—:\s]+$/, "").trim();
			volume = String(Number(subVolMatch[2]));
			reason = "subtitle-after-vol";
		}
	}

	// 11. Canonicalize known dash/casing variants
	if (serie) {
		const canonical = CANONICAL_SERIES_NAMES.get(normKey(serie));
		if (canonical && canonical !== serie) {
			serie = canonical;
			reason = reason || "canonical-dash-or-case";
		}
	}

	return { serie, volume, totalVolumes, capaVariante, addCollections, reason };
}

// Pass 1: Read all files and compute primary transformations
const acervoDir = path.join(vaultRoot, "Acervo");
const files = walkMd(acervoDir);
const records = [];

for (const filePath of files) {
	const raw = fs.readFileSync(filePath, "utf8");
	const m = raw.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
	if (!m) continue;
	const fm = parseFmMap(m[2]);
	const title = path.basename(filePath, ".md").trim();
	const next = computeTargetMetadata(title, fm);
	records.push({ filePath, raw, match: m, fm, title, next });
}

// Pass 2: Count works per resulting series key so we detect standalone one-shots without volume
const seriesCounts = new Map();
for (const r of records) {
	if (!r.next.serie) continue;
	const k = normKey(r.next.serie);
	seriesCounts.set(k, (seriesCounts.get(k) ?? 0) + 1);
}

const changes = [];

for (const r of records) {
	// If a work has a `serie`, NO `volume`, NO `totalVolumes > 1`, and is the ONLY work in that series,
	// it is a standalone collected edition / one-shot that inherited `Coleção` — clear `serie`!
	if (
		r.next.serie &&
		!r.next.volume &&
		!(r.next.totalVolumes && r.next.totalVolumes > 1) &&
		(seriesCounts.get(normKey(r.next.serie)) ?? 0) === 1
	) {
		r.next.serie = "";
		r.next.reason = r.next.reason || "standalone-oneshot-clear-serie";
	}

	const curSerie = String(r.fm.serie ?? "").trim();
	const curVol = String(r.fm.volume ?? "").trim();
	const curTotal = r.fm.total_volumes_serie ? Number(r.fm.total_volumes_serie) : null;
	const curVariant = String(r.fm.capa_variante ?? "").toLowerCase() === "true";

	const serieChanged = r.next.serie !== curSerie;
	const volChanged = r.next.volume !== curVol;
	const totalChanged = r.next.totalVolumes !== curTotal && r.next.totalVolumes !== null;
	const variantChanged = r.next.capaVariante !== curVariant && r.next.capaVariante === true;
	const colChanged = r.next.addCollections.length > 0;

	if (!serieChanged && !volChanged && !totalChanged && !variantChanged && !colChanged) {
		continue;
	}

	let fmText = r.match[2];
	if (serieChanged) fmText = setOrDeleteScalar(fmText, "serie", r.next.serie, ["revisado", "tipo_obra", "titulo"]);
	if (volChanged) fmText = setOrDeleteScalar(fmText, "volume", r.next.volume, ["serie", "revisado", "tipo_obra"]);
	if (totalChanged) {
		fmText = setOrDeleteScalar(fmText, "total_volumes_serie", r.next.totalVolumes, ["volume", "serie"]);
	}
	if (variantChanged) {
		fmText = setOrDeleteScalar(fmText, "capa_variante", true, ["cover", "caderno", "favorito"]);
	}
	if (colChanged) {
		fmText = ensureCollectionItems(fmText, r.next.addCollections);
	}

	if (fmText === r.match[2]) continue;

	changes.push({
		title: r.title,
		reason: r.next.reason,
		before: { serie: curSerie, volume: curVol, total: curTotal, capaVariante: curVariant },
		after: {
			serie: r.next.serie,
			volume: r.next.volume,
			total: r.next.totalVolumes,
			capaVariante: r.next.capaVariante,
			addedCollections: r.next.addCollections,
		},
	});

	if (applyChanges) {
		const updated = r.match[1] + fmText + r.match[3] + r.raw.slice(r.match[0].length);
		fs.writeFileSync(r.filePath, updated, "utf8");
	}
}

const byReason = {};
for (const c of changes) {
	byReason[c.reason || "other"] = (byReason[c.reason || "other"] || 0) + 1;
}

console.log(
	JSON.stringify(
		{
			mode: applyChanges ? "APPLY" : "DRY-RUN",
			totalScanned: records.length,
			totalChanges: changes.length,
			byReason,
			sampleChanges: changes,
		},
		null,
		2
	)
);
