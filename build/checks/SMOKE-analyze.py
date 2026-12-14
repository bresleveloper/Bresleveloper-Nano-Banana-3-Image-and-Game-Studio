# SMOKE-analyze.py - free, offline measurements on the pictures the real model returned.
# Run with: python -I SMOKE-analyze.py   (the pictures are untrusted model output; this script lives apart from them)
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
PICS = os.path.join(HERE, 'SMOKE-pics')
WORK = os.path.join(HERE, 'SMOKE-work')
os.makedirs(WORK, exist_ok=True)


def load(name, mode='RGBA'):
    return np.asarray(Image.open(os.path.join(PICS, name)).convert(mode)).astype(np.float32)


def save(arr, name):
    a = np.clip(np.rint(arr), 0, 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(WORK, name))


def bbox(mask):
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return None
    return [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]


def centroid(mask):
    ys, xs = np.where(mask)
    return [float(xs.mean()), float(ys.mean())]


O = load('01-generate.png', 'RGB')           # the original picture, as the page decoded it
H, W = O.shape[:2]
P = load('04-split-answer-04-plate.png', 'RGB')
R = load('05-recomposed-flat-white.png', 'RGB')
ANS = {
    'boat-probe': load('03-probe-alpha-answer.png'),
    'boat-split': load('04-split-answer-05-red-sailboat-transparent.png'),
    'lighthouse-split': load('04-split-answer-06-white-lighthouse-transparent.png'),
    'clouds-split': load('04-split-answer-07-white-clouds-transparent.png'),
    'boat-key-p0.35': load('06-compare-key-keyed-pull0.35.png'),
    'boat-key-p0.5': load('06-compare-key-keyed-pull0.5.png'),
    'boat-key-p0.6': load('06-compare-key-keyed-pull0.6.png'),
}
out = {'frame': [W, H]}

# ------------------------------------------------------------------ footprint of each part: where the original differs from the plate
d_plate = np.abs(O - P).max(axis=2)
foot_all = d_plate > 30
foot_all = ndi.binary_closing(foot_all, iterations=2)
foot_all = ndi.binary_opening(foot_all, iterations=1)
out['plate_vs_original'] = {
    'mad': float(np.abs(O - P).mean()),
    'share_gt24': float((d_plate > 24).mean()),
    'footprint_share': float(foot_all.mean()),
}


def trunc_mad(a, b, cap=60.0):
    d = np.abs(a - b).mean(axis=-1)
    return float(np.minimum(d, cap).mean()), float(d.mean())


def register(C, comp_mask):
    """Best similarity (scale + shift) that maps the cut-out's solid interior onto the original. Truncated mean absolute colour difference."""
    solid = (C[..., 3] >= 250) & comp_mask
    interior = ndi.binary_erosion(solid, iterations=3)
    if interior.sum() < 200:
        interior = solid
    ys, xs = np.where(interior)
    cx, cy = xs.mean(), ys.mean()
    col = C[ys, xs, :3]
    # coarse: integer shifts, scale 1
    best = None
    for dy in range(-10, 11):
        for dx in range(-10, 11):
            yy = ys + dy
            xx = xs + dx
            ok = (yy >= 0) & (yy < H) & (xx >= 0) & (xx < W)
            if ok.sum() < len(ys) * 0.9:
                continue
            d = np.minimum(np.abs(col[ok] - O[yy[ok], xx[ok]]).mean(axis=1), 60.0).mean()
            if best is None or d < best[0]:
                best = (d, dx, dy)
    d0 = None
    # error at zero shift
    d0 = float(np.minimum(np.abs(col - O[ys, xs]).mean(axis=1), 60.0).mean())
    # fine: scale and sub-pixel shift around the coarse optimum
    _, bx, by = best
    best2 = (best[0], 1.0, float(bx), float(by))
    for s in np.arange(0.96, 1.0401, 0.005):
        for dy in np.arange(by - 2, by + 2.01, 0.5):
            for dx in np.arange(bx - 2, bx + 2.01, 0.5):
                sx = cx + (xs - cx) * s + dx
                sy = cy + (ys - cy) * s + dy
                samp = np.stack([ndi.map_coordinates(O[..., k], [sy, sx], order=1, mode='nearest') for k in range(3)], axis=1)
                d = np.minimum(np.abs(col - samp).mean(axis=1), 60.0).mean()
                if d < best2[0]:
                    best2 = (d, float(s), float(dx), float(dy))
    return {
        'interior_px': int(interior.sum()),
        'err_at_zero_shift': d0,
        'best_int_shift': [int(bx), int(by)],
        'best_err_int': float(best[0]),
        'best': {'err': float(best2[0]), 'scale': best2[1], 'dx': best2[2], 'dy': best2[3]},
    }


def components(mask, dilate=6):
    lab, n = ndi.label(ndi.binary_dilation(mask, iterations=dilate))
    res = []
    for i in range(1, n + 1):
        m = (lab == i) & mask
        if m.sum() > 200:
            res.append(m)
    return res


def footprint_for(mask, margin=14):
    """The part of the original-vs-plate difference that lies near this cut-out's own box."""
    box = bbox(mask)
    x, y, w, h = box
    win = np.zeros_like(foot_all)
    win[max(0, y - margin):y + h + margin, max(0, x - margin):x + w + margin] = True
    return foot_all & win


out['registration'] = {}
out['masks'] = {}
for name, C in ANS.items():
    a = C[..., 3]
    m128 = a >= 128
    entry = {
        'box_alpha_ge128': bbox(m128),
        'box_alpha_gt0': bbox(a > 0),
        'box_alpha_ge16': bbox(a >= 16),
        'centroid_ge128': centroid(m128),
        'solid_px': int((a >= 250).sum()),
        'partial_px': int(((a > 0) & (a < 250)).sum()),
        'clear_share': float((a < 128).mean()),
        'comps': [],
    }
    for ci, cm in enumerate(components(m128)):
        r = register(C, cm)
        fp = footprint_for(cm)
        # how well the cut-out covers what really changed between the original and the plate (only meaningful when the plate exists)
        cov = float((fp & cm).sum() / max(1, fp.sum()))
        prec = float((cm & ndi.binary_dilation(fp, iterations=2)).sum() / max(1, cm.sum()))
        # footprint centroid / bbox vs cut-out centroid / bbox
        fb = bbox(fp)
        entry['comps'].append({
            'index': ci,
            'box': bbox(cm), 'centroid': centroid(cm), 'area': int(cm.sum()),
            'footprint_box': fb, 'footprint_centroid': centroid(fp) if fp.any() else None, 'footprint_area': int(fp.sum()),
            'coverage_of_footprint': cov, 'precision_in_footprint': prec,
            'registration': r,
        })
        print(name, ci, 'box', bbox(cm), 'best', r['best'], 'err0', round(r['err_at_zero_shift'], 2), 'cov', round(cov, 3), 'prec', round(prec, 3), flush=True)
    out['registration'][name] = entry

json.dump(out, open(os.path.join(WORK, 'analysis-registration.json'), 'w'), indent=1)
print('wrote analysis-registration.json')
