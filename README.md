# NORTHLIGHT FREIGHT — aurora cargo: 4 aircraft · 12 contracts · 28 faults · part-swap workshop · 5 snow strips

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/srakart28/northlight-freight/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/srakart28/northlight-freight/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

Entry for the make.fun bounty [best-flight-game-20261220-1200](https://make.fun/bounty/best-flight-game-20261220-1200).

Arctic air cargo under the aurora. You fly freight between five snow strips
on a fjord at polar dawn — mail through gold rings, herring crates under
parachutes, a patient out of Sermit, photographs inside an altitude band —
in aircraft you can re-engineer in the workshop and that can fail on you
in twenty-eight distinct, instrument-lying ways.

## What's in the hangar

- **4 aircraft**, each with its own handling, stall, cargo and thirst:
  Ptarmigan S-1 skiplane, Kittiwake K-2 twin cargo hauler, Narwhal N-3
  floatplane, Gyrfalcon G-4 jet freighter.
- **12 contracts**: ring runs, parachute drops, medevac pickup, photo
  surveys, timed gale races, heavy ferry lifts — each with cargo weight,
  weather (calm / fjord breeze / katabatic gale / whiteout / aurora clear),
  par time and pay.
- **28 faults** (magneto drop, pitot icing, hydraulic leak, de-ice failure,
  runaway trim, GPS dropout…) that really change thrust, drag, control
  authority, gear behaviour and what the instruments show. Latent faults
  are found on inspection and can be repaired in the workshop; new ones
  can strike in flight.
- **Part-swap workshop: 20 donor parts** across 8 slots. A part keeps the
  character of the aircraft it came off — the Narwhal's broad wing lifts
  early, the Gyrfalcon's turbofan is fast and thirsty, its glass panel
  makes lying instruments tell the truth. Stats, and the aeroplane, change.
- **5 snow strips** with numbered runways and amber edge lamps: Aurora
  Field 27, Qilaq Bay 09, Sermit Fjord 18, Kangeq Ice 04, Tupilak Point 13,
  each with its own lit village.
- Full loop: depot board → workshop → takeoff → objectives → graded landing
  → report card (grade S/A/B/C/D, every point accounted for) → fly again.
- Chase and cockpit views (C), lit gauges (knots, attitude, altimeter,
  fuel), compass tape, ALT/SPD/HDG HUD, minimap, guide arrow, stall horn,
  synthesised WebAudio engine/wind/warnings. No assets, no network: plain
  static files under `game/`.

## How to fly

| Control | Action |
| --- | --- |
| ← → / mouse drag | roll (bank to turn) |
| ↑ ↓ | pitch (pull ↑ to climb) |
| Shift / Ctrl (or mouse wheel) | throttle |
| A / D | rudder |
| G | gear up/down |
| F | flaps |
| B | drop parachute crate |
| Space | brake on the ground |
| C | chase / cockpit camera |
| P | pause · M mute · Esc depot board |

Throttle up with Shift, pull ↑ at rotate speed, raise the gear, and follow
the gold arrow. Land slow, aligned and gear-down: the report card grades
your sink rate, and a gear-up arrival is exactly as expensive as it sounds.

## Run it

```sh
node serve.ts          # http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the entry output
```

Screenshot staging: `?shot=cover`, `?shot=workshop`, `?shot=cockpit`,
`?shot=landing` (see `shots.json`).
