import { App, PluginSettingTab } from "obsidian";
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import type InkVaultHubPlugin from "../main";
import type { SettingsTabId } from "../types/work";
import { SettingsApp } from "./SettingsApp";

export class InkVaultSettingTab extends PluginSettingTab {
	plugin: InkVaultHubPlugin;
	private root: Root | null = null;
	private mountEl: HTMLElement | null = null;
	private nextInitialTab: SettingsTabId = "integrations";

	constructor(app: App, plugin: InkVaultHubPlugin) {
		super(app, plugin);
		this.plugin = plugin;
		this.icon = "book-open";
	}

	setInitialTab(tab: SettingsTabId): void {
		this.nextInitialTab = tab;
	}

	display(): void {
		const { containerEl } = this;
		this.unmountReact();

		containerEl.empty();
		containerEl.addClass("ivh-settings-host");

		this.mountEl = containerEl.createDiv({ cls: "ivh-settings-mount" });
		this.root = createRoot(this.mountEl);
		this.root.render(
			React.createElement(SettingsApp, {
				plugin: this.plugin,
				initialTab: this.nextInitialTab,
			})
		);
	}

	hide(): void {
		super.hide();
		this.unmountReact();
		this.containerEl.removeClass("ivh-settings-host");
	}

	private unmountReact(): void {
		if (this.root) {
			this.root.unmount();
			this.root = null;
		}
		if (this.mountEl) {
			this.mountEl.empty();
			this.mountEl = null;
		}
	}
}
