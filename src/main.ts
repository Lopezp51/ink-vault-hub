import { Notice, Plugin, WorkspaceLeaf, getLanguage } from "obsidian";
import { configureI18n, t } from "./i18n";
import { normalizeSettings } from "./data/settingsHelpers";
import { applyGraphViewPreset } from "./data/workWriter";
import { InkVaultSettingTab } from "./settings/SettingsTab";
import { InkHubView, VIEW_TYPE_INK_VAULT_HUB } from "./ui/InkHubView";
import { DEFAULT_SETTINGS, type InkVaultSettings, type SettingsTabId } from "./types/work";

type SettingsListener = (settings: InkVaultSettings) => void;

export default class InkVaultHubPlugin extends Plugin {
	settings: InkVaultSettings = { ...DEFAULT_SETTINGS };
	private settingTab: InkVaultSettingTab | null = null;
	private settingsListeners = new Set<SettingsListener>();
	private triageListeners = new Set<() => void>();
	private analyticsListeners = new Set<() => void>();
	private wrappedListeners = new Set<() => void>();

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registerView(
			VIEW_TYPE_INK_VAULT_HUB,
			(leaf: WorkspaceLeaf) => new InkHubView(leaf, this)
		);

		this.addRibbonIcon("book-open", t("plugin.ribbonTooltip"), () => {
			void this.activateHubView();
		});

		this.addCommand({
			id: "open-ink-vault-hub",
			name: t("plugin.openCommand"),
			callback: () => {
				void this.activateHubView();
			},
		});

		this.addCommand({
			id: "open-ink-vault-hub-triage",
			name: t("plugin.openTriageCommand"),
			callback: () => {
				void this.openQuickTriage();
			},
		});

		this.addCommand({
			id: "open-ink-vault-hub-analytics",
			name: t("plugin.openAnalyticsCommand"),
			callback: () => {
				void this.openAnalyticsPanel();
			},
		});

		this.addCommand({
			id: "open-ink-vault-hub-wrapped",
			name: t("plugin.openWrappedCommand"),
			callback: () => {
				void this.openReadingWrapped();
			},
		});

		this.addCommand({
			id: "apply-graph-preset-publisher",
			name: t("plugin.graphPresetPublisherCommand"),
			callback: () => {
				void applyGraphViewPreset(this.app, "by-publisher", this.settings).then(() => {
					new Notice(
						t("graph.appliedNotice", { preset: t("graph.preset.byPublisher") })
					);
				});
			},
		});

		this.addCommand({
			id: "apply-graph-preset-worktype",
			name: t("plugin.graphPresetWorkTypeCommand"),
			callback: () => {
				void applyGraphViewPreset(this.app, "by-work-type", this.settings).then(() => {
					new Notice(
						t("graph.appliedNotice", { preset: t("graph.preset.byWorkType") })
					);
				});
			},
		});

		this.addCommand({
			id: "open-ink-vault-hub-settings",
			name: t("plugin.openSettingsCommand"),
			callback: () => {
				this.openSettings("integrations");
			},
		});

		this.settingTab = new InkVaultSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);
	}

	onunload(): void {
		this.settingsListeners.clear();
		this.triageListeners.clear();
		this.analyticsListeners.clear();
		this.wrappedListeners.clear();
	}

	async loadSettings(): Promise<void> {
		const raw = (await this.loadData()) as Partial<InkVaultSettings> | null;
		this.settings = normalizeSettings(raw);
		const obsidianLang = typeof getLanguage === "function" ? getLanguage() : "en";
		configureI18n(this.settings.language, this.settings.currency, obsidianLang);
	}

	async updateSettings(patch: Partial<InkVaultSettings>): Promise<InkVaultSettings> {
		this.settings = normalizeSettings({ ...this.settings, ...patch });
		const obsidianLang = typeof getLanguage === "function" ? getLanguage() : "en";
		configureI18n(this.settings.language, this.settings.currency, obsidianLang);
		await this.saveData(this.settings);
		for (const listener of this.settingsListeners) {
			listener(this.settings);
		}
		return this.settings;
	}

	onSettingsChange(listener: SettingsListener): () => void {
		this.settingsListeners.add(listener);
		return () => {
			this.settingsListeners.delete(listener);
		};
	}

	onOpenTriage(listener: () => void): () => void {
		this.triageListeners.add(listener);
		return () => {
			this.triageListeners.delete(listener);
		};
	}

	async openQuickTriage(): Promise<void> {
		await this.activateHubView();
		window.setTimeout(() => {
			for (const listener of this.triageListeners) {
				listener();
			}
		}, 60);
	}

	onOpenAnalytics(listener: () => void): () => void {
		this.analyticsListeners.add(listener);
		return () => {
			this.analyticsListeners.delete(listener);
		};
	}

	async openAnalyticsPanel(): Promise<void> {
		await this.activateHubView();
		window.setTimeout(() => {
			for (const listener of this.analyticsListeners) {
				listener();
			}
		}, 60);
	}

	onOpenWrapped(listener: () => void): () => void {
		this.wrappedListeners.add(listener);
		return () => {
			this.wrappedListeners.delete(listener);
		};
	}

	async openReadingWrapped(): Promise<void> {
		await this.activateHubView();
		window.setTimeout(() => {
			for (const listener of this.wrappedListeners) {
				listener();
			}
		}, 60);
	}

	openSettings(tab: SettingsTabId = "integrations"): void {
		this.settingTab?.setInitialTab(tab);
		const settingApi = (
			this.app as unknown as {
				setting?: { open?: () => void; openTabById?: (id: string) => void };
			}
		).setting;
		settingApi?.open?.();
		settingApi?.openTabById?.(this.manifest.id);
	}

	async activateHubView(): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE_INK_VAULT_HUB)[0] ?? null;
		if (!leaf) {
			leaf = workspace.getLeaf("tab");
			await leaf.setViewState({
				type: VIEW_TYPE_INK_VAULT_HUB,
				active: true,
			});
		}
		workspace.revealLeaf(leaf);
	}
}
