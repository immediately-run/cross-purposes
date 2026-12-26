# Cross Purposes

A realtime strategy game on the real streets of Budapest or of Bátorove Kosihy, a village in Slovakia, for phones. Two to four players share one
city, and each has a different secret mission in it: get somebody out, steal an object, copy data,
supply a buyer, move the headquarters, or build a rail line and run it. Everybody needs the same
bridges, banks and fuel stations. The first to finish wins.

**Play it on immediately.run:**
`https://immediately.run/present/github/immediately-run/cross-purposes/main/`

![The part of Budapest that one of the two maps shows](docs/budapest-area.png)

## How to play

- **Learn to play** walks you through a first match, one thing at a time.
- **Play against bots** starts on your own. Choose the place, Budapest or Bátorove Kosihy, before you start. The match waits while you are in the menu.
- **Invite friends** shows a QR code and a link. No account, nothing to install. Bots fill empty seats.

| | |
|---|---|
| Give an order | Tap one of your teams at the bottom, then a building, a place or a rival |
| Add another order | Hold instead of tapping |
| Look around | Drag, pinch, or tap the small map |
| See the whole city | The layers button, or the space bar |
| Use a building | With no team selected, tap it |
| Make a unit, a building, a road | **Build**: it finds the right place or leads you there |
| Don't know what to do | **Show me** or **Do it for me** in the line of advice |
| Move people fast | They take the metro or the bus by themselves, drawn as a solid line; for a van, select the team and tap *Ride* |
| Find out a rival's mission | The eye next to the small map: get an agent close to their Head |
| Order a van or crew | Tap it, then a place. Otherwise they find their own work |
| Point something out to everybody | With no team selected, hold |

On a computer the wheel zooms, the right button gives orders, 1 to 6 pick a team and Escape lets go.

## How it works

- **The first player's phone runs the match.** The others connect to it directly over WebRTC and get
  only what their own side can see, so a changed app cannot show a player more than that. The host's phone
  itself does hold the whole match.
- **Dropping out is not the end.** Whoever loses the connection gets their seat back on return; a
  careful bot looks after it meanwhile. If the host's phone is gone for good, the guest who has been
  connected longest carries on from a copy.
- **Meeting up needs a relay for a moment.** The WebRTC handshake goes through the public PeerJS
  broker and several Nostr relays at once, encrypted with a key made from the invite code. Google's
  and Cloudflare's STUN servers tell each phone its address. The game itself passes through none of them.
- **Balance is measured.** Bots play thousands of matches with the same rules, orders and limited
  sight as people. [docs/balance-report.md](docs/balance-report.md) has the results, failures included.

[SPEC.md](SPEC.md) describes the rules and the reasons for them.

## Limits

- There is no TURN server. Two phones on networks that forbid direct connections (some mobile and
  company networks) cannot play together; the same Wi-Fi usually solves it.
- The page may not keep the screen awake on immediately.run, so a phone that nobody touches can lock. Its
  player gets the seat back on return; the match goes on without a host who stays away.
- Needs WebGL 2, which every current phone browser has.

## Develop

```bash
npm install
npm run dev      # open it in two windows to play against yourself
npm test
npm run build
npm run lint
npm run balance  # how the missions and styles do, in about a minute
PLACE=batorove-kosihy npm run balance  # the same in the village
```

## Licences

The code is under the [MIT licence](LICENSE). The maps, `src/data/budapest.json` and
`src/data/batorove-kosihy.json`, are made from
[OpenStreetMap](https://www.openstreetmap.org/copyright) and are under the
[Open Database License](src/data/LICENSE-ODbL.md). The hills, `src/data/*-hills.json`, are
made from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/): Europe terrain data produced using
Copernicus data and information funded by the European Union - EU-DEM layers; global GMTED2010 and SRTM terrain
data courtesy of the U.S. Geological Survey. See [LICENSE-hills.md](src/data/LICENSE-hills.md).
