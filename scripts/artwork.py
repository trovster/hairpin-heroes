"""Regenerates the icons, logo and game art from brand/ (npm run artwork). See docs/artwork.md.
Needs Pillow, and Chrome or Playwright's headless Chromium (CHROME_BIN to point elsewhere) to rasterise the SVGs."""
import os
import subprocess
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BRAND = ROOT / 'brand'
UI = ROOT / 'public/assets/ui'
IMG = ROOT / 'public/assets/img'


def browser():
    cache = Path.home() / 'Library/Caches/ms-playwright'
    paths = [os.environ.get('CHROME_BIN'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
             *sorted(cache.glob('chromium_headless_shell-*/*/chrome-headless-shell'), reverse=True)]
    for p in paths:
        if p and Path(p).exists():
            return str(p)
    raise SystemExit('No Chrome found: set CHROME_BIN')


def raster(svg, width, height):
    """The SVG at width x height, transparent where it does not paint."""
    with tempfile.TemporaryDirectory() as tmp:
        page, shot = Path(tmp, 'page.html'), Path(tmp, 'shot.png')
        page.write_text(f'<body style="margin:0"><img src="{(BRAND / svg).as_uri()}" style="display:block;width:{width}px;height:{height}px">')
        # The window is larger than the image and cropped: Chrome clamps small windows.
        run = subprocess.run([browser(), '--headless', f'--user-data-dir={tmp}/profile', '--hide-scrollbars', '--allow-file-access-from-files',
                        '--force-device-scale-factor=1', '--default-background-color=00000000',
                        f'--window-size={width + 200},{height + 200}', f'--screenshot={shot}', page.as_uri()],
                             capture_output=True, timeout=60)
        # Chrome can exit non-zero from its teardown watchdog after writing the file, so judge by the file.
        if not shot.exists():
            raise SystemExit(run.stderr.decode(errors='replace'))
        return Image.open(shot).convert('RGBA').crop((0, 0, width, height))


UI.mkdir(parents=True, exist_ok=True)
IMG.mkdir(parents=True, exist_ok=True)

# Icons: square and full-bleed on navy (iOS and Android apply their own corner masks).
favicon, icon = raster('favicon.svg', 1024, 1024), raster('icon.svg', 1024, 1024)
for name, size, art in (('favicon-32', 32, favicon), ('apple-touch-icon', 180, icon), ('icon-192', 192, icon), ('icon-512', 512, icon)):
    flat = Image.new('RGBA', art.size, '#091738')
    flat.alpha_composite(art)
    flat.convert('RGB').resize((size, size), Image.LANCZOS).save(UI / f'{name}.png', optimize=True)
    print(f'{name}.png')

# Logo: keeps the SVG's own box (830 x 400), so the launch images line up with #splash.
raster('logo.svg', 1660, 800).save(UI / 'logo.webp', quality=92, alpha_quality=100, method=6)
print('logo.webp')

# Large art for the game. Missing files are skipped.
for name in ('key-art', 'garage', 'garage-empty', 'circuit-sky', 'street-sky', 'rally-sky'):
    src = BRAND / f'{name}.png'
    if not src.exists():
        print(f'{name}.png not in brand/, skipped')
        continue
    img = Image.open(src)
    img = img.convert('RGBA' if 'A' in img.getbands() else 'RGB')
    img.thumbnail((1920, img.height), Image.LANCZOS)  # only ever shrinks
    img.save(IMG / f'{name}.webp', quality=86, method=6)
    print(f'{name}.webp {img.width}x{img.height}')
