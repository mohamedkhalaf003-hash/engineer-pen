# Generates Engineer Pen launcher icons + splash for the Capacitor Android project.
import glob, os
from PIL import Image, ImageDraw
RES = 'android/app/src/main/res'
BLUE, DARK = (37, 99, 235, 255), (17, 24, 39, 255)

import logos
def draw(S, scale, bg=None, radius=0):
    return logos.draw('pen', S, scale, bool(bg), radius)

legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fore = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
for dpi in legacy:
    d = f'{RES}/mipmap-{dpi}'
    S = legacy[dpi]
    sq = draw(S * 4, 1.0, BLUE, S * 4 // 5).resize((S, S), Image.LANCZOS)
    sq.save(f'{d}/ic_launcher.png')
    rd = draw(S * 4, 1.0, BLUE, S * 2).resize((S, S), Image.LANCZOS)
    rd.save(f'{d}/ic_launcher_round.png')
    F = fore[dpi]
    draw(F * 4, 0.62).resize((F, F), Image.LANCZOS).save(f'{d}/ic_launcher_foreground.png')

with open(f'{RES}/values/ic_launcher_background.xml', 'w') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2563EB</color>\n</resources>\n')

logo = draw(512, 1.0, BLUE, 110)
for p in glob.glob(f'{RES}/drawable*/splash.png'):
    w, h = Image.open(p).size
    im = Image.new('RGB', (w, h), DARK[:3])
    s = min(w, h) // 3
    lg = logo.resize((s, s), Image.LANCZOS)
    im.paste(lg, ((w - s) // 2, (h - s) // 2), lg)
    im.save(p)
print('icons done')
