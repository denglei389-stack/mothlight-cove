# Mothlight Cove

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/denglei389-stack/mothlight-cove/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/denglei389-stack/mothlight-cove/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A quiet fishing day, from first light to last. Cast from a lantern-lit dock
into a side-on cutaway lake — sky, hills and weather above the surface,
cruising shadows and the fight below it. Sixteen invented species haunt the
reed beds, the open water and the deep shelf, from the Pebblefin Minnow to
the Mothlight King, a lantern the size of a rowboat that only rises at dusk.

Plain JavaScript ES modules and canvas, no libraries, no image or audio
files: every fish is drawn procedurally from its species data and every
sound is synthesised with WebAudio. Progress (money, tackle, journal)
persists in `localStorage`.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Then open <http://localhost:8080> in a desktop browser. Opening
`game/index.html` directly also works in browsers that allow module scripts
from `file://`; the tiny server is the reliable route.

Useful URL parameters:

- `?seed=<text>` — a deterministic lake: same weather, quests and fish.
- `?shot=cover|fight|catch|shop|journal|title` — frozen showcase scenes
  (these are what `screenshots/` was rendered from; see `shots.json`).

## How to play

A day runs 06:00–20:00 (about seven real minutes). Light, weather and the
fish change as it passes: the Gilded Sunperch feeds at dawn, Dusk Trout
rise at last light, rain wakes the predators, and the King stirs when the
lantern moths come out.

1. **Aim** at a zone — Reed Beds, Open Water or the Deep Shelf.
2. **Cast**: hold to charge the power meter, release to throw. The white
   tick marks the power that reaches your aim ring.
3. **Wait**: a shadow circles your bait; nibbles make the bobber dip.
   Strike too early and it bolts.
4. **Hook**: press the instant the bobber plunges. Fast reactions earn a
   Perfect Hook and a tired fish.
5. **Fight**: hold to reel, release when the tension meter runs red.
   A running fish takes line; a jumping fish must be kept tight; slack
   line lets it shake free, and a maxed meter snaps the line.
6. **Keep or release**, then sell at the tackle shed, finish the day's
   three quests, and upgrade rod, line, cooler and bait. At dusk the
   ledger tells you what the day was worth.

Where and how you fish decides what bites: zone, lure depth, bait, time of
day and weather all bend the species table, and rarer fish fight harder,
jump more and pay better.

## Controls

| Action | Keys / mouse |
| --- | --- |
| Aim | Mouse, or A / D |
| Cast | Hold + release SPACE or mouse button |
| Lure depth (shallow / mid / deep) | W / S |
| Change bait | Q / E |
| Hook | SPACE or click when the bobber plunges |
| Reel | Hold SPACE or mouse; release in the red |
| Reel in empty | R |
| Keep / release catch | K / L |
| Shop / Journal | B / J |
| End the day early | N |
| Sound on/off | M |
| Help | H |

## Features

- 16 original species across five rarity tiers, each with procedural
  canvas art (body shape, pattern, colours, lantern glow), preferred zone
  and depth, feeding hours, bait tastes and a fight temperament.
- Full loop: aim → power cast → shadow approach → nibbles → timed hook →
  tension/stamina fight with runs, jumps, line snaps and slack escapes →
  catch card → keep/release.
- Day clock with dawn-to-dusk lighting, five weathers that change bite
  rates and species odds, and a midday weather turn.
- Economy: sell catches, three daily quests with rewards, four-rung
  ladders for rod, line and cooler, five baits/lures that tilt the odds.
- Journal of discovered species with counts and personal bests, a day
  ledger (sold + quests + cooler = what the day was worth), lifetime
  totals, and a dusk summary.
- Synthesised WebAudio: cast whoosh, splashes, nibble plips, reel ratchet,
  rod creaks, rarity-scaled catch jingles, coins, birds and lake ambience.
- Animated scene: gradient sky, sun path, clouds, birds, layered pine
  hills, a far-shore cabin, sun glitter, light shafts, weed beds, ambient
  fish, reeds, dock lantern with orbiting moths, a fisher who leans into
  the fight, and a rod that bends under load.

## Code layout

```
game/index.html        page shell (canvas + status line)
game/src/main.js       canvas, letterboxing, input, frame loop
game/src/gameplay.js   state machine: cast/wait/hook/fight/economy actions
game/src/scene.js      sky, hills, water, dock, fisher, rod and line
game/src/ui.js         HUD, title, catch card, shop, journal, help, summary
game/src/fishart.js    procedural fish portraits from species data
game/src/species.js    16 species, baits, tackle ladders, weather, odds
game/src/state.js      save file, day ledger, quests, shop rules
game/src/audio.js      WebAudio synthesis (no audio files)
game/src/rng.js        seeded RNG and small math helpers
game/src/shots.js      deterministic screenshot scenes
main.ts / serve.ts     make.fun kit: dossier builder and local server
vendor/makefun-game.ts make.fun kit library (unchanged)
```

## Licence

MIT — see `LICENSE`.
