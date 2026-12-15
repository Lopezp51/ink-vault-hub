import type { FilterState, HubTabId, ShowcaseLensId } from "../types/work";

export interface HubNavSnapshot {
	tab: HubTabId;
	showcaseLens?: ShowcaseLensId;
	filters: FilterState;
	selectedWorkPath: string | null;
}

export interface HubNavHistory {
	back: HubNavSnapshot[];
	forward: HubNavSnapshot[];
}

const MAX_HISTORY = 40;

export function cloneSnapshot(snap: HubNavSnapshot): HubNavSnapshot {
	return {
		tab: snap.tab,
		showcaseLens: snap.showcaseLens,
		selectedWorkPath: snap.selectedWorkPath,
		filters: {
			...snap.filters,
			ownership: [...snap.filters.ownership],
			readingStatuses: [...snap.filters.readingStatuses],
		},
	};
}

export function snapshotsEqual(a: HubNavSnapshot, b: HubNavSnapshot): boolean {
	if (
		a.tab !== b.tab ||
		(a.showcaseLens ?? "overview") !== (b.showcaseLens ?? "overview") ||
		a.selectedWorkPath !== b.selectedWorkPath
	) {
		return false;
	}
	return JSON.stringify(a.filters) === JSON.stringify(b.filters);
}

export function createEmptyHistory(): HubNavHistory {
	return { back: [], forward: [] };
}

export function pushHistory(
	history: HubNavHistory,
	previous: HubNavSnapshot,
	next: HubNavSnapshot
): HubNavHistory {
	if (snapshotsEqual(previous, next)) return history;
	const back = [...history.back, cloneSnapshot(previous)];
	if (back.length > MAX_HISTORY) {
		back.splice(0, back.length - MAX_HISTORY);
	}
	return { back, forward: [] };
}

export function popBackHistory(
	history: HubNavHistory,
	current: HubNavSnapshot
): { nextHistory: HubNavHistory; target: HubNavSnapshot | null } {
	if (history.back.length === 0) {
		return { nextHistory: history, target: null };
	}
	const target = history.back[history.back.length - 1];
	const nextBack = history.back.slice(0, -1);
	const nextForward = [...history.forward, cloneSnapshot(current)].slice(-MAX_HISTORY);
	return {
		nextHistory: { back: nextBack, forward: nextForward },
		target: cloneSnapshot(target),
	};
}

export function popForwardHistory(
	history: HubNavHistory,
	current: HubNavSnapshot
): { nextHistory: HubNavHistory; target: HubNavSnapshot | null } {
	if (history.forward.length === 0) {
		return { nextHistory: history, target: null };
	}
	const target = history.forward[history.forward.length - 1];
	const nextForward = history.forward.slice(0, -1);
	const nextBack = [...history.back, cloneSnapshot(current)].slice(-MAX_HISTORY);
	return {
		nextHistory: { back: nextBack, forward: nextForward },
		target: cloneSnapshot(target),
	};
}
