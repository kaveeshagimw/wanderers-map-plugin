# Wanderer's Map

A parchment map of your vault for [Obsidian](https://obsidian.md), with ink footsteps that follow you from note to note.

Open the map and it's blank. Speak the opening words, and the ink seeps in: your folders appear as rooms joined by corridors, your notes as marks inside them, and a trail of footsteps shows everywhere you've been today. A ribbon with your name marks where you are now.

![The map of a vault, with footsteps leading to where you are](./images/map.png)

Wanderer's Map is free and always will be. If it has made your vault a nicer place to think, you can [buy me a coffee](https://buymeacoffee.com/kaveeshaonobsidian). It helps me keep it working as Obsidian changes, and make the next thing.

<a href="https://www.buymeacoffee.com/kaveeshaonobsidian"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a>

## How it works

1. **Open the map** from the ribbon, or run **Open the map** from the command palette.
2. **Speak the opening words.** The parchment stays blank until you type them. By default they're *Show me where I have wandered*. Capitals and punctuation don't matter, and you can choose your own words in settings.

   ![The blank parchment, waiting for the opening words](./images/opening-words.png)

3. **Read the map.**
   - Each top-level folder is a room. Notes at the root of your vault are in the Entrance Hall.
   - Each note is a mark inside its room. Hover a mark to see its name, and click it to open the note.
   - Corridors join the rooms.
4. **Wander.** Every note you open leaves footsteps on the map, walking from the last note to this one, through the corridors when you change rooms. Older steps fade. Your name follows you.
5. **Fold it away.** Type the closing words in the bar in the bottom-right corner (by default *Wander no more*), click the fold button, or run **Fold the map**.

Scroll to zoom, and drag to move around the map.

## Commands

| Command | What it does |
| --- | --- |
| Open the map | Opens the map in a tab, or brings it forward. Also on the ribbon. |
| Fold the map | Folds the map back to blank parchment. |
| Clear today's footsteps | Wipes today's trail. |

## Settings

- **Your name on the map:** the label that marks where you are.
- **Ask for the opening words**, and the **opening** and **closing words** themselves. Turn the words off to see the map straight away.
- **Show footsteps from:** today, the last three days, or the last week.
- **Folders to leave off the map:** they get no room, and no footsteps are kept for them.
- **Animate the map:** the seeping ink and the walking footsteps. Always off when your system asks for reduced motion.

## What Wanderer's Map keeps

To draw the rooms, Wanderer's Map lists the notes in your vault. It doesn't read what's in them. To draw your footsteps, it remembers which notes you opened and when, for the last seven days at most, in its own settings file inside your vault. Nothing leaves your device: it makes no network requests.

The opening words are part of the fun, not a lock. Anyone who can open your vault can open the map.

## For theme authors

Every colour and font comes from a few variables:

```css
body {
  --wm-parchment: #e9dcbf;
  --wm-ink: #4a2f1b;
  --wm-ink-faint: #4a2f1b80;
  --wm-mark: #8a2d24;
  --wm-font: "EB Garamond", serif;
}
```

The view has `.wm-view`, with `.is-revealed`, `.is-revealing` and `.is-folding` while it changes. Rooms, notes, footprints, the ribbon and the compass are `.wm-room`, `.wm-note`, `.wm-print`, `.wm-ribbon` and `.wm-compass`.

## Installing

Wanderer's Map isn't in the community plugin directory yet. Until it is, you can install it by hand:

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/kaveeshagimw/wanderers-map-plugin/releases/latest).
2. Put them in a folder called `wanderers-map` inside your vault's `.obsidian/plugins` folder.
3. Reload Obsidian, then turn on Wanderer's Map under **Settings → Community plugins**.

Wanderer's Map needs Obsidian 1.13 or later.

## Building

```sh
npm install
npm run dev     # rebuilds main.js as you edit
npm run build   # type-checks and builds a release copy
```

## Licence

[MIT](./LICENSE)
