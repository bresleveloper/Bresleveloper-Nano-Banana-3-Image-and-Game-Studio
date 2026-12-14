# SMOKE-analyze3.py - corrected edge-softness numbers, stray specks, numpy template match for the rebuilt boat, and the pictures for the report.
# Run with: python -I SMOKE-analyze3.py
import json
import os
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
PICS = os.path.join(HERE, 'SMOKE-pics')
WORK = os.path.join(HERE, 'SMOKE-work')


def load(name, mode='RGBA'):
    return np.asarray(Image.open(os.path.join(PICS, name)).convert(mode)).astype(np.float32)


def save(arr, name):
    a = np.clip(np.rint(arr), 0, 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(WORK, name))


O = load('01-generate.png', 'RGB')
H, W = O.shape[:2]
VAR = {
    'boat-probe(alpha)': load('03-probe-alpha-answer.png'),
    'boat-split(alpha)': load('04-split-answer-05-red-sailboat-transparent.png'),
    'lighthouse(alpha)': load('04-split-answer-06-white-lighthouse-transparent.png'),
    'clouds(alpha)': load('04-split-answer-07-white-clouds-transparent.png'),
    'boat-key-pull0.35': load('06-compare-key-keyed-pull0.35.png'),
    'boat-key-pull0.5': load('06-compare-key-keyed-pull0.5.png'),
    'boat-key-pull0.6': load('06-compare-key-keyed-pull0.6.png'),
}
# optional extras (added after the extra calls)
for nm, fn in (('boat-key-green-pull0.35', '09-extra1-green-key-keyed.png'), ('boat-key-blue-pull0.35', '09-extra2-blue-key-keyed.png')):
    if os.path.exists(os.path.join(PICS, fn)):
        VAR[nm] = load(fn)

res = {}
# --------------------------------------------------------------- softness and specks
for k, C in VAR.items():
    a = C[..., 3]
    solid_or_more = a >= 128
    er = ndi.binary_erosion(solid_or_more, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    contour = int((solid_or_more & ~er).sum())
    soft = int(((a >= 16) & (a < 240)).sum())
    dust = int(((a > 0) & (a < 16)).sum())
    lab, n = ndi.label(solid_or_more)
    sizes = sorted([int((lab == i).sum()) for i in range(1, n + 1)], reverse=True)
    res[k] = {
        'contour_px': contour, 'soft_px_16_239': soft, 'soft_width_px': soft / max(1, contour),
        'dust_px_alpha_1_15': dust, 'components_ge128': sizes[:6], 'component_count': n,
        'specks_lt200px': int(sum(1 for s in sizes if s < 200)),
        'alpha_exact_0_share': float((a == 0).mean()),
    }
    print(k, {x: (round(y, 3) if isinstance(y, float) else y) for x, y in res[k].items()}, flush=True)

# --------------------------------------------------------------- numpy template match of the split boat (top part) in the before and after pictures
B = np.asarray(Image.open(os.path.join(WORK, 'rebuild-before-1152.png')).convert('RGB')).astype(np.float32)
A = load('07-rebuild-answer-raw.png', 'RGB')
C = VAR['boat-split(alpha)']
x0, y0, w0, h0 = 170, 482, 190, 265
tpl = C[y0:y0 + 190, x0:x0 + w0, :3]
msk = C[y0:y0 + 190, x0:x0 + w0, 3] >= 250
ty, tx = np.where(msk)
col = tpl[ty, tx]
tm = {}
for nm, img in (('before', B), ('after', A), ('original', O)):
    best = None
    for dy in range(-30, 31):
        for dx in range(-60, 330):
            yy = y0 + ty + dy
            xx = x0 + tx + dx
            ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
            if ok.sum() < len(ty) * 0.95:
                continue
            d = np.minimum(np.abs(col[ok] - img[yy[ok], xx[ok]]).mean(axis=1), 60).mean()
            if best is None or d < best[0]:
                best = (float(d), dx, dy)
    tm[nm] = {'best_err': best[0], 'dx_from_original': best[1], 'dy_from_original': best[2]}
    print('template', nm, tm[nm], flush=True)
res['rebuild_boat_template'] = tm

json.dump(res, open(os.path.join(WORK, 'analysis-3.json'), 'w'), indent=1)

# --------------------------------------------------------------- pictures: registration overlays (the cut-out's outline on the original)
def outline(mask):
    er = ndi.binary_erosion(mask)
    return mask & ~er


def overlay_crop(name, box, color=(255, 0, 255), scale=3):
    x, y, w, h = box
    C = VAR[name]
    m = outline(C[..., 3] >= 128)
    img = O.copy()
    img[m] = color
    crop = img[y:y + h, x:x + w]
    return Image.fromarray(crop.astype(np.uint8)).resize((w * scale, h * scale), Image.NEAREST)


tiles = [
    ('boat: probe alpha', 'boat-probe(alpha)', (150, 462, 230, 290)),
    ('boat: split alpha', 'boat-split(alpha)', (150, 462, 230, 310)),
    ('boat: key magenta', 'boat-key-pull0.35', (150, 462, 230, 290)),
    ('lighthouse: split alpha', 'lighthouse(alpha)', (865, 232, 120, 262)),
]
imgs = [(l, overlay_crop(n, b, scale=3)) for l, n, b in tiles]
pad = 8
lab = 22
Wt = sum(im.width for _, im in imgs) + pad * (len(imgs) - 1)
Ht = max(im.height for _, im in imgs) + lab
sheet = Image.new('RGB', (Wt, Ht), (90, 90, 90))
d = ImageDraw.Draw(sheet)
x = 0
for l, im in imgs:
    sheet.paste(im, (x, lab))
    d.text((x + 4, 4), l + ' (outline of the cut-out drawn on the ORIGINAL)', fill=(255, 255, 255))
    x += im.width + pad
sheet.save(os.path.join(WORK, 'img-registration-overlay.png'))
print('overlay', sheet.size)

# clouds overlay (both clouds, scale 1.2)
cl = overlay_crop('clouds(alpha)', (95, 105, 790, 270), scale=1)
cl.save(os.path.join(WORK, 'img-registration-overlay-clouds.png'))
print('wrote overlays')
