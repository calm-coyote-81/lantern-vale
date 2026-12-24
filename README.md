# Lantern Vale: The Sunken Bell

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/calm-coyote-81/lantern-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/calm-coyote-81/lantern-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A cozy isometric open-world adventure in a single browser page. You are the
lantern-keeper of a green valley ringed by snowy mountains, split by a
winding river and washed by an eastern sea. Tonight is the festival of the
Sunken Bell — and the three festival lanterns are scattered across the vale.

Talk to Elder Mara in **Lantern Village**, ride your horse cart over
**Stonebridge**, climb to **Ember Castle**, follow the coast past **Gull
Harbor** to the **Beacon Light**, then carry the lanterns to the ancient
stone circle and ring the great bell at dusk. Forty golden acorns hide near
the roads for keepers who like to wander.

![Dawn in Lantern Village](screenshots/1-vale.jpg)
![Crossing Stonebridge by cart](screenshots/2-bridge.jpg)
![The parchment map](screenshots/3-map.jpg)
![Dusk at the stone circle](screenshots/4-dusk.jpg)

## The world

- **A 160×160-tile open world**, generated deterministically from one seed:
  rolling meadows, flower fields, pine forests, chequered farmland, a lake,
  a river with an arched stone bridge, beaches, a harbor, and two snowy
  mountain shoulders — all height-shaded in isometric 2.5D.
- **Seven named landmarks**, signposted in the world and labelled on both
  maps: Lantern Village, the Old Mill (its sails really turn), Stonebridge,
  Ember Castle, Gull Harbor, Beacon Light (its beam sweeps the sea at
  night), and the Sunken Bell stone circle.
- **A real road network** joins every landmark. Dotted golden route markers,
  a compass strip, a circular minimap and a full parchment map (M) keep you
  oriented without ever shrinking the world.
- **Cross it your way**: on foot with a run-and-stamina system, or hitch the
  horse cart (F) and clip-clop along the roads at twice the pace, dust
  rising from the wheels. Deep water, cliffs and rooftops say no; bridges,
  beaches and hill paths say yes.
- **A full day cycle** — dawn rose, noon gold, dusk ember, starlit night —
  with lit windows, lamp glow, chimney smoke, drifting cloud shadows,
  birdsong, water sparkle and fireflies that gather around your lantern.
- **Villagers with names and things to say**, a complete quest chain with
  progress pips and distance readouts, collectible acorns, and a scored
  festival finale with stars.
- **Synthesised sound**: a plucked folk melody, birds, footsteps, cart
  wheels, pickup chimes and the deep toll of the bell itself — WebAudio
  only, no audio files.

## How to play

1. Speak with **Elder Mara** on the village green (E).
2. Collect the three festival lanterns: at the **Old Mill**, the **Ember
   Castle gate** and the **Beacon Light**.
3. Carry them to the **stone circle** in the south and place them (E).
4. **Ring the Sunken Bell** (E) and watch the vale light up.

| Key | Action |
| --- | --- |
| WASD / Arrow keys | Walk (directions follow the screen) |
| Shift | Run, while stamina lasts |
| E | Talk · take · place · ring |
| F | Mount / dismount the horse cart |
| M | Parchment map of the whole vale |
| Mouse | Click to walk there · wheel to zoom |
| H | Keeper's handbook (help) |
| P | Pause |
| N | Toggle sound |

## Run it

No build step and no dependencies — the game is plain HTML, CSS and ES
modules under `game/`, and it makes no network requests.

```sh
node serve.ts          # then open http://localhost:8137/
# or serve the game/ folder with any static file server
```

To assemble the make.fun submission bundle (copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`):

```sh
node main.ts                       # writes to /output
MAKEFUN_OUTPUT_DIR=./out node main.ts
```

## Source layout

| File | What lives there |
| --- | --- |
| `game/src/config.js` | Constants, landmarks, roads, palette, seeded RNG, shared state |
| `game/src/world.js` | Terrain generation, river/coast shaping, buildings, villagers, collision |
| `game/src/render.js` | Isometric terrain, buildings, keeper, horse cart, day-cycle light |
| `game/src/hud.js` | Quest card, compass, minimap, parchment map, title/help/win screens |
| `game/src/player.js` | Keeper and cart movement, stamina, villagers wandering |
| `game/src/quests.js` | The festival quest chain, dialogue, scoring |
| `game/src/audio.js` | WebAudio synthesis: melody, birdsong, bell |
| `game/src/input.js` | Keyboard and mouse |
| `game/src/shots.js` | Deterministic screenshot staging (`?shot=vale` etc.) |
| `game/src/main.js` | Entry point and game loop |
| `main.ts` | Submission bundle builder |
| `serve.ts` | Tiny local static server |

## License

MIT — see [LICENSE](LICENSE).

## Donate

If the vale made you smile, you can leave a tip in SOL or USDT:

[Donate with Solana Pay](solana:DQM8neQdx1rnCTsjQDJEj2gNrXjYoewkcVdvptoqm3c3)

Wallet: `DQM8neQdx1rnCTsjQDJEj2gNrXjYoewkcVdvptoqm3c3`
