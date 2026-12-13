"""Facial planes, curls and accessories aligned with the illustrated front sheets."""
from math import pi, sin, cos, exp
from pathlib import Path

import bpy
import numpy as np

import common_pipeline as cp
from character_mesh import blend


def front_paint(name):
    source = "inbaraj_mv_front" if name == "inbaraj" else f"refined/{name}_ortho_front"
    image = bpy.data.images.load(str(Path(cp.ROOT)/"assets"/"concepts"/(source+".png")))
    w, h = image.size
    pixels = np.empty(w*h*4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    pixels = pixels.reshape(h,w,4)[::-1,:,:3]*255

    def sample(x, y):
        i, j = x.astype(int), y.astype(int)
        dx, dy = (x-i)[...,None], (y-j)[...,None]
        return sum(pixels[j+b,i+a]*fx*fy for a,fx in enumerate((1-dx,dx))
                   for b,fy in enumerate((1-dy,dy)))
    return sample


def streaks(rgb, u, v):
    arc = np.sin(pi*v)
    band = np.cos(2*pi*(u*3+.12*np.sin(6*v)))
    gloss = (band > .28)*arc*13 + (band > .86)*arc*10 - (band < -.65)*7
    return rgb + gloss[...,None]


# Silhouette profile from chin through jaw, lips, nose, cheeks, eyes, brows and hairline.
# Heights are normalized independently of the facial feature spacing.
HEADS = {
    "inbaraj": (230, 562, 545, [160,155,146,135,124,119,114,107,100,94,88,78,67,54,40],
                [14,32,50,61,65,67,69,69,69,70,70,69,67,60,44], 79),
    "maya": (512,1490,1360, [378,369,353,338,326,318,308,296,285,275,263,241,220,196,180],
             [10,23,35,41,44,46,48,49,49,49,49,48,46,41,32], 55),
    "easwaran": (511,1518,1506, [288,281,265,246,229,217,205,191,176,165,154,130,111,86,65],
                 [12,24,34,39,43,45,47,47,47,48,48,47,45,40,33], 56),
}


def head(fig, skin):
    name = fig.name
    maya, inba = name == "maya", name == "inbaraj"
    cx, ground, height, ys, widths, depth = HEADS[name]
    sample = front_paint(name)
    zs = [(ground-y)*1000/height for y in ys]
    eye = zs[8]
    hair = "1c1c23" if inba else "241920"
    scale = depth/79
    profile = [(z, w, depth*d, depth*c-5, 0) for z,w,d,c in zip(zs, widths,
               [.27,.43,.62,.77,.86,.9,.94,.98,1,1,1.02,1.02,.99,.9,.72],
               [-.54,-.39,-.18,-.035,.046,.08,.13,.2,.235,.215,.19,.2,.22,.22,.2])]

    def features(p, i, j):
        if p.y < -10:
            x = abs(p.x)/scale
            # Model the bridge into the cheeks and recess the eye sockets.
            nose = [0,0,1,2,5,24,20,13,9,5,3,0,0,0,0][j]
            p.y -= scale*(nose*exp(-(x/13)**2) + (2 if j in (5,6,7,10) else 0)
                          - (5 if j in (8,9) else 0)*exp(-((x-30)/17)**2))

    def portrait(rgb, u, v):
        theta = (u-.5)*2*pi
        y = np.interp(v*14, range(15), ys)
        width = np.interp(v*14, range(15), widths)
        x = np.sin(theta)*width*height/1000
        fade = np.clip((1.48-abs(theta))*4,0,1)
        if inba:
            rgb[v < .27] = [40,30,29]
        rgb[((v > .21) & (abs(theta) > 1.65)) | (v > .9)] = [33,24,27]
        return rgb + (sample(cx+x,y)-rgb)*fade[...,None]

    fig.body(profile, skin, 32, shape=features, ink=portrait, size=(0,0,512,256))
    w = widths[8]
    for s in (-1,1):
        fig.oval((s*w,0,eye-16*scale),(12*scale,14*scale,22*scale),skin,8)
        fig.oval((s*(w+4*scale),-10*scale,eye-16*scale),(6*scale,6*scale,12*scale),"924936",8,size=32)
        if maya:
            fig.tube([(s*(48+7*sin(t)), -6, eye-32+9*cos(t),1.65)
                      for t in np.linspace(.08,2*pi-.08,15)], "f8d699", 6)

    # The hairline rises over the temples, dipping below the ears at the nape.
    top = 977 if maya else 980
    def hairline(p, i, j):
        front = (1-cos(i*2*pi/24))/2
        p.z -= (1-front**(2 if maya else 2.8))*depth*1.62*max(0,1-j/3)
        if j == 0 and front > .8:
            p.y -= depth*.085
    brow = zs[12]
    fig.body([(brow,w*.99,depth*.94,6,0), (brow+8,w*1.15,depth*1.14,9,0),
              ((brow+top)/2,w*1.18,depth*1.19,11,0), (top-7,w*.97,depth*.99,11,0),
              (top,w*.4,depth*.42,12,0)], hair,24,shape=hairline,ink=streaks)
    if inba:
        for s in (-1,1):
            fig.tube([(s*66,-14,869,6),(s*66,-17,821,7),(s*57,-30,793,11),
                      (s*41,-43,768,10),(s*17,-53,749,8),(s*2,-55,746,5)],"231c1a")
        for level, (radius, count, z, r) in enumerate(((84,12,898,21),(78,12,928,26),(57,10,958,25),(25,5,975,22))):
            for i in range(count):
                a = 2*pi*(i+.4*level)/count
                lock = []
                for k,t in enumerate((0,1.2,2.35,3.55,4.6,5.55)):
                    q = a+.23*cos(t)
                    d = radius + 2*k + 3*sin(i*5+level)
                    lock.append((d*sin(q), 10-d*cos(q), z+14*sin(t)+6*sin(3*a)+max(0,cos(a))**2*35*(level == 0)
                                 - (1-cos(q))*max(0,42-17*level), r*[.58,.94,1,.82,.48,.16][k]))
                fig.tube(lock, hair, 7, ink=streaks)
    elif maya:
        for i in range(13):
            a = (i-6)*.27
            fig.tube([(51*sin(a), 5-53*cos(a), 940-24*abs(a),2.8),
                      (55*sin(a), 5-56*cos(a), 958-19*abs(a),7),
                      (49*sin(a), 1-35*cos(a), 977-9*abs(a),9),
                      (36*sin(a), 35, 978-4*abs(a),8), (22*sin(a),64+5*cos(a),968+3*sin(a),4)],hair,7,ink=streaks)
        for s in (-1,1):
            fig.tube([(s*16,-49,945,2),(s*39,-40,935,5),(s*54,-27,907,4),
                      (s*60,-24,887,2.8),(s*56,-25,864,1)],hair,7,ink=streaks)
        fig.oval((0,63,967),(26,18,20),"712635")
        fig.bone = lambda p: blend("spine.006","breast.R",(p.y-67)/32)
        for i in range(-3,4):
            x = i*9
            fig.tube([(x*.5,65+i*2,966+i,8),(x,87,981-abs(i)*4,17),(x*1.2,112+3*i,970-i,19),
                      (x*1.4,126+5*i,938+2*i,19),(x*1.45+7,124+6*i,901+4*i,18),(x*1.3+12,132+5*i,866+5*i,17),
                      (x+5,146,830+6*i,14),(x-3,142,800+6*i,10),(x+8,123,770+7*i,2)],
                     hair if i%2 else "382226",8,ink=streaks)
    else:
        for layer in range(3):
            for i in range(13):
                a = (i-6)*.49
                if abs(a) < 1.1 and layer < 2:
                    continue
                z = 971 - (2-layer)*(48-20*cos(a)) - 14*(1-cos(a))
                path = []
                for j,(shift,d,dz,r) in enumerate(((-.48,32,0,7),(-.22,46,3,16),
                        (.06,56,-5,18),(.28,61,-24,15),(.42,68,-30,10),(.48,79,-22,2))):
                    path.append((d*sin(a+shift),7-d*cos(a+shift),z+dz+6*sin(i),r))
                fig.tube(path,"302023" if i%2 else hair,8,ink=streaks)
        fig.tube([(27,-20,973,12),(13,-38,981,17),(-7,-54,969,18),(-15,-59,950,11),
                  (-12,-61,931,7),(-21,-66,920,2)],"382429",9,ink=streaks)
