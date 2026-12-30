# Working in this repo

Cross Purposes is a realtime delivery race that runs as an immediately.run app: React and TypeScript,
loaded from GitHub and transpiled in the browser. [SPEC.md](SPEC.md) is the design. Change the spec
together with the rules.

## Where things are

| | |
|---|---|
| `src/data/balance.ts` | Every number that decides who wins. Nothing else may hold one |
| `src/sim/` | The rules: pure and deterministic, no browser code. `step.ts` moves time, `contracts.ts` says who wins, `commands.ts` takes orders, `view.ts` says what a player may know |
| `src/bots/bot.ts` | Bots. They get a `View` and give `Command`s, like a person |
| `src/net/` | Sessions, WebRTC, handover. `table.ts` is one match with its seats |
| `src/render/` | WebGL ground and houses, canvas markers, touch |
| `src/ui/`, `src/screens/` | Panels and screens |
| `src/lib/advice.ts` | What the game tells a player to do next, and does for them. Check with `node tools/balance/advice.ts` |
| `src/data/places.ts` | The places to play and what things are called there. Texts say `{water}` or `{stop}` and go through `say` |
| `tools/map/` | Makes the map of each place from OpenStreetMap. `cities.py` has what is special about it |
| `tools/balance/` | Plays matches without graphics: `report.ts` for whole matches, `trace.ts` to follow one, `duel.ts` for what one thing is worth, `fun.ts` for how long a match stays open, `deals.ts` for how fair the starts are, `gifts.ts` for what a unit is worth, `compare.ts` for versions of the rules side by side. Findings and proposals: `docs/unit-and-fun-study.md` |

## Rules of the platform

1. `src/platform.tsx` is the entry on immediately.run; `src/main.tsx` is only for `vite dev`. Global CSS
   is imported in `App.tsx`.
2. A file that exports a component exports nothing else, and has one component.
3. Modules never import each other in a circle: Vite accepts it, immediately.run refuses to start
   (`test/imports.test.ts`). No `localStorage`, `sessionStorage` or `indexedDB`: reading them throws. No Node APIs, no
   `import.meta.url`, no module workers.
4. The platform's own button lies over the top right corner: keep the first 32 px of an upright phone free.
5. "© OpenStreetMap contributors" stays visible on the map and linked to
   openstreetmap.org/copyright. The licence of the data asks for it.

## Rules of the code

- `src/sim/` must stay deterministic. Random numbers come from `random(world)`, never `Math.random`.
  No trigonometry, dates or timers. `test/match.test.ts` compares whole matches.
- `command()` takes whatever another phone sends. Check every field before using it.
- A player's screen and the bots know only what is in their `View`. Never pass the `World` on.
- Whatever changes `src/sim/`, `balance.ts` or the bots can upset the balance: run `npm run balance`,
  and for anything substantial `duel.ts`, `fun.ts` and `fight.ts` too, and update
  `docs/balance-report.md`. `PLACE=batorove-kosihy` before the command plays there.
- Touch targets are at least 44 px. Test on a phone-sized window first.

## Before you are done

```bash
npm test && npm run build && npm run lint
```
