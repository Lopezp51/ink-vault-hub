import React, { useEffect, useRef, useState } from "react";
import { useI18n } from "../../i18n/react";
import type { WorkNotebookData } from "../../data/workNotebook";
import type { WorkRecord } from "../../types/work";

interface WorkNotebookPanelProps {
	work: WorkRecord;
	notebook: WorkNotebookData;
	onAddQuote: (entry: { text: string; page: number | null; speaker: string }) => Promise<void>;
	onDeleteQuote: (rawLine: string) => Promise<void>;
	onSaveReview: (reviewText: string) => Promise<void>;
	onRenderMarkdown?: (markdown: string, el: HTMLElement, sourcePath: string) => Promise<void>;
}

export const WorkNotebookPanel: React.FC<WorkNotebookPanelProps> = ({
	work,
	notebook,
	onAddQuote,
	onDeleteQuote,
	onSaveReview,
	onRenderMarkdown,
}) => {
	const { t, L } = useI18n();
	const [quoteText, setQuoteText] = useState("");
	const [quotePage, setQuotePage] = useState<string>(
		work.paginaAtual > 0 ? String(work.paginaAtual) : ""
	);
	const [quoteSpeaker, setQuoteSpeaker] = useState("");
	const [addingQuote, setAddingQuote] = useState(false);
	const [confirmDeleteQuote, setConfirmDeleteQuote] = useState<string | null>(null);

	const [editingReview, setEditingReview] = useState(false);
	const [reviewDraft, setReviewDraft] = useState(notebook.review);
	const [savingReview, setSavingReview] = useState(false);

	const reviewRenderRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		setReviewDraft(notebook.review);
		setEditingReview(false);
		setConfirmDeleteQuote(null);
	}, [work.filePath, notebook.review]);

	useEffect(() => {
		if (!confirmDeleteQuote) return;
		const id = window.setTimeout(() => setConfirmDeleteQuote(null), 4500);
		return () => window.clearTimeout(id);
	}, [confirmDeleteQuote]);

	useEffect(() => {
		const el = reviewRenderRef.current;
		if (!el || editingReview || !notebook.review.trim() || !onRenderMarkdown) return;
		el.empty();
		void onRenderMarkdown(notebook.review, el, work.filePath);
	}, [notebook.review, editingReview, work.filePath, onRenderMarkdown]);

	const handleSubmitQuote = async () => {
		if (!quoteText.trim()) return;
		setAddingQuote(true);
		try {
			const pg = quotePage.trim() ? Number(quotePage) : null;
			await onAddQuote({
				text: quoteText.trim(),
				page: pg !== null && Number.isFinite(pg) && pg > 0 ? Math.round(pg) : null,
				speaker: quoteSpeaker.trim(),
			});
			setQuoteText("");
			setQuoteSpeaker("");
		} finally {
			setAddingQuote(false);
		}
	};

	const handleSaveReviewClick = async () => {
		setSavingReview(true);
		try {
			await onSaveReview(reviewDraft);
			setEditingReview(false);
		} finally {
			setSavingReview(false);
		}
	};

	return (
		<div className="ivh-notebook-stack">
			{/* Notable Quotes Card */}
			<div className="ivh-panel-box ivh-nb-card">
				<div className="ivh-log-header">
					<span className="ivh-panel-kicker">💬 {t("notebook.quotesTitle")}</span>
					<span className="ivh-log-count">
						{notebook.quotes.length}{" "}
						{notebook.quotes.length === 1
							? L("citação", "quote")
							: L("citações", "quotes")}
					</span>
				</div>

				<div className="ivh-nb-quote-composer">
					<textarea
						rows={2}
						className="ivh-input ivh-log-textarea"
						value={quoteText}
						placeholder={t("notebook.quotePlaceholder")}
						onChange={(e) => setQuoteText(e.target.value)}
						onKeyDown={(e) => {
							if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
								e.preventDefault();
								void handleSubmitQuote();
							}
						}}
					/>
					<div className="ivh-nb-quote-meta-row">
						<input
							type="number"
							min={1}
							className="ivh-input ivh-input-page"
							value={quotePage}
							placeholder={L("Pág.", "Pg.")}
							onChange={(e) => setQuotePage(e.target.value)}
						/>
						<input
							type="text"
							className="ivh-input ivh-nb-speaker-input"
							value={quoteSpeaker}
							placeholder={L("Personagem / autor (opcional)", "Speaker / character (optional)")}
							onChange={(e) => setQuoteSpeaker(e.target.value)}
						/>
						<button
							type="button"
							className="ivh-btn ivh-btn-primary ivh-btn-strong"
							disabled={addingQuote || !quoteText.trim()}
							onClick={() => void handleSubmitQuote()}
						>
							+ {t("notebook.addQuote")}
						</button>
					</div>
				</div>

				{notebook.quotes.length > 0 ? (
					<div className="ivh-nb-quotes-list">
						{notebook.quotes.map((q, idx) => (
							<div key={`${q.rawLine}-${idx}`} className="ivh-nb-quote-item">
								<blockquote className="ivh-nb-quote-text">“{q.text}”</blockquote>
								<div className="ivh-nb-quote-footer">
									<div className="ivh-nb-quote-tags">
										{q.page ? (
											<span className="ivh-log-page-pill">
												{L(`pág. ${q.page}`, `p. ${q.page}`)}
											</span>
										) : null}
										{q.speaker ? (
											<span className="ivh-neutral-pill">{q.speaker}</span>
										) : null}
									</div>
									<div className="ivh-log-entry-actions">
										{confirmDeleteQuote === q.rawLine ? (
											<>
												<button
													type="button"
													className="ivh-log-confirm-btn"
													onClick={() => {
														setConfirmDeleteQuote(null);
														void onDeleteQuote(q.rawLine);
													}}
												>
													{L("Confirmar?", "Confirm?")}
												</button>
												<button
													type="button"
													className="ivh-log-cancel-btn"
													onClick={() => setConfirmDeleteQuote(null)}
												>
													{L("Não", "No")}
												</button>
											</>
										) : (
											<button
												type="button"
												className="ivh-log-del"
												onClick={() => setConfirmDeleteQuote(q.rawLine)}
												title={L("Remover citação", "Remove quote")}
											>
												×
											</button>
										)}
									</div>
								</div>
							</div>
						))}
					</div>
				) : (
					<div className="ivh-log-empty">{t("notebook.noQuotes")}</div>
				)}
			</div>

			{/* Editorial Review Card */}
			<div className="ivh-panel-box ivh-nb-card">
				<div className="ivh-log-header">
					<span className="ivh-panel-kicker">📝 {t("notebook.reviewTitle")}</span>
					{!editingReview ? (
						<button
							type="button"
							className="ivh-btn ivh-btn-subtle"
							onClick={() => {
								setReviewDraft(notebook.review);
								setEditingReview(true);
							}}
						>
							✎ {notebook.review ? L("Editar resenha", "Edit review") : L("Escrever resenha", "Write review")}
						</button>
					) : null}
				</div>

				{editingReview ? (
					<div className="ivh-nb-review-editor">
						<textarea
							rows={6}
							className="ivh-input ivh-log-textarea"
							value={reviewDraft}
							placeholder={t("notebook.reviewPlaceholder")}
							autoFocus
							onChange={(e) => setReviewDraft(e.target.value)}
						/>
						<div className="ivh-nb-review-actions">
							<button
								type="button"
								className="ivh-btn ivh-btn-subtle"
								onClick={() => {
									setReviewDraft(notebook.review);
									setEditingReview(false);
								}}
							>
								{t("modal.cancel")}
							</button>
							<button
								type="button"
								className="ivh-btn ivh-btn-primary ivh-btn-strong"
								disabled={savingReview}
								onClick={() => void handleSaveReviewClick()}
							>
								{savingReview ? t("modal.saving") : `✓ ${t("modal.save")}`}
							</button>
						</div>
					</div>
				) : notebook.review.trim() ? (
					onRenderMarkdown ? (
						<div ref={reviewRenderRef} className="ivh-nb-review-rendered markdown-rendered" />
					) : (
						<p className="ivh-modal-notes">{notebook.review}</p>
					)
				) : (
					<div className="ivh-log-empty">{t("notebook.noReview")}</div>
				)}
			</div>
		</div>
	);
};
