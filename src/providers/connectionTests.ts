import { requestUrl } from "obsidian";
import { t } from "../i18n";
import type { ConnectionTestResult } from "../types/work";

const USER_AGENT = "InkVaultHub/0.1.0 (+https://github.com/Lopezp51/ink-vault-hub)";

function errorMessage(err: unknown): string {
	return err instanceof Error ? err.message : String(err);
}

function encodeBase64(text: string): string {
	if (typeof btoa === "function") {
		return btoa(unescape(encodeURIComponent(text)));
	}
	return Buffer.from(text, "utf8").toString("base64");
}

export async function testGoogleBooksConnection(apiKey: string): Promise<ConnectionTestResult> {
	const key = apiKey.trim();
	const url =
		"https://www.googleapis.com/books/v1/volumes?q=isbn:9788545702870&maxResults=1" +
		(key ? `&key=${encodeURIComponent(key)}` : "");

	try {
		const resp = await requestUrl({ url, method: "GET", throw: false });
		if (resp.status === 400 || resp.status === 401 || resp.status === 403) {
			return {
				ok: false,
				message: t("provider.googleBooks.invalidKey", { status: resp.status }),
			};
		}
		if (resp.status < 200 || resp.status >= 300) {
			return {
				ok: false,
				message: t("provider.googleBooks.error", { status: resp.status }),
			};
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			items?: Array<{ volumeInfo?: { title?: string } }>;
		};
		const sample = payload.items?.[0]?.volumeInfo?.title ?? "OK";
		return {
			ok: true,
			message: key
				? t("provider.googleBooks.ok", { sample })
				: t("provider.googleBooks.okPublic", { sample }),
		};
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testMetronConnection(
	username: string,
	passwordOrToken: string
): Promise<ConnectionTestResult> {
	const user = username.trim();
	const secret = passwordOrToken.trim();
	if (!secret) {
		return { ok: false, message: t("provider.metron.missing") };
	}

	const url = "https://metron.cloud/api/publisher/?name=DC";

	try {
		// Primary: Metron API Token uses `Authorization: Bearer <token>`
		let resp = await requestUrl({
			url,
			method: "GET",
			headers: {
				Accept: "application/json",
				Authorization: `Bearer ${secret}`,
				"User-Agent": USER_AGENT,
			},
			throw: false,
		});

		// Fallback: legacy HTTP Basic Auth (username + account password)
		if ((resp.status === 401 || resp.status === 403) && user) {
			resp = await requestUrl({
				url,
				method: "GET",
				headers: {
					Accept: "application/json",
					Authorization: `Basic ${encodeBase64(`${user}:${secret}`)}`,
					"User-Agent": USER_AGENT,
				},
				throw: false,
			});
		}

		if (resp.status === 401 || resp.status === 403) {
			return { ok: false, message: t("provider.metron.invalid", { status: resp.status }) };
		}
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.metron.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			results?: Array<{ name?: string }>;
		};
		const sample = payload.results?.[0]?.name ?? "DC Comics";
		return { ok: true, message: t("provider.metron.ok", { sample }) };
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testComicVineConnection(apiKey: string): Promise<ConnectionTestResult> {
	const key = apiKey.trim();
	if (!key) {
		return { ok: false, message: t("provider.comicVine.missing") };
	}

	const url = `https://comicvine.gamespot.com/api/search/?api_key=${encodeURIComponent(key)}&format=json&resources=volume&query=Batman&limit=1`;
	try {
		const resp = await requestUrl({
			url,
			method: "GET",
			headers: {
				Accept: "application/json",
				"User-Agent": USER_AGENT,
			},
			throw: false,
		});
		if (resp.status === 401 || resp.status === 403) {
			return {
				ok: false,
				message: t("provider.comicVine.invalid", { status: resp.status, code: 100 }),
			};
		}
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.comicVine.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			status_code?: number;
			results?: Array<{ name?: string }>;
		};
		if (payload.status_code && payload.status_code !== 1) {
			return {
				ok: false,
				message: t("provider.comicVine.invalid", {
					status: resp.status,
					code: payload.status_code,
				}),
			};
		}
		const sample = payload.results?.[0]?.name ?? "Batman";
		return { ok: true, message: t("provider.comicVine.ok", { sample }) };
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testBrasilApiConnection(): Promise<ConnectionTestResult> {
	try {
		const resp = await requestUrl({
			url: "https://brasilapi.com.br/api/isbn/v1/9788545702870",
			method: "GET",
			headers: { Accept: "application/json" },
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.brasilApi.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as { title?: string };
		return {
			ok: true,
			message: t("provider.brasilApi.ok", { sample: payload.title ?? "OK" }),
		};
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testAniListConnection(): Promise<ConnectionTestResult> {
	try {
		const resp = await requestUrl({
			url: "https://graphql.anilist.co",
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify({
				query: "query { Media(search: \"Berserk\", type: MANGA) { title { romaji english } } }",
			}),
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.anilist.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			data?: { Media?: { title?: { romaji?: string; english?: string } } };
		};
		const sample =
			payload.data?.Media?.title?.english ?? payload.data?.Media?.title?.romaji ?? "Berserk";
		return { ok: true, message: t("provider.anilist.ok", { sample }) };
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testJikanConnection(): Promise<ConnectionTestResult> {
	try {
		const resp = await requestUrl({
			url: "https://api.jikan.moe/v4/manga?q=Berserk&limit=1",
			method: "GET",
			headers: { Accept: "application/json" },
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.jikan.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			data?: Array<{ title?: string }>;
		};
		return {
			ok: true,
			message: t("provider.jikan.ok", { sample: payload.data?.[0]?.title ?? "Berserk" }),
		};
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}

export async function testOpenLibraryConnection(): Promise<ConnectionTestResult> {
	try {
		const resp = await requestUrl({
			url: "https://openlibrary.org/search.json?q=Dune&limit=1",
			method: "GET",
			headers: {
				Accept: "application/json",
				"User-Agent": USER_AGENT,
			},
			throw: false,
		});
		if (resp.status < 200 || resp.status >= 300) {
			return { ok: false, message: t("provider.openLibrary.error", { status: resp.status }) };
		}
		const payload = (resp.json ?? JSON.parse(resp.text)) as {
			docs?: Array<{ title?: string }>;
		};
		return {
			ok: true,
			message: t("provider.openLibrary.ok", { sample: payload.docs?.[0]?.title ?? "Dune" }),
		};
	} catch (err) {
		return { ok: false, message: t("provider.networkError", { message: errorMessage(err) }) };
	}
}
