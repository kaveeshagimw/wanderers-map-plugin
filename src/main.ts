import { debounce, normalizePath, Notice, Plugin, TAbstractFile, TFile } from "obsidian";
import { buildLayout, isIgnored, MapLayout } from "./layout";
import { DEFAULT_SETTINGS, MapSettings, MapSettingTab } from "./settings";
import { MapView, VIEW_TYPE } from "./view";

/** One footstep: a note opened, and when. */
export interface Step {
  p: string;
  t: number;
}

interface MapData {
  settings: MapSettings;
  /** YYYY-MM-DD -> the notes opened that day, in order */
  footsteps: Record<string, Step[]>;
}

const KEEP_DAYS = 7;
const STEPS_PER_DAY = 500;

const pad = (n: number) => String(n).padStart(2, "0");
function isoDay(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default class WanderersMapPlugin extends Plugin {
  settings: MapSettings = { ...DEFAULT_SETTINGS };
  private footsteps: Record<string, Step[]> = {};
  private layout: MapLayout | null = null;

  private saveSoon = debounce(() => void this.saveState(), 2000, true);
  private relayoutSoon = debounce(
    () => {
      this.layout = null;
      for (const view of this.views()) view.relayout();
    },
    500,
    true,
  );

  async onload(): Promise<void> {
    await this.loadState();
    this.registerView(VIEW_TYPE, (leaf) => new MapView(leaf, this));
    this.addSettingTab(new MapSettingTab(this.app, this));

    this.addRibbonIcon("map", "Open the Wanderer's Map", () => void this.openMap());

    this.addCommand({
      id: "open-map",
      name: "Open the map",
      callback: () => void this.openMap(),
    });

    this.addCommand({
      id: "fold-map",
      name: "Fold the map",
      checkCallback: (checking) => {
        const open = this.views().filter((v) => v.isRevealed);
        if (!open.length) return false;
        if (!checking) open.forEach((v) => v.fold());
        return true;
      },
    });

    this.addCommand({
      id: "clear-footsteps",
      name: "Clear today's footsteps",
      callback: () => {
        delete this.footsteps[isoDay(new Date())];
        void this.saveState();
        for (const view of this.views()) view.refreshTrail();
        new Notice("Today's footsteps have faded from the map.");
      },
    });

    this.registerEvent(this.app.workspace.on("file-open", (file) => this.step(file)));
    this.registerEvent(this.app.vault.on("create", (file) => this.vaultChanged(file)));
    this.registerEvent(this.app.vault.on("delete", (file) => this.vaultChanged(file)));
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        this.renameSteps(oldPath, file.path);
        this.vaultChanged(file);
      }),
    );
  }

  // --- State -----------------------------------------------------------------

  private async loadState(): Promise<void> {
    const data = ((await this.loadData()) ?? {}) as Partial<MapData>;
    this.settings = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
    this.footsteps = data.footsteps ?? {};
  }

  private async saveState(): Promise<void> {
    const data: MapData = { settings: this.settings, footsteps: this.footsteps };
    await this.saveData(data);
  }

  async saveSettings(): Promise<void> {
    await this.saveState();
    this.layout = null;
    for (const view of this.views()) view.settingsChanged();
  }

  // --- For the view ------------------------------------------------------------

  getLayout(): MapLayout {
    if (!this.layout) this.layout = buildLayout(this.app.vault.getMarkdownFiles(), this.ignored());
    return this.layout;
  }

  /** Footsteps within the chosen span, oldest first. */
  trail(): Step[] {
    const days = Number(this.settings.span) || 1;
    const steps: Step[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date();
      day.setDate(day.getDate() - i);
      steps.push(...(this.footsteps[isoDay(day)] ?? []));
    }
    return steps;
  }

  /** The note you're on: the active one, or failing that the last one you opened. */
  currentPath(): string | null {
    const active = this.app.workspace.getActiveFile();
    if (active && active.extension === "md") return active.path;
    const today = this.footsteps[isoDay(new Date())];
    return today?.length ? today[today.length - 1].p : null;
  }

  motionAllowed(): boolean {
    return this.settings.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /** Opens a note from the map, in the last note tab rather than over the map itself. */
  openNote(path: string): void {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return;
    const recent = this.app.workspace.getMostRecentLeaf();
    const leaf = recent && recent.view.getViewType() !== VIEW_TYPE ? recent : this.app.workspace.getLeaf("tab");
    void leaf.openFile(file);
  }

  // --- Footsteps ---------------------------------------------------------------

  private step(file: TFile | null): void {
    if (!file || file.extension !== "md" || isIgnored(file.path, this.ignored())) return;
    const day = isoDay(new Date());
    const list = (this.footsteps[day] ??= []);
    if (list[list.length - 1]?.p === file.path) return;
    list.push({ p: file.path, t: Date.now() });
    if (list.length > STEPS_PER_DAY) list.splice(0, list.length - STEPS_PER_DAY);
    this.forgetOldDays();
    this.saveSoon();
    for (const view of this.views()) view.refreshTrail();
  }

  private forgetOldDays(): void {
    const oldest = new Date();
    oldest.setDate(oldest.getDate() - (KEEP_DAYS - 1));
    const cutoff = isoDay(oldest);
    for (const day of Object.keys(this.footsteps)) {
      if (day < cutoff) delete this.footsteps[day];
    }
  }

  private renameSteps(oldPath: string, newPath: string): void {
    let changed = false;
    for (const list of Object.values(this.footsteps)) {
      for (const step of list) {
        if (step.p === oldPath) {
          step.p = newPath;
          changed = true;
        } else if (step.p.startsWith(oldPath + "/")) {
          // A folder was renamed: carry the notes inside it along.
          step.p = newPath + step.p.slice(oldPath.length);
          changed = true;
        }
      }
    }
    if (changed) this.saveSoon();
  }

  private vaultChanged(file: TAbstractFile): void {
    if (file instanceof TFile && file.extension !== "md") return;
    this.relayoutSoon();
  }

  // --- Helpers -------------------------------------------------------------------

  private ignored(): string[] {
    return this.settings.ignoredFolders
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((folder) => normalizePath(folder));
  }

  private views(): MapView[] {
    return this.app.workspace
      .getLeavesOfType(VIEW_TYPE)
      .map((leaf) => leaf.view)
      .filter((view): view is MapView => view instanceof MapView);
  }

  private async openMap(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await this.app.workspace.revealLeaf(leaf);
  }
}
