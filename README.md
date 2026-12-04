# Battlegrounds: Red Duel

This is a small browser tribute to *Magic: The Gathering – Battlegrounds* (Atari, 2003). It is written in plain HTML, CSS and JavaScript with no build step, and it is hosted on GitHub Pages.

**Play:** https://sejruppen.github.io/magic-battlegrounds/

## The MVP
- A real-time 1v1 duel against an AI. Both sides play a mono-red spellbook.
- Each duelist has 20 life. The arena is split in two, and standing on the enemy half hurts you.
- **Mana:** red crystals add +1 max mana (up to 12). Mana refills over time and from shards that dead creatures drop.
- **Creatures** march toward the enemy duelist and fight the enemy creatures they meet. After a fight, the survivor respawns at its spawn point and keeps its damage.

| Key | Spell | Cost | Effect |
|---|---|---|---|
| 1 | Goblin Raider | 1 | 1/1 creature with Haste |
| 2 | Goblin Brute | 2 | 2/2 creature |
| 3 | Goblin Skyrider | 3 | 1/2 creature with Flying (only fights flyers and duelists) |
| 4 | Magma Titan | 6 | 5/5 creature. When it enters, it deals 2 damage to every creature and both duelists |
| 5 | Firebolt | 2 | 3 damage to an enemy creature or duelist |
| 6 | Reckless Rush | 1 | Your creature gets +3/+0 and Haste until it respawns |

**Controls**

| Action | Input |
|---|---|
| Move | WASD or the arrow keys |
| Melee attack (1 damage) | Space or J |
| Cast a spell | 1-6 or click a spell |
| Choose a target | Click it. Press the spell key again to target automatically. Esc or right-click cancels. |
| Pause | P |

## Run locally
ES modules need an HTTP server, so opening `index.html` directly with `file://` won't work. Start a server with:
```
npm start          # npx http-server on http://localhost:8080
```
Any static server works, for example `python -m http.server`.

## Tests
```
npm test           # node --test, no dependencies (Node 20+)
```

## Structure
```
js/config.js        tunable numbers (speeds, mana, timings)
js/data/spells.js   data-driven spellbook
js/engine/          pure game logic (no DOM), fixed 60 Hz tick
js/ai/opponent.js   utility AI for the enemy duelist
js/render/canvas.js Canvas 2D renderer
js/ui/              keyboard/mouse input and HUD
tests/              node:test engine tests
```

## Deploy
`.github/workflows/pages.yml` runs the tests and deploys to GitHub Pages on every push to `main`. You have to enable it once under **Settings → Pages → Source: GitHub Actions**.

## Ideas for later
Trample, blocker creatures, the shield action, a lord creature like Goblin King, more colors, spellbook building, and AI difficulty levels.

---
This is an unofficial fan project. It is not affiliated with Wizards of the Coast or Atari.