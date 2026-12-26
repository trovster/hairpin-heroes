# Hairpin Heroes artwork

Tagline: **Tiny cars. Tight tracks. Turbo-charged.** Colours: sky `#00d3dc` (page, splash, theme), navy `#091738` (icon tiles), yellow `#ffda15`.

The sources are in `brand/`. Regenerate everything derived from them with:

```sh
npm run artwork
```

It needs Python with Pillow (`pip install pillow`) and Chrome or Playwright's headless Chromium (`CHROME_BIN` points elsewhere). No dev server is needed.

| Output in `public/assets/` | From |
| --- | --- |
| `ui/favicon-32.png` | `brand/favicon.svg` |
| `ui/apple-touch-icon.png` (180), `ui/icon-192.png`, `ui/icon-512.png` | `brand/icon.svg`, full-bleed on navy |
| `ui/logo.webp` | `brand/logo.svg`, transparent |
| `img/<name>.webp` (at most 1920 px wide) | `brand/{key-art,garage-empty,circuit-sky,street-sky,rally-sky}.png` |
| `startup/*.png` | `ui/logo.webp` on sky (`scripts/startup-images.py`) |

`public/assets/img/og-image.jpg` (1200 x 630, the social card) is made by hand and committed; the script does not touch it.

## Splash

`#splash` in `index.html` shows `brand/logo.svg` with a skewed progress bar, in the style of the menu buttons. The game dismisses it by adding the class `done`.

## iOS launch images

`npm run startup` draws them and prints the matching `<link rel="apple-touch-startup-image">` tags, already in `index.html` (add new devices to both). The images are not committed; CI runs the script before the build.

## Our own models

The cars, garage platform and most of the scenery are built by Blender scripts, modelled on `brand/key-art.png` and `brand/garage.png`. The results in `public/assets/models/brand/` are committed, so Blender is only needed to change them:

```sh
blender -b -P scripts/blender/car.py       # car-<stage>.glb: paint is recoloured by the game, and each wheel's origin is its hub
blender -b -P scripts/blender/podium.py    # podium.glb
blender -b -P scripts/blender/scenery.py   # everything else
```

Add `-- --preview` (`-- --sheet` for the scenery) to draw pictures of them in `.ai/renders/`. The game lists the scenery it loads in `src/track/Kit.ts`.

## Kit models

The 3D kits are Kenney's Racing Kit and City Kit Roads, both CC0. They live in the git-ignored `concepts/` folder; only the models the game uses are copied to `public/assets/models/` and committed.
