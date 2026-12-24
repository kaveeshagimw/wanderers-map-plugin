# Changelog

All notable changes to Wanderers Map are recorded here. Versions follow
[semantic versioning](https://semver.org); each version is a git tag and a
GitHub release.

## 1.0.1 — 2026-12-25

- Renamed to Wanderers Map: the community directory doesn't allow
  apostrophes in plugin names. The title drawn on the map is unchanged.
- The ribbon button's tooltip is now "Open the map", like the command.

## 1.0.0 — 2026-12-25

First version.

- A parchment map of the vault: top-level folders as rooms, root notes in the
  Entrance Hall, notes as marks, and corridors joining the rooms.
- Footsteps that follow you from note to note, routed through the corridors
  when you change rooms. Older steps fade; a ribbon with your name marks where
  you are.
- Opening and closing words: the map stays blank until you speak them. They
  can be changed, or turned off.
- Ink that seeps in room by room, and footsteps that walk onto the map (off
  under reduced motion, or in settings).
- Zoom, pan, and click a mark to open its note.
- Footsteps from today, the last three days or the last week; folders can be
  left off the map.
- `--wm-*` variables and classes for themes to style.
