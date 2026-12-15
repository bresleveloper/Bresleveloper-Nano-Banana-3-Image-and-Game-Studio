# QA-B2-4-measure.py — contrast of a layer's content against the sheet/stage behind it (WCAG ratio), from QA-B2-assets/white-quads.json.
import json, sys, os
from PIL import Image
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'QA-B2-assets')
def lin(c):
    c = c / 255
    return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
def L(p): return 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2])
def ratio(a, b):
    la, lb = L(a), L(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)
out = []
for q in json.load(open(os.path.join(A, 'white-quads.json'))):
    if not q.get('quad'): continue
    im = Image.open(q['file']).convert('RGB')
    x0, y0 = q['quad']['tl']; x1, y1 = q['quad']['br']
    x0, x1 = sorted((int(x0) + 4, int(x1) - 4)); y0, y1 = sorted((int(y0) + 4, int(y1) - 4))
    px = im.load()
    # background = the most common colour inside the quad
    from collections import Counter
    cnt = Counter(px[x, y] for x in range(x0, x1, 3) for y in range(y0, y1, 3))
    bg = cnt.most_common(1)[0][0]
    n = tot = 0; worst = 99; pale = 0; lows = []
    for x in range(x0, x1):
        for y in range(y0, y1):
            p = px[x, y]
            d = max(abs(p[i] - bg[i]) for i in range(3))
            if d < 4: continue          # that is the background itself
            tot += 1
            r = ratio(p, bg)
            lows.append(r)
            if r < 1.1: pale += 1
    lows.sort()
    med = lows[len(lows) // 2] if lows else None
    p10 = lows[len(lows) // 10] if lows else None
    line = f"{q['name']:26s} layer {q['layer']:11s} bg rgb{bg} content px {tot}  ratio min {lows[0]:.3f} p10 {p10:.3f} median {med:.3f}  share<1.1: {pale/tot*100 if tot else 0:.0f}%  share<1.5: {sum(1 for r in lows if r<1.5)/max(1,len(lows))*100:.0f}%" if lows else f"{q['name']} no content found"
    print(line); out.append(line)
open(os.path.join(A, 'QA-B2-4-measure.txt'), 'w').write('\n'.join(out) + '\n')
