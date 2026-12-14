# SMOKE-sheet.py - side-by-side contact sheet of several pictures (RGBA composited on a chosen background).
# usage: python -I SMOKE-sheet.py OUT.png "bg=white|dark|checker" scale label1=path1 label2=path2 ...
import sys
from PIL import Image, ImageDraw, ImageFont
import numpy as np

def checker(size, s=16):
    w, h = size
    xs = (np.arange(w) // s)[None, :]
    ys = (np.arange(h) // s)[:, None]
    m = ((xs + ys) % 2 == 0)
    arr = np.zeros((h, w, 3), np.uint8)
    arr[m] = (204, 204, 204)
    arr[~m] = (255, 255, 255)
    return Image.fromarray(arr)

def prep(path, bg, scale, crop):
    im = Image.open(path).convert('RGBA')
    if crop:
        x, y, w, h = crop
        im = im.crop((x, y, x + w, y + h))
    if scale != 1:
        im = im.resize((max(1, int(im.width * scale)), max(1, int(im.height * scale))), Image.LANCZOS if scale < 1 else Image.NEAREST)
    if bg == 'white':
        base = Image.new('RGBA', im.size, (255, 255, 255, 255))
    elif bg == 'dark':
        base = Image.new('RGBA', im.size, (24, 26, 32, 255))
    else:
        base = checker(im.size).convert('RGBA')
    return Image.alpha_composite(base, im).convert('RGB')

def main():
    out = sys.argv[1]
    bg = sys.argv[2]
    scale = float(sys.argv[3])
    crop = None
    items = []
    for a in sys.argv[4:]:
        if a.startswith('crop='):
            crop = tuple(int(v) for v in a[5:].split(','))
        else:
            label, path = a.split('=', 1)
            items.append((label, path))
    tiles = [(l, prep(p, bg, scale, crop)) for l, p in items]
    pad = 8
    lab = 22
    W = sum(t.width for _, t in tiles) + pad * (len(tiles) - 1)
    H = max(t.height for _, t in tiles) + lab
    sheet = Image.new('RGB', (W, H), (90, 90, 90))
    d = ImageDraw.Draw(sheet)
    x = 0
    for l, t in tiles:
        sheet.paste(t, (x, lab))
        d.text((x + 4, 4), l, fill=(255, 255, 255))
        x += t.width + pad
    sheet.save(out)
    print(out, sheet.size)

main()
