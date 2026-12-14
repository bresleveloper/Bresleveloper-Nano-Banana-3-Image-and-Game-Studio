# SMOKE-analyze4.py - fringe numbers for every key-out variant made offline from the saved magenta answer (and any extra key answers).
# Run with: python -I SMOKE-analyze4.py [file ...]    (files are names inside SMOKE-pics; default: all 06-compare-key-keyed-*.png and 09-extra*-keyed*.png)
import glob
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

HERE = os.path.dirname(os.path.abspath(__file__))
PICS = os.path.join(HERE, 'SMOKE-pics')
WORK = os.path.join(HERE, 'SMOKE-work')


def load(path, mode='RGBA'):
    return np.asarray(Image.open(path).convert(mode)).astype(np.float32)


def luma(rgb):
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


O = load(os.path.join(PICS, '01-generate.png'), 'RGB')


def metrics(C):
    a = C[..., 3]
    rgb = C[..., :3]
    outside = a < 16
    dist_out = ndi.distance_transform_edt(~outside)
    inside_solid = (a >= 250) & (dist_out > 4)
    band = (a >= 16) & (dist_out <= 2.5)
    idx = ndi.distance_transform_edt(~inside_solid, return_distances=False, return_indices=True)
    near = rgb[idx[0], idx[1]]
    wt = a / 255.0
    dcol = np.sqrt(((rgb - near) ** 2).sum(axis=2))
    dL = luma(rgb) - luma(near)
    cast = {
        'magenta': np.maximum(0, np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]),
        'green': np.maximum(0, rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2])),
        'blue': np.maximum(0, rgb[..., 2] - np.maximum(rgb[..., 0], rgb[..., 1])),
    }
    w = np.maximum(wt[band].sum(), 1e-6)
    out = {
        'edge_colour_deviation': float((dcol[band] * wt[band]).sum() / w),
        'edge_luma_shift': float((dL[band] * wt[band]).sum() / w),
        'solid_px': int((a >= 250).sum()),
        'box_ge128': None,
    }
    ys, xs = np.where(a >= 128)
    if len(xs):
        out['box_ge128'] = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
    for nm, c in cast.items():
        out['cast_' + nm + '_excess'] = float((c[band] * wt[band]).sum() / w - (c[inside_solid].mean() if inside_solid.any() else 0))
    # interior colour accuracy against the original (boat top rows, where all variants agree on the shape)
    inter = ndi.binary_erosion(a >= 250, iterations=3)
    inter[:483] = False
    inter[680:] = False
    out['top_part_mad_vs_original'] = float(np.abs(rgb[inter] - O[inter]).mean()) if inter.any() else None
    return out


files = sys.argv[1:]
if not files:
    files = sorted(os.path.basename(p) for p in glob.glob(os.path.join(PICS, '06-compare-key-keyed-*.png')) + glob.glob(os.path.join(PICS, '09-extra*-keyed*.png')))
res = {}
for f in files:
    C = load(os.path.join(PICS, f))
    res[f] = metrics(C)
    m = res[f]
    print('%-46s edge_dev=%6.1f  luma_shift=%6.1f  cast_m=%5.1f  cast_g=%5.1f  cast_b=%5.1f  solid=%d  box=%s' % (
        f, m['edge_colour_deviation'], m['edge_luma_shift'], m['cast_magenta_excess'], m['cast_green_excess'], m['cast_blue_excess'], m['solid_px'], m['box_ge128']))
json.dump(res, open(os.path.join(WORK, 'analysis-4.json'), 'w'), indent=1)
