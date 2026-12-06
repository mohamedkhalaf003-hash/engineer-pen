import glob
from PIL import Image, ImageDraw
RES='android/app/src/main/res'
def draw(S,scale,bg=None,radius=0):
    im=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(im)
    if bg: d.rounded_rectangle([0,0,S-1,S-1],radius=radius,fill=(11,143,120,255))
    c=S/2; r=S*0.30*scale
    d.ellipse([c-r*1.25,c-r*1.25,c+r*1.25,c+r*1.25],outline=(255,255,255,255),width=max(2,int(S*0.045*scale)))
    w=int(S*0.07*scale); d.rectangle([c-w,c-r*0.75,c+w,c+r*0.1],fill=(255,255,255,255))
    d.polygon([(c-r*0.62,c+r*0.0),(c+r*0.62,c+r*0.0),(c,c+r*0.72)],fill=(255,255,255,255))
    d.rectangle([c-r*0.7,c+r*0.9,c+r*0.7,c+r*0.9+S*0.04*scale],fill=(255,255,255,255))
    return im
legacy={'mdpi':48,'hdpi':72,'xhdpi':96,'xxhdpi':144,'xxxhdpi':192}
fore={'mdpi':108,'hdpi':162,'xhdpi':216,'xxhdpi':324,'xxxhdpi':432}
for dpi in legacy:
    d=f'{RES}/mipmap-{dpi}'; S=legacy[dpi]
    draw(S*4,1.0,True,S*4//5).resize((S,S),Image.LANCZOS).save(f'{d}/ic_launcher.png')
    draw(S*4,1.0,True,S*2).resize((S,S),Image.LANCZOS).save(f'{d}/ic_launcher_round.png')
    F=fore[dpi]; draw(F*4,0.62).resize((F,F),Image.LANCZOS).save(f'{d}/ic_launcher_foreground.png')
open(f'{RES}/values/ic_launcher_background.xml','w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0B8F78</color>\n</resources>\n')
logo=draw(512,1.0,True,110)
for p in glob.glob(f'{RES}/drawable*/splash.png'):
    w,h=Image.open(p).size; im=Image.new('RGB',(w,h),(242,246,251)); s=min(w,h)//3
    lg=logo.resize((s,s),Image.LANCZOS); im.paste(lg,((w-s)//2,(h-s)//2),lg); im.save(p)
