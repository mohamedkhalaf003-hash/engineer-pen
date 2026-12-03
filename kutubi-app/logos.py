# Shared logo painter for the three apps: 'khotati' (planner), 'pen' (Engineer Pen), 'mashari3' (project review).
from PIL import Image, ImageDraw
PAL = {'khotati': ((15, 118, 110), (20, 184, 166)), 'pen': ((30, 58, 138), (59, 130, 246)), 'mashari3': ((20, 33, 61), (45, 85, 150)), 'kutubi': ((67, 56, 202), (99, 102, 241))}
def _grad(S, c0, c1):
    g = Image.new('RGBA', (S, S))
    px = g.load()
    for y in range(S):
        t = y / max(1, S - 1)
        c = tuple(int(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)) + (255,)
        for x in range(S): px[x, y] = c
    return g
def draw(kind, S, scale=1.0, bg=True, radius=None):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    if bg:
        m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, S - 1, S - 1), radius if radius is not None else S * 0.22, fill=255)
        im.paste(_grad(S, *PAL[kind]), (0, 0), m)
    d = ImageDraw.Draw(im); k = S / 512 * scale
    sc = lambda p: (S / 2 + (p[0] - 256) * k, S / 2 + (p[1] - 256) * k)
    R = lambda a, b, r, **kw: d.rounded_rectangle((*sc(a), *sc(b)), r * k, **kw)
    W, INK, GOLD = (255, 255, 255, 255), (15, 23, 42, 255), (245, 158, 11, 255)
    if kind == 'khotati':
        R((125, 150), (387, 410), 34, fill=W)
        R((125, 150), (387, 235), 34, fill=INK); d.rectangle((*sc((125, 200)), *sc((387, 235))), fill=INK)
        for x in (190, 322): R((x - 15, 108), (x + 15, 178), 15, fill=GOLD)
        d.line([sc(p) for p in [(190, 318), (238, 365), (330, 262)]], fill=(13, 148, 136, 255), width=max(2, int(30 * k)), joint='curve')
        d.ellipse((*sc((345, 372)), *sc((375, 402))), fill=GOLD)
    elif kind == 'pen':
        d.polygon([sc(p) for p in [(150, 100), (310, 100), (360, 150), (360, 410), (150, 410)]], fill=W)
        d.polygon([sc(p) for p in [(310, 100), (360, 150), (310, 150)]], fill=(191, 208, 240, 255))
        for y in (200, 255, 310, 365): d.line((sc((185, y)), sc((325, y))), fill=(157, 183, 224, 255), width=max(1, round(8 * k)))
        d.polygon([sc(p) for p in [(400, 110), (440, 150), (270, 345), (212, 362), (228, 303)]], fill=INK)
        d.polygon([sc(p) for p in [(212, 362), (228, 303), (270, 345)]], fill=GOLD)
        d.polygon([sc(p) for p in [(400, 110), (418, 92), (458, 132), (440, 150)]], fill=(239, 68, 68, 255))
    elif kind == 'kutubi':
        d.polygon([sc(p) for p in [(256, 150), (120, 130), (120, 380), (256, 400)]], fill=W)
        d.polygon([sc(p) for p in [(256, 150), (392, 130), (392, 380), (256, 400)]], fill=(224, 231, 255, 255))
        for y in (190, 235, 280): d.line((sc((145, y)), sc((235, y + 6))), fill=(129, 140, 248, 255), width=max(1, round(9 * k)))
        d.line((sc((277, 200)), sc((365, 190))), fill=(99, 102, 241, 255), width=max(1, round(9 * k)))
        d.line((sc((290, 240)), sc((365, 232))), fill=(165, 180, 252, 255), width=max(1, round(9 * k)))
        d.line((sc((310, 280)), sc((365, 274))), fill=(165, 180, 252, 255), width=max(1, round(9 * k)))
        d.polygon([sc(p) for p in [(330, 120), (362, 120), (362, 210), (346, 192), (330, 210)]], fill=GOLD)
    else:
        d.polygon([sc(p) for p in [(110, 160), (205, 160), (230, 195), (400, 195), (400, 400), (110, 400)]], fill=(217, 119, 6, 255))
        R((140, 215), (370, 380), 14, fill=W)
        for y in (250, 290): d.line((sc((165, y)), sc((345, y))), fill=(203, 213, 225, 255), width=max(1, round(10 * k)))
        R((110, 255), (402, 405), 26, fill=GOLD)
        d.ellipse((*sc((318, 300)), *sc((428, 410))), fill=(15, 118, 110, 255), outline=W, width=max(1, int(9 * k)))
        d.line([sc(p) for p in [(343, 357), (365, 380), (405, 328)]], fill=W, width=max(2, int(15 * k)), joint='curve')
    return im
def png(kind, S=512): return draw(kind, S * 4).resize((S, S), Image.LANCZOS)
