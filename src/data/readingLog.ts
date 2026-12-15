import type { ResolvedLocale } from "../i18n/types";

export interface ReadingLogEntry {
	date: string;
	page: number | null;
	obs: string;
	rawLine: string;
}

const DIARY_HEADING_RE = /^##\s+(Diário de Leitura|Reading Log|Histórico de leitura)\s*$/im;

function cleanDate(raw: string): string {
	const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
	return m ? m[1] : raw.trim();
}

/**
 * Returns today's date in YYYY-MM-DD using the user's LOCAL timezone
 * (avoids UTC rollover jumping to tomorrow after 21:00 BRT).
 */
export function getLocalTodayIso(now: Date = new Date()): string {
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

/**
 * Sorts reading log entries newest-first:
 * 1) Date descending (YYYY-MM-DD)
 * 2) Page descending (tie-breaker on the same day)
 */
export function sortReadingLogDesc(entries: ReadingLogEntry[]): ReadingLogEntry[] {
	return [...entries].sort((a, b) => {
		const dateDiff = (b.date || "").localeCompare(a.date || "");
		if (dateDiff !== 0) return dateDiff;
		return (b.page ?? -1) - (a.page ?? -1);
	});
}

/**
 * Returns the newest ISO date across an existing frontmatter date and all reading logs.
 */
export function getLatestReadingDate(
	frontmatterDate: string | undefined | null,
	entries: ReadonlyArray<Pick<ReadingLogEntry, "date">>
): string {
	let latest = cleanDate(frontmatterDate ?? "");
	for (const e of entries) {
		const d = cleanDate(e.date);
		if (d && d > latest) latest = d;
	}
	return latest;
}

/**
 * Extracts reading log entries from a note's markdown body and returns them sorted newest-first.
 * Supports both clean Ink Vault Hub bullets (`- 📖 **YYYY-MM-DD** · pág. 48 — ...`)
 * and legacy Dataview inline fields (`[data:: ...] | [pagina:: ...] | [obs:: ...]`).
 */
export function parseReadingLog(markdown: string): ReadingLogEntry[] {
	const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
	const entries: ReadingLogEntry[] = [];
	const lines = body.split(/\r?\n/);

	for (const line of lines) {
		const trimmed = line.trim();
		if (!trimmed) continue;

		// Format 1: Clean Ink Vault Hub bullet
		// - 📖 **2026-07-18** · pág. 48 — Comentário...
		const cleanMatch = trimmed.match(
			/^-\s*(?:📖\s*)?\*\*([^*]+)\*\*(?:\s*·\s*(?:pág\.?|p\.?|pg\.?)\s*(\d+))?(?:\s*[—–-]\s*(.+))?$/i
		);
		if (cleanMatch) {
			entries.push({
				date: cleanDate(cleanMatch[1]),
				page: cleanMatch[2] ? Number(cleanMatch[2]) : null,
				obs: (cleanMatch[3] ?? "").trim(),
				rawLine: line,
			});
			continue;
		}

		// Format 2: Page-only clean bullet without date
		const pageOnlyMatch = trimmed.match(
			/^-\s*📖\s*(?:pág\.?|p\.?|pg\.?)\s*(\d+)(?:\s*[—–-]\s*(.+))?$/i
		);
		if (pageOnlyMatch) {
			entries.push({
				date: "",
				page: Number(pageOnlyMatch[1]),
				obs: (pageOnlyMatch[2] ?? "").trim(),
				rawLine: line,
			});
			continue;
		}

		// Format 3: Legacy Dataview inline format
		const legacyMatch = trimmed.match(
			/\[data::\s*([^\]]+)\]\s*\|\s*\[pagina::\s*([^\]]+)\](?:\s*\|\s*\[obs::\s*([^\]]*)\])?/i
		);
		if (legacyMatch) {
			const p = Number(legacyMatch[2].trim());
			entries.push({
				date: cleanDate(legacyMatch[1]),
				page: Number.isFinite(p) ? p : null,
				obs: (legacyMatch[3] ?? "").trim(),
				rawLine: line,
			});
		}
	}

	return sortReadingLogDesc(entries);
}

export function formatReadingLogLine(
	entry: { date: string; page: number | null; obs: string },
	locale: ResolvedLocale = "pt-BR"
): string {
	const pageLabel = locale === "pt-BR" ? "pág." : "p.";
	const metaParts: string[] = [];
	if (entry.date.trim()) {
		metaParts.push(`**${entry.date.trim()}**`);
	}
	if (entry.page !== null && Number.isFinite(entry.page) && entry.page >= 0) {
		metaParts.push(`${pageLabel} ${Math.round(entry.page)}`);
	}
	const meta = metaParts.join(" · ");
	const cleanObs = entry.obs.replace(/\r?\n+/g, " ").trim();
	const suffix = cleanObs ? ` — ${cleanObs}` : "";
	return `- 📖 ${meta}${suffix}`.trim();
}

/**
 * Prepends a new reading log entry under `## Diário de Leitura` / `## Reading Log`,
 * creating the section cleanly at the end of the file if it doesn't exist yet.
 */
export function appendReadingLogEntry(
	markdown: string,
	entry: { date: string; page: number | null; obs: string },
	locale: ResolvedLocale = "pt-BR"
): string {
	const newLine = formatReadingLogLine(entry, locale);
	const headingMatch = markdown.match(DIARY_HEADING_RE);

	if (headingMatch && headingMatch.index !== undefined) {
		const afterHeadingIdx = headingMatch.index + headingMatch[0].length;
		const before = markdown.slice(0, afterHeadingIdx);
		const after = markdown.slice(afterHeadingIdx).replace(/^\r?\n*/, "");
		return `${before}\n\n${newLine}${after ? `\n${after}` : "\n"}`;
	}

	const heading = locale === "pt-BR" ? "## Diário de Leitura" : "## Reading Log";
	const trimmedEnd = markdown.replace(/\s+$/, "");
	return `${trimmedEnd}\n\n${heading}\n\n${newLine}\n`;
}

export function removeReadingLogLine(markdown: string, rawLine: string): string {
	const lines = markdown.split(/\r?\n/);
	const idx = lines.indexOf(rawLine);
	if (idx < 0) return markdown;
	lines.splice(idx, 1);
	return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}
