"""blender -b -P scripts/blender/podium.py [-- --preview]"""
import sys
from math import cos, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Part, export, material, preview, reset, studio

reset()
deck = material('deck', 'e1e5ee', .22, .12)
edge = material('edge', 'a7b6d6', .27, .35)
navy = material('navy', '0b214b', .32, .18)
panel = material('panel', '123366', .29, .23)
cyan = material('cyan', '00cffa', .23, glow=1.6)

turntable = Part('podium')
# One continuous turned profile. The material at a point covers the band above it.
steps = 96
profile = [
    (3.505,-.5,navy), (3.574,-.455,navy), (3.574,-.266,panel),
    (3.546,-.246,navy), (3.531,-.246,cyan), (3.531,-.137,navy),
    (3.558,-.137,navy), (3.588,-.119,edge), (3.60,-.106,edge),
    (3.60,-.024,deck), (3.576,0,deck),
]
rings = [[(r*sin(i*tau/steps), r*cos(i*tau/steps), y) for i in range(steps)]
         for r,y,_ in profile]
turntable.loft(rings, [navy] + [m for _,_,m in profile[:-1] for _ in range(steps)] + [deck])

# Raised armour panels. The shoulders narrow where they overlap the luminous band.
for i in range(8):
    sections = []
    for j in range(-4,5):
        a = (i*12+j)*tau/steps
        top = -.269 if abs(j)==4 else -.182
        sections.append([(r*sin(a),r*cos(a),y) for r,y in [
            (3.514,-.456), (3.575,-.456), (3.598,-.435),
            (3.598,top-.015), (3.58,top), (3.514,top),
        ]])
    turntable.loft(sections, panel)
turntable.finish()
export('podium')

if '--preview' in sys.argv:
    studio(-.5)
    preview('podium',(-3.1,-11.6,2.62),(0,0,-.27),52,size=(960,440))
