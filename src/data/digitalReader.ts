export type DigitalFormatLabel = "PDF" | "CBZ" | "CBR" | "EPUB" | "FILE";

export function detectDigitalFormat(rawPath: string): DigitalFormatLabel {
	const cleaned = rawPath.trim().toLowerCase().replace(/^file:\/\//i, "");
	if (cleaned.endsWith(".pdf")) return "PDF";
	if (cleaned.endsWith(".cbz")) return "CBZ";
	if (cleaned.endsWith(".cbr")) return "CBR";
	if (cleaned.endsWith(".epub")) return "EPUB";
	return "FILE";
}

export function stripDigitalWikilink(raw: string): string {
	return raw
		.trim()
		.replace(/^!\[\[/, "")
		.replace(/^\[\[/, "")
		.replace(/\]\]$/, "")
		.split("|")[0]
		.trim();
}
