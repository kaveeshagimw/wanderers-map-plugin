import { ItemView, setIcon, WorkspaceLeaf } from "obsidian";
import { HEEL, Print, PRINT_SCALE, SOLE, walk } from "./footprints";
import { MapLayout, NoteMark, Pt, route } from "./layout";
import type WanderersMapPlugin from "./main";

export const VIEW_TYPE = "wanderers-map";

const MAX_PRINTS = 700;
const REVEAL_MS = 1800;
const FOLD_MS = 900;

const WRONG_WORDS = [
  "The parchment stays stubbornly blank.",
  "Ink gathers for a moment, then sinks away.",
  "The map doesn't know those words.",
  "Nothing. Perhaps you misspoke?",
];

/** Lowercase, no punctuation, single spaces: so the words match however they're typed. */
function normalise(words: string): string {
  return words.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

function pointsAttr(points: Pt[]): string {
  return points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/** createSvg has no text option, so SVG text and titles are made here. */
function label(
  parent: SVGElement,
  tag: "text" | "title",
  info: { cls?: string; attr?: Record<string, string | number> },
  text: string,
): SVGElement {
  const el = parent.createSvg(tag, info);
  el.textContent = text;
  return el;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export class MapView extends ItemView {
  private revealed = false;
  private svg!: SVGSVGElement;
  private gate!: HTMLElement;
  private gateInput: HTMLInputElement | null = null;
  private gateReply!: HTMLElement;
  private barInput!: HTMLInputElement;
  private trailLayer: SVGGElement | null = null;
  private hereLayer: SVGGElement | null = null;
  private box: Box | null = null;
  private drawnSteps = 0;
  private drag: { x: number; y: number; box: Box; moved: boolean; note: string | null } | null = null;

  constructor(leaf: WorkspaceLeaf, private plugin: WanderersMapPlugin) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return "Wanderer's Map";
  }

  getIcon(): string {
    return "map";
  }

  async onOpen(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass("wm-view");

    const stage = root.createDiv({ cls: "wm-stage" });
    this.svg = stage.createSvg("svg", { cls: "wm-map", attr: { preserveAspectRatio: "xMidYMid meet" } });

    this.gate = root.createDiv({ cls: "wm-gate" });
    this.buildBar(root);
    this.bindPanZoom();

    this.revealed = !this.plugin.settings.askWords;
    this.show();
  }

  async onClose(): Promise<void> {
    this.contentEl.empty();
  }

  // --- Called by the plugin ----------------------------------------------

  /** A new step was taken: walk it onto the map. */
  refreshTrail(): void {
    if (this.revealed && this.trailLayer) this.drawTrail(false);
  }

  /** Notes were added, moved or removed: redraw, keeping the view where it is. */
  relayout(): void {
    if (this.revealed) this.draw();
  }

  settingsChanged(): void {
    if (!this.plugin.settings.askWords && !this.revealed) this.revealed = true;
    this.show();
  }

  get isRevealed(): boolean {
    return this.revealed;
  }

  fold(): void {
    if (!this.revealed) return;
    const finish = () => {
      this.contentEl.removeClass("is-folding");
      this.revealed = false;
      this.show();
    };
    if (this.plugin.motionAllowed()) {
      this.contentEl.addClass("is-folding");
      window.setTimeout(finish, FOLD_MS);
    } else {
      finish();
    }
  }

  // --- The blank parchment -------------------------------------------------

  private show(): void {
    this.contentEl.toggleClass("is-revealed", this.revealed);
    this.contentEl.toggleClass("wm-still", !this.plugin.motionAllowed());
    this.barInput.toggleClass("wm-hidden", !this.plugin.settings.askWords);
    if (this.revealed) {
      this.draw();
      return;
    }
    this.svg.empty();
    this.trailLayer = null;
    this.hereLayer = null;
    this.buildGate();
  }

  private buildGate(): void {
    this.gate.empty();
    const inner = this.gate.createDiv({ cls: "wm-gate-inner" });
    inner.createDiv({ cls: "wm-gate-line", text: "This parchment appears to be blank." });

    if (this.plugin.settings.askWords) {
      const input = inner.createEl("input", {
        cls: "wm-words",
        attr: { type: "text", placeholder: "Speak the opening words…", spellcheck: "false", "aria-label": "Opening words" },
      });
      this.gateInput = input;
      input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        if (normalise(input.value) === normalise(this.plugin.settings.openingWords)) {
          this.reveal();
        } else {
          this.gateReply.setText(WRONG_WORDS[Math.floor(Math.random() * WRONG_WORDS.length)]);
          input.removeClass("wm-wrong");
          void input.offsetWidth; // restart the shake
          input.addClass("wm-wrong");
          input.select();
        }
      });
      window.setTimeout(() => input.focus(), 50);
    } else {
      this.gateInput = null;
      const button = inner.createEl("button", { cls: "mod-cta", text: "Unfold the map" });
      button.addEventListener("click", () => this.reveal());
    }
    this.gateReply = inner.createDiv({ cls: "wm-gate-reply", attr: { "aria-live": "polite" } });
  }

  private reveal(): void {
    this.revealed = true;
    if (this.plugin.motionAllowed()) {
      this.contentEl.addClass("is-revealing");
      window.setTimeout(() => this.contentEl.removeClass("is-revealing"), REVEAL_MS);
    }
    this.show();
  }

  private buildBar(root: HTMLElement): void {
    const bar = root.createDiv({ cls: "wm-bar" });
    this.barInput = bar.createEl("input", {
      cls: "wm-words",
      attr: { type: "text", placeholder: "Speak the closing words…", spellcheck: "false", "aria-label": "Closing words" },
    });
    this.barInput.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (normalise(this.barInput.value) === normalise(this.plugin.settings.closingWords)) {
        this.barInput.value = "";
        this.fold();
      } else {
        this.barInput.removeClass("wm-wrong");
        void this.barInput.offsetWidth;
        this.barInput.addClass("wm-wrong");
      }
    });

    const button = (icon: string, label: string, action: () => void) => {
      const b = bar.createEl("button", { cls: "clickable-icon wm-tool", attr: { "aria-label": label } });
      setIcon(b, icon);
      b.addEventListener("click", action);
    };
    button("minus", "Zoom out", () => this.zoom(1.25));
    button("plus", "Zoom in", () => this.zoom(0.8));
    button("maximize", "Show the whole map", () => this.fit());
    button("fold-vertical", "Fold the map", () => this.fold());
  }

  // --- Drawing ---------------------------------------------------------------

  private draw(): void {
    const layout = this.plugin.getLayout();
    const svg = this.svg;
    svg.empty();

    if (!layout.rooms.length) {
      label(svg, "text", { cls: "wm-empty", attr: { x: 200, y: 150, "text-anchor": "middle" } }, "No notes to map yet.");
      this.setBox({ x: 0, y: 0, w: 400, h: 300 });
      return;
    }

    this.drawTitle(layout);

    const rooms = svg.createSvg("g", { cls: "wm-rooms" });
    layout.rooms.forEach((room, i) => {
      const g = rooms.createSvg("g", { cls: "wm-room" });
      g.setCssProps({ "--wm-delay": `${i * 90}ms` });
      g.createSvg("rect", { cls: "wm-wall", attr: { x: room.x, y: room.y, width: room.w, height: room.h } });
      g.createSvg("rect", {
        cls: "wm-wall-inner",
        attr: { x: room.x + 4, y: room.y + 4, width: room.w - 8, height: room.h - 8 },
      });
      label(g, "text", { cls: "wm-room-label", attr: { x: room.x + 12, y: room.y + 21 } }, room.label);
    });

    // Corridors are drawn twice, thick ink then thinner parchment, so each
    // shows as two walls; the parchment also opens a doorway in each room.
    const ink = svg.createSvg("g", { cls: "wm-corridors-ink" });
    const paper = svg.createSvg("g", { cls: "wm-corridors-paper" });
    for (const c of layout.corridors) {
      ink.createSvg("polyline", { attr: { points: pointsAttr(c.points) } });
      paper.createSvg("polyline", { attr: { points: pointsAttr(c.points) } });
    }

    const notes = svg.createSvg("g", { cls: "wm-notes" });
    for (const mark of layout.notes.values()) {
      const dot = notes.createSvg("circle", {
        cls: "wm-note",
        attr: { cx: mark.x.toFixed(1), cy: mark.y.toFixed(1), r: 3.2, "data-path": mark.path },
      });
      label(dot, "title", {}, mark.name);
    }

    this.drawCompass(layout);
    this.trailLayer = svg.createSvg("g", { cls: "wm-trail" });
    this.hereLayer = svg.createSvg("g", { cls: "wm-here" });
    this.drawnSteps = 0;
    this.drawTrail(true);

    if (!this.box) this.fit();
    else this.setBox(this.box);
  }

  private drawTitle(layout: MapLayout): void {
    const cx = layout.width / 2;
    const y = 70 + 36;
    const g = this.svg.createSvg("g", { cls: "wm-title" });
    label(g, "text", { cls: "wm-title-main", attr: { x: cx, y, "text-anchor": "middle" } }, "The Wanderer's Map");
    label(g, "text", { cls: "wm-title-sub", attr: { x: cx, y: y + 24, "text-anchor": "middle" } }, `of ${this.app.vault.getName()}`);
    for (const dir of [-1, 1]) {
      const x1 = cx + dir * 150;
      const x2 = cx + dir * 260;
      g.createSvg("path", {
        cls: "wm-flourish",
        attr: { d: `M${x1} ${y - 8} Q${(x1 + x2) / 2} ${y - 20} ${x2} ${y - 8} M${x1} ${y - 4} L${x2} ${y - 4}` },
      });
    }
  }

  private drawCompass(layout: MapLayout): void {
    const x = layout.width - 70;
    const y = 70 + 40;
    const g = this.svg.createSvg("g", { cls: "wm-compass", attr: { transform: `translate(${x} ${y})` } });
    g.createSvg("circle", { attr: { r: 26 } });
    g.createSvg("path", { cls: "wm-compass-star", attr: { d: "M0 -30 L5 -5 L30 0 L5 5 L0 30 L-5 5 L-30 0 L-5 -5 Z" } });
    g.createSvg("path", { cls: "wm-compass-north", attr: { d: "M0 -30 L5 -5 L0 0 L-5 -5 Z" } });
    label(g, "text", { attr: { x: 0, y: -36, "text-anchor": "middle" } }, "N");
  }

  /**
   * Draws the footsteps. On the first draw the whole trail walks in quickly;
   * after that, only the steps taken since walk in, at walking pace.
   */
  private drawTrail(initial: boolean): void {
    const layer = this.trailLayer;
    if (!layer) return;
    const layout = this.plugin.getLayout();
    const steps = this.plugin.trail();
    const marks = steps.map((s) => layout.notes.get(s.p)).filter((m): m is NoteMark => !!m);

    const prints: { print: Print; step: number }[] = [];
    let side: 1 | -1 = 1;
    for (let i = 1; i < marks.length; i++) {
      if (marks[i] === marks[i - 1]) continue;
      const lane = ((i % 3) - 1) * 3.2;
      const walked = walk(route(layout, marks[i - 1], marks[i]), side, lane);
      if (walked.length) side = walked[walked.length - 1].side === 1 ? -1 : 1;
      for (const print of walked) prints.push({ print, step: i });
    }
    const shown = prints.slice(-MAX_PRINTS);

    const motion = this.plugin.motionAllowed();
    const firstNew = initial ? 0 : this.drawnSteps;
    const pace = initial ? Math.min(22, 1400 / Math.max(shown.length, 1)) : 70;
    let order = 0;

    layer.empty();
    const last = Math.max(marks.length - 1, 1);
    for (const { print, step } of shown) {
      const g = layer.createSvg("g", {
        cls: "wm-print",
        attr: {
          transform: `translate(${print.x.toFixed(1)} ${print.y.toFixed(1)}) rotate(${print.angle.toFixed(0)}) scale(${PRINT_SCALE} ${PRINT_SCALE * print.side})`,
          opacity: (0.22 + 0.78 * (step / last)).toFixed(2),
        },
      });
      g.createSvg("path", { attr: { d: SOLE } });
      g.createSvg("path", { attr: { d: HEEL } });
      if (motion && step >= firstNew && (initial || step > 0)) {
        g.addClass("is-walking");
        g.setCssProps({ "--wm-delay": `${Math.round(order * pace)}ms` });
        order++;
      }
    }
    this.drawnSteps = marks.length;
    this.drawHere(layout, marks[marks.length - 1]);
  }

  private drawHere(layout: MapLayout, lastStep: NoteMark | undefined): void {
    const layer = this.hereLayer;
    if (!layer) return;
    layer.empty();
    const path = this.plugin.currentPath();
    const mark = (path && layout.notes.get(path)) || lastStep;
    if (!mark) return;

    const name = this.plugin.settings.name;
    const width = Math.max(40, name.length * 6.6 + 22);
    const g = layer.createSvg("g", { attr: { transform: `translate(${mark.x.toFixed(1)} ${mark.y.toFixed(1)})` } });
    g.createSvg("circle", { cls: "wm-here-ring", attr: { r: 8 } });
    g.createSvg("circle", { cls: "wm-here-dot", attr: { r: 3.6 } });
    g.createSvg("line", { cls: "wm-here-line", attr: { x1: 0, y1: -4, x2: 0, y2: -14 } });
    // A ribbon with notched ends, like the names on an old map.
    const h = 15;
    const top = -14 - h;
    const half = width / 2;
    g.createSvg("path", {
      cls: "wm-ribbon",
      attr: {
        d: `M${-half - 8} ${top} L${half + 8} ${top} L${half + 3} ${top + h / 2} L${half + 8} ${top + h} L${-half - 8} ${top + h} L${-half - 3} ${top + h / 2} Z`,
      },
    });
    label(g, "text", { cls: "wm-ribbon-text", attr: { x: 0, y: top + h / 2, "text-anchor": "middle", "dominant-baseline": "central" } }, name);
  }

  // --- Moving around ---------------------------------------------------------

  private setBox(box: Box): void {
    this.box = box;
    this.svg.setAttribute("viewBox", `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.w.toFixed(1)} ${box.h.toFixed(1)}`);
  }

  private fit(): void {
    const layout = this.plugin.getLayout();
    this.setBox({ x: 0, y: 0, w: layout.width, h: layout.height });
  }

  /** Zooms by a factor (below 1 is closer) around a point in map units, or the centre. */
  private zoom(factor: number, around?: { x: number; y: number }): void {
    const box = this.box;
    if (!box) return;
    const layout = this.plugin.getLayout();
    const w = Math.min(Math.max(box.w * factor, 140), Math.max(layout.width, layout.height) * 3);
    const scale = w / box.w;
    const cx = around?.x ?? box.x + box.w / 2;
    const cy = around?.y ?? box.y + box.h / 2;
    this.setBox({ x: cx - (cx - box.x) * scale, y: cy - (cy - box.y) * scale, w, h: box.h * scale });
  }

  private toMap(clientX: number, clientY: number): { x: number; y: number } | null {
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: point.x, y: point.y };
  }

  private bindPanZoom(): void {
    const svg = this.svg;
    this.registerDomEvent(
      svg as unknown as HTMLElement,
      "wheel",
      (e: WheelEvent) => {
        if (!this.revealed) return;
        e.preventDefault();
        this.zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12, this.toMap(e.clientX, e.clientY) ?? undefined);
      },
      { passive: false },
    );
    this.registerDomEvent(svg as unknown as HTMLElement, "pointerdown", (e: PointerEvent) => {
      if (!this.revealed || !this.box || e.button !== 0) return;
      // Note the dot under the pointer now: once the map captures the
      // pointer, the release event no longer points at the dot.
      const dot = e.target instanceof Element ? e.target.closest(".wm-note") : null;
      this.drag = { x: e.clientX, y: e.clientY, box: { ...this.box }, moved: false, note: dot?.getAttribute("data-path") ?? null };
      svg.setPointerCapture(e.pointerId);
    });
    this.registerDomEvent(svg as unknown as HTMLElement, "pointermove", (e: PointerEvent) => {
      const drag = this.drag;
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      svg.addClass("is-dragging");
      const rect = svg.getBoundingClientRect();
      const scale = Math.max(drag.box.w / rect.width, drag.box.h / rect.height);
      this.setBox({ ...drag.box, x: drag.box.x - dx * scale, y: drag.box.y - dy * scale });
    });
    this.registerDomEvent(svg as unknown as HTMLElement, "pointerup", () => {
      const drag = this.drag;
      this.drag = null;
      svg.removeClass("is-dragging");
      if (drag && !drag.moved && drag.note) this.plugin.openNote(drag.note);
    });
  }
}
