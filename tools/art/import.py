"""Imports generated pictures into the game.

    python tools/art/import.py            # process everything in art/incoming/
    python tools/art/import.py --check    # only draw the cut lines into art/preview/ (nothing is written to the game)
    python tools/art/import.py --inset 0.02   # cut deeper inside each cell (if gutters leave dark edges)
    python tools/art/import.py --no-trim      # keep bars / drawn frames inside card cells (trimmed by default)

What goes where is decided by the file name (see art/manifest.json, built by tools/art/build-prompts.mjs):
    cards-01.png ... cards-26.png  -> sheet of 8 cards  -> public/img/cards/<id>.webp
    card_<id>.png                  -> one card          -> public/img/cards/<id>.webp
    icons-01.png ..., races-01.png -> sheets of icons   -> public/img/gen/icons|races/<key>.png (white + alpha mask)
    bg_night.png, card_back.png... -> backgrounds       -> public/img/gen/<id>.webp + public/css/gen-art.css
    hero_<id>.png                  -> hero portrait     -> public/img/gen/heroes/<id>.webp
    ui_<name>.png, uicons-01.png   -> painted interface -> public/img/gen/ui/<name>.webp (alpha; magenta bg keyed out)
Processed files are moved to art/incoming/done/. Afterwards the game manifest public/js/art-manifest.js and
public/css/gen-art.css are rebuilt from what is actually on disk (delete a picture there to bring the old art back).
"""
import argparse
import json
import shutil
import sys
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps, ImageStat

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'art'
INCOMING = ART / 'incoming'
DONE = INCOMING / 'done'
PREVIEW = ART / 'preview'
PUB = ROOT / 'public'
CARDS_OUT = PUB / 'img' / 'cards'
GEN = PUB / 'img' / 'gen'
CARD_SIZE = (500, 700)        # 5:7, enough for the zoomed card on a phone
ICON_SIZE = 128
EXTS = {'.png', '.jpg', '.jpeg', '.webp'}
# painted interface kit (art/prompts/ui-kit.md): ui_<name>.png -> public/img/gen/ui/<name>.webp with alpha
UI_OUT = GEN / 'ui'
UI_SIZE = {'frame': 560, 'plate': 640, 'button': 720, 'button2': 720, 'navbar': 1080, 'arch': 1080,
           'podium': 900, 'medal': 192, 'medal_on': 224, 'arrow': 160, 'gem': 128, 'bg_menu': 1440}
UI_ICON_SHEETS = {
    'uicons-01': ['i_battle', 'i_deck', 'i_shop', 'i_glory', 'i_quest', 'i_gift', 'i_more', 'i_knock'],
}


def load_manifest():
    path = ART / 'manifest.json'
    if not path.exists():
        sys.exit('art/manifest.json not found: run  node tools/art/build-prompts.mjs  first')
    return json.loads(path.read_text(encoding='utf-8'))


def profile(img, axis):
    """Mean brightness of every column (x) or row (y), on a reduced copy for speed; plus the scale back."""
    gray = ImageOps.grayscale(img)
    w, h = gray.size
    small = gray.resize((min(w, 1000), min(h, 1000)))
    sw, sh = small.size
    px = small.load()
    if axis == 'x':
        prof = [sum(px[x, y] for y in range(sh)) / sh for x in range(sw)]
        return prof, w / sw
    prof = [sum(px[x, y] for x in range(sw)) / sw for y in range(sh)]
    return prof, h / sh


def cell_spans(img, n, axis, window=0.045, dark=40, black=16):
    """[(start, end)] of n cells along an axis. Near each expected split the darkest line is taken as the gutter,
    then widened while it stays nearly black, so the cut lands on both edges of the gutter, not inside it."""
    prof, k = profile(img, axis)
    L = len(prof)
    bounds = []  # (gutter_start, gutter_end) in profile units
    for i in range(1, n):
        expect = L * i / n
        lo, hi = max(1, int(expect - L * window)), min(L - 2, int(expect + L * window))
        best = min(range(lo, hi + 1), key=lambda q: (prof[q], abs(q - expect)))
        if prof[best] >= dark:  # no visible gutter: even split
            bounds.append((round(expect), round(expect)))
            continue
        a = b = best
        while a > 0 and prof[a - 1] < black and best - a < L * 0.03:
            a -= 1
        while b < L - 1 and prof[b + 1] < black and b - best < L * 0.03:
            b += 1
        bounds.append((a, b + 1))
    # pure black outer margins are trimmed too
    start, end = 0, L
    while start < L * 0.03 and prof[start] < black:
        start += 1
    while end > L * 0.97 and prof[end - 1] < black:
        end -= 1
    edges = [start] + [x for g in bounds for x in g] + [end]
    return [(round(edges[2 * i] * k), round(edges[2 * i + 1] * k)) for i in range(n)]


def cells_of(img, cols, rows, detect=True):
    if detect:
        xs, ys = cell_spans(img, cols, 'x'), cell_spans(img, rows, 'y')
    else:
        w, h = img.size
        xs = [(round(w * i / cols), round(w * (i + 1) / cols)) for i in range(cols)]
        ys = [(round(h * i / rows), round(h * (i + 1) / rows)) for i in range(rows)]
    return [(xs[c][0], ys[r][0], xs[c][1], ys[r][1]) for r in range(rows) for c in range(cols)]


def inset_box(box, frac):
    x0, y0, x1, y1 = box
    dx, dy = (x1 - x0) * frac, (y1 - y0) * frac
    return (round(x0 + dx), round(y0 + dy), round(x1 - dx), round(y1 - dy))


def trim_frame(img, flat=5, frame=30, near=35, light=110, limit=0.22):
    """Box (x0, y0, x1, y1) inside img without bars or a drawn frame along the edges: generators like to add
    black letterbox stripes or a parchment border inside a cell. From each side we step in while the line is
    nearly one colour (a bar) or textured but close to the colour of the outermost line (a frame); then over a
    thin ink line, if there is one. At most `limit` of the size is taken from each side."""
    g = ImageOps.grayscale(img)
    w, h = g.size
    k = 300 / max(w, h)
    small = g.resize((max(1, round(w * k)), max(1, round(h * k))))
    sw, sh = small.size

    def stat(box):
        st = ImageStat.Stat(small.crop(box))
        return st.mean[0], st.stddev[0]

    def walk(n, line):
        edge, _ = stat(line(0))
        framed = edge > light  # a drawn frame is light parchment; dark textured edges are part of the picture
        i = 0
        while i < n * limit:
            m, d = stat(line(i))
            if d < flat or (framed and d < frame and abs(m - edge) < near):
                i += 1
            else:
                break
        if i:  # the ink line between a frame and the picture, plus one line of soft edge
            j = 0
            while j < 4 and i < n * limit and stat(line(i))[0] < 60:
                i, j = i + 1, j + 1
            i += 1
        return i

    top = walk(sh, lambda i: (0, i, sw, i + 1))
    bottom = sh - walk(sh, lambda i: (0, sh - 1 - i, sw, sh - i))
    left = walk(sw, lambda i: (i, top, i + 1, bottom))
    right = sw - walk(sw, lambda i: (sw - 1 - i, top, sw - i, bottom))
    return (round(left / k), round(top / k), round(right / k), round(bottom / k))


def fit(img, size):
    """Crop to the target aspect around the centre and resize."""
    return ImageOps.fit(img.convert('RGB'), size, Image.LANCZOS, centering=(0.5, 0.5))


def to_mask(img):
    """Light pictogram on black -> white picture with alpha (the game colours it through CSS mask)."""
    g = ImageOps.grayscale(img)
    g = ImageOps.autocontrast(g, cutoff=1)
    # a little curve: dark background fully transparent, strokes fully solid
    a = g.point(lambda v: 0 if v < 40 else 255 if v > 170 else int((v - 40) * 255 / 130))
    bbox = a.getbbox()
    if bbox:
        a = a.crop(bbox)
    # square canvas with padding
    side = max(a.size)
    pad = round(side * 0.12)
    canvas = Image.new('L', (side + 2 * pad, side + 2 * pad), 0)
    canvas.paste(a, ((canvas.width - a.width) // 2, (canvas.height - a.height) // 2))
    canvas = canvas.resize((ICON_SIZE, ICON_SIZE), Image.LANCZOS)
    out = Image.new('RGBA', canvas.size, (255, 255, 255, 0))
    out.putalpha(canvas)
    return out


def keyed(img):
    """Painted interface piece -> RGBA. Keeps real transparency; otherwise keys out a flat magenta background."""
    im = img.convert('RGBA')
    if im.getextrema()[3][0] < 250:  # already has transparent pixels
        return im
    px = im.load()
    w, h = im.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    if not all(r > 180 and b > 180 and g < 90 for r, g, b, _ in corners):
        return im  # no magenta background: keep as is (a rectangular piece)
    r, g, b, _ = im.split()
    # "how magenta" a pixel is: strong red+blue, weak green -> transparent; soft edge; green spill removed
    data = []
    for (rr, gg, bb) in zip(r.getdata(), g.getdata(), b.getdata()):
        m = min(rr, bb) - gg
        data.append(0 if m > 110 else 255 if m < 40 else int((110 - m) * 255 / 70))
    a = Image.new('L', im.size)
    a.putdata(data)
    im.putalpha(a)
    return im


def save_ui(im, out, size):
    """Trim to the painted part, fit into size x size, save WebP with alpha (small: PERFORMANCE.md)."""
    bbox = im.getchannel('A').getbbox()
    if bbox:
        im = im.crop(bbox)
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(out, quality=82, method=6)


def card_box(img, box, inset, trim):
    """Final crop of one card cell: gutter inset, then (optionally) bars and drawn frames removed."""
    b = inset_box(box, inset)
    if not trim:
        return b
    t = trim_frame(img.crop(b))
    return (b[0] + t[0], b[1] + t[1], b[0] + t[2], b[1] + t[3])


def save_preview(img, boxes, name, inset, trim=False):
    PREVIEW.mkdir(parents=True, exist_ok=True)
    p = img.convert('RGB').copy()
    d = ImageDraw.Draw(p)
    for b in boxes:
        d.rectangle(card_box(img, b, inset, trim), outline=(0, 255, 90), width=max(3, p.width // 400))
    p.thumbnail((1600, 1600))
    p.save(PREVIEW / f'{name}.jpg', quality=85)


def import_sheet(path, sheet, args, log):
    img = Image.open(path)
    kind = sheet['kind']
    boxes = cells_of(img, sheet['cols'], sheet['rows'], detect=(kind == 'cards'))
    inset = args.inset if kind == 'cards' else 0.0
    trim = kind == 'cards' and not args.no_trim
    save_preview(img, boxes, sheet['name'], inset, trim)
    if args.check:
        log.append(f'  {path.name}: preview art/preview/{sheet["name"]}.jpg')
        return False
    for key, box in zip(sheet['cells'], boxes):
        cell = img.crop(card_box(img, box, inset, trim) if kind == 'cards' else inset_box(box, inset))
        if kind == 'cards':
            CARDS_OUT.mkdir(parents=True, exist_ok=True)
            fit(cell, CARD_SIZE).save(CARDS_OUT / f'{key}.webp', quality=86, method=6)
        else:
            out = GEN / kind
            out.mkdir(parents=True, exist_ok=True)
            to_mask(cell).save(out / f'{key}.png', optimize=True)
    log.append(f'  {path.name}: {len(sheet["cells"])} pictures ({kind})')
    return True


def import_single(path, args, log, manifest):
    stem = path.stem
    img = Image.open(path)
    if stem.startswith('card_'):
        cid = stem[5:]
        if args.check:
            return False
        CARDS_OUT.mkdir(parents=True, exist_ok=True)
        if not args.no_trim:
            img = img.crop(trim_frame(img))
        fit(img, CARD_SIZE).save(CARDS_OUT / f'{cid}.webp', quality=86, method=6)
        log.append(f'  {path.name}: card {cid}')
        return True
    if stem.startswith('hero_'):
        if args.check:
            return False
        out = GEN / 'heroes'
        out.mkdir(parents=True, exist_ok=True)
        fit(img, (512, 512)).save(out / f'{stem[5:]}.webp', quality=86)
        log.append(f'  {path.name}: hero portrait')
        return True
    if stem.startswith('ui_') or stem in UI_ICON_SHEETS:
        if args.check:
            return False
        UI_OUT.mkdir(parents=True, exist_ok=True)
        img = keyed(img)
        if stem in UI_ICON_SHEETS:
            names = UI_ICON_SHEETS[stem]
            for key, box in zip(names, cells_of(img, 4, 2, detect=False)):
                save_ui(img.crop(box), UI_OUT / f'{key}.webp', 192)
            log.append(f'  {path.name}: {len(names)} painted interface icons')
        else:
            save_ui(img, UI_OUT / f'{stem[3:]}.webp', UI_SIZE.get(stem[3:], 720))
            log.append(f'  {path.name}: interface piece {stem[3:]}')
        return True
    asset = next((a for a in manifest['assets'] if a['id'] == stem), None)
    if asset:
        if args.check:
            return False
        GEN.mkdir(parents=True, exist_ok=True)
        im = img.convert('RGB')
        if not args.no_trim:
            im = im.crop(trim_frame(im))
        im.thumbnail((1920, 1920))  # <= ~200 KB each (PERFORMANCE.md)
        im.save(GEN / f'{stem}.webp', quality=78, method=6)
        log.append(f'  {path.name}: background {stem}')
        return True
    log.append(f'  {path.name}: ?? unknown name - skipped (see art/README.md for names)')
    return False


def rebuild_game_files(manifest):
    """public/js/art-manifest.js + public/css/gen-art.css from what is on disk now."""
    def names(folder, ext):
        return sorted(p.stem for p in folder.glob(f'*{ext}')) if folder.exists() else []
    data = {
        'v': int(time.time()),
        'cards': names(CARDS_OUT, '.webp'),
        'icons': names(GEN / 'icons', '.png'),
        'races': names(GEN / 'races', '.png'),
        'heroes': names(GEN / 'heroes', '.webp'),
        'assets': [a['id'] for a in manifest['assets'] if (GEN / f"{a['id']}.webp").exists()],
    }
    js = ('// Generated by tools/art/import.py — which generated pictures exist. Do not edit by hand.\n'
          f'export const ART = {json.dumps(data, ensure_ascii=False)};\n'
          'export const has = (kind, key) => ART[kind].includes(key);\n'
          "export const artUrl = (kind, key) => `/img/${kind === 'cards' ? 'cards' : 'gen/' + kind}/${key}.${kind === 'cards' || kind === 'heroes' ? 'webp' : 'png'}?v=${ART.v}`;\n")
    (PUB / 'js' / 'art-manifest.js').write_text(js, encoding='utf-8')
    css = ['/* Generated by tools/art/import.py: backgrounds from art/incoming. Do not edit by hand. */']
    for a in manifest['assets']:
        if a['id'] in data['assets']:
            url = f"/img/gen/{a['id']}.webp?v={data['v']}"
            if a['id'] == 'card_back':
                css.append(f"{a['css']} {{ background: url({url}) {a['fit']} no-repeat !important; }}\n{a['css']} span {{ opacity: 0; }}")
            else:
                # a painted background is shown sharp: the theme blurs its old placeholder layers (::before)
                sharp = ' filter: none !important;' if '::before' in a['css'] else ''
                css.append(f"{a['css']} {{ background: #080605 url({url}) {a['fit']} no-repeat !important;{sharp} }}")
    (PUB / 'css' / 'gen-art.css').write_text('\n'.join(css) + '\n', encoding='utf-8')
    return data


def main():
    ap = argparse.ArgumentParser(description='Import generated pictures into the game')
    ap.add_argument('--check', action='store_true', help='only write cut previews to art/preview/')
    ap.add_argument('--inset', type=float, default=0.006, help='how deep to cut inside each card cell (0.006 = 0.6%%)')
    ap.add_argument('--keep', action='store_true', help='leave processed files in art/incoming/')
    ap.add_argument('--no-trim', action='store_true', help='do not cut black bars / drawn frames off card cells')
    args = ap.parse_args()
    manifest = load_manifest()
    sheets = {s['name']: s for s in manifest['sheets']}
    files = sorted(p for p in INCOMING.iterdir() if p.is_file() and p.suffix.lower() in EXTS) if INCOMING.exists() else []
    log = []
    for path in files:
        try:
            sheet = sheets.get(path.stem)
            ok = import_sheet(path, sheet, args, log) if sheet else import_single(path, args, log, manifest)
        except Exception as e:  # keep going with the other files
            log.append(f'  {path.name}: ERROR {e}')
            ok = False
        if ok and not args.keep:
            DONE.mkdir(parents=True, exist_ok=True)
            shutil.move(str(path), DONE / path.name)
    data = rebuild_game_files(manifest)
    print('\n'.join(log) if log else '  art/incoming/ is empty')
    print(f"in game: {len(data['cards'])} card pictures, {len(data['icons'])} icons, {len(data['races'])} race emblems, "
          f"{len(data['assets'])} backgrounds, {len(data['heroes'])} heroes")
    if args.check:
        print('check only: open art/preview/*.jpg - green boxes are where the cards will be cut')


if __name__ == '__main__':
    main()
