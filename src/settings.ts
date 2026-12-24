import { App, PluginSettingTab, SettingDefinitionItem } from "obsidian";
import type WanderersMapPlugin from "./main";

export const SPANS = {
  "1": "Today",
  "3": "The last three days",
  "7": "The last week",
} as const;

export type Span = keyof typeof SPANS;

export interface MapSettings {
  name: string;
  askWords: boolean;
  openingWords: string;
  closingWords: string;
  span: Span;
  ignoredFolders: string;
  animate: boolean;
}

export const DEFAULT_SETTINGS: MapSettings = {
  name: "You",
  askWords: true,
  openingWords: "Show me where I have wandered",
  closingWords: "Wander no more",
  span: "1",
  ignoredFolders: "",
  animate: true,
};

type SettingKey = keyof MapSettings;

export class MapSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: WanderersMapPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem<SettingKey>[] {
    return [
      {
        name: "Support Wanderer's Map",
        desc: "Wanderer's Map is free and always will be. If it has made your vault a nicer place, you can support it.",
        searchable: false,
        render: (setting) => {
          setting.settingEl.addClass("wm-support");
          setting.controlEl.createEl("a", {
            cls: "wm-coffee",
            text: "☕ Buy me a coffee",
            href: "https://buymeacoffee.com/kaveeshaonobsidian",
          });
        },
      },
      {
        name: "Your name on the map",
        desc: "The label that marks where you are.",
        control: { type: "text", key: "name", placeholder: DEFAULT_SETTINGS.name },
      },
      {
        type: "group",
        heading: "The words",
        items: [
          {
            name: "Ask for the opening words",
            desc: "Keep the map blank until you speak the words. Turn this off to see the map straight away.",
            control: { type: "toggle", key: "askWords" },
          },
          {
            name: "Opening words",
            desc: "What you type to reveal the map. Capitals and punctuation don't matter.",
            control: { type: "text", key: "openingWords", placeholder: DEFAULT_SETTINGS.openingWords },
            visible: () => this.plugin.settings.askWords,
          },
          {
            name: "Closing words",
            desc: "What you type to fold the map away again.",
            control: { type: "text", key: "closingWords", placeholder: DEFAULT_SETTINGS.closingWords },
            visible: () => this.plugin.settings.askWords,
          },
        ],
      },
      {
        type: "group",
        heading: "Footsteps",
        items: [
          {
            name: "Show footsteps from",
            desc: "How far back the trail goes. Older steps fade.",
            control: { type: "dropdown", key: "span", options: { ...SPANS } },
          },
          {
            name: "Folders to leave off the map",
            desc: "One folder per line. Notes inside them get no room, and no footsteps are kept for them.",
            control: { type: "textarea", key: "ignoredFolders", placeholder: "Archive\nTemplates" },
          },
          {
            name: "Animate the map",
            desc: "Let the ink seep in, and the footsteps walk. Always off when your system asks for reduced motion.",
            control: { type: "toggle", key: "animate" },
          },
        ],
      },
    ];
  }

  getControlValue(key: string): unknown {
    return this.plugin.settings[key as SettingKey];
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    const s = this.plugin.settings;
    const text = String(value);
    switch (key as SettingKey) {
      case "name":
        s.name = text.trim() || DEFAULT_SETTINGS.name;
        break;
      case "openingWords":
        s.openingWords = text.trim() || DEFAULT_SETTINGS.openingWords;
        break;
      case "closingWords":
        s.closingWords = text.trim() || DEFAULT_SETTINGS.closingWords;
        break;
      case "span":
        if (text in SPANS) s.span = text as Span;
        break;
      case "ignoredFolders":
        s.ignoredFolders = text;
        break;
      case "askWords":
        s.askWords = Boolean(value);
        this.refreshDomState();
        break;
      case "animate":
        s.animate = Boolean(value);
        break;
    }
    await this.plugin.saveSettings();
  }
}
