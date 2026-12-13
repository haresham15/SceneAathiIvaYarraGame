"""A-pose measurements in thousandths of height, +X is the character's left."""
from math import cos, pi, sin

import bpy
import numpy as np
from mathutils import Quaternion, Vector

import common_pipeline as cp

from character_heads import front_paint, head, HEADS
from character_mesh import Figure, blend


# Shoulder, elbow, wrist, hip, knee and ankle pivots.
JOINTS = {
    "inbaraj": ((105,10,697),(198,20,604),(273,-8,506),(54,5,378),(81,-9,249),(94,14,71)),
    "maya": ((86,8,751),(165,18,654),(246,-9,554),(51,5,470),(65,-8,278),(76,12,89)),
    "easwaran": ((104,9,749),(170,21,637),(232,-6,540),(49,4,438),(63,-10,261),(69,12,69)),
}

PALETTE = {
    "inbaraj": ("ba7652","25334e","a08358"),
    "maya": ("d58960","912e40","70674f"),
    "easwaran": ("be7756","ba3740","426184"),
}


def mirror(p, s):
    return Vector((s*p[0], p[1], p[2]))


def fit_rig(rig, name):
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    points = JOINTS[name]
    for side, s in ((".L",1),(".R",-1)):
        shoulder, elbow, wrist, hip, knee, ankle = [mirror(p,s)*.00174 for p in points]
        for part, start, end in (("upper_arm", shoulder, elbow), ("forearm", elbow, wrist),
                                 ("thigh", hip, knee), ("shin", knee, ankle)):
            base, tip = bones[part+side], bones[part+side+".001"]
            base.head, base.tail = start, (start+end)*.5
            tip.head, tip.tail = (start+end)*.5, end
        # Move the pivot to the knuckles. Wrist rotation would pull the
        # fingers away from the palm during the slide and recovery poses.
        bones["hand"+side].use_connect = False
        knuckles = wrist + mirror((19,-9,-39),s)*.00174*hand_scale(name)
        for part, start, delta in (("hand",knuckles,(10,-7,-38)), ("foot",ankle,(3,-72,20-points[5][2])),
                                   ("toe",ankle+mirror((3,-72,20-points[5][2]),s)*.00174,(2,-42,-4))):
            bone = bones[part+side]
            bone.head, bone.tail = start, start+mirror(delta,s)*.00174
    if name == "maya":
        pony = bones["breast.R"]
        pony.use_connect = False
        pony.parent = bones["spine.006"]
        pony.head = Vector((0,67,968))*.00174
        pony.tail = Vector((0,130,825))*.00174
        pony.roll = 0
    bpy.ops.object.mode_set(mode="OBJECT")


def grip(rig, name):
    # The original hand tracks point down through each punch. Hinge the fingers
    # at the knuckles and let the forearm carry the palm through the strike.
    bends = {"run_chase": 2.45, "punch_combo": 2.84, "clash_block": 2.75}
    for clip in cp.CANONICAL_6_CLIPS + cp.ADDITIVE_4_CLIPS:
        angle = bends.get(clip, .18)
        action = bpy.data.actions[clip]
        channels = cp._get_channelbag(rig, action)
        for s, side in ((1,".L"),(-1,".R")):
            bone = rig.pose.bones["hand"+side]
            for curve in list(channels.fcurves):
                if curve.data_path.startswith(bone.path_from_id()):
                    channels.fcurves.remove(curve)
            local = bone.bone.matrix_local.to_quaternion().inverted()
            axis = local @ Vector((-1,-s*.57,-.1*s)).normalized()
            rotation = Quaternion(axis, angle)
            bone.rotation_mode = "QUATERNION"
            bone.rotation_quaternion = rotation
            bone.location = (0,0,0)
            for frame in action.frame_range:
                bone.keyframe_insert("rotation_quaternion",frame=frame)

    # Reuse the spare right chest joint for two bounces per stride.
    if name == "maya":
        action = bpy.data.actions["run_chase"]
        channels = cp._get_channelbag(rig, action)
        pony = rig.pose.bones["breast.R"]
        for curve in list(channels.fcurves):
            if curve.data_path.startswith(pony.path_from_id()):
                channels.fcurves.remove(curve)
        pony.rotation_mode = "QUATERNION"
        first, last = action.frame_range
        for i in range(9):
            phase = i*pi/4
            pony.rotation_quaternion = Quaternion((1,0,0), .16-.14*cos(2*phase)) @ Quaternion((0,0,1), .14*sin(phase))
            pony.keyframe_insert("rotation_quaternion", frame=first+(last-first)*i/8)


def hand_scale(name):
    return {"inbaraj": 1.12, "maya": .91, "easwaran": .96}[name]


def torso_weights(p):
    for j, z in enumerate((490,570,650,710,760,803)):
        if p.z < z:
            return blend("spine" if j == 0 else f"spine.00{j}", f"spine.00{j+1}", (p.z-z+70)/70)
    return "spine.006"


def plaid(rgb, u, v):
    a = (u*12%1 < .5)
    b = (v*8%1 < .5)
    return rgb * (1.23-.4*a-.4*b)[...,None]


def torso(f):
    name = f.name
    inba, maya = name == "inbaraj", name == "maya"
    skin, tee, pant = PALETTE[name]
    f.bone = torso_weights
    f.body([(656,44,44,6,0),(723,51,43,5,0),(760,36,36,4,0),(831,35,35,4,0),
            (854,32,33,7,0)],skin)
    if inba:
        profile = [(323,98,67,7),(317,103,69,7),(305,102,68,6),(286,99,66,6),
                   (271,94,63,7),(247,98,68,6),(222,107,77,4),(196,119,80,4),
                   (177,119,72,6),(166,98,58,8),(159,58,47,6),(154,45,42,6)]
    elif maya:
        f.body([(552,69,51,6,0),(600,64,47,6,0),(633,62,46,6,0),(682,69,48,5,0)],skin)
        f.oval((0,-41,601),(2,2,4),"8e4233",6,size=32)
        profile = [(649,67,51,6),(638,71,54,6),(606,69,53,6),(573,73,57,3),
                   (548,80,64,-1),(520,85,68,-3),(485,91,63,0),(449,100,53,6),
                   (428,93,49,6),(413,65,42,6),(402,42,38,5)]
    else:
        profile = [(840,107,82,6),(815,109,84,6),(770,104,78,6),(693,91,59,7),
                   (639,89,58,7),(562,92,61,7),(490,99,66,5),(417,110,70,5),
                   (370,116,65,6),(343,100,57,6),(319,63,49,5),(301,42,41,6)]
    cx, ground, height, *_ = HEADS[name]
    rows = [((ground-y)*1000/height,a,b,c,0) for y,a,b,c in profile]
    sample = front_paint(name)

    def shirt(rgb, u, v):
        t = (u-.5)*2*pi
        y, w = [np.interp(v*(len(profile)-1), range(len(profile)), col)
                for col in list(zip(*profile))[:2]]
        x = np.sin(t)*w*height/1000
        fade = np.clip((1.33-abs(t))*3,0,1)
        if not (maya or inba):
            rgb = plaid(rgb, u, v*2)
        else:
            rgb *= (1+.06*np.cos(13*v+2*np.sin(t))-.1*(v < .075))[...,None]
        return rgb+(sample(cx+x,y)-rgb)*fade[...,None]

    def opening(p,i,j):
        if not (inba or maya) and p.y < 0 and abs(p.x) < 36:
            p.y += 6
            if j < 2:
                p.z += (2-j)*17
    f.body(rows,tee,24,size=(512,0,512,256),ink=shirt,shape=opening)
    z, w, d, y, _ = rows[-1]
    if inba or maya:
        f.body([(z-22,w+10,d+6,y,0),(z-18,w+12,d+7,y,0),(z-13,w+7,d+3,y,0)],
               "18253c" if inba else "702334",20)
    else:
        for s in (-1,1):
            f.tube([(s*36,-30,811,5),(s*43,-45,796,12,5),(s*57,-54,763,14,5),
                    (s*71,-57,753,3)],"b5373b",7)
            f.tube([(s*34,-32,790,2),(s*24,-56,756,2),(s*1.5,-66,733,2)],"b5a898",6)
        f.oval((0,-67,726),(6,3,9),"e4dccd",8)
        f.tube([(69,-31,785,10,5),(52,-59,750,12,5),(17,-66,699,12,5),
                (-20,-61,655,12,5),(-60,-45,609,12,5),(-91,-23,580,12,5),
                (-95,17,564,12,5),(-73,55,588,12,5),(-26,70,645,12,5),
                (28,77,713,12,5),(66,60,768,12,5),(76,16,789,12,5),(68,-30,785,10,5)],
               "382d30",8)
        f.oval((-91,44,536),(28,36,50),"322831")
        f.oval((-93,54,550),(30,34,27),"493737")
    waist = {"inbaraj":454,"maya":599,"easwaran":491}[name]
    hip = JOINTS[name][3][2]
    f.bone = "spine"
    f.body([(hip-5,58,32,5,0),(hip+17,89,50,7,0),(hip+44,98,63,9,0),
            (waist-19,85 if maya else 95,61,6,0),(waist,74 if maya else 91,56,6,0)],pant)
    if maya:
        f.body([(574,84,65,6,0),(578,85,66,6,0),(602,78,59,5,0)],"584f40")
        f.oval((4,-57,587),(5,3,5),"b79874",7,size=32)
        for s in (-1,1):
            f.tube([(s*39,-47,572,4),(s*37,-44,601,4)],"776950",6,size=32)


def limb_weights(part, next_part, side, start, joint, end, parent, tip):
    def weights(p):
        a = (p-start).dot(joint-start)/(joint-start).length_squared
        b = (p-joint).dot(end-joint)/(end-joint).length_squared
        if a < .23:
            return blend(parent,part+side,(a+.15)/.38)
        if a < .75:
            return blend(part+side,part+side+".001",(a-.35)/.3)
        if b < .32:
            return blend(part+side+".001",next_part+side,(b+.19)/.38)
        if b < .76 or tip == "hand":
            return blend(next_part+side,next_part+side+".001",(b-.34)/.32)
        return blend(next_part+side+".001",tip+side,(b-.79)/.31)
    return weights


def arm(f, s, side):
    name = f.name
    inba, maya = name == "inbaraj", name == "maya"
    skin, tee, _ = PALETTE[name]
    a,b,c = [mirror(p,s) for p in JOINTS[name][:3]]
    f.bone = limb_weights("upper_arm","forearm",side,a,b,c,"spine.003","hand")
    def path(points):
        return [(*(a.lerp(b,t) if t <= 1 else b.lerp(c,t-1)), r) for t,r in points]

    girth = 1 if inba else .79 if maya else .84
    f.tube(path([(t,r*girth) for t,r in [(.35,31),(.58,36),(.8,33),(.94,27),(1,26),
                (1.08,29),(1.29,32),(1.47,30),(1.74,23),(1.97,18),(2.06,18)]]),skin,12)
    if maya or inba:
        end = .58 if inba else .51
        f.tube(path([(t,r*girth) for t,r in [(-.28,24),(-.18,40),(.04,49),(.27,44),
                    (end-.08,42),(end-.045,43),(end-.011,41)]]),tee,12)
        f.tube(path([(end-.052,44*girth),(end+.004,45*girth)]),"172039" if inba else "641c32",12)
    else:
        f.tube(path([(-.25,18),(-.15,34),(.07,40),(.42,34),(.77,31),(.81,35),
                     (.87,30),(.94,36),(1,34),(1.05,34),(1.11,32),(1.17,31)]),tee,12,ink=plaid)
        f.tube(path([(1.04,39),(1.09,41),(1.24,38),(1.26,33)]),"a7363f",12,ink=plaid)
    if inba and s == 1:
        f.tube(path([(1.79,23),(1.81,26),(1.96,23),(1.98,20)]),"3b3631",12)
        center = b.lerp(c,.88)
        f.oval(center+Vector((0,-21,0)),(17,7,16),"211f22")
        f.oval(center+Vector((0,-27,0)),(13,3,12),"908471")
    if maya and s == -1:
        for i in range(10):
            t = i*pi/5
            f.oval(b.lerp(c,.91)+Vector((14*cos(t),19*sin(t),-12*cos(t))),
                   (6,6,6),"cf3c24" if i%3 else "f07a39",6,size=32)

    f.bone = "forearm"+side+".001"
    def hand_point(x,y,z,r):
        return (*tuple(c+mirror((x,y,z*1.36),s)*hand_scale(name)), r*hand_scale(name))
    f.tube([hand_point(*row) for row in [(-6,0,6,15),(9,-4,-12,20),(18,-6,-25,19),(22,-6,-32,13)]],skin,10)
    # Keep the roots anchored even while the fingers curl.
    f.bone = lambda p: "forearm"+side+".001" if p.z > c.z-40*hand_scale(name) else "hand"+side
    for i, length in enumerate((28,34,32,25)):
        x = 10+7*i
        f.tube([hand_point(x,-12+i*4,-29+i,6),hand_point(x+8,-13+i*4,-41+i,5.5),
                hand_point(x+5,-20+i*4,-28-length,4.5)],skin,6,size=32)
    f.bone = "forearm"+side+".001"
    f.tube([hand_point(2,-12,-10,9),hand_point(-4,-19,-25,7),hand_point(-4,-21,-37,5)],skin,7,size=32)


def leg(f, s, side):
    name = f.name
    inba, maya = name == "inbaraj", name == "maya"
    skin, _, pant = PALETTE[name]
    a,b,c = [mirror(p,s) for p in JOINTS[name][3:]]
    f.bone = limb_weights("thigh","shin",side,a,b,c,"spine","foot")
    def profile(rows):
        rings = []
        for z,rx,ry in rows:
            p,q = (a,b) if z >= b.z else (b,c)
            center = p.lerp(q, max(0,(z-p.z)/(q.z-p.z)))
            rings.append((z,rx,ry,center.y,center.x))
        return rings

    def folds(rgb,u,v):
        crease = (v*6 + .27*np.sin(10*u+v*23))%1
        shade = 1 - .16*(crease < .12) + .07*(crease > .86) - .23*(abs(u-.25)<.009)
        return rgb*shade[...,None]

    if inba:
        f.body(profile([(52,20,21),(83,20,24),(116,22,24),(167,33,38),(201,38,40),
                        (223,36,38),(244,32,35),(262,34,36),(288,39,42)]),skin,12)
        rows = [(254,50,55),(262,53,57),(271,51,55),(310,53,60),(355,55,64),(401,52,59),(423,40,48)]
    elif maya:
        rows = [(117,23,25),(133,27,29),(149,39,41),(157,36,39),(179,41,43),(225,39,43),
                (252,35,39),(270,40,42),(285,39,41),(295,36,39),(312,42,44),(364,48,51),
                (408,52,57),(470,54,65),(510,53,64),(545,45,56)]
        f.body(profile([(106,22,24),(111,24,26),(134,25,27)]),"504a3b",12)
        f.body(profile([(65,17,20),(122,18,21)]),skin,12)
    else:
        rows = [(55,47,51),(68,49,52),(77,45,48),(88,51,53),(104,47,49),(141,49,52),
                (192,47,50),(222,43,46),(247,44,46),(261,40,45),(274,45,48),(299,44,49),
                (343,45,52),(410,48,56),(452,49,61),(474,44,52)]
    f.body(profile(rows),pant,14,size=(0 if s==1 else 256,256,256,256),ink=folds)
    if inba or maya:
        z = 327 if inba else 383
        x = 111 if inba else 100
        f.body([(z-44,12,32,0,s*x),(z-38,18,40,0,s*x),(z+28,15,43,0,s*(x-4)),
                (z+32,12,32,0,s*(x-6))],"957349" if inba else "625841",8)
        f.body([(z+12,14,42,0,s*(x+7)),(z+19,16,46,0,s*(x+6)),(z+41,14,41,0,s*(x+3))],pant,8)
        f.body([(a.z-7,24,7,66,s*50),(a.z+1,33,10,69,s*50),
                (a.z+39,34,10,69,s*50),(a.z+45,32,9,69,s*50)],pant,8)
        f.body([(a.z+32,34,9,74,s*50),(a.z+47,34,9,74,s*50)],
               "896a45" if inba else "534c3a",8)
    f.bone = "foot"+side
    x = c.x
    sole = "332c2b" if inba else "f5e5cb"
    f.body([(0,39,83,-29,x),(6,43,87,-29,x),(16,43,87,-29,x),(20,41,84,-29,x)],sole,16)
    if inba:
        f.body([(16,38,72,-20,x),(31,39,73,-20,x),(48,30,52,-2,x),(72,21,25,12,x)],skin,12)
        for i in range(5):
            f.oval((x+s*(i*14-27),-95+i*3,26),(9-i*.8,16-i,9-i*.6),skin,7,size=32)
        f.tube([(x-37,-43,17,7),(x-27,-51,40,9),(x,-63,48,9),
                (x+28,-50,39,9),(x+37,-43,17,7)],"3c3935",8)
    else:
        upper = "efe0c6" if maya else "2b2628"
        f.body([(17,41,84,-29,x),(32,42,84,-29,x),(46,38,73,-23,x),
                (61,34,53,-5,x),(82,29,35,9,x),(87,26,31,10,x)],upper,14)
        f.oval((x,-88,32),(36,28,17),"ed8065" if maya else "eee2d0",10)
        if maya:
            f.oval((x,37,43),(30,15,21),"d35746",8)
        for i in range(4):
            y, z = -77+i*12, 49+i*6
            f.tube([(x-19,y,z-4,2.6),(x,y-3,z+2,3),(x+19,y,z-4,2.6)],
                   "b34132" if maya else "f2dfbe",6,size=32)


def assemble(name, rig):
    f = Figure(name)
    head(f, PALETTE[name][0])
    torso(f)
    for s, side in ((1,".L"),(-1,".R")):
        arm(f,s,side)
        leg(f,s,side)
    return f.finish(rig)
