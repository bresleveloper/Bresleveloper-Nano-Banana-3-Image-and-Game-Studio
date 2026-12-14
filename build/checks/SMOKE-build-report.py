# SMOKE-build-report.py - builds the ONE self-contained SMOKE-report.html (every picture embedded as a data URL).
# Run with: python -I SMOKE-build-report.py
import base64
import html
import io
import json
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
PICS = os.path.join(HERE, 'SMOKE-pics')
SHOTS = os.path.join(HERE, 'SMOKE-shots')
WORK = os.path.join(HERE, 'SMOKE-work')
OUT = os.path.join(HERE, 'SMOKE-report.html')


# ------------------------------------------------------------------ helpers
def b64(data):
    return base64.b64encode(data).decode('ascii')


def url_bytes(data, mime):
    return 'data:%s;base64,%s' % (mime, b64(data))


def url_jpeg(im, q=85, maxw=None):
    im = im.convert('RGB')
    if maxw and im.width > maxw:
        im = im.resize((maxw, int(im.height * maxw / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, 'JPEG', quality=q, optimize=True)
    return url_bytes(buf.getvalue(), 'image/jpeg')


def url_png(im):
    buf = io.BytesIO()
    im.save(buf, 'PNG', optimize=True)
    return url_bytes(buf.getvalue(), 'image/png')


def jpeg_file(path, q=85, maxw=None):
    return url_jpeg(Image.open(path), q, maxw)


def jpg_sheet(name, maxw=None, q=92):
    return jpeg_file(os.path.join(WORK, name), q, maxw)


def png_file(path, maxw=None):
    im = Image.open(path)
    if maxw and im.width > maxw:
        im = im.resize((maxw, int(im.height * maxw / im.width)), Image.LANCZOS)
    return url_png(im)


def shot(name, q=78):
    return url_jpeg(Image.open(os.path.join(SHOTS, name)), q)


def crop_alpha(path, pad=6, thr=16):
    im = Image.open(path).convert('RGBA')
    a = im.getchannel('A').point(lambda v: 255 if v >= thr else 0)
    bb = a.getbbox()
    x0, y0, x1, y1 = bb
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(im.width, x1 + pad), min(im.height, y1 + pad)
    return im.crop((x0, y0, x1, y1)), (x0, y0, x1 - x0, y1 - y0)


def esc(s):
    return html.escape(str(s), quote=True)


def money(v, digits=4):
    return '$%.*f' % (digits, v)


def fig(src, cap, cls='', width=None):
    st = ' style="max-width:%dpx"' % width if width else ''
    return '<figure class="%s"%s><img src="%s" alt="%s"><figcaption>%s</figcaption></figure>' % (cls, st, src, esc(cap[:80]), cap)


def tri(im, caption, zoom=1.0):
    """The same RGBA picture on a checkerboard, on white and on dark, as three CSS backgrounds."""
    u = url_png(im)
    w = int(im.width * zoom)
    one = lambda cls, lab: '<div class="tri"><div class="%s"><img src="%s" style="width:%dpx" alt="%s"></div><span>%s</span></div>' % (cls, u, w, esc(caption), lab)
    return '<figure class="trifig"><div class="trirow">%s%s%s</div><figcaption>%s</figcaption></figure>' % (one('bg-checker', 'checkerboard'), one('bg-white', 'on white'), one('bg-dark', 'on dark'), caption)


def table(head, rows, cls=''):
    h = ''.join('<th>%s</th>' % c for c in head)
    r = ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % c for c in row) for row in rows)
    return '<table class="%s"><thead><tr>%s</tr></thead><tbody>%s</tbody></table>' % (cls, h, r)


def tag(kind, text):
    return '<span class="tag %s">%s</span>' % (kind, text)


# ------------------------------------------------------------------ data
calls = json.load(open(os.path.join(HERE, 'SMOKE-calls.json'), encoding='utf-8'))
reg = json.load(open(os.path.join(WORK, 'analysis-registration.json')))
a2 = json.load(open(os.path.join(WORK, 'analysis-2.json')))
a3 = json.load(open(os.path.join(WORK, 'analysis-3.json')))
a4 = json.load(open(os.path.join(WORK, 'analysis-4.json')))
dust = json.load(open(os.path.join(WORK, 'analysis-dust.json')))
ledger_lines = [json.loads(l) for l in open(os.path.join(ROOT, 'logs', 'calls.jsonl'), encoding='utf-8').read().split('\n') if l.strip()]
mine = ledger_lines[4:]
old_sum = sum(l.get('cost') or 0 for l in ledger_lines[:4])
hook_sum = sum(c['cost'] or 0 for c in calls)
ledger_sum = sum(l.get('cost') or 0 for l in mine)
assert abs(hook_sum - ledger_sum) < 1e-9, (hook_sum, ledger_sum)
TOTAL = ledger_sum
assert len(calls) == 10 and len(mine) == 10

LABELS = {
    1: ('Generate', 'the Generate dialog (real UI)', 'Landscape 4:3, 1K'),
    2: ('Find the parts', 'the Split dialog, "Find the parts for me" (real UI)', 'one picture, JPEG'),
    3: ('Probe: transparent cut-out', 'made in the page, exactly the call splitPicture makes in alpha mode', '1K, background "transparent"'),
    4: ('Split: background plate', 'the Split dialog (real UI)', '1K'),
    5: ('Split: cut-out "red sailboat"', 'the Split dialog (real UI), Automatic = alpha', '1K, background "transparent"'),
    6: ('Split: cut-out "white lighthouse"', 'the Split dialog (real UI), Automatic = alpha', '1K, background "transparent"'),
    7: ('Split: cut-out "white clouds"', 'the Split dialog (real UI), Automatic = alpha', '1K, background "transparent"'),
    8: ('Compare: magenta key cut-out "red sailboat"', 'made in the page like splitPicture key mode, then keyOut', '1K, magenta screen'),
    9: ('Rebuild', 'the Rebuild dialog (real UI)', '1K'),
    10: ('Extra 1: green key cut-out "red sailboat"', 'made in the page like splitPicture key mode, then keyOut', '1K, green screen'),
}
C = {c['n']: c for c in calls}


def u(c):
    return c.get('usage') or {}


def tok(c):
    d = (u(c).get('completion_tokens_details') or {})
    return '%s / %s / %s' % (u(c).get('prompt_tokens', ''), u(c).get('completion_tokens', ''), d.get('reasoning_tokens', ''))


def secs(c):
    return '%.1f s' % (c['ms'] / 1000.0)


ledger_rows = []
for n in range(1, 11):
    c = C[n]
    lab = LABELS[n]
    mt = c.get('mediaType') or ('JSON' if c['kind'] == 'detect' else '')
    ledger_rows.append([str(n), esc(lab[0]), esc(lab[1]), esc(lab[2]), esc(mt), str(c['status']), tok(c), secs(c), money(c['cost'], 4)])
ledger_rows.append(['', '<b>Total, my 10 calls</b>', '', '', '', '', '', '', '<b>%s</b>' % money(TOTAL, 4)])
ledger_rows.append(['', 'Older v1 lines already in the ledger file (11 Dec, not mine)', '', '', '', '', '', '', money(old_sum, 4)])
ledger_rows.append(['', 'File total ("All time" in the studio call log)', '', '', '', '', '', '', money(old_sum + TOTAL, 4)])

# ------------------------------------------------------------------ pictures
O = Image.open(os.path.join(PICS, '01-generate.png')).convert('RGB')
img_orig = url_jpeg(O, 86)
P = Image.open(os.path.join(PICS, '04-split-answer-04-plate.png')).convert('RGB')
img_plate = url_jpeg(P, 86)

probe_crop, probe_box = crop_alpha(os.path.join(PICS, '03-probe-alpha-answer.png'))
boat_crop, boat_box = crop_alpha(os.path.join(PICS, '04-split-answer-05-red-sailboat-transparent.png'))
lh_crop, lh_box = crop_alpha(os.path.join(PICS, '04-split-answer-06-white-lighthouse-transparent.png'))
cl_crop, cl_box = crop_alpha(os.path.join(PICS, '04-split-answer-07-white-clouds-transparent.png'))
key_boat_crop, key_boat_box = crop_alpha(os.path.join(PICS, '06-compare-key-keyed-pull0.35.png'))

sent = Image.open(os.path.join(PICS, '03-sent-to-model.png')).convert('RGB')
img_sent = url_jpeg(sent, 80, 640)

# key answer raw (magenta, green) cropped around the boat
def raw_crop(name, box):
    im = Image.open(os.path.join(PICS, name)).convert('RGB')
    x, y, w, h = box
    return im.crop((x, y, x + w, y + h))


key_raw = raw_crop('06-compare-key-answer.png', (150, 462, 230, 310))
green_raw = raw_crop('08-extra1-green-key-answer.png', (150, 462, 230, 310))

R = a2
regs = reg['registration']
ed = a2['edges']
k4 = a4


def f1(x):
    return '%.1f' % x


def k4row(label, fn, note=''):
    m = k4[fn]
    return [esc(label), f1(m['edge_colour_deviation']), f1(m['edge_luma_shift']), f1(m['cast_magenta_excess']) if 'magenta' in label.lower() or 'mag' in label.lower() else '(despilled)', '{:,}'.format(m['solid_px']), esc(note)]


# ------------------------------------------------------------------ HTML
css = """
:root{--bg:#f4f5f7;--card:#fff;--ink:#14161a;--mut:#5d6470;--line:#dfe2e7;--good:#1f8a4c;--watch:#b7791f;--bad:#c0392b;--acc:#2b5fd9}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
.wrap{max-width:1240px;margin:0 auto;padding:24px 20px 80px}
h1{font-size:28px;margin:0 0 6px}
h2{font-size:21px;margin:42px 0 10px;padding-top:14px;border-top:2px solid var(--line)}
h3{font-size:16px;margin:24px 0 6px}
p{margin:8px 0}
.lede{font-size:16px;color:var(--mut);max-width:900px}
.stats{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0}
.stat{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px;min-width:170px}
.stat b{display:block;font-size:20px}
.stat span{color:var(--mut);font-size:12.5px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin:12px 0}
.tag{display:inline-block;font-size:11.5px;font-weight:700;letter-spacing:.04em;border-radius:5px;padding:1px 7px;color:#fff;margin-right:6px;vertical-align:1px}
.tag.good{background:var(--good)}.tag.watch{background:var(--watch)}.tag.bad{background:var(--bad)}.tag.info{background:var(--acc)}
ul.verdicts{list-style:none;padding:0;margin:0}
ul.verdicts li{padding:7px 0;border-bottom:1px solid var(--line)}
ul.verdicts li:last-child{border:0}
table{border-collapse:collapse;width:100%;font-size:13.5px;background:var(--card)}
th,td{border:1px solid var(--line);padding:5px 8px;text-align:left;vertical-align:top}
th{background:#eef0f3;font-weight:600}
td.num,th.num{text-align:right}
.grid{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
figure{margin:8px 0;background:var(--card);border:1px solid var(--line);border-radius:8px;padding:8px}
figure img{display:block;max-width:100%;height:auto}
figcaption{font-size:12.5px;color:var(--mut);margin-top:6px;max-width:760px}
.trirow{display:flex;gap:6px;flex-wrap:wrap}
.tri{display:flex;flex-direction:column;align-items:center;font-size:11.5px;color:var(--mut)}
.tri>div{padding:6px;border:1px solid var(--line)}
.tri img{display:block;image-rendering:auto}
.bg-checker{background:conic-gradient(#cfcfcf 25%,#fff 0 50%,#cfcfcf 0 75%,#fff 0) 0 0/16px 16px}
.bg-white{background:#fff}.bg-dark{background:#181a20}
.wide img{width:100%}
.note{color:var(--mut);font-size:13px}
code{background:#eef0f3;border-radius:4px;padding:1px 5px;font-size:12.5px}
.hyp{border-left:4px solid var(--acc);background:#eef3ff;padding:8px 12px;margin:10px 0;border-radius:0 8px 8px 0}
.nav a{margin-right:14px;color:var(--acc);text-decoration:none;font-size:13.5px}
.small{font-size:12.5px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:900px){.two{grid-template-columns:1fr}}
"""

parts = []
A = parts.append

A('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>NB3 Studio v2 - real-model smoke test</title><style>%s</style></head><body><div class="wrap">' % css)
A('<h1>NB3 Studio v2: the real-model smoke test</h1>')
A('<p class="lede">The first time the studio talked to the real Nano Banana 3 (image model <code>google/gemini-nano-banana-3</code>, parts finder <code>google/gemini-3.5-flash-lite</code>, both through OpenRouter). 14 Dec 2026, one studio server on port 4585, one hidden Chrome. Every picture on this page is embedded; nothing is linked. Prices are the real cost the service billed per call (from the ledger, <code>logs/calls.jsonl</code>), times are measured from the page.</p>')
A('<div class="stats">'
  '<div class="stat"><b>%s</b><span>spent, 10 paid calls (hard stop $1.00, plan up to $0.50)</span></div>'
  '<div class="stat"><b>REAL alpha</b><span>probe: the model returns a true RGBA PNG when asked for a transparent background</span></div>'
  '<div class="stat"><b>4 of 4</b><span>transparent cut-outs usable, no 422, no retry needed</span></div>'
  '<div class="stat"><b>0 px</b><span>registration error of every cut-out against the original</span></div>'
  '<div class="stat"><b>0</b><span>console errors in the whole session</span></div>'
  '</div>' % money(TOTAL, 4))
A('<p class="nav"><a href="#verdicts">Verdicts</a><a href="#money">Money and ledger</a><a href="#s1">1 Generate</a><a href="#s2">2 Find the parts</a><a href="#s3">3 Probe</a><a href="#s4">4 Split</a><a href="#s5">5 Edges and key colour</a><a href="#s6">6 Rebuild</a><a href="#studio">The studio around it</a><a href="#reco">Recommendations</a><a href="#defects">Defects and open points</a></p>')

# ---------------- verdicts
A('<h2 id="verdicts">Verdicts in plain words</h2><div class="card"><ul class="verdicts">')
V = [
    ('good', 'Generate works.', 'Landscape 4:3 at 1K returns a 1152 x 864 JPEG in 10.1 s for $0.0409. That is exactly the studio frame, so nothing is resized and no margins are added.'),
    ('good', 'Find the parts works.', '2.1 s and $0.0009 (under a cent). Six sensible parts with accurate one-line descriptions (red sailboat, white lighthouse, green hills, blue waves, yellow sun, white clouds) and a good backdrop sentence. The dialog priced the 6 parts as "7 calls, about $0.32".'),
    ('good', 'Real transparency exists.', 'Asked for <code>background: "transparent"</code>, the model answered with a true RGBA PNG all 4 times (the probe and the 3 cut-outs of the Split). The server never refused (no 422). The studio\'s own tests pass by a wide margin: 98.0% of the frame is clear (needs 5%), 1.9% is solid (needs 0.02%), 98.1% of the sample grid is under alpha 250 (needs 1%).'),
    ('good', 'Every cut-out sits exactly where the object is.', 'Best alignment against the original: 0 px shift (clouds within 0.5 px), size change under 0.5%, colour error at JPEG-noise level (2.3 to 3.0 of 255). Drawn on the original, each cut-out outline follows the object to the pixel (figure in step 4).'),
    ('good', 'The transparent edges are clean.', 'No halo and no fringe on white, dark or checkerboard. Thin parts survive: the lantern-room windows and the balcony rail of the lighthouse are real see-through holes, the boom, mast and flag of the boat are intact, cloud edges are soft and crisp with the paper grain kept.'),
    ('good', 'The background plate is excellent.', 'Boat, lighthouse and both clouds are gone with no ghost or smear; the waves and hill continue naturally; the sun, half hidden by a cloud in the original, comes back as a full disc (30,844 to 34,305 yellow pixels). Outside the removed parts the plate equals the original to JPEG-noise level (mean difference 3.0 of 255; 0.12% of pixels differ by more than 24 levels).'),
    ('watch', 'Hidden parts are invented, differently on every call.', 'The boat\'s hull is hidden behind a wave in the original. Same input, same prompt: the probe kept the hull cut by the wave (faithful), the Split call painted a round bowl, the magenta call painted a flat keel, the green call another bowl. In the deck the bowl hangs in front of the wave, so the flat recomposition no longer equals the original around the boat (window mean difference 13.8 versus 3.0 elsewhere).'),
    ('watch', 'The flat recomposition is the same picture to the eye, but flatter.', 'Studio flat capture of the 4 layers against the original: mean difference 4.3 of 255, 2.0% of pixels differ by more than 24, 27.0 dB. What is missing: the soft drop shadows of the clouds, lighthouse and boat (cut-outs and plate carry none, as the prompts ask), plus the boat hull. Colours are not shifted by the stage (the studio capture equals my own offline composite to within 0.25).'),
    ('bad', 'Key-colour cut-outs have a visible fringe at the studio default.', 'Magenta at the default (pull 0.35, ramp 30 to 85): a lilac/dark outline on the white sails, edge luma -30 and magenta cast +13.3, against +2 to +9 and about 0 for the transparent cut-outs. A higher pull makes it worse (0.6: -33 and +14.2). Pull 0 (a free offline test on the saved answer) brings it to -6.6 and +5.4, close to the transparent result; a wider ramp (45 to 110) with pull 0.1 gives -11.2 and +7.1. Green is worse than magenta: an olive outline on the red hull and mast, a grey-green line on the white sails.'),
    ('bad', 'Rebuild moved the boat again.', 'The picture sent already had the boat 170 px (14.8% of the width) to the right and the prompt says "keep every part exactly where it is placed now". The answer has the boat a further 101 px (8.8% of the width) to the right and 3 px up. Everything else was respected: the lighthouse stays gone, sun, clouds, hills and waves are kept (mean difference 3.0, the plate-noise level), and the boat itself is re-seated naturally in the water. Only the placement is wrong.'),
    ('watch', 'One call was slow and dear.', 'The boat cut-out in the Split took 43.2 s and cost $0.0687 (3,676 reasoning tokens against the usual 1,000 to 1,400), so "Cutting out... 3 of 4" sat for 28 s and the bill was $0.196 against "about $0.18". The model\'s thinking is billed as output.'),
    ('good', 'The studio around it matches the ledger.', 'Every price line, toast and the spend meter agree with the ledger (table in "The studio around it"); no console error, no failed call, no stuck busy chip; Open the result and Bring back the last picture work.'),
]
for kind, head, body in V:
    A('<li>%s<b>%s</b> %s</li>' % (tag(kind, {'good': 'GOOD', 'watch': 'WATCH', 'bad': 'BAD'}[kind]), esc(head), body))
A('</ul></div>')

# ---------------- money
A('<h2 id="money">Money: every call</h2>')
A('<p>Ledger = <code>logs/calls.jsonl</code> lines 5 to 14 (the first four lines are older v1 calls from 11 Dec). Rows 4 to 7 (the four Split calls) left together and ran in parallel; the ledger file lists them in the order they finished (plate, clouds, lighthouse, boat). Tokens are prompt / completion / reasoning (reasoning is billed as completion). Time is the page-measured round trip.</p>')
A(table(['#', 'What', 'How it was made', 'Settings', 'Answer', 'HTTP', 'Tokens', 'Time', 'Cost'], ledger_rows))
A('<p class="note">The studio\'s own spend meter ended at $0.28: it counts the actions started from its dialogs (Generate, Find the parts, Split, Rebuild = $0.2836). The probe, the compare and the extra call ($0.0458 + $0.0439 + $0.0450) were made in the page and are in the ledger only, by design; ledger total $%.4f = $0.2836 + $0.1347. Expected before the run: about $0.36; actual: $%.4f.</p>' % (TOTAL, TOTAL))
A('<p class="note">The studio\'s call log popover (spend button) reads the same file and says "All time $0.59".</p>')
A(fig(shot('SMOKE-09-call-log.png'), 'The studio\'s own call log after the run (spend button). It lists my 10 calls and the 4 older ones, footer "All time $0.59".', 'wide', 900))

# ---------------- step 1
c = C[1]
A('<h2 id="s1">Step 1: Generate (call 1)</h2>')
A('<p>Prompt typed in the dialog: <i>"A flat paper-cut illustration: a small white lighthouse on a green hill at the right, a red sailboat on the sea at the left, a big yellow sun in the sky, two white clouds. Simple shapes with clear gaps between them, soft blue sky."</i> Shape Landscape, size 1K. Dialog price line: "One Nano Banana 3 call, about $0.05."</p>')
A('<div class="grid">')
A(fig(img_orig, 'The generated picture exactly as returned: image/jpeg, 1152 x 864 (600,074 bytes). Call 1 &middot; %s &middot; %s &middot; tokens %s' % (money(c['cost']), secs(c), tok(c)), '', 760))
A(fig(shot('SMOKE-01b-generate-dialog-filled.png'), 'The dialog before Generate (the demo "Paper theatre" is still behind it).', '', 560))
A('</div>')
A('<p>The result is a clean paper-cut scene: sun partly behind the left cloud, second cloud at the top right, a white lighthouse with a red roof on a green hill at the right, a red and white sailboat on layered blue waves at the left. The things are separate with clear gaps, except the deliberate sun/cloud overlap. The studio opened it as a one-layer picture named "A flat paper-cut illustration: a" with frame 1152 x 864; toast "Picture ready &middot; $0.04" with the button "Bring back the last picture" (the 13-layer demo was put aside). Spend meter $0.04 = ledger.</p>')
A(fig(shot('SMOKE-01c-after-generate-toast.png'), 'After Generate: toast, spend $0.04.', 'wide', 900))

# ---------------- step 2
c = C[2]
A('<h2 id="s2">Step 2: Find the parts (call 2)</h2>')
A('<p>Split dialog, button "Find the parts for me". Busy text "Looking for the parts...". Call 2 &middot; %s &middot; %s &middot; tokens %s &middot; JSON answer. The picture it sent was a 107 KB JPEG (about 1024 px).</p>' % (money(c['cost']), secs(c), tok(c)))
parts_found = c['detect']['parts']
A(table(['Order', 'Name', 'Description'], [[str(i + 1), esc(p['name']), esc(p['description'])] for i, p in enumerate(parts_found)]))
A('<p>Backdrop sentence: <i>"%s"</i>. After the list arrived the button read "Split into 7 layers" with "7 calls, about $0.32." I removed the other three rows with their x buttons (the price line followed: "6 calls, about $0.27.", "5 calls, about $0.23.", "4 calls, about $0.18.") and kept <b>red sailboat</b>, <b>white lighthouse</b>, <b>white clouds</b> (an object, a thin-detailed object, and a soft low-contrast one).</p>' % esc(c['detect']['background']))
A('<div class="grid">')
A(fig(shot('SMOKE-02b-split-dialog-found.png'), 'The Split dialog right after "Find the parts for me".', '', 590))
A(fig(shot('SMOKE-02c-split-dialog-three-parts.png'), 'After trimming to three parts: "4 calls, about $0.18."', '', 590))
A('</div>')

# ---------------- step 3
c = C[3]
pa = R  # alias
probe_alpha = None
A('<h2 id="s3">Step 3: the transparency probe (call 3)</h2>')
A('<p>One cut-out of the first part, made in the page with exactly the call <code>splitPicture</code> makes in alpha mode: <code>alphaPrompt(part)</code>, <code>background: "transparent"</code>, the picture prepared by <code>prepareForModel</code> (aspect 4:3, no margins, a 2048 x 1536 RGBA PNG of 4,651,233 bytes = 6.2 MB as a data URL). Call 3 &middot; %s &middot; %s &middot; tokens %s. Server answered 200; the picture came back as <b>image/png, 1152 x 864, colour type 6 (RGBA)</b>, 1,108,752 bytes (it also carries a <code>caBX</code> chunk, the content-credentials manifest, which the studio drops when it re-encodes through a canvas).</p>' % (money(c['cost']), secs(c), tok(c)))
A('<div class="card"><b>Outcome: REAL TRANSPARENCY</b> (not an opaque picture, not a 422). Numbers <code>hasRealAlpha</code> works from, on the decoded answer: alpha = 0 on 97.81% of pixels, alpha &lt; 128 on 98.01%, alpha = 255 on 1.85%, partial alpha on 0.34%; the 256-px sample grid has 98.12% of samples under alpha 250 (limit 1%) so <b>hasRealAlpha = true</b>; <code>usableAlpha</code>: clear share 98.0% (needs 5%), solid share 1.89% (needs 0.02%) so <b>true</b>. Studio box (alpha &ge; 16): x 170, y 482, 190 x 245.</div>')
A('<div class="grid">')
A(tri(probe_crop, 'Call 3: the probe answer, cropped to its box (170, 482 and a few px of margin); the rest of the 1152 x 864 answer is transparent. Price %s &middot; %s' % (money(c['cost']), secs(c)), 1.6))
A(fig(img_sent, 'What the model was sent for every edit call: the whole picture as a 2048 x 1536 RGBA PNG (shown here as a 640 px JPEG). The picture is upscaled 1.78x from the 1152 x 864 frame; the answer comes back at 1152 x 864 anyway.', '', 640))
A('</div>')

# ---------------- step 4
A('<h2 id="s4">Step 4: Split with Automatic (calls 4 to 7)</h2>')
A('<p>The Split dialog with the three parts, size 1K, cut-out <b>Automatic</b> (the probe gave real transparency). Price line "4 calls, about $0.18." Progress states and chip: "Cutting out... 0 of 4", then 1, 2, 3 of 4, rows "Cutting out..." changing to "Done". The three cut-outs and the plate run in parallel; wall time 43.6 s because of the slow boat call. Toast: "Split into 4 layers &middot; $0.20" (actual $0.1960). Spend meter $0.24.</p>')
A('<div class="grid">')
A(fig(shot('SMOKE-04a-split-dialog-form.png'), 'The dialog just before the click.', '', 520))
A(fig(shot('SMOKE-04b-split-running-2.png'), 'Running: plate done, 3 cut-outs working (chip "Cutting out... 1 of 4", Stop button).', '', 520))
A(fig(shot('SMOKE-04c-after-split-dialog.png'), 'Right after: four layers, flat, toast "Split into 4 layers &middot; $0.20".', '', 520))
A('</div>')

A('<h3>The cut-outs the model returned (raw alpha answers, cropped to their boxes)</h3>')
cc = {k: C[k] for k in (4, 5, 6, 7)}
A('<div class="grid">')
A(tri(boat_crop, 'Call 5: red sailboat (Split). Price %s &middot; %s &middot; 3,676 reasoning tokens. Note the round bowl hull: the wave that hid the hull in the original is not copied, the model painted the hidden bottom.' % (money(C[5]['cost']), secs(C[5])), 1.3))
A(tri(lh_crop, 'Call 6: white lighthouse. Price %s &middot; %s. The lantern-room windows and the balcony openings are real holes.' % (money(C[6]['cost']), secs(C[6])), 1.5))
A('</div>')
A(tri(cl_crop, 'Call 7: white clouds (both clouds on one layer; box 111,119 745 x 248). Price %s &middot; %s' % (money(C[7]['cost']), secs(C[7])), 1.0))
A('<p class="note">"Processed" for the alpha path means little: <code>cutLayer</code> crops the answer to <code>alphaBox(.., 16)</code> and runs <code>bleedEdges(.., 4)</code>, which only fills colour into the transparent pixels next to the edge; alpha is untouched. The layers the studio holds: boat 190 x 265 at (170, 482), lighthouse 86 x 233 at (881, 245), clouds 745 x 248 at (111, 119), Background 1152 x 864.</p>')

# registration table
rows = []
def reg_row(label, key, ci=0, top=None):
    e = regs[key]
    cp = e['comps'][ci]
    b = cp['box']
    cx = b[0] + b[2] / 2.0
    cy = b[1] + b[3] / 2.0
    r = cp['registration']['best']
    return b, cx, cy, r
R1 = []
def add(label, key, ci, note, shift_override=None, err_override=None, scale_override=None):
    b, cx, cy, r = reg_row(label, key, ci)
    sh = shift_override or ('%+.1f, %+.1f' % (r['dx'], r['dy']))
    pct = ''
    dx = r['dx'] if shift_override is None else 0.0
    pct = '%.2f%%' % (abs(dx) / 1152.0 * 100)
    sc = scale_override or ('%.3f' % r['scale'])
    er = err_override if err_override is not None else '%.1f' % r['err']
    R1.append([esc(label), '%d, %d, %d x %d' % tuple(b), '%.1f, %.1f' % (cx, cy), sh, pct, sc, er, esc(note)])

add('boat, probe (alpha)', 'boat-probe', 0, 'whole boat matched')
t = a2['boat_top_part_registration']
add('boat, Split (alpha)', 'boat-split', 0, 'whole-boat match is spoiled by the repainted hull (error 11.6); shift, scale and error shown are for the sails, mast and flag only (rows 483-680)', shift_override='%+d, %+d' % tuple(t['boat-split(alpha)']['best_shift']), err_override='%.1f' % t['boat-split(alpha)']['best_err'], scale_override='1.000')
add('lighthouse, Split (alpha)', 'lighthouse-split', 0, '')
add('cloud, right (Split)', 'clouds-split', 0, '')
add('cloud, left (Split)', 'clouds-split', 1, '')
add('boat, magenta key (pull 0.35)', 'boat-key-p0.35', 0, 'shift, scale and error shown are for the sails, mast and flag only (rows 483-680)', shift_override='%+d, %+d' % tuple(t['boat-key-pull0.35']['best_shift']), err_override='%.1f' % t['boat-key-pull0.35']['best_err'], scale_override='1.000')
A('<h3>Registration: each cut-out against the original (free, offline)</h3>')
A('<p>Method: for the cut-out\'s solid interior (alpha 250 or more, eroded 3 px) the best shift (integer, then half pixel) and scale (0.96 to 1.04) that makes its colours match the original; error = mean absolute colour difference on the 0 to 255 scale, capped at 60 per pixel. The picture is 1152 px wide, so 1 px = 0.087% of the width.</p>')
A(table(['Cut-out', 'Box x, y, w x h (alpha &ge; 128)', 'Box centre', 'Best shift dx, dy (px)', 'Shift, % of width', 'Scale', 'Colour error', 'Note'], R1))
A('<p>Read: all the shifts are 0 or half a pixel and every scale is 1.000 (the boat probe 1.005, the search step), so a cut-out can be dropped back at its own spot and it lies on the object. The magenta boat\'s box is 2 px narrower than the alpha boat (187 against 189): keyOut\'s pull-in eats about one pixel per side.</p>')
A(fig(jpg_sheet('img-registration-overlay.png', 1900), 'Outline of each cut-out (alpha &ge; 128, magenta line) drawn on the ORIGINAL picture, 3x. The outline follows the paper edges to the pixel for the probe boat, the Split boat, the key boat and the lighthouse. The Split boat and the key boat go below the wave line: that is the invented hull bottom.', 'wide', 1240))
A(fig(jpg_sheet('img-registration-overlay-clouds.png'), 'Same for the two clouds (1x). The sun was left in place.', '', 800))

A('<h3>The hull: three runs, three different hidden bottoms</h3>')
A(fig(png_file(os.path.join(WORK, 'edge-boat-hull-white.png'), 2300), 'Left to right: the original; the probe (alpha): hull cut by the wave, faithful; the Split (alpha): a round bowl; the magenta call (key, default pull): a flat keel. Same input bytes and the same sentence "paint in any piece of it that other things were hiding" each time. On white, 3.5x.', 'wide', 1240))

A('<h3>The background plate (call 4)</h3>')
A('<p>Call 4 &middot; %s &middot; %s &middot; image/jpeg 1152 x 864. Prompt: "Remove these things completely: red sailboat (...); white lighthouse (...); white clouds (...). Paint what would be behind them so the background continues naturally, as if they were never there. Change nothing else: same framing, same style, same colours, same light. Add nothing new."</p>' % (money(C[4]['cost']), secs(C[4])))
pl = R['plate']
A('<div class="grid">')
A(fig(img_orig, 'Original', '', 560))
A(fig(img_plate, 'Plate (call 4). Boat, lighthouse and both clouds gone; the sun is a full disc.', '', 560))
A('</div>')
A('<ul><li>No red left: 0 red pixels in the plate against 7,344 in the original (boat and lighthouse roof). No white left in the lighthouse window: 0 against 7,209.</li>'
  '<li>The sun came back whole: 30,844 yellow pixels in the original, 34,305 in the plate (the part the cloud hid was painted in).</li>'
  '<li>Outside the removed parts (dilated 14 px): mean difference %.2f of 255, %.2f%% of pixels differ by more than 24 levels, %.3f%% by more than 48. Signed mean colour shift there: R -1.8, G +0.7, B +1.1 (a slight cool tint); paper grain a little smoother (high-frequency detail in a sky patch 1.44 against 1.81).</li>'
  '<li>So the plate is a re-render, not the original with holes: the unchanged area stays within JPEG-noise level but is not bit-identical.</li></ul>' % (pl['mad_outside_parts_dilated14'], pl['share_gt24_outside'] * 100, pl['share_gt48_outside'] * 100))
A(fig(jpg_sheet('sheet-plate-ghosts.png', 1960), 'Close-ups, original then plate, where the boat and the lighthouse were (2.2x): waves and hill continue with their own layered contours; no ghost, no smear.', 'wide', 1240))

A('<h3>The deck</h3>')
A('<div class="grid">')
A(fig(shot('SMOKE-05a-deck-fanned-threeQuarter.png'), 'Fanned 60%, three-quarter view: four sheets, labels red sailboat, white lighthouse, white clouds, Background.', '', 590))
A(fig(shot('SMOKE-05b-deck-all-the-way-threeQuarter.png'), 'All the way (100%): the sheets lie side by side; each cut-out is alone on its own transparent sheet.', '', 590))
A('</div>')
A(fig(shot('SMOKE-05d-deck-flat-front.png'), 'Flat, face on: the recomposed picture (the studio\'s flat view).', 'wide', 900))

A('<h3>Recomposition: the 4 layers put back, against the original</h3>')
rr = R['recomposed_vs_original']
A('<p>The studio\'s own <code>captureFlat</code> at frame size (1152 x 864, white background) of the untouched deck, against the original: <b>mean absolute difference %.2f of 255, %.2f%% of pixels differ by more than 24 levels, %.2f%% by more than 48, PSNR %.1f dB.</b> Where: boat window mean %.1f (%s px over 24), lighthouse window %.1f (%s), left cloud %.1f (%s), right cloud %.1f (%s), sun area %.1f (%s), everything else %.2f (only %d of 764,203 pixels over 24).</p>' % (
    rr['mad'], rr['share_gt24'] * 100, rr['share_gt48'] * 100, rr['psnr'],
    R['recomposed_diff_by_window']['boat']['mad'], '{:,}'.format(R['recomposed_diff_by_window']['boat']['px_gt24']),
    R['recomposed_diff_by_window']['lighthouse']['mad'], '{:,}'.format(R['recomposed_diff_by_window']['lighthouse']['px_gt24']),
    R['recomposed_diff_by_window']['clouds-left']['mad'], '{:,}'.format(R['recomposed_diff_by_window']['clouds-left']['px_gt24']),
    R['recomposed_diff_by_window']['clouds-right']['mad'], '{:,}'.format(R['recomposed_diff_by_window']['clouds-right']['px_gt24']),
    R['recomposed_diff_by_window']['sun-area']['mad'], '{:,}'.format(R['recomposed_diff_by_window']['sun-area']['px_gt24']),
    R['recomposed_diff_by_window']['everything-else']['mad'], R['recomposed_diff_by_window']['everything-else']['px_gt24']))
A(fig(jpg_sheet('sheet-recomposition.png', 1744, 95), 'Left: the original. Middle: the studio\'s flat capture of the layers (call 4 plate + calls 5, 6, 7 cut-outs). Right: difference x4, white = identical, darker = more different. The dark crescents are the lost soft shadows under the clouds and beside the lighthouse and boat; the dark disc is the invented hull bottom; the faint texture is the plate re-render.', 'wide', 1240))
oc = R['offline_composites_vs_original']
A('<p>What-if, made offline (alpha-over compositing of the same plate, lighthouse and clouds with a different boat; the studio capture equals the first row within a mean difference of %.2f, so the stage adds no colour change): <table><thead><tr><th>Boat used</th><th>mean diff</th><th>over 24</th><th>over 48</th><th>PSNR</th></tr></thead><tbody>'
  '<tr><td>Split boat (round bowl), as in the studio</td><td>%.2f</td><td>%.2f%%</td><td>%.2f%%</td><td>%.1f dB</td></tr>'
  '<tr><td>probe boat (faithful, wave-cut hull)</td><td>%.2f</td><td>%.2f%%</td><td>%.2f%%</td><td>%.1f dB</td></tr>'
  '<tr><td>magenta-key boat (flat keel, pull 0.35)</td><td>%.2f</td><td>%.2f%%</td><td>%.2f%%</td><td>%.1f dB</td></tr></tbody></table></p>' % (
    oc['boat-split(alpha)']['vs_studio_capture_mad'],
    oc['boat-split(alpha)']['mad'], oc['boat-split(alpha)']['share_gt24'] * 100, oc['boat-split(alpha)']['share_gt48'] * 100, oc['boat-split(alpha)']['psnr'],
    oc['boat-probe(alpha)']['mad'], oc['boat-probe(alpha)']['share_gt24'] * 100, oc['boat-probe(alpha)']['share_gt48'] * 100, oc['boat-probe(alpha)']['psnr'],
    oc['boat-key-pull0.35']['mad'], oc['boat-key-pull0.35']['share_gt24'] * 100, oc['boat-key-pull0.35']['share_gt48'] * 100, oc['boat-key-pull0.35']['psnr']))

# ---------------- step 5 edges and key colour
A('<h2 id="s5">Step 5: edges, and the key-colour comparison (call 8, extra call 10)</h2>')
A('<p><b>Compare (call 8).</b> One key-colour cut-out of the same first part, made in the page like <code>splitPicture</code>\'s key mode on the identical input bytes (same input hash as calls 3 to 7): <code>pickKey</code> chose <b>magenta</b> (the colour the picture uses least); prompt "... Replace everything else with one flat, even pure magenta colour (#FF00FF): no shadows, no reflections, no gradients, no texture, no outline, no other objects, no text." Call 8 &middot; %s &middot; %s &middot; image/jpeg 1152 x 864 (254,287 bytes) &middot; tokens %s. The model painted the screen faithfully: the measured backdrop is (255, 2, 253) against the nominal (255, 0, 255). <code>keyOut</code> ran in 45 ms and gave a usable alpha (clear 97.9%%, solid 2.0%%; box 170, 482, 189 x 248).</p>' % (money(C[8]['cost']), secs(C[8]), tok(C[8])))
A('<div class="grid">')
A(fig(url_jpeg(key_raw, 90), 'Call 8 raw answer (magenta screen), cropped to the boat. Price %s &middot; %s' % (money(C[8]['cost']), secs(C[8])), '', 380))
A(fig(url_jpeg(green_raw, 90), 'Call 10 raw answer (green screen, the extra call), same crop. Price %s &middot; %s' % (money(C[10]['cost']), secs(C[10])), '', 380))
A('</div>')
A(fig(png_file(os.path.join(WORK, 'edge-boat-flag-white.png'), 2032), 'Edge crops on WHITE, 4x, the flag and the sail tips. Left to right: original; alpha probe; alpha Split; magenta key, default pull 0.35; magenta key, pull 0.6. The keyed versions have a lilac line along the sail edges; the alpha ones have none.', 'wide', 1240))
A(fig(png_file(os.path.join(WORK, 'edge-boat-flag-dark.png'), 2032), 'Same crops on a DARK background: the alpha edges are clean; the keyed ones carry a faint pink edge.', 'wide', 1240))
A(fig(png_file(os.path.join(WORK, 'boat-key-variants-whole-white.png'), 2432), 'The whole boat on white, 2.4x: alpha probe; magenta default (pull 0.35); magenta pull 0; magenta pull 0.1 with the wider ramp (45 to 110); green default. The green cut-out has an olive outline around the red hull, the flag and the mast.', 'wide', 1240))
A(fig(png_file(os.path.join(WORK, 'edge-key-variants-white.png'), 2148), 'Sail edge on white, 4x: alpha probe; magenta 0.35; magenta 0; magenta 0.1 + wide ramp; green 0.35; green 0; green 0.1 + wide ramp.', 'wide', 1240))
A(fig(png_file(os.path.join(WORK, 'edge-key-variants-dark.png'), 2148), 'The same seven on a dark background.', 'wide', 1240))

A('<h3>Fringe numbers (free: the studio\'s own keyOut run offline on the saved answers)</h3>')
A('<p>Measured on the outer band of each shape (pixels within 2.5 px of the clear area, weighted by alpha) against the nearest interior colour. <b>Edge colour deviation</b> = RGB distance (lower is cleaner); <b>edge luma shift</b> = band brightness minus the interior (negative = a dark outline); <b>magenta cast</b> = mean of max(0, min(R,B) - G) in the band minus the interior (only meaningful for magenta; for green the despill clamps it to zero, so read the deviation and the luma). The transparent cut-outs are the reference.</p>')
kr = []
ref = [('Transparent (alpha) boat, probe', 29.9, 8.9, 1.0, ed['boat-probe(alpha)']['solid_px']),
       ('Transparent (alpha) boat, Split', 26.5, 6.5, -0.7, ed['boat-split(alpha)']['solid_px']),
       ('Transparent (alpha) lighthouse', 19.8, 4.1, 0.9, ed['lighthouse(alpha)']['solid_px']),
       ('Transparent (alpha) clouds', 16.0, 2.2, 0.4, ed['clouds(alpha)']['solid_px'])]
for lab, d_, l_, c_, s_ in ref:
    kr.append(['<b>%s</b>' % esc(lab), f1(d_), '%+.1f' % l_, '%+.1f' % c_, '{:,}'.format(int(s_)), 'reference'])
def krow(lab, fn, note=''):
    m = k4[fn]
    mag = fn.startswith('06-')
    kr.append([esc(lab), f1(m['edge_colour_deviation']), '%+.1f' % m['edge_luma_shift'], ('%+.1f' % m['cast_magenta_excess']) if mag else 'n/a', '{:,}'.format(m['solid_px']), esc(note)])
krow('Magenta, pull 0.6', '06-compare-key-keyed-pull0.6.png')
krow('Magenta, pull 0.5', '06-compare-key-keyed-pull0.5.png')
krow('Magenta, pull 0.35 (studio default)', '06-compare-key-keyed-pull0.35.png', 'what Split would have produced')
krow('Magenta, pull 0.2', '06-compare-key-keyed-pull0.2.png')
krow('Magenta, pull 0.1', '06-compare-key-keyed-pull0.1.png')
krow('Magenta, pull 0', '06-compare-key-keyed-pull0.png', 'closest to alpha; shape 2.8% smaller')
krow('Magenta, ramp 45 to 110, pull 0.35', '06-compare-key-keyed-pull0.35-low45-high110.png')
krow('Magenta, ramp 45 to 110, pull 0.2', '06-compare-key-keyed-pull0.2-low45-high110.png')
krow('Magenta, ramp 45 to 110, pull 0.1', '06-compare-key-keyed-pull0.1-low45-high110.png', 'shape 6.2% smaller')
krow('Green, pull 0.6', '08-extra1-green-key-variant-pull0.6.png')
krow('Green, pull 0.35 (studio default)', '08-extra1-green-key-variant-pull0.35.png')
krow('Green, pull 0.1', '08-extra1-green-key-variant-pull0.1.png')
krow('Green, pull 0', '08-extra1-green-key-variant-pull0.png')
krow('Green, ramp 45 to 110, pull 0.35', '08-extra1-green-key-variant-pull0.35-low45-high110.png')
krow('Green, ramp 45 to 110, pull 0.1', '08-extra1-green-key-variant-pull0.1-low45-high110.png')
A(table(['Cut-out', 'Edge colour deviation', 'Edge luma shift', 'Magenta cast', 'Solid pixels', 'Note'], kr))
A('<p class="note">The studio code comment says it itself: "more [pull] keeps thin lines and edges fuller but also more of the colour fringe". Pull is a 4-neighbour minimum plus the pull in alpha levels, so at 0 a line thinner than about 3 px disappears and every edge moves in by about 1 px. This boat has no line thinner than about 6 px (the boom), so the cost of pull 0 here is only the 1 px shrink; a picture with rigging or hairlines was not tested.</p>')

A('<h3>Extra call and its hypothesis</h3>')
A('<div class="hyp"><b>H1 (written before the call, no file edited).</b> On this part (white sails, red hull) a pure green screen leaves a smaller colour fringe than the magenta one did. At the studio defaults the green cut-out should show a cast under 7 (magenta: 13.3) and an edge luma shift above -15 (magenta: -30), because the green despill (clamp G to max(R,B)) is exact and spares the red hull edge, while the magenta despill lowers R and B together and so also darkens red and white edges. If the two come out about equal, the key colour does not matter and <code>pickKey</code> can stay as it is.</div>')
A('<div class="hyp"><b>Result: H1 rejected.</b> Green at the studio defaults: edge colour deviation 103.7 (magenta 62.6), luma shift -21.8 (magenta -30.0). Green has the smaller luma loss but a much bigger colour deviation: an olive/yellow outline on the red mast, flag and hull and a dark grey-green line on the white sails, visible on white and on dark. Green stays worse at every pull and ramp tried (best: pull 0, deviation 52.5 against magenta\'s 22.5). Call 10 &middot; %s &middot; %s. Only one extra was spent; the blue screen was not tried (its despill and the red hull would blend to a purple fringe; no evidence it would beat magenta).</div>' % (money(C[10]['cost']), secs(C[10])))

A('<h3>Other edge close-ups, alpha (real transparency)</h3>')
A(fig(png_file(os.path.join(WORK, 'edge-lighthouse-top.png'), 1264), 'Lighthouse top, 4x: original; alpha on white; alpha on dark. Window openings, mullions and the balcony rail are kept and see-through.', 'wide', 1000))
A(fig(png_file(os.path.join(WORK, 'edge-cloud-left.png'), 1930), 'Left cloud, 2.2x: original; alpha on white; alpha on dark. Soft, crisp edge, no halo, paper grain kept.', 'wide', 1240))
A('<p>Faint alpha "dust": each transparent answer has pixels with alpha 1 to 15 scattered outside the shape (boat probe 1,115 px, Split boat 5,355, lighthouse 7,430, clouds 6,489; 0.1% to 0.75%% of the frame; maximum alpha 15, so under 6%% and invisible). They sit just under the 16 that <code>alphaBox</code> uses, so the studio ignores them; anything that tested alpha &gt; 0 would see a full-frame box.</p>'.replace('0.75%%', '0.75%').replace('6%%', '6%'))

# ---------------- step 6 rebuild
A('<h2 id="s6">Step 6: change and rebuild (call 9)</h2>')
rb = R['rebuild_after_vs_before']
A('<p>Through the real UI: deck flat and face on (key 1 and the Flat button), select the layer "red sailboat" in the Layers panel, 17 presses of Shift+Right (10 frame px each) = 170 px = <b>14.8% of the picture width</b>; click the eye of "white lighthouse" to hide it. Then Rebuild. The dialog\'s "What changed" text, untouched:</p>')
A('<pre class="card small">The picture shows the new layout. Changes made by hand:\n- white lighthouse: hidden (remove it and fill in what was behind).\n- red sailboat: moved 15% of the picture width to the right.\nUnchanged parts stay exactly as they are.</pre>')
A('<p>Size 1K, price line "1 call, about $0.05. The result opens as a new picture." The prompt sent (also in the ledger): "Redraw this picture as one clean finished image. Keep its style, its colours and every part exactly where it is placed now. Blend the moved parts in naturally: repaint the areas they left, and fix edges, shadows and lighting so nothing looks cut out or pasted. Do not move, add or remove anything else." + the sheet. Call 9 &middot; %s &middot; %s &middot; image/jpeg 1152 x 864 &middot; tokens %s. Dialog title "Rebuilt", buttons "Close | Save PNG | Open the result"; spend meter $0.28.</p>' % (money(C[9]['cost']), secs(C[9]), tok(C[9])))
A('<div class="grid">')
A(fig(shot('SMOKE-07a-rearranged-flat-front.png'), 'The deck rearranged: sailboat selected (box shown) at x +170 px, lighthouse hidden.', '', 560))
A(fig(shot('SMOKE-07b-rebuild-dialog-form.png'), 'The Rebuild dialog: what it will see, what changed, size 1K, price line.', '', 560))
A(fig(shot('SMOKE-07c-rebuild-dialog-result.png'), 'The result dialog: Before | After.', '', 560))
A('</div>')
A(fig(jpg_sheet('sheet-rebuild-orig-before-after.png', 2158), 'Left: the original. Middle: what the model was given ("Before": the boat moved +170 px, lighthouse hidden). Right: the model\'s answer. The magenta frame marks where the boat was put (original x + 170). In the answer the boat sits further right.', 'wide', 1240))
A(fig(jpg_sheet('rebuild-boat-closeup.png', 1600), 'Boat close-up, 2.2x: given (+170 px, round bowl hull pasted over the waves), answer (+271 px, wave-cut hull sitting in the water), the plate at that spot.', 'wide', 1240))
tmpl = a3['rebuild_boat_template']
A('<ul>'
  '<li><b>The boat moved.</b> Template match of the boat\'s sails, mast and flag: in the Before it sits at dx %+d, dy %+d from its original place (exactly the arranged 170 px); in the answer at dx %+d, dy %+d. That is <b>%d px further right (%.1f%% of the width) and 3 px up</b> than the picture it was given, with a colour error of %.1f (the shape is redrawn but the same).</li>'
  '<li><b>The hidden lighthouse stayed gone:</b> 0 near-white pixels in its window in the answer (7,209 in the original, 0 in the plate and in the Before).</li>'
  '<li><b>The rest was kept:</b> everything outside the boat and lighthouse windows differs from the Before by a mean of %.2f (%.2f%% of pixels over 24), the same level as the plate\'s own drift. Sun, clouds, hills and waves are unchanged.</li>'
  '<li><b>One clean picture:</b> yes. The boat is re-seated in the water (the front wave covers the lower hull again, the pasted bowl is gone, the edges blend); nothing looks cut out. Red pixel count 9,585 in the Before (bowl) and 7,507 in the answer (original 7,344).</li>'
  '<li><b>The old boat spot</b> (x 150 to 380) is clean water (mean difference to the Before %.1f only because the bowl is gone).</li></ul>' % (
    tmpl['before']['dx_from_original'], tmpl['before']['dy_from_original'], tmpl['after']['dx_from_original'], tmpl['after']['dy_from_original'],
    tmpl['after']['dx_from_original'] - tmpl['before']['dx_from_original'], (tmpl['after']['dx_from_original'] - tmpl['before']['dx_from_original']) / 1152.0 * 100, tmpl['after']['best_err'],
    rb['everything-else']['mad'], rb['everything-else']['share_gt24'] * 100, rb['boat-old-place']['mad']))
A('<div class="hyp"><b>Hypothesis for the displacement (not tested: extra calls were limited to cut-out calls and a succeeded step is never repeated).</b> The sheet header "Changes made by hand:" followed by "red sailboat: moved 15% of the picture width to the right" reads as a to-do list, so the model applied the move a second time, partly (101 px instead of 173). A wording that says the changes are already in the picture and final ("Already done in the picture, do not repeat or undo: ...") might hold the boat still. One more Rebuild call (about $0.046) would show whether the drift is repeatable and whether the wording cures it.</div>')
A('<h3>Open the result and Bring back the last picture (free)</h3>')
A('<p>"Open the result": busy chip "Opening...", new one-layer picture "A flat paper-cut illustration: a rebuilt" (1152 x 864), toast "Opened A flat paper-cut illustration: a rebuilt" with the button "Bring back the last picture". The toast lasts 4 s (stops while the mouse is on it). The button put back the 4-layer document with the boat still at +170 and the lighthouse still hidden; toast "Brought back A flat paper-cut illustration: a". The deck opens fanned (60%, -14 and -38 degrees) because <code>showDocument</code> plays the open animation for 2 or more visible layers (by design, not the view it was left in).</p>')
A('<div class="grid">')
A(fig(shot('SMOKE-08a-after-open-result.png'), 'After "Open the result" (hovering the toast).', '', 560))
A(fig(shot('SMOKE-08b-after-bring-back.png'), 'After "Bring back the last picture": 4 layers, boat moved, lighthouse hidden.', '', 560))
A('</div>')

# ---------------- the studio around it
A('<h2 id="studio">The studio around it</h2>')
A(table(['Where', 'What the studio said', 'The ledger says', 'Match'], [
    ['Generate dialog price line', 'One Nano Banana 3 call, about $0.05.', 'Call 1: $0.0409', 'yes (about)'],
    ['Generate toast', 'Picture ready &middot; $0.04 [Bring back the last picture]', '$0.0409', 'yes'],
    ['Spend meter after Generate', '$0.04', '$0.0409', 'yes'],
    ['Split dialog, empty', 'Add at least one part. (button off)', '', ''],
    ['Find the parts', 'Looking for the parts...', 'Call 2: 2.1 s, $0.0009; call log "Find parts ... under $0.01"', 'yes'],
    ['Price line, 6 parts then 3', '7 calls, about $0.32.  ...  4 calls, about $0.18. Button "Split into 4 layers"', 'Four calls: $0.0411 + $0.0687 + $0.0433 + $0.0429 = $0.1960', 'estimate 8% low because of the slow boat call'],
    ['Split progress', 'Cutting out... 0 of 4 ... 3 of 4; rows Cutting out... / Done; button Stop', '4 calls, 12.1 / 13.1 / 14.6 / 43.2 s', 'yes'],
    ['Split toast', 'Split into 4 layers &middot; $0.20', '$0.1960', 'yes'],
    ['Spend meter after Split', '$0.24', '0.0409 + 0.0009 + 0.1960 = 0.2378', 'yes'],
    ['Rebuild price line', '1 call, about $0.05. The result opens as a new picture.', 'Call 9: $0.0458', 'yes (about)'],
    ['Spend meter after Rebuild', '$0.28', '0.2378 + 0.0458 = 0.2836', 'yes'],
    ['Studio doc spend (internal)', '0.2835543', 'generate + detect + split + rebuild = 0.2835538', 'yes (5e-7 rounding)'],
    ['Call log popover', 'All time $0.59; rows for my 10 calls', '0.1695 + 0.4183 = 0.5878', 'yes'],
    ['Console', '0 errors, 0 warnings logged in the whole session', '', 'yes'],
]))
A('<p>Timings (page-measured): Generate 10.1 s; Find the parts 2.1 s; probe 23.2 s; plate 12.1 s; clouds 13.1 s; lighthouse 14.6 s; boat 43.2 s; magenta key 13.7 s; Rebuild 14.0 s; green key 14.1 s. A typical edit call is 12 to 15 s; the two slow ones (23 s, 43 s) had 1,379 and 3,676 reasoning tokens. Split wall time = the slowest call, 43.6 s, so the 4 calls do run in parallel.</p>')
A('<h3>Formats and sizes of every answer</h3>')
A(table(['Call', 'Asked', 'Got', 'Bytes', 'Note'], [
    ['1 Generate', '1K, 4:3', 'image/jpeg 1152 x 864', '600,074', 'exact frame size, no resize'],
    ['3 Probe (alpha)', '1K, 4:3, transparent', 'image/png RGBA 1152 x 864 (with a caBX chunk)', '1,108,752', 'real alpha'],
    ['4 Plate', '1K, 4:3', 'image/jpeg 1152 x 864', '527,879', 'opaque'],
    ['5 Cut-out boat', '1K, 4:3, transparent', 'image/png RGBA 1152 x 864', '1,546,127', ''],
    ['6 Cut-out lighthouse', '1K, 4:3, transparent', 'image/png RGBA 1152 x 864', '1,556,733', ''],
    ['7 Cut-out clouds', '1K, 4:3, transparent', 'image/png RGBA 1152 x 864', '1,575,944', ''],
    ['8 Key magenta', '1K, 4:3', 'image/jpeg 1152 x 864', '254,287', 'screen measured (255, 2, 253)'],
    ['9 Rebuild', '1K, 4:3', 'image/jpeg 1152 x 864', '511,082', ''],
    ['10 Key green', '1K, 4:3', 'image/jpeg 1152 x 864', '246,934', ''],
    ['sent with every edit', '', '2048 x 1536 RGBA PNG, 4.65 MB (6.2 MB as a data URL)', '4,651,233', 'the frame upscaled 1.78x; the prompt costs the same (about 1,213 tokens)'],
]))
A('<p>Mapping to the frame: the answer is 1152 x 864 and the frame is 1152 x 864, so every layer maps 1:1 (scale 1.000). The aspect-margin path (frames that are not close to a model aspect) and 2K/4K were not exercised.</p>')

# ---------------- recommendations
A('<h2 id="reco">Recommendations for the studio defaults, with the evidence</h2>')
RECO = [
    ('good', 'KEEP', '<b>Automatic should keep trying real transparency first</b> (<code>AUTO_TRIES_ALPHA = true</code>). 4 of 4 transparent answers were real and usable (98% clear, 1.9% solid), registered to 0 px, with clean edges, at the same price and time as a key-colour call. The key route is clearly the worse one at today\'s defaults (fringe, 1 px shrink, one more step that can go wrong). Not exercised: the 422 and the "unusable alpha" fallbacks.'),
    ('good', 'KEEP', '<b>Keep <code>pickKey</code> for the fallback; do not switch to green.</b> It chose magenta, the model painted a clean (255, 2, 253) screen, and magenta beat green at every setting on the one part tried (edge deviation 62.6 against 103.7 at the default; olive outline on red, grey-green on white). Thin evidence: one part, one picture, one run per colour; blue was not tried.'),
    ('bad', 'CHANGE', '<b>Lower the key-mode <code>pull</code>: 0.1 with the ramp 45 to 110 is the middle road, 0 is the cleanest.</b> At the default 0.35 the magenta cut-out has edge deviation 62.6, luma -30.0, cast +13.3; pull 0 gives 22.5, -6.6, +5.4 (the transparent cut-outs are 16 to 30, +2 to +9, about 0); ramp 45 to 110 with pull 0.1 gives 30.0, -11.2, +7.1. Raising pull to 0.5 or 0.6 only worsens it (66.8 and 68.6). Cost: the shape shrinks about 1 px per side (2.8% fewer solid pixels at pull 0, 6.2% with the wide ramp) and lines under about 3 px would go; test a picture with hairlines before changing the default.'),
    ('watch', 'DECIDE', '<b>Alpha prompt: it worked as written; the one soft spot is "paint in any piece of it that other things were hiding".</b> It made the boat\'s hull bottom a different shape in each of the 3 runs, and the invented bottom changes the flat picture. If a faithful flat recomposition matters more than a ready-made hidden part, soften it (for example "keep a part cut off exactly as shown unless a missing piece is needed to complete its shape"); if the 3D deck matters more, keep it. One call each cannot rank the wordings, so this is a decision, not a measured fix.'),
    ('bad', 'CHANGE', '<b>Rebuild wording needs a fix and a retest.</b> The model moved a part the user had already placed (101 px, 8.8% of the width). See the hypothesis in step 6; one more call (about $0.046) would test a reworded sheet.'),
    ('info', 'INFO', '<b>Budget numbers for the planner:</b> an edit call costs $0.041 to $0.046 normally and up to $0.069 when the model thinks long; the price lines use about $0.045 a call, so a Split of N parts is about 0.045 x (N + 1) and can run 10% over. Generate $0.041, Find the parts $0.0009.'),
]
A('<div class="card"><ul class="verdicts">' + ''.join('<li>%s%s</li>' % (tag(k, t), body) for k, t, body in RECO) + '</ul></div>')

# ---------------- defects
A('<h2 id="defects">Studio defects and open points</h2>')
A('<p>No crash, no console error, no failed call and no wrong price was found. What I saw, with the exact steps:</p>')
A('<ol>'
  '<li><b>Rebuild does not keep a placed part where it is</b> (model plus studio prompt; see step 6). Steps: Generate the lighthouse/sailboat prompt, Find the parts, keep sailboat + lighthouse + clouds, Split (Automatic), flat view, select "red sailboat", press Shift+Right 17 times, hide "white lighthouse", Rebuild (1K, no extra wish). Result: the boat is 101 px right of the Before picture.</li>'
  '<li><b>The only way back after a replacing action is a 4-second toast.</b> "Bring back the last picture" is offered only as the toast button after an action that replaces a document worth keeping (2 or more layers, or a moved or hidden layer): Generate over the 13-layer demo the studio starts with, Open a file or the demo, Open the result, Bring back itself. In the code <code>bringBack</code> is referenced only as that toast action and <code>loadSession(\'previous\')</code> is called only from it. When the toast ends (4 s, errors 8 s, paused while the mouse is on it) the 4-layer arrangement is still stored, but nothing in the UI reaches it. Steps: Split, move the boat, Rebuild, "Open the result", wait 5 s without hovering.</li>'
  '<li><b>By design, but worth knowing:</b> while a Generate or Rebuild call runs the dialog cannot be closed (<code>canClose</code> is false: Esc, x and the backdrop do nothing; the footer reads "Cancel (off) | Rebuild (off)"), so a slow call (43 s seen on a Split cut-out, 23 s on the probe) locks the user in; only Split has a Stop button.</li>'
  '<li><b>Cosmetic: the picture name is the first five words of the prompt,</b> so it ends mid-phrase: "A flat paper-cut illustration: a" (and "... a rebuilt"). Steps: Generate with the prompt above.</li>'
  '<li><b>Note, not a defect:</b> "Bring back" opens the deck fanned (60%, -14 and -38 degrees) instead of the view it was left in; that is <code>showDocument</code> by design.</li>'
  '<li><b>Note:</b> the studio meter excludes calls made outside its dialogs; the ledger is the truth (my probe, compare and extra = $0.1347 not on the meter).</li>'
  '</ol>' )
A('<h3>Not done or not covered</h3><ul>'
  '<li>The 422 fallback (model refuses <code>background</code>) and the "unusable alpha, switch to key" fallback were not exercised: the server never refused and every alpha answer was usable. The one-automatic-second-try per part did not trigger.</li>'
  '<li>Only one picture style (paper-cut), one aspect (4:3), one size (1K); no margins path, no 2K/4K, no Wide/Tall; Rebuild "Anything else?" wish not used; Export not part of this run.</li>'
  '<li>One sample per variant: run-to-run variance is visible (three hulls) but not measured. Blue key, hairline parts, and a second Rebuild were not tried.</li>'
  '<li>The extra budget was used once (green key). Total $%.4f of the planned $0.50 and the hard $1.00.</li></ul>' % TOTAL)
A('<p class="note">Made by the SMOKE worker. Files: <code>nb3-studio/build/checks/SMOKE-*</code> (runner, hook, analysis scripts, pictures in <code>SMOKE-pics/</code>, screenshots in <code>SMOKE-shots/</code>, working images in <code>SMOKE-work/</code>), this page, and <code>nb3-studio/build/reports/SMOKE.md</code>. No product file was changed.</p>')
A('</div></body></html>')

open(OUT, 'w', encoding='utf-8').write('\n'.join(parts))
print('wrote', OUT, os.path.getsize(OUT), 'bytes')
