# SMOKE-analyze2.py - second set of free, offline measurements (edges, recomposition, plate, rebuild) on the real model's pictures.
# Run with: python -I SMOKE-analyze2.py
import json
import os
import numpy as np
from PIL import Image, ImageDraw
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


def luma(rgb):
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


O = load('01-generate.png', 'RGB')
H, W = O.shape[:2]
P = load('04-split-answer-04-plate.png', 'RGB')
R = load('05-recomposed-flat-white.png', 'RGB')
VAR = {
    'boat-probe(alpha)': load('03-probe-alpha-answer.png'),
    'boat-split(alpha)': load('04-split-answer-05-red-sailboat-transparent.png'),
    'lighthouse(alpha)': load('04-split-answer-06-white-lighthouse-transparent.png'),
    'clouds(alpha)': load('04-split-answer-07-white-clouds-transparent.png'),
    'boat-key-pull0.35': load('06-compare-key-keyed-pull0.35.png'),
    'boat-key-pull0.5': load('06-compare-key-keyed-pull0.5.png'),
    'boat-key-pull0.6': load('06-compare-key-keyed-pull0.6.png'),
}
res = {}

# ------------------------------------------------------------------ edge metrics
def edge_metrics(C, key=None):
    a = C[..., 3]
    rgb = C[..., :3]
    outside = a < 16
    dist_out = ndi.distance_transform_edt(~outside)          # distance of each pixel to the nearest clear pixel (clear = 0)
    inside_solid = (a >= 250) & (dist_out > 4)               # real interior, 4+ px from any clear pixel
    band = (a >= 16) & (dist_out <= 2.5)                     # outer band of the shape (includes the soft partial pixels)
    soft = (a > 0) & (a < 250)
    perim = ((a >= 250) & ndi.binary_dilation(outside, structure=np.ones((3, 3)))).sum()
    # nearest interior colour for every band pixel
    idx = ndi.distance_transform_edt(~inside_solid, return_distances=False, return_indices=True)
    near = rgb[idx[0], idx[1]]
    wt = (a / 255.0)
    dcol = np.sqrt(((rgb - near) ** 2).sum(axis=2))
    dL = luma(rgb) - luma(near)
    out = {
        'solid_px': int((a >= 250).sum()),
        'partial_px': int(soft.sum()),
        'perimeter_px': int(perim),
        'soft_edge_width_px': float(soft.sum() / max(1, perim)),
        'band_px': int(band.sum()),
        'edge_colour_deviation': float((dcol[band] * wt[band]).sum() / max(1e-6, wt[band].sum())),
        'edge_luma_shift': float((dL[band] * wt[band]).sum() / max(1e-6, wt[band].sum())),
    }
    # magenta cast: min(R,B) - G ; green cast: G - max(R,B); blue cast: B - max(R,G)
    cast_m = np.maximum(0, np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1])
    cast_g = np.maximum(0, rgb[..., 1] - np.maximum(rgb[..., 0], rgb[..., 2]))
    cast_b = np.maximum(0, rgb[..., 2] - np.maximum(rgb[..., 0], rgb[..., 1]))
    for nm, cast in (('magenta', cast_m), ('green', cast_g), ('blue', cast_b)):
        e = float((cast[band] * wt[band]).sum() / max(1e-6, wt[band].sum()))
        i = float(cast[inside_solid].mean()) if inside_solid.any() else 0.0
        out['cast_' + nm + '_edge'] = e
        out['cast_' + nm + '_interior'] = i
        out['cast_' + nm + '_excess'] = e - i
    # enclosed see-through holes inside the solid shape (not touching the frame border)
    clear = a < 128
    lab, n = ndi.label(clear)
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]])))
    holes = []
    for i in range(1, n + 1):
        if i in border:
            continue
        area = int((lab == i).sum())
        if area >= 4:
            holes.append(area)
    out['enclosed_holes'] = sorted(holes, reverse=True)[:12]
    out['enclosed_hole_count'] = len(holes)
    return out


res['edges'] = {k: edge_metrics(v) for k, v in VAR.items()}
for k, v in res['edges'].items():
    print(k, {a: (round(b, 3) if isinstance(b, float) else b) for a, b in v.items() if a in ('soft_edge_width_px', 'edge_colour_deviation', 'edge_luma_shift', 'cast_magenta_excess', 'enclosed_hole_count')}, flush=True)

# ------------------------------------------------------------------ interior colour shift and the boat's top part registration
def interior_colour_shift(C):
    a = C[..., 3]
    inter = ndi.binary_erosion(a >= 250, iterations=3)
    if inter.sum() < 100:
        return None
    d = C[..., :3][inter] - O[inter]
    return {'mean_signed_rgb': [float(x) for x in d.mean(axis=0)], 'mad': float(np.abs(d).mean()), 'px': int(inter.sum())}


res['interior_colour_vs_original'] = {k: interior_colour_shift(v) for k, v in VAR.items()}
for k, v in res['interior_colour_vs_original'].items():
    print('colour', k, v and {x: (np.round(y, 2).tolist() if isinstance(y, (list, float)) else y) for x, y in v.items()})

# the split boat without its hull (rows above the waterline of the original: the hull starts near y=690)
def top_part_reg(C, y_lo, y_hi):
    a = C[..., 3]
    inter = ndi.binary_erosion(a >= 250, iterations=3)
    inter[:y_lo] = False
    inter[y_hi:] = False
    ys, xs = np.where(inter)
    col = C[..., :3][ys, xs]
    best = None
    for dy in range(-6, 7):
        for dx in range(-6, 7):
            ok = (ys + dy >= 0) & (ys + dy < H) & (xs + dx >= 0) & (xs + dx < W)
            d = np.minimum(np.abs(col[ok] - O[ys[ok] + dy, xs[ok] + dx]).mean(axis=1), 60).mean()
            if best is None or d < best[0]:
                best = (float(d), dx, dy)
    d0 = float(np.minimum(np.abs(col - O[ys, xs]).mean(axis=1), 60).mean())
    return {'rows': [y_lo, y_hi], 'px': int(len(ys)), 'err_at_zero': d0, 'best_err': best[0], 'best_shift': [best[1], best[2]]}


res['boat_top_part_registration'] = {k: top_part_reg(VAR[k], 483, 680) for k in ('boat-probe(alpha)', 'boat-split(alpha)', 'boat-key-pull0.35')}
print('top part', json.dumps(res['boat_top_part_registration']))

# ------------------------------------------------------------------ recomposition: the studio's own flat capture vs the original
def over(base, C):
    a = C[..., 3:4] / 255.0
    return base * (1 - a) + C[..., :3] * a


def stats(A, B, mask=None):
    d = np.abs(A - B)
    dm = d.max(axis=2)
    if mask is not None:
        d = d[mask]
        dm = dm[mask]
    mse = float(((A - B) ** 2).mean() if mask is None else ((A - B)[mask] ** 2).mean())
    return {
        'mad': float(d.mean()),
        'share_gt24': float((dm > 24).mean()),
        'share_gt48': float((dm > 48).mean()),
        'psnr': float(10 * np.log10(255.0 ** 2 / max(mse, 1e-9))),
    }


res['recomposed_vs_original'] = stats(R, O)
print('recomposed vs original', res['recomposed_vs_original'])
d = np.abs(R - O).max(axis=2)
res['recomposed_vs_original']['worst_box_gt24'] = None
m24 = d > 24
if m24.any():
    ys, xs = np.where(m24)
    res['recomposed_vs_original']['worst_box_gt24'] = [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)]
# where the >24 differences are: inside which part's window
wins = {'boat': (150, 462, 230, 310), 'lighthouse': (865, 230, 120, 270), 'clouds-left': (95, 205, 300, 190), 'clouds-right': (615, 105, 260, 150), 'sun-area': (350, 190, 200, 200)}
res['recomposed_diff_by_window'] = {}
for nm, (x, y, w, h) in wins.items():
    mk = np.zeros((H, W), bool)
    mk[y:y + h, x:x + w] = True
    res['recomposed_diff_by_window'][nm] = {'px_gt24': int((m24 & mk).sum()), 'window_px': int(mk.sum()), 'mad': float(np.abs(R - O)[mk].mean())}
rest = np.ones((H, W), bool)
for (x, y, w, h) in wins.values():
    rest[y:y + h, x:x + w] = False
res['recomposed_diff_by_window']['everything-else'] = {'px_gt24': int((m24 & rest).sum()), 'window_px': int(rest.sum()), 'mad': float(np.abs(R - O)[rest].mean())}
print('by window', json.dumps(res['recomposed_diff_by_window']))

# offline composites (plate + clouds + lighthouse + a boat variant), to see how the boat variant changes the recomposition and to check the studio's capture
def composite(boat_key):
    img = P.copy()
    img = over(img, VAR['clouds(alpha)'])
    img = over(img, VAR['lighthouse(alpha)'])
    img = over(img, VAR[boat_key])
    return img


res['offline_composites_vs_original'] = {}
for bk in ('boat-split(alpha)', 'boat-probe(alpha)', 'boat-key-pull0.35'):
    cimg = composite(bk)
    res['offline_composites_vs_original'][bk] = stats(cimg, O)
    res['offline_composites_vs_original'][bk]['vs_studio_capture_mad'] = float(np.abs(cimg - R).mean())
    save(cimg, 'offline-composite-%s.png' % bk.replace('(', '-').replace(')', ''))
    print('composite', bk, res['offline_composites_vs_original'][bk])

# difference pictures
def diff_img(A, B, gain=4):
    d = np.abs(A - B)
    return 255 - np.clip(d * gain, 0, 255)  # white = identical, darker = more different (per channel)


save(diff_img(R, O), 'diff-recomposed-vs-original.png')
save(diff_img(P, O), 'diff-plate-vs-original.png')

# ------------------------------------------------------------------ the plate: what it keeps, what it removes
fp = np.abs(O - P).max(axis=2) > 30
part_masks = np.zeros((H, W), bool)
for k in ('boat-probe(alpha)', 'boat-split(alpha)', 'lighthouse(alpha)', 'clouds(alpha)'):
    part_masks |= VAR[k][..., 3] >= 16
near_parts = ndi.binary_dilation(part_masks, iterations=14)
res['plate'] = {
    'mad_outside_parts_dilated14': float(np.abs(O - P)[~near_parts].mean()),
    'share_gt24_outside': float((np.abs(O - P).max(axis=2)[~near_parts] > 24).mean()),
    'share_gt48_outside': float((np.abs(O - P).max(axis=2)[~near_parts] > 48).mean()),
    'mad_inside_parts': float(np.abs(O - P)[part_masks].mean()),
    'mean_rgb_original': [float(x) for x in O.reshape(-1, 3).mean(axis=0)],
    'mean_rgb_plate': [float(x) for x in P.reshape(-1, 3).mean(axis=0)],
}
# does the plate still hold any of the parts? look for strongly red / strongly white-and-tall things inside the old part masks
boat_m = ndi.binary_dilation(VAR['boat-probe(alpha)'][..., 3] >= 128, iterations=3)
red = (P[..., 0] > 150) & (P[..., 1] < 90) & (P[..., 2] < 90)
res['plate']['red_px_in_plate_boat_window'] = int((red & boat_m).sum())
res['plate']['red_px_in_original_boat_window'] = int((((O[..., 0] > 150) & (O[..., 1] < 90) & (O[..., 2] < 90)) & boat_m).sum())
res['plate']['red_px_in_plate_total'] = int(red.sum())
res['plate']['red_px_in_original_total'] = int(((O[..., 0] > 150) & (O[..., 1] < 90) & (O[..., 2] < 90)).sum())
# the sun: is it a complete disc now?
yellow = lambda im: (im[..., 0] > 200) & (im[..., 1] > 170) & (im[..., 2] < 120)
res['plate']['sun_px_original'] = int(yellow(O).sum())
res['plate']['sun_px_plate'] = int(yellow(P).sum())
print('plate', json.dumps(res['plate']))

# ------------------------------------------------------------------ rebuild: before (what the model saw) vs after (what it returned)
B = np.asarray(Image.open(os.path.join(PICS, '07-rebuild-before-in-dialog.jpg')).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32)
A = load('07-rebuild-answer-raw.png', 'RGB')
res['rebuild_after_vs_before'] = stats(A, B)
# area by area
moved_old = (150, 462, 230, 310)         # where the boat was
moved_new = (150 + 170, 462, 230, 310)   # where it was moved to (x + 170)
lh = (865, 230, 120, 270)
masks = {}
for nm, (x, y, w, h) in (('boat-new-place', moved_new), ('boat-old-place', moved_old), ('lighthouse-place', lh)):
    mk = np.zeros((H, W), bool)
    mk[y:y + h, x:x + w] = True
    masks[nm] = mk
    res['rebuild_after_vs_before'][nm] = {'mad': float(np.abs(A - B)[mk].mean()), 'share_gt24': float((np.abs(A - B).max(axis=2)[mk] > 24).mean())}
rest = ~(masks['boat-new-place'] | masks['boat-old-place'] | masks['lighthouse-place'])
res['rebuild_after_vs_before']['everything-else'] = {'mad': float(np.abs(A - B)[rest].mean()), 'share_gt24': float((np.abs(A - B).max(axis=2)[rest] > 24).mean())}
# lighthouse gone? count near-white tall pixels in the lighthouse window in the original, in the before and in the after
white = lambda im: (im[..., 0] > 215) & (im[..., 1] > 215) & (im[..., 2] > 215)
x, y, w, h = lh
res['rebuild_after_vs_before']['white_px_in_lighthouse_window'] = {'original': int(white(O)[y:y + h, x:x + w].sum()), 'before': int(white(B)[y:y + h, x:x + w].sum()), 'after': int(white(A)[y:y + h, x:x + w].sum()), 'plate': int(white(P)[y:y + h, x:x + w].sum())}
red_px = lambda im: ((im[..., 0] > 150) & (im[..., 1] < 90) & (im[..., 2] < 90))
res['rebuild_after_vs_before']['red_px_total'] = {'original': int(red_px(O).sum()), 'before': int(red_px(B).sum()), 'after': int(red_px(A).sum())}
# red pixels by column band: where is the boat in the before and in the after?
def red_box(im):
    m = red_px(im)
    ys, xs = np.where(m)
    return [int(xs.min()), int(ys.min()), int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)] if len(xs) else None


res['rebuild_after_vs_before']['red_box'] = {'original': red_box(O), 'before': red_box(B), 'after': red_box(A)}
save(diff_img(A, B), 'diff-rebuild-after-vs-before.png')
save(B, 'rebuild-before-1152.png')
print('rebuild', json.dumps(res['rebuild_after_vs_before']))

# boat template match: the split boat (moved +170) searched in the after picture, and in the before picture
try:
    import cv2
    C = VAR['boat-split(alpha)']
    x0, y0, w0, h0 = 170, 482, 190, 265
    tpl = C[y0:y0 + h0, x0:x0 + w0, :3].astype(np.float32)
    msk = (C[y0:y0 + h0, x0:x0 + w0, 3] >= 250).astype(np.uint8) * 255
    # restrict the template to the top (sails + mast + flag), where the hull completion cannot disturb the match
    tpl_top = tpl[:190]
    msk_top = msk[:190]
    out = {}
    for nm, img in (('before', B), ('after', A)):
        win_x0, win_y0 = x0 + 170 - 40, y0 - 40
        sub = img[win_y0:win_y0 + h0 + 80, win_x0:win_x0 + w0 + 80].astype(np.float32)
        m3 = np.repeat((msk_top > 0)[..., None], 3, axis=2).astype(np.uint8) * 255
        r = cv2.matchTemplate(sub, tpl_top, cv2.TM_SQDIFF, mask=m3)
        mn, mx, mnloc, mxloc = cv2.minMaxLoc(r)
        n = (msk_top > 0).sum() * 3
        out[nm] = {'found_at': [int(win_x0 + mnloc[0]), int(win_y0 + mnloc[1])], 'expected': [x0 + 170, y0], 'rms': float(np.sqrt(mn / max(1, n)))}
    res['rebuild_boat_template'] = out
    print('template', json.dumps(out))
except Exception as e:  # noqa
    res['rebuild_boat_template'] = {'error': str(e)}
    print('template error', e)

json.dump(res, open(os.path.join(WORK, 'analysis-2.json'), 'w'), indent=1)
print('wrote analysis-2.json')
