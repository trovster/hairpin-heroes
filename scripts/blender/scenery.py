"""Run /opt/homebrew/bin/blender -b -P scripts/blender/scenery.py
Append -- --sheet to render the catalogue after building and checking all assets.
Dimensions are in game coordinates throughout, X right, Y up, Z towards viewer.
"""
import json
import math
import random
import sys
from pathlib import Path
from struct import pack, unpack_from, iter_unpack

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/assets/models/brand'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'

NAVY, SKY, IVORY, YELLOW, RED, BLUE = '091738 00d3dc fff8e3 ffda15 fc281f 2460cb'.split()
STEEL, DARK, GLASS, LIGHT = '8296ab 243554 25517a 8deafa'.split()
WHITE = 'fffefa'


def linear(hexcode):
    def channel(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(channel(i / 255) for i in bytes.fromhex(hexcode)) + (1.,)


def material(name, colour=None):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = .8
    if colour:
        bsdf.inputs['Base Color'].default_value = linear(colour)
    else:
        attr = mat.node_tree.nodes.new('ShaderNodeVertexColor')
        attr.layer_name = 'COLOR_0'
        mat.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


paint = material('scenery')
models = {}
faces = []
# Local +Z can be turned to any of the four elevations of a building.
side = 0


def turn(p):
    x, y, z = p
    return ((x, y, z), (z, y, -x), (-x, y, -z), (-z, y, x))[side]


def face(points, colour, outward):
    points = list(points)
    a, b, c = map(Vector, points[:3])
    if (b-a).cross(c-a).dot(Vector(outward)) < 0:
        points.reverse()
    faces.append(([turn(p) for p in points], colour))


def rect(x, z, w, d, cut=0):
    l, r, b, f = x-w/2, x+w/2, z-d/2, z+d/2
    if cut:
        return [(l+cut,b), (r-cut,b), (r,b+cut), (r,f-cut),
                (r-cut,f), (l+cut,f), (l,f-cut), (l,b+cut)]
    return [(l,b), (r,b), (r,f), (l,f)]


def ring(x, z, rx, rz, n, phase=0):
    return [(x+rx*math.cos(t), z+rz*math.sin(t))
            for t in (phase+i*math.tau/n for i in range(n))]


def loft(levels, colours, bottom=True, top=True):
    """Connect convex horizontal outlines. A colour list within a band varies its facets."""
    rings = [[(x,y,z) for x,z in outline] for y,outline in levels]
    for a,b,col in zip(rings[:-1], rings[1:], colours, strict=True):
        for i,p in enumerate(a):
            q = a[(i+1) % len(a)]
            pts = [p,q,b[(i+1) % len(b)],b[i]] if len(b)>1 else [p,q,b[0]]
            face(pts, col[i % len(col)] if isinstance(col,list) else col,
                 (q[2]-p[2],0,p[0]-q[0]))
    if bottom:
        face(rings[0], bottom if isinstance(bottom,str) else colours[0], (0,-1,0))
    if top and len(rings[-1])>2:
        face(rings[-1], top if isinstance(top,str) else colours[-1], (0,1,0))


def box(x,y,z,w,h,d,col,cut=0,base=True,lid=True):
    outline = rect(x,z,w,d,cut)
    loft([(y,outline),(y+h,outline)], [col], base, lid)


def bevel(x,y,z,w,h,d,col,b=.07,base=True):
    outer = rect(x,z,w,d,b*1.4)
    inner = rect(x,z,w-2*b,d-2*b,b*.7)
    loft([(y,outer),(y+h-b,outer),(y+h,inner)], [col,col], base)


def panel(x,y,z,w,h,col):
    face([(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y+h,z),(x-w/2,y+h,z)],col,(0,0,1))


def disc(x,y,z,r,col,n=12):
    face([(u,v,z) for u,v in ring(x,y,r,r,n)],col,(0,0,1))


def build(name, limit, expected):
    """Finish one flat-shaded mesh, fitting the full depth including projections."""
    verts, polygons = [], []
    for pts,_ in faces:
        polygons.append(list(range(len(verts),len(verts)+len(pts))))
        verts.extend((x,-z,y) for x,y,z in pts)
    # Centre the ground projection including eaves. The lamp pivots at its foot.
    left,back,low = map(min,zip(*verts))
    right,front,_ = map(max,zip(*verts))
    depth = expected[2] or front-back
    pivot = 0 if name=='street-lamp' else (front+back)/2
    verts = [(x-(left+right)/2,(z-pivot)*depth/(front-back),y-low) for x,z,y in verts]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], polygons)
    mesh.materials.append(paint)
    mesh.update()
    attr = mesh.color_attributes.new(name='COLOR_0',type='FLOAT_COLOR',domain='CORNER')
    for poly,(_,col) in zip(mesh.polygons,faces):
        poly.use_smooth = False
        for i in poly.loop_indices:
            attr.data[i].color = linear(col)
    faces.clear()
    obj = bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    models[name] = (obj,limit,expected)


def pine(autumn):
    trunk = '99482a'
    loft([(0,ring(0,0,.41,.41,8)),(2,ring(0,0,.29,.29,8))],[trunk],True,False)
    colours = (['b34214','f56614','ff9120','ffb619','ffda15'] if autumn else
               ['325616','508711','72b009','91c80e','acd917'])
    for i,(y,r,tip) in enumerate([(1,1.6,3.96),(2.13,1.32,4.79),(3.38,1.11,5.5)]):
        def layer(h,s):
            return h,ring(0,0,r*s,r*s,8)
        levels = [layer(y,.79),layer(y+.19,1),layer(y+.38,.96),
                  layer(y+(tip-y)*.56,.54),(tip,[(0,0)])]
        loft(levels,[colours[0],colours[i+1],colours[i+2],
                     [colours[i+2],colours[i+2],colours[min(i+3,4)]]],colours[0])
    build('pine-autumn' if autumn else 'pine',260,(3.2,5.5,3.2))


def crown(x,z,y,rx,ry,rz,colours,n=8):
    levels = [(y+ry*h,ring(x,z,rx*s,rz*s,n,phase)) for h,s,phase in
              [(-1,.36,0),(-.65,.81,.19),(0,1,0),(.63,.82,.22),(.92,.47,0)]]
    loft(levels,colours,colours[0],colours[-1])


pine(False)
pine(True)
bevel(0,0,0,1.86,.73,1.86,'cf643e',.14)
box(0,.61,0,2,.2,2,IVORY,.16)
box(0,.81,0,1.69,.02,1.69,'67332c',.12,False)
box(0,.81,0,.5,1.7,.52,'944429',.1)
crown(0,0,2.94,1.55,1.56/.92,1.55,['28762c','4ba71a','78c81c','a6dc21'],10)
build('tree-round',400,(3.1,4.5,None))


def mound(x,z,w,d,h,colours,n=6):
    loft([(0,ring(x,z,w*.43,d*.43,n)),(.32*h,ring(x,z,w/2,d/2,n)),
          (.81*h,ring(x,z,w*.34,d*.335,n,.23)),
          (h,ring(x,z,w*.19,d*.18,n,.1))],
         colours,False,colours[-1])


mound(-.17,-.07,1.26,1.08,1.05,['387c12','69b819','a0da22'])
mound(.39,.1,.82,.8,.69,['388510','84c421','b8e32d'])
build('bush',90,(1.6,1.05,None))
def sandstone(x,z,w,d,h,shift,n):
    # Broken planes and a slanting cap, with the broadest face near the ground.
    base = ring(x,z,w*.46,d*.46,n)
    middle = ring(x,z,w/2,d/2,n)
    cap = ring(x+shift,z,w*.31,d*.34,n,.33)
    left = min(px for px,pz in cap)
    lid = [(px,h*(1-.20*(px-left)/w),pz) for px,pz in cap]
    foot = [(px,0,pz) for px,pz in base]
    belt = [(px,h*.38,pz) for px,pz in middle]
    for i in range(n):
        j = (i+1)%n
        normal = (middle[j][1]-middle[i][1],0,middle[i][0]-middle[j][0])
        face([foot[i],foot[j],belt[j],belt[i]],'bc6745',normal)
        face([belt[i],belt[j],lid[j],lid[i]],['df8958','ea985e','e58d58'][i%3],normal)
    face(lid,'ffc781',(0,1,0))


sandstone(-.38,-.08,1.64,1.69,1.48,.12,6)
sandstone(.59,.04,1.22,1.25,.91,-.14,5)
sandstone(-.14,.62,.96,.85,.54,.04,5)
build('rock',90,(2.4,1.48,None))


def cloud(name,lobes):
    for x,z,w,d,h,y in lobes:
        cap = [(y+h,ring(x+w*.09,z,w*.15,d*.15,6))]
        if h<1.5:
            cap = [(y+h,[(x+w*.09,z)])]
        loft([(y,ring(x,z,w*.28,d*.31,6)),(y+h*.34,ring(x,z,w/2,d/2,6)),
              (y+h*.72,ring(x+w*.05,z,w*.315,d*.33,6,.23)),
              *cap],
             ['91b9cf',['f9dfbb',IVORY,'f5dcbd'],IVORY],'78aac9',WHITE)
    build(name,160,(12,None,None))


cloud('cloud-a',[(-3.6,0,4.8,3.6,1.52,.18),(-.6,0,6.9,5,4.52,0),
                 (3.15,0,5.7,3.6,2.26,.13)])
cloud('cloud-b',[(-3.8,0,4.4,3,1.28,.28),(-1.48,0,6.2,4.8,2.87,.06),
                 (1.64,0,5.28,5.1,3.84,0),(4.12,0,3.76,2.9,1.37,.32)])


def window(x,y,z,w,h,mullion=False):
    panel(x,y,z,w,h,DARK)
    panel(x,y+.09,z+.014,w-.17,h-.2,GLASS)
    panel(x,y+h*.56,z+.024,w-.17,h*.44-.11,'53bdeb')
    panel(x,y-.04,z+.04,w+.1,.13,'c5d6de')
    if mullion:
        panel(x,y+.06,z+.046,.095,h-.12,IVORY)


def entrance(x,z,w=1.3):
    panel(x,.14,z,w,2.6,NAVY)
    panel(x,.34,z+.02,w-.21,2.22,GLASS)
    panel(x,2.05,z+.03,w-.21,.51,SKY)
    panel(x-w*.28,1.08,z+.04,.085,.49,YELLOW)
    box(x,0,z+.1,w+.32,.16,.44,'bac4cb',.07)


def roof(h,col):
    box(0,h,0,6.6,.32,6.6,col,.17)
    box(0,h+.32,0,6.11,.025,6.11,'667689',.13,False)
    for i in [-1,1]:
        box(0,h+.32,i*3.14,6.36,.25,.28,col,0,False)
        box(i*3.14,h+.32,0,.28,.25,6,col,0,False)
    bevel(.98,h+.34,-.67,2.05,.86,1.53,'cedde2',.09,False)
    panel(.98,h+.47,.105,1.6,.52,STEEL)
    for i in range(3):
        panel(.98,h+.54+i*.15,.12,1.42,.067,DARK)
    disc_top = ring(.98,-.67,.54,.54,10)
    face([(x,h+1.21,z) for x,z in disc_top],DARK,(0,1,0))
    for i in [-1,0,1]:
        box(.98+i*.25,h+1.21,-.67,.07,.035,.95,STEEL,0,False)


def shop(label,col):
    global side
    box(0,0,0,6.24,4.44,6.24,IVORY,.18)
    box(0,0,0,6.34,.42,6.34,col,.21,False)
    roof(4.4,col)
    for side in (1,2,3):
        for x in (-1.91,0,1.91):
            window(x,.97,3.13,1.51,1.94,True)
        panel(0,3.5,3.13,5.87,.23,col)
    side = 0
    # The front canopy projects beyond the parapet.
    window(-.95,.63,3.18,3.68,2.04,True)
    entrance(1.94,3.18)
    box(-.05,3.34,3.18,4.41,.91,.21,col,.06)
    panel(-.05,3.45,3.29,4.16,.69,IVORY)
    for i in range(11):
        a = -3.025+i*.55
        b = a+.55
        c = col if i%2==0 else WHITE
        face([(a,3.21,3.1),(b,3.21,3.1),(b,2.85,4.08),(a,2.85,4.08)],c,(0,1,0))
        face([(a,2.85,4.08),(b,2.85,4.08),(b,2.63,4.08),
              (b-.08,2.55,4.08),(a+.08,2.55,4.08),(a,2.63,4.08)],c,(0,0,1))
    for x in [-3.025,3.025]:
        face([(x,3.21,3.1),(x,2.85,4.08),(x,2.63,4.08),(x,2.63,3.1)],col,(x,0,0))
    build('shop-'+label,700,(6.6,5.645,6.6))


def flats(label,col):
    global side
    box(0,0,0,6.06,10.32,6.06,IVORY,.19)
    box(0,0,0,6.18,.59,6.18,col,.2,False)
    roof(10.28,col)
    for side in range(4):
        for row,y in enumerate([.79,3.24,5.64,8.04]):
            for x in (-1.9,0,1.9):
                if row==0 and x==0 and side==0:
                    entrance(x,3.11)
                else:
                    window(x,y,3.1,1.37,1.74)
            if row and side%2==0:
                box(0,y-.19,3.34,4.63,.2,.74,'cedbe3')
                box(0,y,3.64,4.58,.58,.14,col)
                for x in [-2.22,2.22]:
                    box(x,y,3.33,.14,.58,.5,col,0,False,False)
                panel(0,y+.41,3.72,4.58,.08,IVORY)
    side = 0
    build('flats-'+label,900,(6.6,11.525,6.6))


def tower():
    global side
    teal = '00a9b6'
    box(0,0,0,6.6,.52,6.6,DARK,.33)
    box(0,.52,0,6.25,10.83,6.25,IVORY,.28)
    box(0,10.98,0,6.54,.42,6.54,teal,.3)
    box(0,11.4,0,5.22,1.66,5.22,IVORY,.23)
    bevel(0,12.9,0,5.51,.35,5.51,SKY)
    bevel(0,13.25,0,3.68,.75,3.68,teal,.2)
    for side in range(4):
        for i in range(6):
            y = .6+i*1.72
            panel(0,y,3.14,5.68,1.5,teal)
            panel(0,y+.14,3.15,5.68,1.36,'1179a1')
            panel(0,y+.8,3.16,5.68,.7,'22cee0')
        for x in [-1.7,-.57,.57,1.7]:
            panel(x,.59,3.18,.12,10.32,IVORY)
        panel(0,11.56,2.62,4.74,1.24,GLASS)
        panel(0,12.15,2.64,4.74,.65,SKY)
    side = 0
    entrance(0,3.31,1.92)
    box(0,2.7,3.39,2.84,.26,1.04,teal,.12)
    build('tower-teal',700,(6.6,14,6.6))


for label,colour in [('red',RED),('blue',BLUE),('yellow',YELLOW)]:
    shop(label,colour)
    if label!='yellow':
        flats(label,colour)
tower()


def grandstand():
    rng = random.Random(53)
    for x in (-3.46,3.46):
        for z in (-2.66,1.68):
            box(x,0,z,.23,5.45+.1*z,.24,DARK)
        box(x,0,-.12,.42,.64,5.62,'a6b6c6')
    for row in range(5):
        z = 2.1-row*1.05
        y = .54+.55*row
        box(0,0,z,6.93,y,1.05,'b8c9d4',0,False)
        panel(0,y-.17,z+.534,6.9,.15,STEEL)
        for j in range(10):
            x = (j-4.5)*.61 + (-.13 if j<5 else .13) + rng.uniform(-.06,.06)
            h = rng.uniform(.37,.55)
            shirt = rng.choice([RED,BLUE,YELLOW,IVORY,RED,'ff9132',SKY,NAVY])
            skin = rng.choice(['ffbe83','ffdc9f','bc653d','8b482e'])
            box(x,y,z,.48,h,.44,shirt,0,False)
            box(x,y+h,z,.34,.32,.34,skin,0,False)
            if rng.random()<.42:
                box(x,y+h+.29,z+.05,.39,.11,.46,rng.choice([RED,NAVY,YELLOW]),0,False)
    for i in (-1,1):
        # Concrete side cheeks slope up with the bleachers.
        x = i*3.61
        face([(x,.62,2.61),(x,3.3,-2.6),(x,.62,-2.6)],'93a9be',(i,0,0))
        face([(x+i*.012,.62,2.61),(x+i*.012,3.3,-2.6),(x+i*.012,3.11,-2.6),(x+i*.012,.43,2.61)],RED,(i,0,0))
        face([(x,.62,2.61),(x,3.3,-2.6),(x-.33*i,3.3,-2.6),
              (x-.33*i,.62,2.61)],'dce3e9',(0,1,0))
        face([(x,.62,-2.6),(x,3.3,-2.6),(x-.33*i,3.3,-2.6),
              (x-.33*i,.62,-2.6)],STEEL,(0,0,-1))

    def plane(t,inset=0):
        return [(x,5.36+.10*z+t,z) for x,z in rect(0,0,7.6-2*inset,6-2*inset,.16)]
    a,b,ridge = plane(0),plane(.25),plane(.35,.10)
    face(a,'bd1723',(0,-1,0))
    face(ridge,RED,(0,1,0))
    for i,p in enumerate(a):
        q = a[i-1]
        face([p,q,b[i-1],b[i]],RED,(p[2]-q[2],0,q[0]-p[0]))
        face([b[i],b[i-1],ridge[i-1],ridge[i]],RED,(0,1,0))
    panel(0,5.69,3.01,6.94,.075,IVORY)
    build('grandstand',1400,(7.6,6,6))


def tyre(x,y,z,r,h,col,n=12):
    # Open centre with a recessed, dark inner wall.
    rings = [[(u,y+v*h,w) for u,w in ring(x,z,r*s,r*s,n)]
             for s,v in [(1,0),(1,.79),(.91,1),(.54,1),(.54,0)]]
    for k,(a,b) in enumerate(zip(rings,rings[1:])):
        for i,p in enumerate(a):
            q = a[i-1]
            normal = (0,1,0) if k==2 else (p[0]-x,0,p[2]-z)
            face([q,p,b[i],b[i-1]],col if k<3 else '191e2b',
                 -Vector(normal) if k==3 else normal)


def bale(x,y,z):
    box(x,y,z,1.29,.92,1.22,'ffb322',.13,True,'ffda4a')
    for dx in [-.37,.37]:
        # Twine runs across the lid and down both faces.
        u = x+dx
        for dz in [-.616,.616]:
            face([(u-.049,y,z+dz),(u+.049,y,z+dz),(u+.049,y+.93,z+dz),
                  (u-.049,y+.93,z+dz)],'aa5421',(0,0,dz))
        face([(u+a,y+.93,z+b) for a,b in rect(0,0,.098,1.232)],'aa5421',(0,1,0))
    for offset,dy,length in [(-.08,.21,.29),(.03,.38,.42),(-.03,.71,.18)]:
        panel(x+offset,y+dy,z+.615,length,.05,'ffd354')


def marquee():
    global side
    for side in range(4):
        box(-2.8,0,2.8,.15,3.215,.15,IVORY)
        box(-2.8,0,2.8,.32,.23,.32,NAVY)
        for i in range(8):
            a = -3+i*.75
            b = a+.75
            c = RED if i%2==0 else IVORY
            face([(a,3.15,3),(b,3.15,3),(b*.15,4.73,.45),(a*.15,4.73,.45)],c,(0,1,1))
            panel((a+b)/2,2.8,3,.75,.35,c)
        # Back of the valance and roof, visible through the open sides.
        face([(-2.955,3.12,2.955),(2.955,3.12,2.955),(.45,4.67,.45),(-.45,4.67,.45)],IVORY,(0,-1,-1))
        face([(-2.955,2.8,2.955),(2.955,2.8,2.955),(2.955,3.12,2.955),(-2.955,3.12,2.955)],RED,(0,0,-1))
    side = 0
    box(0,4.66,0,.91,.18,.91,RED)
    for x,col in [(-1.19,RED),(1.4,BLUE)]:
        box(x,0,-1.29,1.76,1.21,.92,col,.075)
        box(x,1.21,-1.29,1.87,.14,1,DARK)
        for i in range(4):
            panel(x,.13+i*.27,-.82,1.54,.043,NAVY)
            panel(x,.27+i*.27,-.81,.67,.049,IVORY)
    for i in range(2):
        tyre(-1.92,i*.37,.87,.62,.37,'343748',8)
    build('marquee',500,(6,4.84,6))


grandstand()
for i,c in enumerate([RED,IVORY,'333443']):
    tyre(0,i*.49,0,.8,.49,c)
build('tyre-stack',300,(1.6,1.47,1.6))
for x in [-.655,.655]:
    bale(x,0,0)
bale(0,.93,0)
build('hay-bales',150,(2.6,1.86,1.232))
marquee()


def chevron(x,y,z,w,h,direction,col):
    for sign in [-1,1]:
        face([(x+direction*w*u,y+sign*h*v,z) for u,v in
              [(-.5,.5),(-.04,.5),(.5,0),(.04,0)]],col,(0,0,1))


def checks(y,z,n,size):
    panel(0,y,z,n*size,2*size,IVORY)
    for i in range(n):
        panel((i-(n-1)/2)*size,y+(i%2)*size,z+.006,size,size,NAVY)


def billboard():
    for x in [-2.31,2.31]:
        box(x,0,0,.33,2.29,.37,STEEL)
        box(x,0,0,.69,.33,.73,DARK,.09)
    box(0,1.77,0,7,3.23,.4,NAVY,.1)
    panel(0,1.93,.21,6.65,2.91,'152857')
    checks(4.02,.22,16,.41)
    chevron(0,2.96,.23,3.31,1.83,1,YELLOW)
    build('billboard',200,(7,5,.73))


def arrows():
    for sign,label in [(-1,'left'),(1,'right')]:
        for x in [-.74,.74]:
            box(x,0,0,.14,1,.16,STEEL)
            box(x,0,0,.31,.14,.37,DARK)
        box(0,.61,0,2.4,1.1,.21,NAVY,.044)
        panel(0,.61,.11,2.32,1.1,RED)
        for x in (-.51,.51):
            chevron(x,1.16,.12,.87,.86,sign,IVORY)
        build('arrow-'+label,100,(2.4,1.71,.37))


def lamp():
    box(0,0,0,.52,.46,.52,DARK,.08)
    box(0,.46,0,.2,5.37,.2,STEEL)
    box(0,.46,0,.22,.19,.22,YELLOW)
    box(0,5.69,.56,.21,.15,1.22,STEEL)
    box(0,5.66,1.16,.51,.34,.88,NAVY,.08)
    box(0,5.49,1.16,.48,.19,.81,'ffce49',.05,True,False)
    build('street-lamp',120,(.52,6,1.86))


def gantry():
    global side
    for x in [-4.76,4.76]:
        loft([(y,rect(x,0,.92,1.02,.09)) for y in (.31,.65,1.53,2.45,3.33,4.6)],
             [RED,IVORY,RED,IVORY,RED],False,False)
        box(x,0,0,.92,.31,1.22,NAVY,.055)
    box(0,4.6,0,10.44,1.3,1,NAVY,.09)
    for side in [0,2]:
        for sign in [-1,1]:
            for j in range(7):
                x = sign*(2.72+(j+.5)*.34)
                panel(x,4.74,.51,.34,1.02,IVORY)
                for k in range(j%2,3,2):
                    panel(x,4.74+.34*k,.52,.34,.34,NAVY)
        for x in range(-2,3):
            disc(x,5.25,.515,.36,'394668',16)
            disc(x,5.25,.53,.275,'070b16',16)
    side = 0
    build('gantry',800,(10.44,5.9,1.22))


billboard()
arrows()
lamp()
gantry()


def export(obj,path):
    """Pack Blender loop triangles directly to keep one primitive and float-linear RGB."""
    mesh = obj.data
    colours = mesh.color_attributes['COLOR_0'].data
    vertices, indices = {}, []
    for tri in mesh.loop_triangles:
        nx,ny,nz = tri.normal
        for loop in tri.loops:
            x,y,z = mesh.vertices[mesh.loops[loop].vertex_index].co
            v = (x,z,-y,nx,nz,-ny,*colours[loop].color[:3])
            indices.append(vertices.setdefault(v,len(vertices)))
    data = bytearray()
    views,accessors = [],[]

    def stream(rows,fmt,kind,component,target,bounds=False):
        start = len(data)
        for row in rows:
            data.extend(pack('<'+fmt,*row))
        views.append(dict(buffer=0,byteOffset=start,byteLength=len(data)-start,target=target))
        index = len(accessors)
        acc = dict(bufferView=index,componentType=component,count=len(rows),type=kind)
        if bounds:
            acc.update(min=list(map(min,zip(*rows))),max=list(map(max,zip(*rows))))
        accessors.append(acc)
        data.extend(bytes(-len(data)%4))
        return index

    attributes = {key:stream([v[i:i+3] for v in vertices],'3f','VEC3',5126,34962,i==0)
                  for key,i in [('POSITION',0),('NORMAL',3),('COLOR_0',6)]}
    primitive = dict(attributes=attributes,material=0,
                     indices=stream([(i,) for i in indices],'H','SCALAR',5123,34963))
    doc = dict(asset=dict(version='2.0',generator='Hairpin Heroes / Blender'),
               scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name=obj.name,mesh=0)],
               meshes=[dict(name=obj.name,primitives=[primitive])],
               materials=[dict(name=paint.name,pbrMetallicRoughness=dict(
                   baseColorFactor=[1,1,1,1],metallicFactor=0,roughnessFactor=.8))],
               buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=accessors)
    header = json.dumps(doc,separators=(',',':')).encode()
    header += b' '*(-len(header)%4)
    path.write_bytes(pack('<4sIII4s',b'glTF',2,28+len(header)+len(data),len(header),b'JSON')
                     + header + pack('<I4s',len(data),b'BIN\0') + data)


def check(path,limit,expected):
    raw = path.read_bytes()
    magic,version,size,h,kind = unpack_from('<4sIII4s',raw)
    assert (magic,version,size,kind)==(b'glTF',2,len(raw),b'JSON')
    doc = json.loads(raw[20:20+h])
    assert unpack_from('<I4s',raw,20+h)==(size-h-28,b'BIN\0')
    assert doc['nodes']==[dict(name=path.stem,mesh=0)]
    mesh, = doc['meshes']
    prim, = mesh['primitives']
    mat, = doc['materials']
    assert mat['name']=='scenery' and prim['material']==0 and 'textures' not in doc
    pbr = mat['pbrMetallicRoughness']
    assert pbr['baseColorFactor']==[1]*4 and pbr['roughnessFactor']==.8

    def read(i):
        acc = doc['accessors'][i]
        view = doc['bufferViews'][acc['bufferView']]
        offset = 28+h+view['byteOffset']
        fmt = {(5126,'VEC3'):'<fff',(5123,'SCALAR'):'<H'}[acc['componentType'],acc['type']]
        rows = list(iter_unpack(fmt,raw[offset:offset+view['byteLength']]))
        assert len(rows)==acc['count']
        return rows

    pos,norm,rgb = [read(prim['attributes'][k]) for k in ('POSITION','NORMAL','COLOR_0')]
    idx = [i for i, in read(prim['indices'])]
    assert len(pos)==len(rgb)==len(norm) and max(idx)<len(pos)
    assert all(0<=c<=1 for v in rgb for c in v)
    assert len(idx)%3==0 and len(idx)//3<limit, (path,len(idx)//3)
    for i in range(0,len(idx),3):
        a,b,c = idx[i:i+3]
        assert norm[a]==norm[b]==norm[c] and rgb[a]==rgb[b]==rgb[c]
        u,v,w = map(Vector,(pos[a],pos[b],pos[c]))
        assert (v-u).cross(w-u).dot(Vector(norm[a]))>1e-8, (path,i)
    lo,hi = list(map(min,zip(*pos))),list(map(max,zip(*pos)))
    assert lo[1]==0 and abs(lo[0]+hi[0])<1e-5
    if path.stem=='street-lamp':
        assert abs(hi[2]-1.6)<1e-5 and abs(lo[2]+.26)<1e-5
    else:
        assert abs(lo[2]+hi[2])<1e-5
    dims = [round(b-a,4) for a,b in zip(lo,hi)]
    assert all(b is None or abs(a-b)<1e-4 for a,b in zip(dims,expected)),(path,dims)
    if path.stem=='gantry':
        for sign in [-1,1]:
            for cx in range(-2,3):
                rim = [(x,y) for (x,y,z),n in zip(pos,norm) if abs(z-sign*.53)<1e-5
                       and abs(x-cx)<.3 and n[2]*sign>.99]
                rim = set(rim)
                assert len(rim)==16 and all(abs(math.hypot(x-cx,y-5.25)-.275)<1e-5
                                            for x,y in rim)
        assert all(abs(x)>=4.29999 for x,y,z in pos if y<4.59999)
    print(f'{path.stem:16} {len(idx)//3:4} {dims}')


assert len(models)==22
for name,(obj,limit,expected) in models.items():
    path = OUT / (name+'.glb')
    export(obj,path)
    check(path,limit,expected)


def sheet():
    """One orthographic studio render. Fit each asset separately so small parts are legible."""
    rows = [
        'pine pine-autumn tree-round bush rock',
        'cloud-a cloud-b tyre-stack hay-bales street-lamp',
        'shop-red shop-blue shop-yellow marquee',
        'flats-red flats-blue tower-teal grandstand',
        'arrow-left arrow-right billboard gantry',
    ]
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 3
    scene.render.resolution_x = 2000
    scene.render.resolution_y = 1840
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = -.14
    scene.world = bpy.data.worlds.new('Daylight')
    if bpy.app.version < (5, 0, 0):
        scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes.get('Background')
    sky.inputs[0].default_value = (.48,.73,1,1)
    sky.inputs[1].default_value = .73
    bpy.ops.object.light_add(type='SUN')
    sun = bpy.context.object
    sun.rotation_euler = Vector((.84,.48,-1.45)).to_track_quat('-Z','Y').to_euler()
    sun.data.energy = 2.7
    sun.data.color = (1,.84,.65)
    sun.data.angle = .24
    bpy.ops.mesh.primitive_plane_add(size=180)
    bpy.context.object.data.materials.append(material('backdrop','81c5d5'))
    angle = math.radians(29)
    s,c = math.sin(angle),math.cos(angle)
    bpy.ops.object.camera_add(location=(0,-65*c,65*s),rotation=(math.pi/2-angle,0,0))
    cam = scene.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 40
    ink = material('labels',NAVY)
    for j,row in enumerate(rows):
        names = row.split()
        width = 40/len(names)
        for i,name in enumerate(names):
            obj = models[name][0]
            degrees = -22 if j==4 else -32
            if name.startswith('cloud'):
                degrees = -15
                obj.visible_shadow = False
            obj.rotation_euler.z = math.radians(degrees)
            rotation = obj.rotation_euler.to_matrix()
            pts = [rotation @ v.co for v in obj.data.vertices]
            xs,ys = zip(*[(x,y*s+z*c) for x,y,z in pts])
            factor = min((width-1.24)/(max(xs)-min(xs)),5.51/(max(ys)-min(ys)))
            obj.scale = (factor,)*3
            u,v = (i+.5)*width-20,(2-j)*7.36
            obj.location = (u-factor*(max(xs)+min(xs))/2,
                            (v+.43-factor*(max(ys)+min(ys))/2)/s,0)
            bpy.ops.object.text_add(location=cam.matrix_world @ Vector((u,v-2.99,-12)),
                                    rotation=cam.rotation_euler)
            label = bpy.context.object
            label.visible_shadow = False
            label.data.body = name
            label.data.align_x = label.data.align_y = 'CENTER'
            label.data.size = .48
            label.data.materials.append(ink)
    folder = ROOT/'.ai/renders'
    folder.mkdir(parents=True,exist_ok=True)
    scene.render.filepath = str(folder/'scenery.png')
    bpy.ops.render.render(write_still=True)


if '--sheet' in sys.argv:
    sheet()
