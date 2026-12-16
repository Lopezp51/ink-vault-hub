import type { ResolvedLocale } from "../i18n/types";

export interface QuoteEntry {
	text: string;
	page: number | null;
	speaker: string;
	rawLine: string;
}

export interface WorkNotebookData {
	quotes: QuoteEntry[];
	review: string;
}

const QUOTES_HEADING_RE = /^##\s+(Citações Marcantes|Notable Quotes|Citações)\s*$/i;
const REVIEW_HEADING_RE = /^##\s+(Resenha|Review)\s*$/i;
const ANY_H2_RE = /^##\s+/;

function splitFrontmatterAndBody(markdown: string): { fm: string; body: string } {
	const m = markdown.match(/^(---\r?\n[\s\S]*?\r?\n---\r?\n?)/);
	if (m) {
		return { fm: m[1], body: markdown.slice(m[1].length) };
	}
	return { fm: "", body: markdown };
}

function findH2SectionRange(
	lines: string[],
	headingRe: RegExp
): { start: number; end: number } | null {
	let start = -1;
	for (let i = 0; i < lines.length; i++) {
		if (headingRe.test(lines[i].trim())) {
			start = i;
			break;
		}
	}
	if (start === -1) return null;
	let end = lines.length;
	for (let i = start + 1; i < lines.length; i++) {
		if (ANY_H2_RE.test(lines[i].trim())) {
			end = i;
			break;
		}
	}
	return { start, end };
}

export function parseQuotes(markdown: string): QuoteEntry[] {
	const { body } = splitFrontmatterAndBody(markdown);
	const lines = body.split(/\r?\n/);
	const range = findH2SectionRange(lines, QUOTES_HEADING_RE);
	const slice = range ? lines.slice(range.start + 1, range.end) : lines;

	const quotes: QuoteEntry[] = [];
	for (const line of slice) {
		const trimmed = line.trim();
		if (!trimmed) continue;

		// Canonical Ink Vault Hub quote bullet: - 💬 *"Texto"* — pág. 42 · **Diana**
		const m = trimmed.match(/^-\s*💬\s*\*?"([^"]+)"\*?(?:\s*[—–-]\s*(.*))?$/);
		if (m) {
			const text = m[1].trim();
			const tail = (m[2] ?? "").trim();
			let page: number | null = null;
			let speaker = "";

			if (tail) {
				const parts = tail.split(/\s*·\s*/);
				for (const p of parts) {
					const pgMatch = p.match(/^(?:p[aá]g\.?|p\.?)\s*(\d+)$/i);
					if (pgMatch) {
						page = Number(pgMatch[1]);
					} else {
						const cleaned = p.replace(/^\*\*|\*\*$/g, "").trim();
						if (cleaned) speaker = cleaned;
					}
				}
			}

			quotes.push({ text, page, speaker, rawLine: line });
			continue;
		}

		// Also gracefully read standard Markdown blockquotes inside ## Citações Marcantes
		if (range && trimmed.startsWith(">")) {
			const content = trimmed.replace(/^>\s*/, "").trim();
			if (content) {
				quotes.push({ text: content, page: null, speaker: "", rawLine: line });
			}
		}
	}
	return quotes;
}

export function formatQuoteBullet(
	entry: { text: string; page: number | null; speaker: string },
	locale: ResolvedLocale = "pt-BR"
): string {
	const cleanText = entry.text.replace(/\r?\n+/g, " ").replace(/"/g, "'").trim();
	const meta: string[] = [];
	if (entry.page !== null && Number.isFinite(entry.page) && entry.page > 0) {
		meta.push(`${locale === "en" ? "p." : "pág."} ${Math.round(entry.page)}`);
	}
	if (entry.speaker.trim()) {
		meta.push(`**${entry.speaker.trim()}**`);
	}
	const tail = meta.length > 0 ? ` — ${meta.join(" · ")}` : "";
	return `- 💬 *"${cleanText}"*${tail}`;
}

export function appendQuoteEntry(
	markdown: string,
	entry: { text: string; page: number | null; speaker: string },
	locale: ResolvedLocale = "pt-BR"
): string {
	const bullet = formatQuoteBullet(entry, locale);
	const { fm, body } = splitFrontmatterAndBody(markdown);
	const lines = body.split(/\r?\n/);
	const range = findH2SectionRange(lines, QUOTES_HEADING_RE);

	if (range) {
		let insertAt = range.start + 1;
		while (insertAt < range.end && lines[insertAt].trim() === "") {
			insertAt++;
		}
		lines.splice(insertAt, 0, bullet);
		return fm + lines.join("\n");
	}

	const heading = locale === "en" ? "## Notable Quotes" : "## Citações Marcantes";
	const trimmedBody = body.replace(/\s+$/, "");
	const sep = trimmedBody ? "\n\n" : "\n";
	return `${fm}${trimmedBody}${sep}${heading}\n\n${bullet}\n`;
}

export function removeQuoteLine(markdown: string, rawLine: string): string {
	const lines = markdown.split(/\r?\n/);
	const idx = lines.findIndex((l) => l === rawLine || l.trim() === rawLine.trim());
	if (idx === -1) return markdown;
	lines.splice(idx, 1);
	return lines.join("\n");
}

export function parseReviewSection(markdown: string): string {
	const { body } = splitFrontmatterAndBody(markdown);
	const lines = body.split(/\r?\n/);
	const range = findH2SectionRange(lines, REVIEW_HEADING_RE);
	if (!range) return "";
	return lines
		.slice(range.start + 1, range.end)
		.join("\n")
		.trim();
}

export function upsertReviewSection(
	markdown: string,
	reviewText: string,
	locale: ResolvedLocale = "pt-BR"
): string {
	const clean = reviewText.trim();
	const { fm, body } = splitFrontmatterAndBody(markdown);
	const lines = body.split(/\r?\n/);
	const range = findH2SectionRange(lines, REVIEW_HEADING_RE);

	if (range) {
		const headingLine = lines[range.start];
		const replacement = clean ? [headingLine, "", clean, ""] : [];
		lines.splice(range.start, range.end - range.start, ...replacement);
		return fm + lines.join("\n").replace(/\n{3,}/g, "\n\n");
	}

	if (!clean) return markdown;
	const heading = locale === "en" ? "## Review" : "## Resenha";
	const trimmedBody = body.replace(/\s+$/, "");
	const sep = trimmedBody ? "\n\n" : "\n";
	return `${fm}${trimmedBody}${sep}${heading}\n\n${clean}\n`;
}

export function parseWorkNotebook(markdown: string): WorkNotebookData {
	return {
		quotes: parseQuotes(markdown),
		review: parseReviewSection(markdown),
	};
}
