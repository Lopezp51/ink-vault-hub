import { App, normalizePath, requestUrl } from "obsidian";

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif"];

function slugifyCoverName(name: string): string {
	const slug = name
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-zA-Z0-9._-]+/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-|-$/g, "")
		.toLowerCase()
		.slice(0, 110);
	return slug || `cover-${Date.now()}`;
}

function detectImageExt(contentType: string | undefined, urlOrName: string): string {
	const ct = (contentType ?? "").toLowerCase();
	if (ct.includes("webp")) return "webp";
	if (ct.includes("png")) return "png";
	if (ct.includes("gif")) return "gif";
	if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";

	const urlMatch = urlOrName.toLowerCase().match(/\.(webp|png|jpe?g|gif)(?:\?|$)/);
	if (urlMatch) {
		return urlMatch[1] === "jpeg" ? "jpg" : urlMatch[1];
	}
	return "jpg";
}

async function ensureFolder(app: App, folder: string): Promise<void> {
	const clean = normalizePath(folder);
	if (!clean) return;
	const parts = clean.split("/");
	let cur = "";
	for (const p of parts) {
		cur = cur ? `${cur}/${p}` : p;
		const exists = await app.vault.adapter.exists(cur);
		if (!exists) {
			await app.vault.adapter.mkdir(cur);
		}
	}
}

/**
 * Removes sibling files with the same base name and different image extensions
 * so replacing e.g. `akira.webp` with `akira.jpg` leaves no orphan duplicates.
 */
async function removeSiblingExtensions(
	app: App,
	folder: string,
	base: string,
	keepExt: string
): Promise<void> {
	for (const ext of IMAGE_EXTENSIONS) {
		if (ext === keepExt) continue;
		const sibling = normalizePath(`${folder}/${base}.${ext}`);
		try {
			if (await app.vault.adapter.exists(sibling)) {
				await app.vault.adapter.remove(sibling);
			}
		} catch {
			// Ignore removal errors safely
		}
	}
}

function withCacheBust(url: string): string {
	const sep = url.includes("?") ? "&" : "?";
	return `${url}${sep}t=${Date.now()}`;
}

/**
 * Downloads a remote cover image and stores it locally under `coversFolder`
 * named after the current note (`<slug>.<ext>`), overwriting any existing file for that note.
 */
export async function downloadCoverToVault(
	app: App,
	imageUrl: string,
	noteTitle: string,
	coversFolder: string
): Promise<{ vaultPath: string; previewUrl: string } | null> {
	const cleanUrl = imageUrl.trim();
	if (!/^https?:\/\//i.test(cleanUrl)) {
		return cleanUrl ? { vaultPath: cleanUrl, previewUrl: cleanUrl } : null;
	}

	const resp = await requestUrl({
		url: cleanUrl,
		method: "GET",
		throw: false,
	});
	if (
		resp.status < 200 ||
		resp.status >= 300 ||
		!resp.arrayBuffer ||
		resp.arrayBuffer.byteLength === 0
	) {
		return null;
	}

	const contentType =
		resp.headers["content-type"] ?? resp.headers["Content-Type"] ?? "";
	const ext = detectImageExt(contentType, cleanUrl);
	const folder = normalizePath(coversFolder || "assets/covers");
	await ensureFolder(app, folder);

	const base = slugifyCoverName(noteTitle);
	const targetPath = normalizePath(`${folder}/${base}.${ext}`);
	await removeSiblingExtensions(app, folder, base, ext);
	await app.vault.adapter.writeBinary(targetPath, resp.arrayBuffer);

	const previewUrl = withCacheBust(app.vault.adapter.getResourcePath(targetPath));
	return { vaultPath: targetPath, previewUrl };
}

/**
 * Saves an image picked from the OS file explorer, dragged-and-dropped, or pasted via Ctrl+V
 * named after the current note (`<slug>.<ext>`), overwriting any existing file for that note.
 */
export async function saveLocalImageFileToVault(
	app: App,
	file: Blob & { name?: string },
	noteTitle: string,
	targetFolder: string
): Promise<{ vaultPath: string; previewUrl: string }> {
	const buf = await file.arrayBuffer();
	if (!buf || buf.byteLength === 0) {
		throw new Error("Empty image file");
	}

	const ext = detectImageExt(file.type, file.name ?? "");
	const folder = normalizePath(targetFolder || "assets/covers");
	await ensureFolder(app, folder);

	const nameSeed =
		noteTitle.trim() || (file.name ? file.name.replace(/\.[^.]+$/, "") : "");
	const base = slugifyCoverName(nameSeed);
	const targetPath = normalizePath(`${folder}/${base}.${ext}`);
	await removeSiblingExtensions(app, folder, base, ext);
	await app.vault.adapter.writeBinary(targetPath, buf);

	const previewUrl = withCacheBust(app.vault.adapter.getResourcePath(targetPath));
	return { vaultPath: targetPath, previewUrl };
}
