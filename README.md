![Hairpin Heroes: Pocket Racing. Tiny cars. Tight tracks. Turbo-charged.](public/assets/img/og-image.jpg)

# Hairpin Heroes: Pocket Racing

> **Tiny cars. Tight tracks. Turbo-charged.**

[![Play Hairpin Heroes: Pocket Racing](play-the-game.svg)](https://hairpin-heroes.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/hairpin-heroes/)

A pocket-sized racing game with 12 hand-designed tracks, six racers per race and a track builder. It runs in the browser, on a computer, tablet or phone, and can be installed to play offline.

- **Race** through three stages (Street, Rally and Circuit) of four tracks. Win a track to open the next, in the same mode and any easier one. There are bridges, crossroads, a roundabout, jumps, water and forks.
- **Beginner** has 2 laps, with help on the brakes. **Expert** has 3 laps, faster rivals and no help. **Pro Driver** has 3 laps at full pace, with less grip.
- You do all the steering, in every mode. Leaning on a barrier to get round a bend costs a lot of speed, and at a fork you can steer either way from either side of the road.
- **Time Trial** is you against the ghost of your best lap.
- **Garage** has eight colours for your car, and shows the three it goes on: a road racer for Street, an off-roader for Rally and an F1 car for Circuit. They all drive the same.
- **Track Builder** lets you make, save, race and share your own tracks. A shared link holds the whole track.

## Controls

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Left and right pads, or tilt (turn it on in the pause menu) |
| Go, brake and reverse | ↑ ↓ or W S | Pedals |
| Handbrake, to slide round hairpins | Space | Handbrake button |
| Change camera: chase, inside, overview | C | Camera button |
| Back to the last piece of track | R | Pause menu |
| Pause | P or Escape | Pause button |
| Mute | M | Pause menu |

The menus also work with the arrow keys, Enter and Escape.

## Development

You need Node 24 or later. `npm run startup` and `npm run artwork` also need Python with Pillow.

```sh
npm install
npm run dev      # play at http://localhost:5173
npm test         # tracks, car, full races on all twelve tracks, saved progress
npm run build    # type-check, then build into dist/
npm run artwork  # images from brand/ (see docs/artwork.md)
```

A push to `main` tests, builds and deploys the game to GitHub Pages.

To try a layout without adding it to the game, put it in the address:

```
/?track=S R2 U 2S D 3S 2L2 4S L2 6S R2 2S R2&theme=rally&mode=pro&view=overview
```

`theme` is `street`, `rally` or `circuit`, `mode` is `beginner`, `expert` or `pro`, and `view` is `overview` or `inside`. All three are optional.

To open every track in every mode, add `?unlock`. Leave it out and the locks are back. Races you finish are still saved, so a win counts as usual.

| Piece | Meaning |
| --- | --- |
| `S` | Straight (`4S` is four of them; a number repeats any piece) |
| `L1` `L2` `L3`, `R1` `R2` `R3` | Left and right bends: tight, medium, wide |
| `U` `D` | Ramp up or down one level. A road one level up makes a bridge |
| `B` | Bump: cars jump off it |
| `W` | Water: slows cars down a little |
| `O` `OL` `OR` | Roundabout, leaving straight on, left or right |
| `Y( … \| … )` | Fork: the left way, then the right way. Both must end in the same place |

The twelve tracks are in [src/track/Tracks.ts](src/track/Tracks.ts). The speed of the rivals is `FULL` in [src/game/Race.ts](src/game/Race.ts).

## Credits

The pit buildings, flags, barriers and dumpsters are from the Racing Kit and City Kit Roads by [Kenney](https://kenney.nl) (CC0). The other models and the backdrops were made for this game (see [docs/artwork.md](docs/artwork.md)).
