# Shared logo painter for the three apps: 'khotati' (planner), 'pen' (Engineer Pen), 'mashari3' (project review).
from PIL import Image, ImageDraw
PAL = {'khotati': ((13, 100, 110), (20, 184, 166)), 'pen': ((30, 58, 138), (59, 130, 246)), 'mashari3': ((20, 33, 61), (45, 85, 150)), 'kutubi': ((67, 56, 202), (99, 102, 241)), 'social': ((170, 30, 90), (244, 100, 120))}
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
        C = (256, 262)
        for r, col in ((172, W), (130, (13, 148, 136, 255)), (90, W), (50, GOLD)):
            d.ellipse((*sc((C[0] - r, C[1] - r)), *sc((C[0] + r, C[1] + r))), fill=col)
        d.line((sc((C[0], C[1])), sc((392, 126))), fill=INK, width=max(2, int(18 * k)))
        d.polygon([sc(p) for p in [(392, 126), (418, 110), (410, 150), (396, 168), (376, 152)]], fill=(239, 68, 68, 255))
        d.polygon([sc(p) for p in [(392, 126), (352, 98), (372, 142)]], fill=(239, 68, 68, 255))
        d.ellipse((*sc((C[0] - 11, C[1] - 11)), *sc((C[0] + 11, C[1] + 11))), fill=INK)
    elif kind == 'pen':
        d.polygon([sc(p) for p in [(150, 100), (310, 100), (360, 150), (360, 410), (150, 410)]], fill=W)
        d.polygon([sc(p) for p in [(310, 100), (360, 150), (310, 150)]], fill=(191, 208, 240, 255))
        for y in (200, 255, 310, 365): d.line((sc((185, y)), sc((325, y))), fill=(157, 183, 224, 255), width=max(1, round(8 * k)))
        d.polygon([sc(p) for p in [(400, 110), (440, 150), (270, 345), (212, 362), (228, 303)]], fill=INK)
        d.polygon([sc(p) for p in [(212, 362), (228, 303), (270, 345)]], fill=GOLD)
        d.polygon([sc(p) for p in [(400, 110), (418, 92), (458, 132), (440, 150)]], fill=(239, 68, 68, 255))
    elif kind == 'kutubi':
        d.polygon([sc(p) for p in [(256, 250), (112, 228), (112, 408), (256, 430)]], fill=W)
        d.polygon([sc(p) for p in [(256, 250), (400, 228), (400, 408), (256, 430)]], fill=(224, 231, 255, 255))
        for y in (282, 322, 362): d.line((sc((138, y)), sc((234, y + 8))), fill=(129, 140, 248, 255), width=max(1, round(9 * k)))
        for y in (282, 322): d.line((sc((278, y + 8)), sc((374, y))), fill=(165, 180, 252, 255), width=max(1, round(9 * k)))
        d.line((sc((256, 250)), sc((256, 430))), fill=(99, 102, 241, 255), width=max(2, round(7 * k)))
        for a_, b_ in (((256, 232), (176, 150)), ((256, 232), (336, 150)), ((256, 232), (256, 110))): d.line((sc(a_), sc(b_)), fill=GOLD, width=max(2, round(12 * k)))
        for p_, r_ in (((256, 232), 20), ((176, 150), 24), ((336, 150), 24), ((256, 110), 24)):
            d.ellipse((*sc((p_[0] - r_, p_[1] - r_)), *sc((p_[0] + r_, p_[1] + r_))), fill=GOLD)
    elif kind == 'social':
        d.polygon([sc(p) for p in [(112, 130), (400, 130), (400, 340), (270, 340), (200, 410), (200, 340), (112, 340)]], fill=W)
        for y, x2 in ((178, 350), (222, 350), (266, 300)): d.line((sc((150, y)), sc((x2, y))), fill=(244, 150, 170, 255), width=max(2, round(14 * k)))
        d.polygon([sc(p) for p in [(404, 250), (444, 290), (300, 420), (252, 432), (264, 384)]], fill=INK)
        d.polygon([sc(p) for p in [(252, 432), (264, 384), (300, 420)]], fill=GOLD)
        d.polygon([sc(p) for p in [(404, 250), (420, 234), (460, 274), (444, 290)]], fill=(250, 204, 21, 255))
    else:
        R((100, 210), (412, 420), 22, fill=(226, 238, 255, 255))
        for x in range(130, 400, 40): d.line((sc((x, 225)), sc((x, 405))), fill=(147, 180, 230, 255), width=max(1, round(3 * k)))
        for y in range(245, 410, 40): d.line((sc((115, y)), sc((397, y))), fill=(147, 180, 230, 255), width=max(1, round(3 * k)))
        d.line((sc((140, 385)), sc((140, 300)), sc((250, 300)), sc((250, 250)), sc((370, 250))), fill=(30, 64, 175, 255), width=max(2, round(10 * k)), joint='curve')
        d.polygon([sc(p) for p in [(110, 400), (110, 330), (180, 400)]], fill=GOLD)
        d.pieslice((*sc((140, 60)), *sc((372, 292))), 180, 360, fill=GOLD)
        R((124, 168), (388, 204), 18, fill=(217, 119, 6, 255))
        R((236, 74), (276, 168), 8, fill=(252, 211, 77, 255))
        d.line((sc((196, 168)), sc((196, 118))), fill=(252, 211, 77, 255), width=max(2, round(10 * k)))
        d.line((sc((316, 168)), sc((316, 118))), fill=(252, 211, 77, 255), width=max(2, round(10 * k)))
    return im
def png(kind, S=512): return draw(kind, S * 4).resize((S, S), Image.LANCZOS)
