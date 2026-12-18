import type {
	CanonicalWorkType,
	OwnershipStatus,
	ReadingStatus,
	WorkTypeId,
} from "../types/work";

export interface WorkTypeDef {
	id: WorkTypeId;
	canonical: CanonicalWorkType | null;
	folderName: string;
	color: string;
}

export const WORK_TYPES: ReadonlyArray<WorkTypeDef> = [
	{ id: "all", canonical: null, folderName: "", color: "#c88a5a" },
	{ id: "hq", canonical: "HQ", folderName: "HQs", color: "#2d7ff9" },
	{ id: "manga", canonical: "Manga", folderName: "Mangás", color: "#c056d8" },
	{ id: "livro", canonical: "Livro", folderName: "Livros", color: "#d99b38" },
	{ id: "light-novel", canonical: "Light Novel", folderName: "Light Novels", color: "#ec6ba5" },
	{ id: "graphic-novel", canonical: "Graphic Novel", folderName: "Graphic Novels", color: "#2bb5a0" },
	{ id: "artbook", canonical: "Artbook", folderName: "Artbooks", color: "#e8684a" },
];

export const OWNERSHIP_STATUSES: ReadonlyArray<OwnershipStatus> = [
	"Na Estante",
	"Em Trânsito",
	"Pré-Venda",
	"Wishlist",
	"Emprestado (Peguei)",
	"Emprestado (Emprestei)",
	"Vendido",
];

export const READING_STATUSES: ReadonlyArray<ReadingStatus> = [
	"Lendo",
	"Não Iniciado",
	"Lido",
	"Relendo",
	"Pausado",
	"Abandonado",
];

export const WORK_FORMATS: ReadonlyArray<string> = [
	"Grampo",
	"Capa Cartão",
	"Capa Dura",
	"Tankobon",
	"Kanzenban",
	"Omnibus",
	"Edição de Luxo",
	"Brochura",
	"Pocket",
	"E-book",
	"Audiobook",
];

export const READING_STATUS_COLORS: Record<ReadingStatus, string> = {
	Lendo: "#38bdf8",
	"Não Iniciado": "#94a3b8",
	Lido: "#22c55e",
	Relendo: "#a78bfa",
	Pausado: "#f59e0b",
	Abandonado: "#ef4444",
};

export const OWNERSHIP_STATUS_COLORS: Record<OwnershipStatus, string> = {
	"Na Estante": "#22c55e",
	"Em Trânsito": "#ec4899",
	"Pré-Venda": "#a855f7",
	Wishlist: "#f59e0b",
	"Emprestado (Peguei)": "#14b8a6",
	"Emprestado (Emprestei)": "#f97316",
	Vendido: "#64748b",
};

const PUBLISHER_ALIASES: Record<string, string> = {
	"dc comics": "DC",
	dc: "DC",
	"marvel comics": "Marvel",
	marvel: "Marvel",
	"panini comics": "Panini",
	"panini brasil": "Panini",
	panini: "Panini",
	"editora jbc": "JBC",
	jbc: "JBC",
	"pipoca e nanquim": "Pipoca & Nanquim",
	"pipoca & nanquim": "Pipoca & Nanquim",
	darkside: "DarkSide",
	"darkside books": "DarkSide",
	newpop: "NewPOP",
	"new pop": "NewPOP",
	"image comics": "Image",
	image: "Image",
	skybound: "Skybound",
	vertigo: "Vertigo",
	"dark horse": "Dark Horse",
	"dark horse comics": "Dark Horse",
	devir: "Devir",
	conrad: "Conrad",
	"comix zone": "Comix Zone",
	"viz media": "VIZ Media",
	"companhia das letras": "Companhia das Letras",
	"intrinseca": "Intrínseca",
	"intrínseca": "Intrínseca",
	arqueiro: "Arqueiro",
	rocco: "Rocco",
	aleph: "Aleph",
	suma: "Suma",
	record: "Record",
};

const FORMAT_ALIASES: Record<string, string> = {
	"capa dura": "Capa Dura",
	"capa cartao": "Capa Cartão",
	"capa cartão": "Capa Cartão",
	"edicoes de luxo": "Edição de Luxo",
	"edições de luxo": "Edição de Luxo",
	"edicao de luxo": "Edição de Luxo",
	"edição de luxo": "Edição de Luxo",
	tankobon: "Tankobon",
	tanko: "Tankobon",
	kanzenban: "Kanzenban",
	grampo: "Grampo",
	omnibus: "Omnibus",
	brochura: "Brochura",
	paperback: "Brochura",
	hardcover: "Capa Dura",
	ebook: "E-book",
	"e-book": "E-book",
	kindle: "E-book",
	audiobook: "Audiobook",
	pocket: "Pocket",
};

export const KNOWN_ORIGINAL_IMPRINTS = new Set<string>([
	"DC",
	"Marvel",
	"Image",
	"Skybound",
	"Vertigo",
	"Dark Horse",
	"IDW",
	"Boom! Studios",
	"Dynamite",
	"Valiant",
	"Shueisha",
	"Kodansha",
	"Shogakukan",
	"Kadokawa",
	"Square Enix",
	"Hakusensha",
]);

function stripAccents(str: string): string {
	return str
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim();
}

export function normalizePublisherName(raw: string): string {
	const cleaned = raw.trim();
	if (!cleaned) return "";
	const key = stripAccents(cleaned);
	return PUBLISHER_ALIASES[key] ?? cleaned;
}

export function normalizeFormatName(raw: string): string {
	const cleaned = raw.trim();
	if (!cleaned) return "";
	const key = stripAccents(cleaned);
	return FORMAT_ALIASES[key] ?? cleaned;
}

export function normalizeWorkType(
	raw: unknown,
	tags: string[] = [],
	universe = ""
): CanonicalWorkType {
	const s = typeof raw === "string" ? stripAccents(raw) : "";
	if (s === "manga" || s === "mangas") return "Manga";
	if (s === "livro" || s === "livros" || s === "book" || s === "novel") return "Livro";
	if (s === "light novel" || s === "light-novel" || s === "ln") return "Light Novel";
	if (s === "graphic novel" || s === "graphic-novel" || s === "gn") return "Graphic Novel";
	if (s === "artbook" || s === "art book") return "Artbook";
	if (s === "hq" || s === "hqs" || s === "quadrinho" || s === "comic" || s === "comics") {
		return "HQ";
	}

	const normUni = stripAccents(universe);
	if (normUni === "livro" || normUni === "book") return "Livro";

	const normTags = tags.map(stripAccents);
	if (normTags.some((t) => t === "livro" || t === "livros" || t === "book")) return "Livro";
	if (normTags.some((t) => t === "light-novel" || t === "light novel")) return "Light Novel";
	if (normTags.some((t) => t === "graphic-novel" || t === "graphic novel")) return "Graphic Novel";
	if (normTags.some((t) => t === "artbook")) return "Artbook";
	if (normTags.some((t) => t === "manga" || t === "mangas")) return "Manga";
	return "HQ";
}

export function workTypeToId(type: CanonicalWorkType): Exclude<WorkTypeId, "all"> {
	switch (type) {
		case "HQ":
			return "hq";
		case "Manga":
			return "manga";
		case "Livro":
			return "livro";
		case "Light Novel":
			return "light-novel";
		case "Graphic Novel":
			return "graphic-novel";
		case "Artbook":
			return "artbook";
	}
}

export function workTypeToFolderName(type: CanonicalWorkType): string {
	return WORK_TYPES.find((w) => w.canonical === type)?.folderName || "HQs";
}

export function normalizeOwnershipStatus(
	raw: unknown,
	chegou?: unknown,
	emprestado?: unknown
): OwnershipStatus {
	const emp =
		emprestado === true ||
		(typeof emprestado === "string" && emprestado.trim().toLowerCase() === "true");
	const s = typeof raw === "string" ? stripAccents(raw) : "";

	if (s === "na estante" || s === "finalizado" || s === "owned" || s === "delivered") {
		if (emp && chegou === false) return "Emprestado (Peguei)";
		return "Na Estante";
	}
	if (s === "em transito" || s === "faturado" || s === "enviado" || s === "pendente" || s === "in transit") {
		return "Em Trânsito";
	}
	if (s === "pre-venda" || s === "pre venda" || s === "preorder" || s === "pre-order") {
		return "Pré-Venda";
	}
	if (s === "wishlist" || s === "desejado") {
		return "Wishlist";
	}
	if (s === "emprestado (peguei)" || s === "borrowed") return "Emprestado (Peguei)";
	if (s === "emprestado (emprestei)" || s === "lent") return "Emprestado (Emprestei)";
	if (s === "vendido" || s === "doado" || s === "sold") return "Vendido";

	if (emp) return "Emprestado (Peguei)";
	if (chegou === true || String(chegou).toLowerCase() === "true") return "Na Estante";
	return "Na Estante";
}

export function normalizeReadingStatus(raw: unknown): ReadingStatus {
	const s = typeof raw === "string" ? stripAccents(raw) : "";
	if (s === "lendo" || s === "reading") return "Lendo";
	if (s === "lido" || s === "concluido" || s === "completed" || s === "read") return "Lido";
	if (s === "relendo" || s === "rereading") return "Relendo";
	if (s === "pausado" || s === "on hold" || s === "paused") return "Pausado";
	if (s === "abandonado" || s === "dropado" || s === "dropped") return "Abandonado";
	return "Não Iniciado";
}

/**
 * Extracts a numeric volume (or first volume of a range like "1-3") from a volume string.
 */
export function parseVolumeNumber(volume: string | number | null | undefined): number | null {
	if (typeof volume === "number" && Number.isFinite(volume) && volume > 0) return volume;
	if (typeof volume !== "string") return null;
	const m = volume.trim().match(/(\d+(?:\.\d+)?)/);
	if (!m) return null;
	const n = Number(m[1]);
	return Number.isFinite(n) ? n : null;
}

/**
 * Best-effort extraction of series name and volume number from a title like
 * "Berserk Vol. 01", "Absolute Batman 03", "JoJo's Bizarre Adventure - Parte 7 Vol. 02".
 */
export function inferSeriesAndVolume(
	title: string,
	collections: string[] = []
): { serie: string; volume: string } {
	const clean = title.trim();
	const patterns: RegExp[] = [
		/^(.*?)\s*[-–—:]?\s*(?:vol\.?|volume|v\.?|edição|ed\.?|#)\s*(\d+(?:\s*[-–]\s*\d+)?)\s*$/i,
		/^(.*?)\s+(\d{1,3}(?:\s*[-–]\s*\d{1,3})?)\s*$/,
	];

	for (const re of patterns) {
		const m = clean.match(re);
		if (m && m[1].trim().length >= 2) {
			const base = m[1].replace(/[-–—:\s]+$/, "").trim();
			const volRaw = m[2].replace(/\s+/g, "");
			const volClean = volRaw.replace(/^0+(?=\d)/, "");
			return { serie: base, volume: volClean };
		}
	}

	if (collections.length === 1) {
		return { serie: collections[0], volume: "" };
	}

	return { serie: "", volume: "" };
}
