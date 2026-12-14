# SMOKE-view.py - helper for looking at RGBA pictures: composites on white / dark / checker, crops to the alpha box.
import sys
from PIL import Image
import numpy as np

def comp(img, bg):
    img = img.convert('RGBA')
    base = Image.new('RGBA', img.size, bg + (255,))
    return Image.alpha_composite(base, img).convert('RGB')

def checker(size, a=(204, 204, 204), b=(255, 255, 255), s=16):
    w, h = size
    xs = (np.arange(w) // s)[None, :]
    ys = (np.arange(h) // s)[:, None]
    m = ((xs + ys) % 2 == 0)
    arr = np.zeros((h, w, 3), np.uint8)
    arr[m] = a
    arr[~m] = b
    return Image.fromarray(arr)

def main(src, dst, crop=None, scale=1):
    img = Image.open(src).convert('RGBA')
    if crop:
        x, y, w, h = crop
        img = img.crop((x, y, x + w, y + h))
    if scale != 1:
        img = img.resize((int(img.width * scale), int(img.height * scale)), Image.NEAREST if scale > 1 else Image.LANCZOS)
    ck = checker(img.size)
    ck.paste(img, (0, 0), img)
    tiles = [ck, comp(img, (255, 255, 255)), comp(img, (24, 26, 32))]
    W = sum(t.width for t in tiles) + 8 * (len(tiles) - 1)
    out = Image.new('RGB', (W, img.height), (120, 120, 120))
    x = 0
    for t in tiles:
        out.paste(t, (x, 0))
        x += t.width + 8
    out.save(dst)
    print(dst, out.size)

if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    crop = tuple(int(v) for v in sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] != '-' else None
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else 1
    main(src, dst, crop, scale)
