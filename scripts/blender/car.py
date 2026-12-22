"""blender -b -P scripts/blender/car.py [-- --preview]"""
import sys
from math import asin, cos, pi, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Part, export, material, preview, reset, studio

reset()
paint = material('paint', 'fc281f')
stripe = material('stripe', 'fff0cf')
tyre = material('tyre', '2b2b33', .63)
rim = material('rim', '3c3f4a', .32, .42)
dark = material('dark', '23252e', .45, .18)
visor = material('visor', '0d1630', .115, .26)

AXLE = 1.14
HEAD = (0, .167, 1.12)


def wheel(side, front):
    r, width = (.455, .43) if front else (.495, .50)
    x, z = side * (1.1-width/2), -AXLE if front else AXLE
    name = 'wheel' + ('F' if front else 'B') + ('L' if side < 0 else 'R')
    w = Part(name, (x,z,r))
    # Radial cross-section, inner hub through slick shoulders to the recessed outer dish.
    # Each material belongs to the band leading into that station.
    profile = [
        (-.69,.36,dark), (-.89,.57,dark), (-1,.64,rim),
        (-1,.81,tyre), (-.90,.93,tyre), (-.68,1,tyre),
        (-.018,1,tyre), (0,.991,tyre), (.018,1,tyre), (.68,1,tyre),
        (.90,.93,tyre), (1,.81,tyre), (1,.665,tyre), (.97,.64,tyre),
        (.98,.61,rim), (.92,.58,rim), (.64,.55,dark), (.59,.49,rim),
        (.59,.30,dark), (.72,.22,rim), (.92,.19,rim), (.96,.16,rim),
    ]
    n = 20
    rings = [[(x+side*u*width/2, z+r*v*sin(i*tau/n), r+r*v*cos(i*tau/n))
              for i in range(n)] for u,v,_ in profile]
    w.loft(rings, [dark] + [m for _,_,m in profile[1:] for _ in range(n)] + [rim])
    # Five broad spokes recessed behind the outer lip.
    for i in range(5):
        a = tau*i/5
        w.across(x+side*width*.285, x+side*width*.355,
                 [(z+r*v*sin(a+b), r+r*v*cos(a+b))
                  for v,b in [(.20,-.39),(.54,-.105),(.54,.105),(.20,.39)]], rim)
    w.finish()


def helmet():
    h = Part('helmet', HEAD)
    # The shield projects 26 mm forward of the shell. Centre the pivot on both.
    s, y = HEAD[1]+.013, HEAD[2]
    # Redistribute the longitudes on each latitude for a constant-width racing stripe.
    rings, colors = [], [paint]
    for j,(height,rx,rz,shift) in enumerate([
        (-.405,.286,.326,-.026), (-.355,.368,.391,-.03),
        (-.223,.424,.445,-.015), (-.042,.45,.46,0),
        (.103,.438,.447,.006), (.22,.384,.403,.015),
        (.322,.293,.311,.019), (.387,.166,.176,.021),
        (.405,.096,.112,.021),
    ]):
        cut = asin(.095/rx)
        arc = [cut+(pi-2*cut)*i/9 for i in range(10)]
        angles = [0] + arc + [pi] + [pi+a for a in arc]
        rings.append([(rx*sin(a), s+shift-rz*cos(a), y+height) for a in angles])
        if j:
            colors.extend(stripe if i in (10,11) or (i in (0,21) and j>=4)
                          else paint for i in range(22))
    h.loft(rings, colors+[stripe])
    # The visor and its gasket are a single outward-facing skin. Its edges
    # tuck inside the shell, leaving the view clear from the driver's eye.
    points, faces, colors = [], [], []
    for row, (level,rx,rz,shift,arc,depth) in enumerate([
        (-.226,.424,.445,-.015,1.01,-.013),
        (-.190,.430,.449,-.014,1.00, .023),
        (-.158,.436,.453,-.010,1.15, .023),
        (-.055,.450,.460, .000,1.23, .023),
        ( .064,.444,.454, .004,1.26, .023),
        ( .090,.440,.450, .006,1.18, .023),
        ( .121,.429,.441, .007,1.18,-.013),
    ]):
        for i in range(-7,8):
            edge = abs(i)==7
            a = (arc+.093)*i/7 if edge else arc*i/6
            d = -.013 if edge else depth
            points.append(((rx+d)*sin(a), s+shift-(rz+d)*cos(a), y+level+.026*sin(a)**2))
            if row and i>-7:
                k = len(points)-1
                faces.append((k-16,k-1,k,k-15))
                colors.append(dark if row in (1,6) or i in (-6,7) else visor)
    h.solid(points, faces, colors, closed=False)
    return h.finish()


def chassis():
    b = Part('body')

    def hull(sections, mat, bevel):
        b.loft([[(-a,s,low), (a,s,low), (c,s,high), (-c,s,high)]
                for s,a,c,low,high in sections], mat, bevel)

    # Nose, cockpit tub and gearbox. Keep the top of the nose planar between stations.
    hull([(-2.1,.205,.203,.104,.315), (-1.55,.209,.246,.178,.468),
          (-.55,.343,.384,.143,.746), (-.33,.436,.446,.124,.77),
          (.64,.453,.412,.124,.764), (1.21,.29,.271,.165,.61),
          (1.85,.225,.198,.218,.514)], paint, .016)
    b.across(-.132,.132, [(-2.086,.319),(-1.55,.469),(-.55,.747),(-.333,.771),
                           (-.26,.771),(-.26,.75),(-.55,.72),(-2.086,.289)], stripe)
    # Front aerofoil and the stepped rear flap.
    b.across(-1.015,1.015,[(-2.084,.112),(-1.658,.126),(-1.658,.246),
                            (-1.768,.246),(-2.084,.202)], paint,.012)
    hull([(-.66,.41,.38,.081,.133),(-.47,.955,.938,.081,.144),
          (.566,.946,.936,.081,.145),(.89,.529,.505,.092,.168),
          (1.86,.51,.495,.123,.264)], dark,.012)
    # Cockpit lip, high headrest and ridged engine cover.
    b.box((0,.183,.755),(.836,.856,.098), dark,.048)
    hull([(.498,.412,.331,.61,1.017),(.664,.42,.301,.60,1.064),
          (.943,.351,.19,.53,.911),(1.545,.258,.106,.48,.57)],paint,.027)
    b.box((0,.531,.925),(.48,.117,.225),dark,.035)
    b.across(-.091,.091,[(.661,1.052),(.679,1.058),(.944,.912),(1.504,.596),
                          (1.504,.55),(.669,1.01)],stripe)
    for d in (-1,1):
        b.across(d*.981,d*1.071,[(-2.10,.096),(-1.666,.103),(-1.666,.421),
                                  (-1.905,.405),(-2.10,.226)],paint,.012)
        # Box-section radiator pods with inset dark inlets.
        b.loft([[(d*inner,s,lo),(d*outer,s,lo),(d*outer,s,hi),(d*inner,s,hi)]
                for s,inner,outer,lo,hi in [
                    (-.494,.35,.816,.154,.688),(-.356,.35,.901,.146,.69),
                    (.412,.35,.881,.146,.681),(.605,.32,.729,.147,.59)]],paint,.022)
        b.box((d*.615,-.497,.42),(.328,.022,.364),dark,.01)
        b.box((d*.589,-.363,.757),(.086,.09,.172),paint,.01)
        b.box((d*.603,-.388,.88),(.273,.151,.144),paint,.019)
        b.box((d*.603,-.313,.88),(.222,.012,.103),visor,.005)
        # Upper and lower wishbones run into both hubs.
        for axle, radius, inner in [(-AXLE,.455,.175),(AXLE,.495,.212)]:
            for dy in (-.115,.084):
                for ds in (-1,1):
                    b.bar((inner*d,axle+ds*.294,radius+dy-(.108 if axle < 0 and ds < 0 and dy > 0 else .036)),
                          (.841*d,axle+ds*.045,radius+dy),.085,.062,dark,.008)
        b.bar((d*.289,-.789,.598),(d*.784,-1.157,.341),.047,.04,rim)
        # Wing pylons, diffuser vanes and full-height rear fences.
        b.across(.201*d,.286*d,[(1.33,.443),(1.523,.4),(1.914,1.087),
                                (1.744,1.087)],dark,.013)
        b.across(.922*d,1.025*d,[(1.528,0.960),(1.908,0.960),(2.1,1.063),
                                  (2.1,1.445),(1.762,1.412),(1.528,1.218)],paint,.016)
        for x in (.176,.455):
            b.across(d*x,d*(x+.033),[(1.39,.093),(1.924,.093),(1.924,.297),
                                      (1.39,.226)],dark,.006)
    b.across(-.954,.954,[(1.557,1.049),(1.985,1.070),(2.065,1.140),
                          (2.065,1.205),(1.557,1.132)],paint,.014)
    b.across(-.948,.948,[(1.773,1.182),(2.077,1.268),(2.077,1.403),
                          (1.773,1.261)],paint,.012)
    b.box((0,1.85,.392),(.378,.078,.229),dark,.022)
    b.box((0,1.895,.394),(.183,.026,.096),paint,.011)
    b.finish()


chassis()
head = helmet()
for side in (-1,1):
    for front in (True,False):
        wheel(side,front)
export('car')

if '--preview' in sys.argv:
    studio()
    preview('front',(-3.66,-6.7,1.89),(0,-.20,.71),57)
    preview('chase',(0,6.25,3.24),(0,0,.49),44)
    preview('side',(-8,0,.80),(0,0,.80),ortho=4.86,size=(960,480))
    preview('top',(0,0,8),(0,0,0),ortho=4.8,size=(600,960))
    # Cycles shades backfaces even though they are culled in glTF.
    head.hide_render = True
    preview('driver',(0,.25,1.23),(0,-2,.78),17)
