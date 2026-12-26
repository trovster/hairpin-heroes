"""One car for each stage: blender -b -P scripts/blender/car.py [-- --preview]"""
import sys
from math import asin, cos, pi, sin, tau
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Part, export, material, preview, reset, studio

AXLE = 1.14


def palette(wheels):
    """Fresh materials for each car: `reset` throws the last ones away."""
    global paint, stripe, tyre, rim, dark, visor, lamp, tail, spring
    paint = material('paint', 'fc281f')
    stripe = material('stripe', 'fff0cf')
    tyre = material('tyre', '2b2b33', .63)
    rim = material('rim', wheels, .32, .42)
    dark = material('dark', '23252e', .45, .18)
    visor = material('visor', '0d1630', .115, .26)
    lamp = material('lamp', 'fff6c4', .2)
    tail = material('tail', 'd3122a', .3)
    spring = material('spring', 'ffda15', .4)


def wheel(side, front, size, width, out=1.1, knobs=0):
    # The hub is as high as the tyre is big, knobs included.
    r, tall = size/1.07 if knobs else size, size
    x, z = side * (out-width/2), -AXLE if front else AXLE
    name = 'wheel' + ('F' if front else 'B') + ('L' if side < 0 else 'R')
    w = Part(name, (x,z,tall))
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
    rings = [[(x+side*u*width/2, z+r*v*sin(i*tau/n), tall+r*v*cos(i*tau/n))
              for i in range(n)] for u,v,_ in profile]
    w.loft(rings, [dark] + [m for _,_,m in profile[1:] for _ in range(n)] + [rim])
    # Five broad spokes recessed behind the outer lip.
    for i in range(5):
        a = tau*i/5
        w.across(x+side*width*.285, x+side*width*.355,
                 [(z+r*v*sin(a+b), tall+r*v*cos(a+b))
                  for v,b in [(.20,-.39),(.54,-.105),(.54,.105),(.20,.39)]], rim)
    # Chunky blocks in two staggered rows, wrapped over the shoulders.
    for i in range(knobs*2):
        a, way = pi*i/knobs, 1 if i%2 else -1
        w.loft([[(x+way*u*width/2, z+r*v*sin(a+b), tall+r*v*cos(a+b))
                 for v,b in [(.88,-c),(top,-c*.8),(top,c*.8),(.88,c)]]
                for u,top,c in [(-.10,1.07,.13),(.72,1.07,.13),(1,.97,.10)]], tyre)
    w.finish()


def helmet(seat):
    h = Part('helmet', seat)
    # The shield projects 26 mm forward of the shell. Centre the pivot on both.
    s, y = seat[1]+.013, seat[2]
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


class Body(Part):
    def __init__(self):
        super().__init__('body')

    def hull(self, sections, mat, bevel):
        """Sections along the car: station, half-width low and high, height low and high."""
        self.loft([[(-a,s,low), (a,s,low), (c,s,high), (-c,s,high)]
                   for s,a,c,low,high in sections], mat, bevel)

    def roundel(self, x, s, h, r):
        """A plain racing roundel on the side of the car."""
        self.across(x, x+(.016 if x > 0 else -.016),
                    [(s+r*sin(i*tau/14), h+r*cos(i*tau/14)) for i in range(14)], stripe)


def circuit():
    """The single-seater from the key art."""
    b = Body()
    hull = b.hull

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



def street():
    """A low, open-topped road racer with its wheels under the bodywork."""
    b = Body()

    def arch(axle, hub, r):
        # From the back of the wheel, over the top, to the front.
        return [(axle+r*cos(a), hub+r*sin(a)) for a in [-.5+(pi+1)*i/9 for i in range(10)]]

    # Wings, doors and haunches in one piece, with the shoulders and corners cut back. The arches have to stay under the outer edge.
    for d in (-1,1):
        rings = []
        for x, drop, tuck in [(.60,0,0),(.95,0,0),(1.10,.065,.10)]:
            top = [(-2.08+tuck,.34),(-2.0+tuck,.55),(-1.62,.82),(-1.14,.95),(-.62,.86),
                   (.10,.79),(.55,.85),(1.10,1.01),(1.62,.98),(2.03-tuck,.90),(2.08-tuck,.46)]
            rings.append([(d*x,s,h) for s,h in
                          [(-2.0+tuck,.16)] + [(s,h-drop if h > .5 else h) for s,h in top]
                          + [(1.96-tuck,.20)] + arch(AXLE,.42,.475) + arch(-AXLE,.39,.445)])
        b.loft(rings, paint, .012)
        b.across(d*.55,d*.625,[(-1.72,.14),(1.76,.14),(1.76,.78),(-1.30,.78),(-1.72,.66)],dark)
        # Lamps in dark sockets, set into the slope of the wing.
        b.across(d*.655,d*.965,[(-2.025,.50),(-1.60,.78),(-1.60,.835),(-2.03,.575)],dark,.012)
        b.across(d*.70,d*.92,[(-2.045,.53),(-1.66,.76),(-1.66,.822),(-2.05,.585)],lamp,.02)
        b.box((d*1.095,.0,.225),(.05,1.06,.11),dark,.015)
        b.box((d*1.09,.47,.60),(.05,.15,.26),dark,.015)
        b.roundel(d*1.095,-.08,.52,.205)
        b.bar((d*.86,-.50,.80),(d*.95,-.50,.98),.05,.05,dark)
        b.box((d*.97,-.50,1.0),(.25,.13,.14),paint,.022)
        b.box((d*.97,-.43,1.0),(.20,.012,.10),visor,.004)
        b.box((d*.76,2.085,.735),(.36,.04,.105),tail,.012)
        b.across(d*.36,d*.50,[(1.96,.20),(2.13,.20),(2.13,.33),(1.96,.33)],rim,.025)
        for x in (.12,.62):
            b.across(d*x,d*(x+.04),[(1.55,.10),(2.10,.10),(2.10,.22),(1.55,.22)],dark)
    # Bonnet, cockpit floor and rear deck between the wings.
    b.hull([(-2.12,.62,.62,.20,.47),(-2.04,.64,.64,.16,.58),(-1.62,.64,.64,.16,.765),
            (-.60,.64,.64,.16,.885),(-.50,.64,.64,.16,.82)],paint,.014)
    b.box((0,.10,.46),(1.2,1.5,.60),dark)
    b.hull([(.60,.64,.64,.16,.88),(1.10,.64,.64,.16,.94),(1.65,.64,.64,.16,.95),
            (2.06,.64,.64,.20,.90),(2.10,.62,.62,.24,.50)],paint,.014)
    b.box((0,0,.13),(1.7,3.7,.07),dark)
    b.across(-1.04,1.04,[(-2.14,.09),(-1.70,.09),(-1.70,.16),(-2.12,.155)],dark,.01)
    b.box((0,-2.115,.335),(.92,.04,.18),dark,.02)
    # Two dark vents in the bonnet, either side of the stripe.
    for d in (-1,1):
        b.across(d*.26,d*.50,[(-1.32,.80),(-.98,.838),(-.98,.856),(-1.32,.812)],dark)
    b.across(-.14,.14,[(-2.05,.575),(-1.625,.765),(-.61,.885),(-.61,.898),(-1.63,.779),(-2.06,.589)],stripe)
    # A low screen that wraps round the driver. The glass only faces out, so that the driver sees through it.
    screen = [(-.60,-.36),(-.53,-.55),(-.30,-.68),(0,-.72),(.30,-.68),(.53,-.55),(.60,-.36)]
    def rim_at(f, thick=0):
        return [(x*(1-.07*f)*(1-thick), s+.20*f+thick, .80+.27*f) for x,s in screen]
    b.solid(rim_at(0)+rim_at(.84), [(i+1,i,i+7,i+8) for i in range(6)], visor, closed=False)
    b.loft([list(points) for points in zip(rim_at(.84),rim_at(1),rim_at(1,.035),rim_at(.84,.035))], dark)
    # Headrest fairing, and a tail flicked up into a spoiler.
    b.hull([(.60,.42,.30,.80,1.13),(.80,.42,.29,.80,1.135),(1.35,.36,.21,.80,1.04),(1.86,.30,.15,.80,.955)],paint,.025)
    b.box((0,.585,.98),(.50,.08,.22),dark,.03)
    b.across(-.10,.10,[(.605,1.125),(.80,1.13),(1.35,1.035),(1.84,.95),(1.84,.968),(1.35,1.053),(.80,1.149),(.605,1.143)],stripe)
    b.across(-.98,.98,[(1.66,.90),(2.02,.86),(2.16,1.10),(2.13,1.14),(1.98,1.06)],paint,.014)
    b.across(-.14,.14,[(1.70,.945),(1.98,1.062),(2.13,1.142),(2.13,1.156),(1.97,1.078),(1.70,.96)],stripe)
    b.box((0,2.085,.735),(1.92,.03,.16),dark,.01)
    b.box((0,2.07,.29),(1.5,.06,.20),dark,.02)
    b.finish()


def rally():
    """An off-roader: knobbly tyres, long springs, a roll cage and lamps on the roof."""
    b = Body()
    # Snub nose, tub and tail, all well clear of the ground.
    b.hull([(-1.96,.33,.29,.56,.80),(-1.50,.40,.38,.46,.96),(-.62,.52,.48,.40,1.07),
            (-.42,.62,.60,.38,1.06),(.72,.62,.60,.38,1.02),(1.10,.50,.46,.42,1.02),(1.74,.42,.38,.54,.94)],paint,.02)
    b.across(-.13,.13,[(-1.955,.795),(-1.50,.955),(-.62,1.065),(-.44,1.06),(-.44,1.074),(-.62,1.079),(-1.50,.972),(-1.965,.81)],stripe)
    b.box((0,.19,1.045),(.92,.98,.09),dark,.04)
    b.box((0,.66,1.18),(.56,.13,.40),dark,.05)
    # Skid plate and bull bar.
    b.across(-.34,.34,[(-2.03,.62),(-1.98,.52),(-1.42,.38),(-1.0,.36),(-1.0,.41),(-1.45,.47),(-1.96,.64)],rim,.01)
    for d in (-1,1):
        b.bar((d*.27,-1.90,.60),(d*.27,-2.06,.74),.07,.07,dark)
        b.bar((d*.27,-2.05,.70),(d*.27,-2.05,1.03),.07,.07,dark)
    b.box((0,-2.05,1.02),(.74,.08,.08),dark,.02)
    b.box((0,-2.05,.74),(.86,.08,.08),dark,.02)
    for d in (-1,1):
        b.box((d*.20,-1.975,.875),(.23,.12,.17),dark,.03)
        b.box((d*.20,-2.03,.875),(.17,.05,.12),lamp,.02)
        # Doors with a roundel, and a tube along each sill.
        b.loft([[(d*.50,s,.40),(d*x,s,.44),(d*x,s,top),(d*.50,s,top+.05)]
                for s,x,top in [(-.46,.84,.84),(-.30,.98,.90),(.36,.98,.90),(.50,.84,.86)]],paint,.02)
        b.roundel(d*.975,.03,.67,.175)
        b.bar((d*1.03,-.44,.42),(d*1.03,.46,.42),.09,.09,dark,.015)
        for s in (-.30,.32):
            b.bar((d*.60,s,.46),(d*1.03,s,.42),.06,.06,dark)
        for axle in (-AXLE,AXLE):
            # Mudguards that follow the tyre, held off the body by a strut.
            curve = [pi*(.12+.76*i/5) for i in range(6)]
            b.loft([[(d*x,axle+r*cos(a),.56+r*sin(a)-drop) for r,aa in ((.70,curve),(.64,curve[::-1])) for a in aa]
                    for x,drop in [(.64,0),(1.02,0),(1.10,.05)]],paint,.008)
            b.bar((d*.34,axle,.90),(d*.70,axle,1.21),.10,.06,dark)
            # Wishbones into the hub, and a fat yellow spring.
            for ds in (-1,1):
                b.bar((d*.34,axle+ds*.26,.56),(d*.80,axle+ds*.05,.50),.08,.07,dark,.008)
            b.bar((d*.40,axle-.17,1.0),(d*.72,axle-.09,.54),.12,.12,spring,.02)
        # Roll cage.
        top, foot = d*.45, d*.54
        for a, z in [((foot,-.58,1.03),(top,-.05,1.88)),((top,-.07,1.87),(top,.64,1.87)),
                     ((top,.62,1.88),(foot,.74,1.0)),((top,.62,1.87),(d*.34,1.56,.93))]:
            b.bar(a,z,.085,.085,dark,.014)
        b.box((d*.88,1.80,.42),(.40,.03,.42),dark)
        b.box((d*.36,1.75,.80),(.12,.06,.12),tail,.01)
    for s in (-.05,.62):
        b.box((0,s,1.88),(.95,.085,.085),dark,.014)
    # Roof panel and its row of lamps, far enough back for the driver to see up a hill.
    b.box((0,.275,1.93),(.96,.60,.05),paint,.014)
    b.box((0,.275,1.955),(.24,.58,.02),stripe)
    b.box((0,-.06,2.0),(1.0,.08,.06),dark,.01)
    for x in (-.375,-.125,.125,.375):
        b.box((x,-.09,2.06),(.21,.13,.18),dark,.03)
        b.box((x,-.155,2.06),(.15,.03,.12),lamp,.015)
    # The spare, bolted on behind.
    n, spare = 16, [(1.80,.24,dark),(1.80,.36,tyre),(1.86,.42,tyre),(2.02,.42,tyre),(2.08,.36,tyre),
                    (2.08,.26,tyre),(2.05,.24,rim),(2.05,.10,rim),(2.09,.08,rim)]
    b.loft([[(r*sin(i*tau/n),s,1.08+r*cos(i*tau/n)) for i in range(n)] for s,r,_ in spare],
           [dark]+[m for _,_,m in spare[1:] for _ in range(n)]+[rim])
    b.bar((0,1.60,.86),(0,1.84,1.08),.22,.12,dark)
    b.finish()


# Body, rims, where the helmet sits, and the size and width of the front and back wheels.
for name, build, wheels, seat, sizes, extra in [
    ('street', street, 'cdd3de', (0,.167,1.12), [(.39,.36),(.42,.42)], {'out': 1.07}),
    ('rally', rally, 'f4ead2', (0,.19,1.38), [(.56,.44),(.56,.44)], {'knobs': 9}),
    ('circuit', circuit, '3c3f4a', (0,.167,1.12), [(.455,.43),(.495,.50)], {}),
]:
    reset()
    palette(wheels)
    build()
    head = helmet(seat)
    for side in (-1,1):
        for front, size in zip((True,False), sizes):
            wheel(side, front, *size, **extra)
    export('car-' + name)

    if '--preview' in sys.argv:
        studio()
        preview(name+'-front',(-3.66,-6.7,1.89),(0,-.20,.71),57)
        preview(name+'-chase',(0,6.25,3.24),(0,0,.49),44)
        preview(name+'-side',(-8,0,1),(0,0,1),ortho=4.86,size=(960,480))
        preview(name+'-top',(0,0,8),(0,0,0),ortho=4.8,size=(600,960))
        # Cycles shades backfaces even though they are culled in glTF.
        head.hide_render = True
        preview(name+'-driver',(0,.25,1.23),(0,-2,.78),17)
