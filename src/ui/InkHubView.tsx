import { ItemView, WorkspaceLeaf } from "obsidian";
import React, { useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import type InkVaultHubPlugin from "../main";
import { getSystemLanguage } from "../i18n";
import { I18nProvider, useI18n } from "../i18n/react";
import { countConfiguredIntegrations } from "../data/settingsHelpers";
import type { InkVaultSettings } from "../types/work";

export const VIEW_TYPE_INK_VAULT_HUB = "ink-vault-hub-view";

const HubShell: React.FC<{ plugin: InkVaultHubPlugin }> = ({ plugin }) => {
	const { t } = useI18n();
	const [settings, setSettings] = useState<InkVaultSettings>(() => ({ ...plugin.settings }));

	useEffect(() => {
		return plugin.onSettingsChange((next) => setSettings({ ...next }));
	}, [plugin]);

	const configured = countConfiguredIntegrations(settings);

	return (
		<div
			className="ivh-shell"
			style={{ ["--ivh-accent" as string]: settings.accentColor }}
		>
			<div className="ivh-shell-card">
				<div className="ivh-shell-eyebrow">INK VAULT HUB · v{plugin.manifest.version}</div>
				<h1 className="ivh-shell-title">{t("shell.title")}</h1>
				<p className="ivh-shell-subtitle">{t("shell.subtitle")}</p>
				<p className="ivh-shell-body">{t("shell.body")}</p>
				<div className="ivh-shell-meta">
					{t("shell.configuredCount", { count: configured })}
				</div>
				<button
					type="button"
					className="ivh-btn ivh-btn-primary"
					onClick={() => plugin.openSettings("integrations")}
				>
					{t("shell.openSettings")}
				</button>
			</div>
		</div>
	);
};

export class InkHubView extends ItemView {
	plugin: InkVaultHubPlugin;
	private root: Root | null = null;
	private mountEl: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: InkVaultHubPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_INK_VAULT_HUB;
	}

	getDisplayText(): string {
		return "Ink Vault Hub";
	}

	getIcon(): string {
		return "book-open";
	}

	async onOpen(): Promise<void> {
		this.render();
	}

	async onClose(): Promise<void> {
		if (this.root) {
			this.root.unmount();
			this.root = null;
		}
		if (this.mountEl) {
			this.mountEl.empty();
			this.mountEl = null;
		}
	}

	private render(): void {
		const container = this.containerEl.children[1] as HTMLElement | undefined;
		if (!container) return;
		container.empty();
		container.addClass("ivh-view-container");
		this.mountEl = container.createDiv({ cls: "ivh-view-mount" });
		this.root = createRoot(this.mountEl);
		this.root.render(
			React.createElement(
				I18nProvider,
				{
					language: this.plugin.settings.language,
					currency: this.plugin.settings.currency,
					systemLanguage: getSystemLanguage(),
				},
				React.createElement(HubShell, { plugin: this.plugin })
			)
		);
	}
}
