import { ItemView, WorkspaceLeaf } from "obsidian";
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import type InkVaultHubPlugin from "../main";
import { InkHubApp } from "./InkHubApp";

export const VIEW_TYPE_INK_VAULT_HUB = "ink-vault-hub-view";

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
		this.root.render(React.createElement(InkHubApp, { plugin: this.plugin, leaf: this.leaf }));
	}
}
