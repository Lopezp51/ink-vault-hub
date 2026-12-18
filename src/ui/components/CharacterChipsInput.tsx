import React, { useMemo, useState } from "react";
import { useI18n } from "../../i18n/react";
import {
	normalizeCharacterKey,
	parseCharacterVariantSyntax,
	stripCharacterLink,
} from "../../data/characters";
import type { CharacterRecord } from "../../types/work";

interface CharacterChipsInputProps {
	value: string[];
	onChange: (next: string[]) => void;
	knownCharacters?: CharacterRecord[];
}

export const CharacterChipsInput: React.FC<CharacterChipsInputProps> = ({
	value,
	onChange,
	knownCharacters = [],
}) => {
	const { t } = useI18n();
	const [inputVal, setInputVal] = useState("");
	const [open, setOpen] = useState(false);

	const selectedKeys = useMemo(
		() => new Set(value.map(normalizeCharacterKey)),
		[value]
	);

	const suggestions = useMemo(() => {
		const q = inputVal.trim().toLowerCase();
		const list = knownCharacters.filter(
			(c) => !selectedKeys.has(normalizeCharacterKey(c.nome))
		);
		if (!q) return list.slice(0, 10);
		return list
			.filter(
				(c) =>
					c.nome.toLowerCase().includes(q) ||
					c.personagemBase.toLowerCase().includes(q) ||
					c.linhaVariante.toLowerCase().includes(q) ||
					c.universo.toLowerCase().includes(q)
			)
			.slice(0, 10);
	}, [knownCharacters, selectedKeys, inputVal]);

	const addCharacter = (raw: string) => {
		const clean = stripCharacterLink(raw);
		if (!clean) return;
		const key = normalizeCharacterKey(clean);
		if (selectedKeys.has(key)) {
			setInputVal("");
			return;
		}
		onChange([...value, clean]);
		setInputVal("");
	};

	const removeCharacter = (target: string) => {
		const key = normalizeCharacterKey(target);
		onChange(value.filter((item) => normalizeCharacterKey(item) !== key));
	};

	const parsedInput = parseCharacterVariantSyntax(inputVal);

	return (
		<div className="ivh-char-input-wrap">
			{value.length > 0 ? (
				<div className="ivh-char-chips-selected">
					{value.map((name) => {
						const parsed = parseCharacterVariantSyntax(name);
						return (
							<span
								key={name}
								className={`ivh-char-pill ${parsed.isVariant ? "is-variant" : "is-base"}`}
							>
								<span>
									{parsed.isVariant ? "💠" : "🌟"} {name}
								</span>
								<button
									type="button"
									onClick={() => removeCharacter(name)}
									aria-label={`Remove ${name}`}
								>
									×
								</button>
							</span>
						);
					})}
				</div>
			) : null}

			<div className="ivh-char-input-row">
				<input
					type="text"
					className="ivh-input"
					placeholder={t("characters.inputPlaceholder")}
					value={inputVal}
					onFocus={() => setOpen(true)}
					onBlur={() => window.setTimeout(() => setOpen(false), 160)}
					onChange={(e) => {
						setInputVal(e.target.value);
						setOpen(true);
					}}
					onKeyDown={(e) => {
						if ((e.key === "Enter" || e.key === ",") && inputVal.trim()) {
							e.preventDefault();
							addCharacter(inputVal);
						}
					}}
				/>
				<button
					type="button"
					className="ivh-btn ivh-btn-subtle"
					disabled={!inputVal.trim()}
					onMouseDown={(e) => e.preventDefault()}
					onClick={() => addCharacter(inputVal)}
				>
					+ {t("lists.add")}
				</button>
			</div>

			{open && (suggestions.length > 0 || inputVal.trim()) ? (
				<div className="ivh-char-autocomplete">
					{suggestions.map((c) => (
						<button
							key={c.filePath}
							type="button"
							className="ivh-char-ac-item"
							onMouseDown={(e) => {
								e.preventDefault();
								addCharacter(c.nome);
							}}
						>
							<span>
								{c.variante ? "💠" : "🌟"} <strong>{c.nome}</strong>
							</span>
							{c.variante && c.personagemBase ? (
								<small>→ {c.personagemBase}</small>
							) : c.editora ? (
								<small>{c.editora}</small>
							) : null}
						</button>
					))}
					{inputVal.trim() && !selectedKeys.has(normalizeCharacterKey(inputVal)) ? (
						<button
							type="button"
							className="ivh-char-ac-item is-create"
							onMouseDown={(e) => {
								e.preventDefault();
								addCharacter(inputVal);
							}}
						>
							<span>
								+ {parsedInput.isVariant ? "💠" : "🌟"}{" "}
								<strong>{stripCharacterLink(inputVal)}</strong>
							</span>
							<small>
								{parsedInput.isVariant
									? t("characters.autoCreateVariantTag", { base: parsedInput.baseName })
									: t("characters.autoCreateBaseTag")}
							</small>
						</button>
					) : null}
				</div>
			) : null}

			<small className="ivh-sc-muted">{t("characters.inputHint")}</small>
		</div>
	);
};
