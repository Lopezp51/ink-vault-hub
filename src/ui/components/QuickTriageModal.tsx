import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	buildTriageQueue,
	buildUndoPatches,
	computeTriagePresetCounts,
	createEmptyBulkWorkDraft,
	FLASHCARD_OWNERSHIP_SHORTCUTS,
	FLASHCARD_RATING_SHORTCUTS,
	FLASHCARD_STATUS_SHORTCUTS,
	hasBulkDraftChanges,
	planBulkWorkPatches,
	planSingleWorkPatch,
	type BulkWorkEditDraft,
	type FlashcardKeyGroup,
	type PlannedWorkPatch,
	type TriageMode,
	type TriagePresetId,
	type TriageUndoEntry,
} from "../../data/quickTriage";
import {
	OWNERSHIP_STATUSES,
	OWNERSHIP_STATUS_COLORS,
	READING_STATUSES,
	READING_STATUS_COLORS,
} from "../../data/publishersAndTypes";
import { StarRating } from "./StarRating";
import type {
	OwnershipStatus,
	ReadingStatus,
	WorkEditableFields,
	WorkRecord,
} from "../../types/work";

interface QuickTriageModalProps {
	allWorks: WorkRecord[];
	filteredWorks: WorkRecord[];
	initialPreset?: TriagePresetId;
	onApplyPatches: (patches: PlannedWorkPatch[], noticeLabel?: string) => Promise<number>;
	onOpenWork: (work: WorkRecord) => void;
	onClose: () => void;
}

const RATING_STEPS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];

export const QuickTriageModal: React.FC<QuickTriageModalProps> = ({
	allWorks,
	filteredWorks,
	initialPreset,
	onApplyPatches,
	onOpenWork,
	onClose,
}) => {
	const { t, L, getOwnershipLabel, getReadingStatusLabel, getWorkTypeLabel } = useI18n();

	const counts = useMemo(
		() => computeTriagePresetCounts(allWorks, filteredWorks),
		[allWorks, filteredWorks]
	);

	const defaultPreset: TriagePresetId = useMemo(() => {
		if (initialPreset) return initialPreset;
		if (counts.unreviewed > 0) return "unreviewed";
		if (counts.missingRatingRead > 0) return "missing-rating-read";
		return "current-filter";
	}, [initialPreset, counts.unreviewed, counts.missingRatingRead]);

	const [preset, setPreset] = useState<TriagePresetId>(defaultPreset);
	const [mode, setMode] = useState<TriageMode>("flashcard");
	const [keyGroup, setKeyGroup] = useState<FlashcardKeyGroup>("reading-status");
	const [search, setSearch] = useState("");
	const [autoAdvance, setAutoAdvance] = useState(true);
	const [skippedPaths, setSkippedPaths] = useState<Set<string>>(() => new Set());
	const [flashIndex, setFlashIndex] = useState(0);
	const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
	const lastClickedRowRef = useRef<number | null>(null);
	const [bulkDraft, setBulkDraft] = useState<BulkWorkEditDraft>(() => createEmptyBulkWorkDraft());
	const [bulkSetSeriesEnabled, setBulkSetSeriesEnabled] = useState(false);
	const [bulkSeriesInput, setBulkSeriesInput] = useState("");
	const [undoStack, setUndoStack] = useState<TriageUndoEntry[]>([]);
	const [busy, setBusy] = useState(false);

	const queue = useMemo(
		() => buildTriageQueue(allWorks, filteredWorks, preset, search, skippedPaths),
		[allWorks, filteredWorks, preset, search, skippedPaths]
	);

	// Keep flashIndex in bounds when queue shrinks
	useEffect(() => {
		if (queue.length === 0) {
			setFlashIndex(0);
		} else if (flashIndex >= queue.length) {
			setFlashIndex(0);
		}
	}, [queue.length, flashIndex]);

	const currentWork = queue[flashIndex] ?? queue[0] ?? null;

	const handleChangePreset = (next: TriagePresetId) => {
		setPreset(next);
		setFlashIndex(0);
		setSkippedPaths(new Set());
		setSelectedPaths(new Set());
		lastClickedRowRef.current = null;
	};

	const handleUndo = useCallback(async () => {
		if (busy || undoStack.length === 0) return;
		const top = undoStack[undoStack.length - 1];
		setBusy(true);
		try {
			await onApplyPatches(
				buildUndoPatches(top.patches),
				t("triage.undoneNotice", { label: top.label })
			);
			setUndoStack((prev) => prev.slice(0, -1));
		} finally {
			setBusy(false);
		}
	}, [busy, undoStack, onApplyPatches, t]);

	const applyFlashcardPatch = useCallback(
		async (
			work: WorkRecord,
			patch: Partial<WorkEditableFields>,
			label: string,
			shouldAdvance = autoAdvance
		) => {
			if (busy) return;
			const planned = planSingleWorkPatch(work, patch);
			if (!planned) {
				if (shouldAdvance && queue.length > 1) {
					setFlashIndex((i) => (i + 1) % queue.length);
				}
				return;
			}

			// Predict if this edit will remove the item from the active preset queue
			const willLeaveQueue =
				(preset === "unreviewed" && patch.revisado === true) ||
				(preset === "missing-rating-read" &&
					(patch.nota !== undefined && patch.nota !== null)) ||
				(preset === "missing-series" && Boolean(patch.serie?.trim()));

			setBusy(true);
			try {
				await onApplyPatches([planned]);
				setUndoStack((prev) => [
					...prev.slice(-29),
					{
						id: `u-${Date.now()}`,
						label,
						patches: [planned],
					},
				]);
				if (shouldAdvance && !willLeaveQueue && queue.length > 1) {
					setFlashIndex((i) => (i + 1) % queue.length);
				}
			} finally {
				setBusy(false);
			}
		},
		[busy, autoAdvance, preset, queue.length, onApplyPatches]
	);

	const handleSkipCurrent = useCallback(() => {
		if (!currentWork || queue.length <= 1) return;
		setSkippedPaths((prev) => {
			const next = new Set(prev);
			next.add(currentWork.filePath);
			return next;
		});
	}, [currentWork, queue.length]);

	// Keyboard shortcuts (Flashcard 1-6 / 0 / F / R / Space / Arrows + global Ctrl+Z / Esc)
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			const target = e.target as HTMLElement | null;
			const inInput =
				target &&
				(target.tagName === "INPUT" ||
					target.tagName === "TEXTAREA" ||
					target.tagName === "SELECT" ||
					target.isContentEditable);

			if (e.key === "Escape") {
				e.preventDefault();
				onClose();
				return;
			}

			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !inInput) {
				e.preventDefault();
				void handleUndo();
				return;
			}

			if (inInput || mode !== "flashcard" || !currentWork || busy) return;

			const lower = e.key.toLowerCase();
			if (lower === "f") {
				e.preventDefault();
				void applyFlashcardPatch(
					currentWork,
					{ favorito: !currentWork.favorito },
					`${currentWork.titulo} (${L("Favorito", "Favorite")})`,
					false
				);
				return;
			}
			if (lower === "r") {
				e.preventDefault();
				void applyFlashcardPatch(
					currentWork,
					{ revisado: !currentWork.revisado },
					`${currentWork.titulo} (${L("Revisado", "Reviewed")})`
				);
				return;
			}
			if (e.key === " " || e.key === "ArrowRight") {
				e.preventDefault();
				handleSkipCurrent();
				return;
			}
			if (e.key === "ArrowLeft" && queue.length > 1) {
				e.preventDefault();
				setFlashIndex((i) => (i - 1 + queue.length) % queue.length);
				return;
			}

			if (keyGroup === "reading-status") {
				const hit = FLASHCARD_STATUS_SHORTCUTS.find((s) => s.key === e.key);
				if (hit) {
					e.preventDefault();
					void applyFlashcardPatch(
						currentWork,
						{ statusLeitura: hit.value },
						`${currentWork.titulo} → ${getReadingStatusLabel(hit.value)}`
					);
				}
			} else if (keyGroup === "rating") {
				const hit = FLASHCARD_RATING_SHORTCUTS.find((s) => s.key === e.key);
				if (hit) {
					e.preventDefault();
					void applyFlashcardPatch(
						currentWork,
						{ nota: hit.value },
						`${currentWork.titulo} → ${hit.value !== null ? `${hit.value}★` : L("Sem nota", "No rating")}`
					);
				}
			} else if (keyGroup === "ownership") {
				const hit = FLASHCARD_OWNERSHIP_SHORTCUTS.find((s) => s.key === e.key);
				if (hit) {
					e.preventDefault();
					void applyFlashcardPatch(
						currentWork,
						{ posse: hit.value },
						`${currentWork.titulo} → ${getOwnershipLabel(hit.value)}`
					);
				}
			}
		};

		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [
		onClose,
		handleUndo,
		mode,
		currentWork,
		busy,
		keyGroup,
		queue.length,
		applyFlashcardPatch,
		handleSkipCurrent,
		L,
		getReadingStatusLabel,
		getOwnershipLabel,
	]);

	// Bulk selection with Shift+Click
	const handleRowCheckboxClick = (
		index: number,
		filePath: string,
		shiftKey: boolean
	) => {
		setSelectedPaths((prev) => {
			const next = new Set(prev);
			if (shiftKey && lastClickedRowRef.current !== null) {
				const start = Math.min(lastClickedRowRef.current, index);
				const end = Math.max(lastClickedRowRef.current, index);
				const shouldSelect = !prev.has(filePath);
				for (let i = start; i <= end; i += 1) {
					const row = queue[i];
					if (!row) continue;
					if (shouldSelect) next.add(row.filePath);
					else next.delete(row.filePath);
				}
			} else if (next.has(filePath)) {
				next.delete(filePath);
			} else {
				next.add(filePath);
			}
			return next;
		});
		lastClickedRowRef.current = index;
	};

	const effectiveBulkDraft: BulkWorkEditDraft = useMemo(
		() => ({
			...bulkDraft,
			serie: bulkSetSeriesEnabled ? bulkSeriesInput : null,
		}),
		[bulkDraft, bulkSetSeriesEnabled, bulkSeriesInput]
	);

	const selectedWorks = useMemo(
		() => queue.filter((w) => selectedPaths.has(w.filePath)),
		[queue, selectedPaths]
	);

	const handleApplyBulk = async () => {
		if (busy || selectedWorks.length === 0 || !hasBulkDraftChanges(effectiveBulkDraft)) return;
		const patches = planBulkWorkPatches(selectedWorks, effectiveBulkDraft);
		if (patches.length === 0) return;

		setBusy(true);
		try {
			const count = await onApplyPatches(
				patches,
				t("triage.bulkAppliedNotice", { count: patches.length })
			);
			setUndoStack((prev) => [
				...prev.slice(-29),
				{
					id: `b-${Date.now()}`,
					label: t("triage.bulkUndoLabel", { count }),
					patches,
				},
			]);
			setBulkDraft(createEmptyBulkWorkDraft());
			setBulkSetSeriesEnabled(false);
			setBulkSeriesInput("");
		} finally {
			setBusy(false);
		}
	};

	const presets: Array<{ id: TriagePresetId; label: string; count: number }> = [
		{ id: "unreviewed", label: t("triage.preset.unreviewed"), count: counts.unreviewed },
		{
			id: "missing-rating-read",
			label: t("triage.preset.missingRating"),
			count: counts.missingRatingRead,
		},
		{ id: "missing-series", label: t("triage.preset.missingSeries"), count: counts.missingSeries },
		{ id: "missing-cover", label: t("triage.preset.missingCover"), count: counts.missingCover },
		{ id: "current-filter", label: t("triage.preset.currentFilter"), count: counts.currentFilter },
	];

	return (
		<div className="ivh-modal-backdrop" onClick={onClose}>
			<div
				className="ivh-modal ivh-modal-triage"
				onClick={(e) => e.stopPropagation()}
			>
				{/* Header */}
				<div className="ivh-triage-header">
					<div className="ivh-triage-header-title">
						<span className="ivh-add-kicker">⚡ {t("triage.kicker")}</span>
						<h2>{t("triage.title")}</h2>
					</div>

					<div className="ivh-triage-header-controls">
						<div className="ivh-view-switch" role="group">
							<button
								type="button"
								className={`ivh-seg-btn ${mode === "flashcard" ? "is-active" : ""}`}
								onClick={() => setMode("flashcard")}
							>
								⚡ {t("triage.mode.flashcard")}
							</button>
							<button
								type="button"
								className={`ivh-seg-btn ${mode === "bulk" ? "is-active" : ""}`}
								onClick={() => setMode("bulk")}
							>
								📋 {t("triage.mode.bulk")}
							</button>
						</div>

						<button
							type="button"
							className="ivh-btn"
							disabled={busy || undoStack.length === 0}
							onClick={() => void handleUndo()}
							title="Ctrl+Z"
						>
							↶ {t("triage.undo")}
							{undoStack.length > 0 ? ` (${undoStack.length})` : ""}
						</button>

						<button
							type="button"
							className="ivh-btn"
							onClick={onClose}
							aria-label={t("modal.close")}
						>
							×
						</button>
					</div>
				</div>

				{/* Preset Queue Strip */}
				<div className="ivh-triage-presets-bar">
					<div className="ivh-triage-presets">
						{presets.map((p) => (
							<button
								key={p.id}
								type="button"
								className={`ivh-sc-lens-btn ${preset === p.id ? "is-active" : ""}`}
								onClick={() => handleChangePreset(p.id)}
							>
								{p.label} ({p.count})
							</button>
						))}
					</div>
					<input
						type="text"
						className="ivh-input ivh-triage-search"
						placeholder={t("triage.searchPlaceholder")}
						value={search}
						onChange={(e) => {
							setSearch(e.target.value);
							setFlashIndex(0);
						}}
					/>
				</div>

				{/* Body */}
				<div className="ivh-triage-body">
					{queue.length === 0 ? (
						<div className="ivh-triage-empty">
							<span>🎉</span>
							<h3>{t("triage.emptyTitle")}</h3>
							<p>{t("triage.emptyDesc")}</p>
						</div>
					) : mode === "flashcard" && currentWork ? (
						<div className="ivh-triage-flash-grid">
							{/* Left: Poster + quick metadata */}
							<div className="ivh-triage-flash-left">
								{currentWork.coverUrl ? (
									<img
										src={currentWork.coverUrl}
										alt={currentWork.titulo}
										className="ivh-triage-poster"
									/>
								) : (
									<div className="ivh-triage-poster ivh-cover-fallback">
										<span>{getWorkTypeLabel(currentWork.workTypeId)}</span>
										<strong>{currentWork.titulo}</strong>
									</div>
								)}
								<div className="ivh-triage-counter">
									{flashIndex + 1} / {queue.length}
								</div>
								<button
									type="button"
									className="ivh-btn"
									onClick={() => {
										onClose();
										onOpenWork(currentWork);
									}}
								>
									{t("triage.openFullModal")} ↗
								</button>
							</div>

							{/* Right: Work info + Shortcut Pad */}
							<div className="ivh-triage-flash-right">
								<div className="ivh-triage-work-head">
									<div className="ivh-triage-work-badges">
										<span className="ivh-neutral-pill">
											{getWorkTypeLabel(currentWork.workTypeId)}
										</span>
										{currentWork.allPublishers.slice(0, 2).map((pub) => (
											<span key={pub} className="ivh-neutral-pill">
												{pub}
											</span>
										))}
										<span
											className="ivh-neutral-pill"
											style={{
												borderColor: OWNERSHIP_STATUS_COLORS[currentWork.posse],
											}}
										>
											{getOwnershipLabel(currentWork.posse)}
										</span>
										<span
											className="ivh-neutral-pill"
											style={{
												color: READING_STATUS_COLORS[currentWork.statusLeitura],
											}}
										>
											{getReadingStatusLabel(currentWork.statusLeitura)}
										</span>
										{currentWork.nota !== null ? (
											<span className="ivh-neutral-pill">
												<StarRating rating={currentWork.nota} size="sm" />
											</span>
										) : null}
									</div>
									<h3>{currentWork.titulo}</h3>
									<span className="ivh-sc-muted">
										{currentWork.serie
											? `${currentWork.serie}${currentWork.volume ? ` #${currentWork.volume}` : ""}`
											: L("Sem série definida", "No series assigned")}
										{currentWork.paginas ? ` · ${currentWork.paginas}p` : ""}
									</span>
								</div>

								{/* Key Group Switcher */}
								<div className="ivh-panel-box ivh-triage-pad">
									<div className="ivh-triage-pad-top">
										<div className="ivh-triage-keygroup-tabs">
											<button
												type="button"
												className={`ivh-center-tab ${
													keyGroup === "reading-status" ? "is-active" : ""
												}`}
												onClick={() => setKeyGroup("reading-status")}
											>
												📖 {t("triage.keyGroup.status")}
											</button>
											<button
												type="button"
												className={`ivh-center-tab ${
													keyGroup === "rating" ? "is-active" : ""
												}`}
												onClick={() => setKeyGroup("rating")}
											>
												★ {t("triage.keyGroup.rating")}
											</button>
											<button
												type="button"
												className={`ivh-center-tab ${
													keyGroup === "ownership" ? "is-active" : ""
												}`}
												onClick={() => setKeyGroup("ownership")}
											>
												📦 {t("triage.keyGroup.ownership")}
											</button>
										</div>

										<label className="ivh-check-inline">
											<input
												type="checkbox"
												checked={autoAdvance}
												onChange={(e) => setAutoAdvance(e.target.checked)}
											/>
											<span>{t("triage.autoAdvance")}</span>
										</label>
									</div>

									{keyGroup === "reading-status" ? (
										<div className="ivh-triage-keys-grid">
											{FLASHCARD_STATUS_SHORTCUTS.map((s) => (
												<button
													key={s.key}
													type="button"
													className={`ivh-triage-key-btn ${
														currentWork.statusLeitura === s.value ? "is-current" : ""
													}`}
													disabled={busy}
													onClick={() =>
														void applyFlashcardPatch(
															currentWork,
															{ statusLeitura: s.value },
															`${currentWork.titulo} → ${getReadingStatusLabel(s.value)}`
														)
													}
												>
													<kbd>{s.key}</kbd>
													<span>{getReadingStatusLabel(s.value)}</span>
												</button>
											))}
										</div>
									) : null}

									{keyGroup === "rating" ? (
										<div className="ivh-triage-rating-pad">
											<div className="ivh-triage-keys-grid">
												{FLASHCARD_RATING_SHORTCUTS.map((r) => (
													<button
														key={r.key}
														type="button"
														className={`ivh-triage-key-btn ${
															currentWork.nota === r.value ? "is-current" : ""
														}`}
														disabled={busy}
														onClick={() =>
															void applyFlashcardPatch(
																currentWork,
																{ nota: r.value },
																`${currentWork.titulo} → ${r.label}`
															)
														}
													>
														<kbd>{r.key}</kbd>
														<span>
															{r.value === null
																? L("Limpar nota", "Clear rating")
																: r.label}
														</span>
													</button>
												))}
											</div>
											<div className="ivh-triage-half-stars">
												{RATING_STEPS.map((val) => (
													<button
														key={val}
														type="button"
														className={`ivh-btn ivh-btn-xs ${
															currentWork.nota === val ? "ivh-btn-primary" : ""
														}`}
														disabled={busy}
														onClick={() =>
															void applyFlashcardPatch(
																currentWork,
																{ nota: val },
																`${currentWork.titulo} → ${val}★`
															)
														}
													>
														★ {val}
													</button>
												))}
											</div>
										</div>
									) : null}

									{keyGroup === "ownership" ? (
										<div className="ivh-triage-keys-grid">
											{FLASHCARD_OWNERSHIP_SHORTCUTS.map((o) => (
												<button
													key={o.key}
													type="button"
													className={`ivh-triage-key-btn ${
														currentWork.posse === o.value ? "is-current" : ""
													}`}
													disabled={busy}
													onClick={() =>
														void applyFlashcardPatch(
															currentWork,
															{ posse: o.value },
															`${currentWork.titulo} → ${getOwnershipLabel(o.value)}`
														)
													}
												>
													<kbd>{o.key}</kbd>
													<span>{getOwnershipLabel(o.value)}</span>
												</button>
											))}
										</div>
									) : null}
								</div>

								{/* Universal Quick Actions */}
								<div className="ivh-triage-universal-bar">
									<button
										type="button"
										className={`ivh-btn ${currentWork.favorito ? "is-fav-on" : ""}`}
										disabled={busy}
										onClick={() =>
											void applyFlashcardPatch(
												currentWork,
												{ favorito: !currentWork.favorito },
												`${currentWork.titulo} (${L("Favorito", "Favorite")})`,
												false
											)
										}
									>
										<kbd>F</kbd> ♥ {L("Favorito", "Favorite")}
									</button>

									<button
										type="button"
										className={`ivh-btn ${currentWork.revisado ? "ivh-btn-primary" : ""}`}
										disabled={busy}
										onClick={() =>
											void applyFlashcardPatch(
												currentWork,
												{ revisado: !currentWork.revisado },
												`${currentWork.titulo} (${L("Revisado", "Reviewed")})`
											)
										}
									>
										<kbd>R</kbd> ✓ {L("Revisado", "Reviewed")}
									</button>

									<div className="ivh-triage-nav-spacer" />

									<button
										type="button"
										className="ivh-btn"
										disabled={queue.length <= 1}
										onClick={() =>
											setFlashIndex((i) => (i - 1 + queue.length) % queue.length)
										}
									>
										← {L("Anterior", "Prev")}
									</button>
									<button
										type="button"
										className="ivh-btn"
										disabled={queue.length <= 1}
										onClick={handleSkipCurrent}
									>
										{L("Pular", "Skip")} <kbd>Space</kbd>
									</button>
								</div>
							</div>
						</div>
					) : (
						/* BULK TABLE MODE */
						<div className="ivh-triage-bulk-layout">
							<div className="ivh-triage-bulk-table-wrap">
								<div className="ivh-triage-bulk-select-bar">
									<span>
										<strong>{selectedWorks.length}</strong> / {queue.length}{" "}
										{t("triage.selectedCount")} ·{" "}
										<span className="ivh-sc-muted">{t("triage.shiftHint")}</span>
									</span>
									<div className="ivh-list-detail-actions">
										<button
											type="button"
											className="ivh-btn ivh-btn-xs"
											onClick={() =>
												setSelectedPaths(new Set(queue.map((w) => w.filePath)))
											}
										>
											{t("triage.selectAll")}
										</button>
										<button
											type="button"
											className="ivh-btn ivh-btn-xs"
											disabled={selectedPaths.size === 0}
											onClick={() => setSelectedPaths(new Set())}
										>
											{t("triage.clearSelection")}
										</button>
									</div>
								</div>

								<div className="ivh-triage-table-scroll">
									{queue.map((w, idx) => {
										const checked = selectedPaths.has(w.filePath);
										return (
											<div
												key={w.filePath}
												className={`ivh-triage-table-row ${checked ? "is-selected" : ""}`}
												onClick={(e) =>
													handleRowCheckboxClick(idx, w.filePath, e.shiftKey)
												}
											>
												<input
													type="checkbox"
													checked={checked}
													onChange={() => {}}
													aria-label={w.titulo}
												/>
												{w.coverUrl ? (
													<img src={w.coverUrl} alt="" className="ivh-triage-row-thumb" />
												) : (
													<span className="ivh-triage-row-thumb ivh-cover-fallback">📘</span>
												)}
												<div className="ivh-triage-row-title">
													<strong>{w.titulo}</strong>
													<span>{w.serie || "—"}</span>
												</div>
												<span className="ivh-triage-row-cell">
													{getOwnershipLabel(w.posse)}
												</span>
												<span
													className="ivh-triage-row-cell"
													style={{ color: READING_STATUS_COLORS[w.statusLeitura] }}
												>
													{getReadingStatusLabel(w.statusLeitura)}
												</span>
												<span className="ivh-triage-row-cell">
													{w.nota !== null ? `★ ${w.nota}` : "—"}
												</span>
												<span className="ivh-triage-row-cell">
													{w.revisado ? "✓" : "○"}
												</span>
											</div>
										);
									})}
								</div>
							</div>

							<aside className="ivh-panel-box ivh-triage-bulk-panel">
								<h3>📋 {t("triage.bulkEditorTitle")}</h3>

								<label className="ivh-field">
									<span>{L("Posse / Situação", "Ownership")}</span>
									<select
										className="ivh-select"
										value={bulkDraft.posse ?? "__keep__"}
										onChange={(e) =>
											setBulkDraft((d) => ({
												...d,
												posse:
													e.target.value === "__keep__"
														? null
														: (e.target.value as OwnershipStatus),
											}))
										}
									>
										<option value="__keep__">— {t("triage.keepCurrent")} —</option>
										{OWNERSHIP_STATUSES.map((st) => (
											<option key={st} value={st}>
												{getOwnershipLabel(st)}
											</option>
										))}
									</select>
								</label>

								<label className="ivh-field">
									<span>{L("Status de Leitura", "Reading Status")}</span>
									<select
										className="ivh-select"
										value={bulkDraft.statusLeitura ?? "__keep__"}
										onChange={(e) =>
											setBulkDraft((d) => ({
												...d,
												statusLeitura:
													e.target.value === "__keep__"
														? null
														: (e.target.value as ReadingStatus),
											}))
										}
									>
										<option value="__keep__">— {t("triage.keepCurrent")} —</option>
										{READING_STATUSES.map((st) => (
											<option key={st} value={st}>
												{getReadingStatusLabel(st)}
											</option>
										))}
									</select>
								</label>

								<label className="ivh-field">
									<span>{L("Nota (0–5)", "Rating (0–5)")}</span>
									<select
										className="ivh-select"
										value={
											bulkDraft.nota === null
												? "__keep__"
												: bulkDraft.nota === ""
													? "__clear__"
													: String(bulkDraft.nota)
										}
										onChange={(e) => {
											const v = e.target.value;
											setBulkDraft((d) => ({
												...d,
												nota:
													v === "__keep__"
														? null
														: v === "__clear__"
															? ""
															: Number(v),
											}));
										}}
									>
										<option value="__keep__">— {t("triage.keepCurrent")} —</option>
										<option value="__clear__">{L("Limpar nota", "Clear rating")}</option>
										{RATING_STEPS.map((val) => (
											<option key={val} value={String(val)}>
												★ {val}
											</option>
										))}
									</select>
								</label>

								<div className="ivh-field">
									<label className="ivh-check-inline">
										<input
											type="checkbox"
											checked={bulkSetSeriesEnabled}
											onChange={(e) => setBulkSetSeriesEnabled(e.target.checked)}
										/>
										<span>{L("Definir Série", "Set Series")}</span>
									</label>
									{bulkSetSeriesEnabled ? (
										<input
											type="text"
											className="ivh-input"
											placeholder={L("Nome da série...", "Series name...")}
											value={bulkSeriesInput}
											onChange={(e) => setBulkSeriesInput(e.target.value)}
										/>
									) : null}
								</div>

								<label className="ivh-field">
									<span>+ {L("Adicionar Coleção / Saga", "Add Collection / Saga")}</span>
									<input
										type="text"
										className="ivh-input"
										placeholder={L("Ex.: Universo Absolute", "e.g., Absolute Universe")}
										value={bulkDraft.colecaoAdd}
										onChange={(e) =>
											setBulkDraft((d) => ({ ...d, colecaoAdd: e.target.value }))
										}
									/>
								</label>

								<label className="ivh-field">
									<span>+ 👤 {t("characters.bulkAddLabel")}</span>
									<input
										type="text"
										className="ivh-input"
										placeholder={L(
											"Ex.: Mulher-Maravilha (Absolute)",
											"e.g., Wonder Woman (Absolute)"
										)}
										value={bulkDraft.personagemAdd}
										onChange={(e) =>
											setBulkDraft((d) => ({ ...d, personagemAdd: e.target.value }))
										}
									/>
								</label>

								<div className="ivh-triage-bulk-two-col">
									<label className="ivh-field">
										<span>+ {L("Selo", "Imprint")}</span>
										<input
											type="text"
											className="ivh-input"
											placeholder="DC, Marvel..."
											value={bulkDraft.seloAdd}
											onChange={(e) =>
												setBulkDraft((d) => ({ ...d, seloAdd: e.target.value }))
											}
										/>
									</label>
									<label className="ivh-field">
										<span>+ {L("Editora", "Publisher")}</span>
										<input
											type="text"
											className="ivh-input"
											placeholder="Panini, JBC..."
											value={bulkDraft.editoraAdd}
											onChange={(e) =>
												setBulkDraft((d) => ({ ...d, editoraAdd: e.target.value }))
											}
										/>
									</label>
								</div>

								<div className="ivh-triage-bulk-two-col">
									<label className="ivh-field">
										<span>{L("Favorito", "Favorite")}</span>
										<select
											className="ivh-select"
											value={
												bulkDraft.favorito === null
													? "__keep__"
													: bulkDraft.favorito
														? "true"
														: "false"
											}
											onChange={(e) =>
												setBulkDraft((d) => ({
													...d,
													favorito:
														e.target.value === "__keep__"
															? null
															: e.target.value === "true",
												}))
											}
										>
											<option value="__keep__">{t("triage.keepCurrent")}</option>
											<option value="true">{L("Sim", "Yes")}</option>
											<option value="false">{L("Não", "No")}</option>
										</select>
									</label>

									<label className="ivh-field">
										<span>{L("Revisado", "Reviewed")}</span>
										<select
											className="ivh-select"
											value={
												bulkDraft.revisado === null
													? "__keep__"
													: bulkDraft.revisado
														? "true"
														: "false"
											}
											onChange={(e) =>
												setBulkDraft((d) => ({
													...d,
													revisado:
														e.target.value === "__keep__"
															? null
															: e.target.value === "true",
												}))
											}
										>
											<option value="__keep__">{t("triage.keepCurrent")}</option>
											<option value="true">{L("Sim", "Yes")}</option>
											<option value="false">{L("Não", "No")}</option>
										</select>
									</label>
								</div>

								<div className="ivh-triage-bulk-actions">
									<button
										type="button"
										className="ivh-btn ivh-btn-primary"
										disabled={
											busy ||
											selectedWorks.length === 0 ||
											!hasBulkDraftChanges(effectiveBulkDraft)
										}
										onClick={() => void handleApplyBulk()}
									>
										✓ {t("triage.applyBulk", { count: selectedWorks.length })}
									</button>
									<button
										type="button"
										className="ivh-btn"
										onClick={() => {
											setBulkDraft(createEmptyBulkWorkDraft());
											setBulkSetSeriesEnabled(false);
											setBulkSeriesInput("");
										}}
									>
										{t("triage.resetDraft")}
									</button>
								</div>
							</aside>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
