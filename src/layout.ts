import { TFile } from "obsidian";

export type Pt = [number, number];

export interface Room {
  index: number;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  notes: NoteMark[];
}

export interface NoteMark {
  path: string;
  name: string;
  x: number;
  y: number;
  room: Room;
}

/** A passage between two rooms. `points` runs from a doorway in room `a` to one in room `b`. */
export interface Corridor {
  a: number;
  b: number;
  points: Pt[];
}

export interface MapLayout {
  rooms: Room[];
  corridors: Corridor[];
  notes: Map<string, NoteMark>;
  width: number;
  height: number;
  /** room index -> the corridors leaving it */
  links: Map<number, Corridor[]>;
}

export const ENTRANCE = "Entrance Hall";

const CELL = 22; // space for one note
const PAD = 18; // inside a room's walls
const HEAD = 30; // room label
const GAP = 74; // between rooms, room for a corridor
const MARGIN = 70;
const TITLE = 96; // the title cartouche above the rooms
const DOOR = 3; // how far a corridor reaches into a room, so its walls open

/** A small seeded random, so the map is drawn the same way every time. */
export function seeded(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** True when the path is inside one of the folders left off the map. */
export function isIgnored(path: string, ignored: string[]): boolean {
  return ignored.some((folder) => path === folder || path.startsWith(folder + "/"));
}

/** Lays the vault out as rooms: one per top-level folder, plus the entrance hall for notes at the root. */
export function buildLayout(files: TFile[], ignored: string[]): MapLayout {
  const groups = new Map<string, TFile[]>();
  for (const file of files) {
    if (isIgnored(file.path, ignored)) continue;
    const slash = file.path.indexOf("/");
    const key = slash === -1 ? "" : file.path.slice(0, slash);
    const list = groups.get(key) ?? [];
    list.push(file);
    groups.set(key, list);
  }

  // The entrance hall first, then the other rooms by name.
  const keys = [...groups.keys()].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)));
  const rooms: Room[] = keys.map((key, index) => {
    const notes = groups.get(key) ?? [];
    const cols = Math.max(3, Math.ceil(Math.sqrt(notes.length * 1.5)));
    const rows = Math.max(2, Math.ceil(notes.length / cols));
    return {
      index,
      label: key || ENTRANCE,
      x: 0,
      y: 0,
      w: PAD * 2 + cols * CELL,
      h: HEAD + rows * CELL + PAD,
      notes: [],
    };
  });

  packRooms(rooms);

  const marks = new Map<string, NoteMark>();
  keys.forEach((key, i) => {
    const room = rooms[i];
    const cols = Math.round((room.w - PAD * 2) / CELL);
    const files = (groups.get(key) ?? []).slice().sort((a, b) => a.path.localeCompare(b.path));
    files.forEach((file, n) => {
      const rand = seeded(file.path);
      const mark: NoteMark = {
        path: file.path,
        name: file.basename,
        x: room.x + PAD + ((n % cols) + 0.5) * CELL + (rand() - 0.5) * 7,
        y: room.y + HEAD + (Math.floor(n / cols) + 0.5) * CELL + (rand() - 0.5) * 7,
        room,
      };
      room.notes.push(mark);
      marks.set(file.path, mark);
    });
  });

  const corridors = joinRooms(rooms);
  const links = new Map<number, Corridor[]>();
  for (const c of corridors) {
    for (const end of [c.a, c.b]) {
      const list = links.get(end) ?? [];
      list.push(c);
      links.set(end, list);
    }
  }

  const width = Math.max(...rooms.map((r) => r.x + r.w), 620) + MARGIN;
  const height = Math.max(...rooms.map((r) => r.y + r.h), 300) + MARGIN;
  return { rooms, corridors, notes: marks, width, height, links };
}

/** Rows of rooms, roughly as wide as the map is tall, each room nudged a little so it doesn't look like a grid. */
function packRooms(rooms: Room[]): void {
  if (!rooms.length) return;
  const area = rooms.reduce((sum, r) => sum + (r.w + GAP) * (r.h + GAP), 0);
  const rowWidth = Math.max(Math.max(...rooms.map((r) => r.w)), Math.sqrt(area) * 1.45);
  let x = MARGIN;
  let y = MARGIN + TITLE;
  let rowHeight = 0;
  for (const room of rooms) {
    if (x > MARGIN && x + room.w > MARGIN + rowWidth) {
      x = MARGIN;
      y += rowHeight + GAP;
      rowHeight = 0;
    }
    const rand = seeded(room.label);
    room.x = Math.round(x + rand() * 14);
    room.y = Math.round(y + rand() * 22);
    x += room.w + GAP;
    rowHeight = Math.max(rowHeight, room.h + 22);
  }
}

/** Joins every room with as little corridor as possible: a minimum spanning tree over the room centres. */
function joinRooms(rooms: Room[]): Corridor[] {
  if (rooms.length < 2) return [];
  const centre = (r: Room): Pt => [r.x + r.w / 2, r.y + r.h / 2];
  const inTree = new Set<number>([0]);
  const corridors: Corridor[] = [];
  while (inTree.size < rooms.length) {
    let best: [number, number, number] | null = null;
    for (const a of inTree) {
      const [ax, ay] = centre(rooms[a]);
      for (let b = 0; b < rooms.length; b++) {
        if (inTree.has(b)) continue;
        const [bx, by] = centre(rooms[b]);
        const d = Math.hypot(ax - bx, ay - by);
        if (!best || d < best[2]) best = [a, b, d];
      }
    }
    if (!best) break;
    inTree.add(best[1]);
    corridors.push({ a: best[0], b: best[1], points: passage(rooms[best[0]], rooms[best[1]]) });
  }
  return corridors;
}

/** Doorway to doorway: straight across when the rooms face each other, otherwise one turn. */
function passage(a: Room, b: Room): Pt[] {
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  if (overlapY >= 36) {
    const y = Math.round((Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2);
    return a.x < b.x ? [[a.x + a.w - DOOR, y], [b.x + DOOR, y]] : [[a.x + DOOR, y], [b.x + b.w - DOOR, y]];
  }
  if (overlapX >= 36) {
    const x = Math.round((Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2);
    return a.y < b.y ? [[x, a.y + a.h - DOOR], [x, b.y + DOOR]] : [[x, a.y + DOOR], [x, b.y + b.h - DOOR]];
  }
  const ay = Math.round(a.y + a.h / 2);
  const bx = Math.round(b.x + b.w / 2);
  const startX = bx > a.x + a.w / 2 ? a.x + a.w - DOOR : a.x + DOOR;
  const endY = b.y + b.h / 2 > ay ? b.y + DOOR : b.y + b.h - DOOR;
  return [[startX, ay], [bx, ay], [bx, endY]];
}

/** The way from one note to another: across the room, or out through the corridors. */
export function route(layout: MapLayout, from: NoteMark, to: NoteMark): Pt[] {
  const start: Pt = [from.x, from.y];
  const end: Pt = [to.x, to.y];
  if (from.room === to.room) return [start, end];

  // Breadth-first through the corridor tree.
  const came = new Map<number, Corridor>();
  const queue = [from.room.index];
  const seen = new Set(queue);
  while (queue.length) {
    const here = queue.shift() as number;
    if (here === to.room.index) break;
    for (const c of layout.links.get(here) ?? []) {
      const next = c.a === here ? c.b : c.a;
      if (seen.has(next)) continue;
      seen.add(next);
      came.set(next, c);
      queue.push(next);
    }
  }

  const steps: Pt[][] = [];
  let room = to.room.index;
  while (room !== from.room.index) {
    const c = came.get(room);
    if (!c) return [start, end];
    steps.unshift(c.b === room ? c.points : c.points.slice().reverse());
    room = c.a === room ? c.b : c.a;
  }
  return [start, ...steps.flat(), end];
}
