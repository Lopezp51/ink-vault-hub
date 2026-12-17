import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	createListEntryId,
	getCuratedListTemplates,
	getWorkLinkStem,
	LIST_ICON_PRESETS,
	listContainsWork,
	reorderListEntries,
	resolveCuratedListEntries,
	toggleWorkInListEntries,
	type CuratedListTemplate,
} from "../../data/curatedLists";
import { OWNERSHIP_STATUS_COLORS, READING_STATUS_COLORS } from "../../data/publishersAndTypes";
import { StarRating } from "./StarRating";
import type {
	CuratedListDraft,
	CuratedListEntry,
	CuratedListMode,
	CuratedListRecord,
	WorkRecord,
} from "../../types/work";

interface CuratedListsViewProps {
	lists: CuratedListRecord[];
	works: WorkRecord[];
	selectedListPath: string | null;
	onSelectListPath: (filePath: string | null) => void;
	onSelectWork: (work: WorkRecord) => void;
	onOpenNote: (filePath: string) => void;
	onCreateList: (draft: CuratedListDraft) => Promise<string | null>;
	onSaveList: (list: CuratedListRecord, nextDraft: CuratedListDraft) => Promise<void>;
	onDeleteList: (list: CuratedListRecord) => Promise<void>;
}

const MODE_OPTIONS: Array<{ id: CuratedListMode; icon: string }> = [
	{ id: "reading-order", icon: "🗺️" },
	{ id: "ranking", icon: "🏆" },
	{ id: "shelf", icon: "📚" },
];

export const CuratedListsView: React.FC<CuratedListsViewProps> = ({
	lists,
	works,
	selectedListPath,
	onSelectListPath,
	onSelectWork,
	onOpenNote,
	onCreateList,
	onSaveList,
	onDeleteList,
}) => {
	const { t, L, locale, getOwnershipLabel, getReadingStatusLabel } = useI18n();
	const [modeFilter, setModeFilter] = useState<"all" | CuratedListMode>("all");
	const [searchLists, setSearchLists] = useState("");
	const [showTemplates, setShowTemplates] = useState(false);
	const [isCreatingNew, setIsCreatingNew] = useState(false);

	// New list creation form state
	const [newTitle, setNewTitle] = useState("");
	const [newDesc, setNewDesc] = useState("");
	const [newMode, setNewMode] = useState<CuratedListMode>("reading-order");
	const [newIcon, setNewIcon] = useState("🗺️");
	const [newFeatured, setNewFeatured] = useState(false);
	const [busy, setBusy] = useState(false);

	// Active list editor state
	const [editingMeta, setEditingMeta] = useState(false);
	const [metaTitle, setMetaTitle] = useState("");
	const [metaDesc, setMetaDesc] = useState("");
	const [metaMode, setMetaMode] = useState<CuratedListMode>("shelf");
	const [metaIcon, setMetaIcon] = useState("📚");
	const [metaFeatured, setMetaFeatured] = useState(false);
	const [confirmDelete, setConfirmDelete] = useState(false);

	// Add work / divider state
	const [addWorkQuery, setAddWorkQuery] = useState("");
	const [showWorkPicker, setShowWorkPicker] = useState(false);
	const [dividerInput, setDividerInput] = useState("");
	const [dragIndex, setDragIndex] = useState<number | null>(null);
	const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
	const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
	const [editingNoteValue, setEditingNoteValue] = useState("");
	const [editingDividerId, setEditingDividerId] = useState<string | null>(null);
	const [editingDividerValue, setEditingDividerValue] = useState("");

	const templates = useMemo(
		() => getCuratedListTemplates(new Date().getFullYear(), locale),
		[locale]
	);

	const getModeLabel = (mode: CuratedListMode): string => {
		if (mode === "reading-order") return t("lists.mode.readingOrder");
		if (mode === "ranking") return t("lists.mode.ranking");
		return t("lists.mode.shelf");
	};

	const getModeIcon = (mode: CuratedListMode): string => {
		if (mode === "reading-order") return "🗺️";
		if (mode === "ranking") return "🏆";
		return "📚";
	};

	const summariesByPath = useMemo(() => {
		const map = new Map<string, ReturnType<typeof resolveCuratedListEntries>>();
		for (const list of lists) {
			map.set(list.filePath, resolveCuratedListEntries(list, works));
		}
		return map;
	}, [lists, works]);

	const filteredLists = useMemo(() => {
		const q = searchLists.trim().toLowerCase();
		return lists.filter((list) => {
			if (modeFilter !== "all" && list.modo !== modeFilter) return false;
			if (!q) return true;
			return (
				list.titulo.toLowerCase().includes(q) ||
				list.descricao.toLowerCase().includes(q)
			);
		});
	}, [lists, modeFilter, searchLists]);

	const activeList = useMemo(
		() =>
			selectedListPath
				? lists.find((l) => l.filePath === selectedListPath) ?? null
				: null,
		[lists, selectedListPath]
	);

	const activeSummary = useMemo(
		() => (activeList ? summariesByPath.get(activeList.filePath) ?? null : null),
		[activeList, summariesByPath]
	);

	const pickerWorks = useMemo(() => {
		const q = addWorkQuery.trim().toLowerCase();
		const sorted = [...works].sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
		if (!q) return sorted.slice(0, 18);
		return sorted
			.filter(
				(w) =>
					w.titulo.toLowerCase().includes(q) ||
					w.serie.toLowerCase().includes(q) ||
					w.colecoes.some((c) => c.toLowerCase().includes(q)) ||
					w.allPublishers.some((p) => p.toLowerCase().includes(q))
			)
			.slice(0, 24);
	}, [works, addWorkQuery]);

	const openMetaEditor = (list: CuratedListRecord) => {
		setMetaTitle(list.titulo);
		setMetaDesc(list.descricao);
		setMetaMode(list.modo);
		setMetaIcon(list.icone);
		setMetaFeatured(list.destaque);
		setEditingMeta(true);
		setConfirmDelete(false);
	};

	const handleCreateFromForm = async () => {
		if (!newTitle.trim() || busy) return;
		setBusy(true);
		try {
			const starterEntries: CuratedListEntry[] =
				newMode === "reading-order"
					? [
							{
								id: createListEntryId("d"),
								kind: "divider",
								label: L("Fase 1: Início", "Phase 1: Start"),
							},
						]
					: [];
			const createdPath = await onCreateList({
				titulo: newTitle.trim(),
				descricao: newDesc.trim(),
				icone: newIcon.trim() || getModeIcon(newMode),
				modo: newMode,
				destaque: newFeatured,
				entries: starterEntries,
			});
			setNewTitle("");
			setNewDesc("");
			setNewFeatured(false);
			setIsCreatingNew(false);
			if (createdPath) onSelectListPath(createdPath);
		} finally {
			setBusy(false);
		}
	};

	const handleCreateFromTemplate = async (tpl: CuratedListTemplate) => {
		if (busy) return;
		setBusy(true);
		try {
			const starterEntries: CuratedListEntry[] = (tpl.starterDividers ?? []).map((label) => ({
				id: createListEntryId("d"),
				kind: "divider",
				label,
			}));
			const createdPath = await onCreateList({
				titulo: tpl.titulo,
				descricao: tpl.descricao,
				icone: tpl.icone,
				modo: tpl.modo,
				destaque: tpl.destaque,
				entries: starterEntries,
			});
			setShowTemplates(false);
			if (createdPath) onSelectListPath(createdPath);
		} finally {
			setBusy(false);
		}
	};

	const persistEntries = async (list: CuratedListRecord, nextEntries: CuratedListEntry[]) => {
		await onSaveList(list, {
			titulo: list.titulo,
			descricao: list.descricao,
			icone: list.icone,
			modo: list.modo,
			destaque: list.destaque,
			entries: nextEntries,
		});
	};

	const handleToggleWorkInActive = async (work: WorkRecord) => {
		if (!activeList) return;
		const { entries } = toggleWorkInListEntries(activeList.entries, work);
		await persistEntries(activeList, entries);
	};

	const handleAddDivider = async () => {
		if (!activeList || !dividerInput.trim()) return;
		const nextEntries: CuratedListEntry[] = [
			...activeList.entries,
			{
				id: createListEntryId("d"),
				kind: "divider",
				label: dividerInput.trim(),
			},
		];
		setDividerInput("");
		await persistEntries(activeList, nextEntries);
	};

	const handleMoveEntry = async (fromIndex: number, toIndex: number) => {
		if (!activeList || fromIndex === toIndex) return;
		const reordered = reorderListEntries(activeList.entries, fromIndex, toIndex);
		await persistEntries(activeList, reordered);
	};

	const handleRemoveEntry = async (entryId: string) => {
		if (!activeList) return;
		const nextEntries = activeList.entries.filter((e) => e.id !== entryId);
		await persistEntries(activeList, nextEntries);
	};

	const handleCommitNote = async (entryId: string) => {
		if (!activeList) return;
		const clean = editingNoteValue.trim();
		setEditingNoteId(null);
		const nextEntries = activeList.entries.map((e) =>
			e.id === entryId && e.kind === "work" ? { ...e, note: clean } : e
		);
		await persistEntries(activeList, nextEntries);
	};

	const handleCommitDividerLabel = async (entryId: string) => {
		if (!activeList) return;
		const clean = editingDividerValue.trim();
		setEditingDividerId(null);
		if (!clean) return;
		const nextEntries = activeList.entries.map((e) =>
			e.id === entryId && e.kind === "divider" ? { ...e, label: clean } : e
		);
		await persistEntries(activeList, nextEntries);
	};

	const handleSaveMeta = async () => {
		if (!activeList || !metaTitle.trim()) return;
		await onSaveList(activeList, {
			titulo: metaTitle.trim(),
			descricao: metaDesc.trim(),
			icone: metaIcon.trim() || getModeIcon(metaMode),
			modo: metaMode,
			destaque: metaFeatured,
			entries: activeList.entries,
		});
		setEditingMeta(false);
	};

	const handleToggleFeatured = async (list: CuratedListRecord) => {
		await onSaveList(list, {
			titulo: list.titulo,
			descricao: list.descricao,
			icone: list.icone,
			modo: list.modo,
			destaque: !list.destaque,
			entries: list.entries,
		});
	};

	// === DETAIL / EDITOR VIEW ===
	if (activeList && activeSummary) {
		const isRanked = activeList.modo === "ranking";
		const isReadingOrder = activeList.modo === "reading-order";

		return (
			<section className="ivh-lists-root">
				<div className="ivh-list-detail-top">
					<button
						type="button"
						className="ivh-btn"
						onClick={() => {
							setEditingMeta(false);
							setConfirmDelete(false);
							setShowWorkPicker(false);
							onSelectListPath(null);
						}}
					>
						← {t("lists.backToAll")}
					</button>

					<div className="ivh-list-detail-actions">
						<button
							type="button"
							className={`ivh-btn ${activeList.destaque ? "is-featured-on" : ""}`}
							onClick={() => void handleToggleFeatured(activeList)}
							title={t("lists.featured")}
						>
							{activeList.destaque ? "★" : "☆"} {t("lists.featured")}
						</button>
						<button
							type="button"
							className="ivh-btn"
							onClick={() =>
								editingMeta ? setEditingMeta(false) : openMetaEditor(activeList)
							}
						>
							✎ {t("lists.editDetails")}
						</button>
						<button
							type="button"
							className="ivh-btn"
							onClick={() => onOpenNote(activeList.filePath)}
						>
							📄 {t("modal.openNote")}
						</button>
						{!confirmDelete ? (
							<button
								type="button"
								className="ivh-btn"
								onClick={() => setConfirmDelete(true)}
							>
								🗑️ {t("lists.delete")}
							</button>
						) : (
							<button
								type="button"
								className="ivh-btn ivh-btn-danger"
								onClick={() => {
									void onDeleteList(activeList).then(() => {
										setConfirmDelete(false);
										onSelectListPath(null);
									});
								}}
							>
								{t("lists.confirmDelete")}
							</button>
						)}
					</div>
				</div>

				<div className="ivh-panel-box ivh-list-hero-card">
					<div className="ivh-list-hero-left">
						<span className="ivh-list-hero-icon">{activeList.icone}</span>
						<div className="ivh-list-hero-text">
							<div className="ivh-list-hero-badges">
								<span className={`ivh-list-mode-badge is-${activeList.modo}`}>
									{getModeIcon(activeList.modo)} {getModeLabel(activeList.modo)}
								</span>
								<span className="ivh-neutral-pill">
									{activeSummary.totalWorks} {L("obra(s)", "work(s)")}
								</span>
								{activeSummary.totalWorks > 0 ? (
									<span className="ivh-neutral-pill">
										{activeSummary.readWorks}/{activeSummary.totalWorks}{" "}
										{L("lidas", "read")} ({activeSummary.progressPct}%)
									</span>
								) : null}
								{activeSummary.wishlistWorks > 0 ? (
									<span className="ivh-neutral-pill">
										{activeSummary.wishlistWorks} Wishlist / Trânsito
									</span>
								) : null}
							</div>
							<h2>{activeList.titulo}</h2>
							{activeList.descricao ? (
								<p className="ivh-list-hero-desc">{activeList.descricao}</p>
							) : null}
						</div>
					</div>

					{activeSummary.totalWorks > 0 ? (
						<div className="ivh-list-hero-progress">
							<div className="ivh-kpi-bar">
								<div
									className="ivh-kpi-bar-fill is-green"
									style={{ width: `${activeSummary.progressPct}%` }}
								/>
							</div>
						</div>
					) : null}
				</div>

				{/* Inline metadata editor */}
				{editingMeta ? (
					<div className="ivh-panel-box ivh-list-meta-editor">
						<div className="ivh-form-grid">
							<label className="ivh-field ivh-span-2">
								<span>{t("lists.field.title")}</span>
								<input
									type="text"
									className="ivh-input"
									value={metaTitle}
									onChange={(e) => setMetaTitle(e.target.value)}
								/>
							</label>
							<label className="ivh-field">
								<span>{t("lists.field.mode")}</span>
								<select
									className="ivh-select"
									value={metaMode}
									onChange={(e) => setMetaMode(e.target.value as CuratedListMode)}
								>
									{MODE_OPTIONS.map((m) => (
										<option key={m.id} value={m.id}>
											{m.icon} {getModeLabel(m.id)}
										</option>
									))}
								</select>
							</label>
							<label className="ivh-field">
								<span>{t("lists.field.icon")}</span>
								<div className="ivh-icon-picker-row">
									{LIST_ICON_PRESETS.map((ic) => (
										<button
											key={ic}
											type="button"
											className={`ivh-icon-chip ${metaIcon === ic ? "is-active" : ""}`}
											onClick={() => setMetaIcon(ic)}
										>
											{ic}
										</button>
									))}
								</div>
							</label>
							<label className="ivh-field ivh-span-2">
								<span>{t("lists.field.desc")}</span>
								<input
									type="text"
									className="ivh-input"
									value={metaDesc}
									onChange={(e) => setMetaDesc(e.target.value)}
								/>
							</label>
						</div>
						<div className="ivh-list-meta-footer">
							<label className="ivh-check-inline">
								<input
									type="checkbox"
									checked={metaFeatured}
									onChange={(e) => setMetaFeatured(e.target.checked)}
								/>
								<span>{t("lists.featured")}</span>
							</label>
							<div className="ivh-list-detail-actions">
								<button
									type="button"
									className="ivh-btn"
									onClick={() => setEditingMeta(false)}
								>
									{t("modal.cancel")}
								</button>
								<button
									type="button"
									className="ivh-btn ivh-btn-primary"
									disabled={!metaTitle.trim()}
									onClick={() => void handleSaveMeta()}
								>
									✓ {t("modal.save")}
								</button>
							</div>
						</div>
					</div>
				) : null}

				{/* Reading Order Next-Up Spotlight */}
				{isReadingOrder && activeSummary.nextToRead ? (
					<div className="ivh-panel-box ivh-list-nextup-card">
						<div className="ivh-list-nextup-left">
							{activeSummary.nextToRead.coverUrl ? (
								<img
									src={activeSummary.nextToRead.coverUrl}
									alt={activeSummary.nextToRead.titulo}
									className="ivh-list-nextup-cover"
								/>
							) : (
								<div className="ivh-list-nextup-cover ivh-cover-fallback">📖</div>
							)}
							<div>
								<span className="ivh-list-nextup-kicker">
									▶ {t("lists.nextInOrder")}
								</span>
								<strong>{activeSummary.nextToRead.titulo}</strong>
								<span className="ivh-sc-muted">
									{getOwnershipLabel(activeSummary.nextToRead.posse)} ·{" "}
									{getReadingStatusLabel(activeSummary.nextToRead.statusLeitura)}
									{activeSummary.nextToRead.paginas
										? ` · ${activeSummary.nextToRead.paginaAtual}/${activeSummary.nextToRead.paginas}p`
										: ""}
								</span>
							</div>
						</div>
						<button
							type="button"
							className="ivh-btn ivh-btn-primary"
							onClick={() => onSelectWork(activeSummary.nextToRead!)}
						>
							{L("Abrir obra", "Open work")} ↗
						</button>
					</div>
				) : null}

				{/* Quick Add Bar (Works + Arc Dividers) */}
				<div className="ivh-panel-box ivh-list-add-bar">
					<div className="ivh-list-add-work-wrap">
						<input
							type="text"
							className="ivh-input"
							placeholder={t("lists.addWorkPlaceholder")}
							value={addWorkQuery}
							onFocus={() => setShowWorkPicker(true)}
							onChange={(e) => {
								setAddWorkQuery(e.target.value);
								setShowWorkPicker(true);
							}}
						/>
						{showWorkPicker ? (
							<div className="ivh-list-work-dropdown">
								<div className="ivh-list-work-dropdown-head">
									<span>
										{L("Selecione obras da vault", "Pick works from your vault")} (
										{pickerWorks.length})
									</span>
									<button
										type="button"
										className="ivh-btn ivh-btn-xs"
										onClick={() => setShowWorkPicker(false)}
									>
										{t("modal.close")}
									</button>
								</div>
								<div className="ivh-list-work-dropdown-list">
									{pickerWorks.map((w) => {
										const included = listContainsWork(activeList, w);
										return (
											<button
												key={w.filePath}
												type="button"
												className={`ivh-list-pick-row ${included ? "is-added" : ""}`}
												onClick={() => void handleToggleWorkInActive(w)}
											>
												{w.coverUrl ? (
													<img src={w.coverUrl} alt="" />
												) : (
													<span className="ivh-list-pick-empty">📘</span>
												)}
												<div className="ivh-list-pick-info">
													<strong>{w.titulo}</strong>
													<span>
														{w.serie ? `${w.serie} · ` : ""}
														{getOwnershipLabel(w.posse)} ·{" "}
														{getReadingStatusLabel(w.statusLeitura)}
													</span>
												</div>
												<span className="ivh-list-pick-state">
													{included ? `✓ ${t("lists.inList")}` : `+ ${t("lists.add")}`}
												</span>
											</button>
										);
									})}
								</div>
							</div>
						) : null}
					</div>

					<div className="ivh-list-add-divider-wrap">
						<input
							type="text"
							className="ivh-input"
							placeholder={t("lists.dividerPlaceholder")}
							value={dividerInput}
							onChange={(e) => setDividerInput(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && dividerInput.trim()) {
									e.preventDefault();
									void handleAddDivider();
								}
							}}
						/>
						<button
							type="button"
							className="ivh-btn"
							disabled={!dividerInput.trim()}
							onClick={() => void handleAddDivider()}
						>
							+ {t("lists.addDivider")}
						</button>
					</div>
				</div>

				{/* Draggable Entries List */}
				<div className="ivh-list-entries">
					{activeSummary.rows.length === 0 ? (
						<div className="ivh-panel-box ivh-list-empty-box">
							<p>{t("lists.emptyEntries")}</p>
						</div>
					) : (
						activeSummary.rows.map((row) => {
							const isDragOver =
								dragOverIndex === row.entryIndex && dragIndex !== row.entryIndex;
							const totalEntries = activeList.entries.length;

							if (row.kind === "divider") {
								const isEditingThis = editingDividerId === row.id;
								return (
									<div
										key={row.id}
										className={`ivh-list-divider-row ${isDragOver ? "is-drag-over" : ""}`}
										draggable
										onDragStart={() => setDragIndex(row.entryIndex)}
										onDragOver={(e) => {
											e.preventDefault();
											setDragOverIndex(row.entryIndex);
										}}
										onDragLeave={() => setDragOverIndex(null)}
										onDrop={(e) => {
											e.preventDefault();
											if (dragIndex !== null) {
												void handleMoveEntry(dragIndex, row.entryIndex);
											}
											setDragIndex(null);
											setDragOverIndex(null);
										}}
										onDragEnd={() => {
											setDragIndex(null);
											setDragOverIndex(null);
										}}
									>
										<span className="ivh-drag-handle" title={t("lists.dragHint")}>
											⋮⋮
										</span>
										{isEditingThis ? (
											<input
												type="text"
												className="ivh-input ivh-list-inline-input"
												autoFocus
												value={editingDividerValue}
												onChange={(e) => setEditingDividerValue(e.target.value)}
												onBlur={() => void handleCommitDividerLabel(row.id)}
												onKeyDown={(e) => {
													if (e.key === "Enter") {
														void handleCommitDividerLabel(row.id);
													} else if (e.key === "Escape") {
														setEditingDividerId(null);
													}
												}}
											/>
										) : (
											<button
												type="button"
												className="ivh-list-divider-title"
												onClick={() => {
													setEditingDividerId(row.id);
													setEditingDividerValue(row.label);
												}}
												title={L("Clique para renomear divisor", "Click to rename divider")}
											>
												<span>{row.label}</span>
											</button>
										)}
										<div className="ivh-list-row-controls">
											<button
												type="button"
												className="ivh-btn ivh-btn-xs"
												disabled={row.entryIndex === 0}
												onClick={() =>
													void handleMoveEntry(row.entryIndex, row.entryIndex - 1)
												}
												aria-label="Up"
											>
												↑
											</button>
											<button
												type="button"
												className="ivh-btn ivh-btn-xs"
												disabled={row.entryIndex === totalEntries - 1}
												onClick={() =>
													void handleMoveEntry(row.entryIndex, row.entryIndex + 1)
												}
												aria-label="Down"
											>
												↓
											</button>
											<button
												type="button"
												className="ivh-btn ivh-btn-xs"
												onClick={() => void handleRemoveEntry(row.id)}
												aria-label={t("lists.removeItem")}
											>
												×
											</button>
										</div>
									</div>
								);
							}

							const w = row.work;
							const isNext =
								isReadingOrder &&
								Boolean(w && activeSummary.nextToRead && w.filePath === activeSummary.nextToRead.filePath);
							const isRead = w?.statusLeitura === "Lido";
							const medal =
								isRanked && row.workPosition === 1
									? "🥇"
									: isRanked && row.workPosition === 2
										? "🥈"
										: isRanked && row.workPosition === 3
											? "🥉"
											: null;
							const isEditingThisNote = editingNoteId === row.id;

							return (
								<div
									key={row.id}
									className={`ivh-list-work-row ${isDragOver ? "is-drag-over" : ""} ${
										isNext ? "is-next-up" : ""
									} ${isRead && isReadingOrder ? "is-read-step" : ""}`}
									draggable
									onDragStart={() => setDragIndex(row.entryIndex)}
									onDragOver={(e) => {
										e.preventDefault();
										setDragOverIndex(row.entryIndex);
									}}
									onDragLeave={() => setDragOverIndex(null)}
									onDrop={(e) => {
										e.preventDefault();
										if (dragIndex !== null) {
											void handleMoveEntry(dragIndex, row.entryIndex);
										}
										setDragIndex(null);
										setDragOverIndex(null);
									}}
									onDragEnd={() => {
										setDragIndex(null);
										setDragOverIndex(null);
									}}
								>
									<span className="ivh-drag-handle" title={t("lists.dragHint")}>
										⋮⋮
									</span>

									{isRanked || isReadingOrder ? (
										<span
											className={`ivh-list-pos-badge ${
												isRanked && row.workPosition <= 3 ? `is-top-${row.workPosition}` : ""
											} ${isRead && isReadingOrder ? "is-done" : ""} ${
												isNext ? "is-next" : ""
											}`}
										>
											{medal
												? medal
												: isReadingOrder && isRead
													? "✓"
													: `#${String(row.workPosition).padStart(2, "0")}`}
										</span>
									) : null}

									{w?.coverUrl ? (
										<img
											src={w.coverUrl}
											alt={w.titulo}
											className="ivh-list-row-cover"
											onClick={() => onSelectWork(w)}
										/>
									) : (
										<div className="ivh-list-row-cover ivh-cover-fallback">📘</div>
									)}

									<div className="ivh-list-row-body">
										<div className="ivh-list-row-head">
											{w ? (
												<button
													type="button"
													className="ivh-list-row-title"
													onClick={() => onSelectWork(w)}
												>
													{w.titulo}
												</button>
											) : (
												<span className="ivh-list-row-missing">
													{row.linkTarget} · {t("lists.missingWork")}
												</span>
											)}
											{isNext ? (
												<span className="ivh-list-next-chip">
													▶ {t("lists.nextInOrder")}
												</span>
											) : null}
										</div>

										{w ? (
											<div className="ivh-list-row-meta">
												<span
													className="ivh-list-status-dot"
													style={{
														background: OWNERSHIP_STATUS_COLORS[w.posse],
													}}
												/>
												<span>{getOwnershipLabel(w.posse)}</span>
												<span>·</span>
												<span
													style={{
														color: READING_STATUS_COLORS[w.statusLeitura],
														fontWeight: 600,
													}}
												>
													{getReadingStatusLabel(w.statusLeitura)}
												</span>
												{w.nota !== null ? (
													<>
														<span>·</span>
														<StarRating rating={w.nota} size="xs" />
													</>
												) : null}
											</div>
										) : null}

										{isEditingThisNote ? (
											<input
												type="text"
												className="ivh-input ivh-list-inline-input"
												autoFocus
												placeholder={t("lists.itemNotePlaceholder")}
												value={editingNoteValue}
												onChange={(e) => setEditingNoteValue(e.target.value)}
												onBlur={() => void handleCommitNote(row.id)}
												onKeyDown={(e) => {
													if (e.key === "Enter") {
														void handleCommitNote(row.id);
													} else if (e.key === "Escape") {
														setEditingNoteId(null);
													}
												}}
											/>
										) : (
											<button
												type="button"
												className={`ivh-list-note-btn ${row.note ? "has-note" : ""}`}
												onClick={() => {
													setEditingNoteId(row.id);
													setEditingNoteValue(row.note);
												}}
											>
												{row.note ? `💬 ${row.note}` : `+ ${t("lists.addNote")}`}
											</button>
										)}
									</div>

									<div className="ivh-list-row-controls">
										<button
											type="button"
											className="ivh-btn ivh-btn-xs"
											disabled={row.entryIndex === 0}
											onClick={() =>
												void handleMoveEntry(row.entryIndex, row.entryIndex - 1)
											}
											aria-label="Up"
										>
											↑
										</button>
										<button
											type="button"
											className="ivh-btn ivh-btn-xs"
											disabled={row.entryIndex === totalEntries - 1}
											onClick={() =>
												void handleMoveEntry(row.entryIndex, row.entryIndex + 1)
											}
											aria-label="Down"
										>
											↓
										</button>
										<button
											type="button"
											className="ivh-btn ivh-btn-xs"
											onClick={() => void handleRemoveEntry(row.id)}
											aria-label={t("lists.removeItem")}
										>
											×
										</button>
									</div>
								</div>
							);
						})
					)}
				</div>
			</section>
		);
	}

	// === GALLERY VIEW ===
	return (
		<section className="ivh-lists-root">
			<div className="ivh-lists-header">
				<div className="ivh-lists-header-left">
					<div className="ivh-lists-mode-pills">
						<button
							type="button"
							className={`ivh-sc-lens-btn ${modeFilter === "all" ? "is-active" : ""}`}
							onClick={() => setModeFilter("all")}
						>
							{t("lists.filter.all")} ({lists.length})
						</button>
						{MODE_OPTIONS.map((m) => {
							const count = lists.filter((l) => l.modo === m.id).length;
							return (
								<button
									key={m.id}
									type="button"
									className={`ivh-sc-lens-btn ${modeFilter === m.id ? "is-active" : ""}`}
									onClick={() => setModeFilter(m.id)}
								>
									{m.icon} {getModeLabel(m.id)} ({count})
								</button>
							);
						})}
					</div>
				</div>

				<div className="ivh-lists-header-right">
					<input
						type="text"
						className="ivh-input ivh-lists-search"
						placeholder={t("lists.searchPlaceholder")}
						value={searchLists}
						onChange={(e) => setSearchLists(e.target.value)}
					/>
					<button
						type="button"
						className={`ivh-btn ${showTemplates ? "is-active" : ""}`}
						onClick={() => setShowTemplates((v) => !v)}
					>
						✨ {t("lists.templatesBtn")}
					</button>
					<button
						type="button"
						className="ivh-btn ivh-btn-primary"
						onClick={() => setIsCreatingNew((v) => !v)}
					>
						+ {t("lists.newList")}
					</button>
				</div>
			</div>

			{/* Create New List Inline Panel */}
			{isCreatingNew ? (
				<div className="ivh-panel-box ivh-list-meta-editor">
					<div className="ivh-sc-card-head">
						<h3>+ {t("lists.newList")}</h3>
						<button
							type="button"
							className="ivh-btn ivh-btn-xs"
							onClick={() => setIsCreatingNew(false)}
						>
							×
						</button>
					</div>
					<div className="ivh-form-grid">
						<label className="ivh-field ivh-span-2">
							<span>{t("lists.field.title")}</span>
							<input
								type="text"
								className="ivh-input"
								autoFocus
								placeholder={L(
									"Ex.: Universo Absolute DC, Top 10 Mangás...",
									"e.g., Absolute DC Universe, Top 10 Manga..."
								)}
								value={newTitle}
								onChange={(e) => setNewTitle(e.target.value)}
								onKeyDown={(e) => {
									if (e.key === "Enter" && newTitle.trim()) {
										void handleCreateFromForm();
									}
								}}
							/>
						</label>
						<label className="ivh-field">
							<span>{t("lists.field.mode")}</span>
							<select
								className="ivh-select"
								value={newMode}
								onChange={(e) => {
									const next = e.target.value as CuratedListMode;
									setNewMode(next);
									setNewIcon(getModeIcon(next));
								}}
							>
								{MODE_OPTIONS.map((m) => (
									<option key={m.id} value={m.id}>
										{m.icon} {getModeLabel(m.id)}
									</option>
								))}
							</select>
						</label>
						<label className="ivh-field">
							<span>{t("lists.field.icon")}</span>
							<div className="ivh-icon-picker-row">
								{LIST_ICON_PRESETS.map((ic) => (
									<button
										key={ic}
										type="button"
										className={`ivh-icon-chip ${newIcon === ic ? "is-active" : ""}`}
										onClick={() => setNewIcon(ic)}
									>
										{ic}
									</button>
								))}
							</div>
						</label>
						<label className="ivh-field ivh-span-2">
							<span>{t("lists.field.desc")}</span>
							<input
								type="text"
								className="ivh-input"
								placeholder={L("Descrição curta opcional...", "Optional short description...")}
								value={newDesc}
								onChange={(e) => setNewDesc(e.target.value)}
							/>
						</label>
					</div>
					<div className="ivh-list-meta-footer">
						<label className="ivh-check-inline">
							<input
								type="checkbox"
								checked={newFeatured}
								onChange={(e) => setNewFeatured(e.target.checked)}
							/>
							<span>{t("lists.featured")}</span>
						</label>
						<div className="ivh-list-detail-actions">
							<button
								type="button"
								className="ivh-btn"
								onClick={() => setIsCreatingNew(false)}
							>
								{t("modal.cancel")}
							</button>
							<button
								type="button"
								className="ivh-btn ivh-btn-primary"
								disabled={busy || !newTitle.trim()}
								onClick={() => void handleCreateFromForm()}
							>
								✓ {t("lists.createBtn")}
							</button>
						</div>
					</div>
				</div>
			) : null}

			{/* Starter Templates Strip (shown automatically when empty or toggled) */}
			{showTemplates || lists.length === 0 ? (
				<div className="ivh-panel-box ivh-lists-templates-box">
					<div className="ivh-sc-card-head">
						<h3>✨ {t("lists.templatesTitle")}</h3>
						<span className="ivh-sc-muted">{t("lists.templatesHint")}</span>
					</div>
					<div className="ivh-lists-templates-grid">
						{templates.map((tpl) => (
							<button
								key={tpl.id}
								type="button"
								className="ivh-list-template-card"
								disabled={busy}
								onClick={() => void handleCreateFromTemplate(tpl)}
							>
								<span className="ivh-list-tpl-icon">{tpl.icone}</span>
								<div className="ivh-list-tpl-body">
									<strong>{tpl.titulo}</strong>
									<span>{tpl.descricao}</span>
								</div>
								<span className={`ivh-list-mode-badge is-${tpl.modo}`}>
									{getModeLabel(tpl.modo)}
								</span>
							</button>
						))}
					</div>
				</div>
			) : null}

			{/* Lists Gallery Grid */}
			{filteredLists.length > 0 ? (
				<div className="ivh-lists-grid">
					{filteredLists.map((list) => {
						const summary = summariesByPath.get(list.filePath);
						if (!summary) return null;
						const covers = summary.previewCovers;

						return (
							<article
								key={list.filePath}
								className="ivh-list-card"
								onClick={() => onSelectListPath(list.filePath)}
							>
								<div className={`ivh-list-mosaic count-${Math.min(covers.length, 4)}`}>
									{covers.length > 0 ? (
										covers.map((url, idx) => (
											<img key={`${url}-${idx}`} src={url} alt="" loading="lazy" />
										))
									) : (
										<div className="ivh-list-mosaic-empty">
											<span>{list.icone}</span>
										</div>
									)}
									<div className="ivh-list-mosaic-overlay">
										<span className={`ivh-list-mode-badge is-${list.modo}`}>
											{getModeIcon(list.modo)} {getModeLabel(list.modo)}
										</span>
										{list.destaque ? (
											<span className="ivh-list-star-badge">★</span>
										) : null}
									</div>
								</div>

								<div className="ivh-list-card-body">
									<div className="ivh-list-card-title-row">
										<span className="ivh-list-card-icon">{list.icone}</span>
										<h3>{list.titulo}</h3>
									</div>
									{list.descricao ? (
										<p className="ivh-list-card-desc">{list.descricao}</p>
									) : null}

									<div className="ivh-list-card-progress">
										<div className="ivh-list-card-stats">
											<span>
												{summary.totalWorks} {L("obra(s)", "work(s)")}
											</span>
											<span>
												{summary.readWorks}/{summary.totalWorks} {L("lidas", "read")} ·{" "}
												{summary.progressPct}%
											</span>
										</div>
										<div className="ivh-kpi-bar">
											<div
												className="ivh-kpi-bar-fill is-green"
												style={{ width: `${summary.progressPct}%` }}
											/>
										</div>
									</div>

									{list.modo === "reading-order" && summary.nextToRead ? (
										<button
											type="button"
											className="ivh-list-card-next-btn"
											onClick={(e) => {
												e.stopPropagation();
												onSelectWork(summary.nextToRead!);
											}}
										>
											<span>▶ {t("lists.nextShort")}:</span>
											<strong>{summary.nextToRead.titulo}</strong>
										</button>
									) : null}
								</div>
							</article>
						);
					})}
				</div>
			) : lists.length > 0 ? (
				<div className="ivh-panel-box ivh-list-empty-box">
					<p>{t("lists.noSearchMatch")}</p>
				</div>
			) : null}
		</section>
	);
};

export { getWorkLinkStem };
