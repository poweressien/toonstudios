"""Sets and vehicles for the travel film "The Last Seat": home, CNG bus (outside and inside), Nigerian street,
highway, city, taxi and hand props. Same textures and conventions as make_env.py (metres, y up, front +z).
usage: python3 tools/env_lastseat.py [names...]"""
import bpy, math, sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_env as E
from make_env import B, cyl, rock, torus, mat, quad, poly

def mats2():
    g = globals()
    def m(n, c, kind='flat', **k): g[n] = mat('ls_' + n.lower(), c, kind, **k)
    m('WHITE', '#e9ecea', rough=.35, metal=.15); m('GREEN', '#128a4a', rough=.4); m('YELLOW', '#f2b51d', rough=.4)
    m('GLASSD', '#1d2b36', rough=.08, metal=.6); m('TYRE', '#141416', rough=.9); m('RIM', '#b8bcc0', rough=.3, metal=.8)
    m('BLACK', '#1a1c20', rough=.6); m('RED', '#b8362c', rough=.5); m('BLUE', '#2c5d9c', rough=.55); m('NAVY', '#27365c', rough=.8)
    m('SEAT', '#2f5f8f', 'plaster', rough=.9, per=2, bump=2); m('SKIN2', '#d8c3a0', rough=.8); m('CHROME', '#c9ced2', rough=.2, metal=.9)
    m('LAMP', '#fff2cf', emit='#ffdc8a', es=2.5); m('TAIL', '#a5231c', emit='#ff3020', es=1.2); m('SKYW', '#bfe0ff', emit='#bfe0ff', es=1.0)
    m('WALLC', '#d9c7a4', 'plaster', per=.5, bump=2); m('WALLB', '#9bb7c4', 'plaster', per=.5, bump=2); m('TILE', '#a9896a', 'stone', per=.7, bump=1.5)
    m('WOOD', '#8a5a34', 'wood', per=1.2); m('CLOTH', '#b5533c', 'plaster', per=2, bump=2); m('SHEET', '#dfe6ee', 'plaster', per=2, bump=2)
    m('ASPHALT', '#43444a', 'soil', per=.25, bump=1.5); m('LATERITE', '#a5633c', 'soil', per=.2, bump=3); m('GRASS', '#4f8234', 'soil', per=.2, bump=4)
    m('CONCRETE', '#a7a39a', 'plaster', per=.4, bump=2); m('LEAF1', '#2f6b2a', 'soil', per=.8); m('LEAF2', '#4d8a2c', 'soil', per=.8)
    m('TRUNK', '#6b4a30', 'wood', per=1.5); m('ZINC', '#8d949a', 'metal', rough=.45, metal=.6, per=.8); m('ROOFR', '#9a4332', 'roof', per=.5)

def text(s, x, y, z, size, m, face='+z'):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.extrude = .004; c.offset = size * .018
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    me.materials.clear(); me.materials.append(m); t = bpy.data.objects.new('t', me); bpy.context.collection.objects.link(t)
    t.location = (x, -z, y); t.rotation_euler = (math.radians(90), 0, 0 if face == '+z' else math.pi)
    return t

def wheel(x, z, r=.5, w=.34):
    cyl(x, r, z, r, w, TYRE, rot=(90, 0, 0), seg=28); cyl(x, r, z, r * .58, w + .02, RIM, rot=(90, 0, 0), seg=20); cyl(x, r, z, r * .14, w + .06, BLACK, rot=(90, 0, 0), seg=10)

# ---------------- CNG intercity bus: 11 m, nose towards +x, door on the +z side near the front
DOOR = (3.28, 4.62)
def cngbus(door_open=True):
    mats2()
    for s in (-1, 1):
        z0, z1 = (s * 1.25 - .06, s * 1.25 + .06)
        cuts = [(-5.5, DOOR[0]), (DOOR[1], 5.3)] if s > 0 else [(-5.5, 5.3)]
        for a, b in cuts:
            B(a, b, .55, 1.5, z0, z1, WHITE, .02); B(a, b, 2.55, 3.05, z0, z1, WHITE, .02)
            B(a, b, 1.2, 1.36, s * 1.31 - .006, s * 1.31 + .006, GREEN, 0); B(a, b, 1.0, 1.08, s * 1.31 - .006, s * 1.31 + .006, YELLOW, 0)
            B(a, b, 1.5, 2.55, s * 1.22 - .02, s * 1.22 + .02, GLASSD, 0)
            x = a
            while x <= b + .01: B(x - .04, x + .04, 1.5, 2.55, z0, z1, WHITE, .01); x += (b - a) / max(1, round((b - a) / 1.3))
        if s > 0: B(DOOR[0], DOOR[1], 2.55, 3.05, z0, z1, WHITE, .02)
        for wx in (-3.6, 2.45): cyl(wx, .52, s * 1.235, .63, .12, BLACK, rot=(90, 0, 0), seg=30); wheel(wx, s * 1.16, .52)
    B(-5.5, -5.38, .55, 3.05, -1.25, 1.25, WHITE, .05); B(5.22, 5.34, .55, 1.45, -1.25, 1.25, WHITE, .05); B(5.22, 5.34, 2.7, 3.05, -1.25, 1.25, WHITE, .05)
    B(5.24, 5.3, 1.45, 2.7, -1.18, 1.18, GLASSD, 0); B(-5.52, -5.48, 1.6, 2.5, -1.0, 1.0, GLASSD, 0)
    B(-5.5, 5.34, 3.02, 3.16, -1.24, 1.24, WHITE, .06); B(-3.6, 1.8, 3.16, 3.42, -1.0, 1.0, GREEN, .1)        # roof gas-tank fairing
    # underbody and floor, notched at the door so people step in without passing through them
    for y0, y1, bv in ((.42, .56, .03), (.55, .58, 0)):
        B(-5.45, DOOR[0], y0, y1, -1.22, 1.22, BLACK, bv); B(DOOR[1], 5.28, y0, y1, -1.22, 1.22, BLACK, bv); B(DOOR[0], DOOR[1], y0, y1, -1.22, .2, BLACK, bv)
    for s in (-1, 1):
        B(5.34, 5.38, .75, .95, s * .95 - .14, s * .95 + .14, LAMP, .01); B(-5.54, -5.5, .8, 1.1, s * 1.0 - .1, s * 1.0 + .1, TAIL, .01)
        B(5.28, 5.42, 2.2, 2.6, s * 1.42 - .05, s * 1.42 + .05, BLACK, .02)
    B(5.32, 5.36, .62, .8, -.35, .35, BLACK, 0)
    text('CNG', -1.2, .88, 1.325, .52, GREEN); text('CLEAN  NATURAL  GAS', 1.35, .72, 1.325, .2, GREEN)
    text('CNG', -1.2, .88, -1.325, .52, GREEN, '-z'); text('CNG', 0, 3.29, 1.01, .2, WHITE); text('CNG', 0, 3.29, -1.01, .2, WHITE, '-z')
    B(-1.85, -.55, .62, 1.16, 1.305, 1.312, WHITE, 0)
    B(DOOR[0], DOOR[1], 0, .02, .4, 1.3, CHROME, 0)
    B(DOOR[0] - .05, DOOR[1] + .05, 0, 2.55, .15, .2, BLACK, 0)
    for x in DOOR: B(x - .05, x + .05, 0, 2.58, 1.22, 1.32, BLACK, .01)

def busdoor():
    mats2()
    B(-.5, .5, 0, 2.1, -.025, .025, WHITE, .02); B(-.4, .4, .9, 1.95, .02, .032, GLASSD, 0); B(-.4, .4, .9, 1.95, -.032, -.02, GLASSD, 0); B(-.02, .02, .1, 2.0, .03, .045, GREEN, 0)

# ---------------- inside the bus: aisle along x, facing +x (front); open window bays show the world outside
SEATX = (-3.6, -2.4, -1.2, 0.0, 1.2, 2.4)
def businside():
    mats2()
    B(-5, 5.2, -.06, 0, -1.44, 1.44, BLACK, 0); B(-5, 5.2, .001, .006, -.3, .3, CONCRETE, 0)
    for s in (-1, 1):
        B(-5, 5.2, 0, .95, s * 1.44 - .05, s * 1.44 + .05, SKIN2, .01); B(-5, 5.2, .93, .99, s * 1.4 - .015, s * 1.4 + .015, CHROME, .01)
        B(-5, 5.2, 1.95, 2.35, s * 1.44 - .05, s * 1.44 + .05, SKIN2, .01)
        for x in np.arange(-4.8, 5.0, 1.2): B(x - .05, x + .05, .95, 1.95, s * 1.44 - .05, s * 1.44 + .05, SKIN2, .02)
        # overhead luggage rack with lip, reading lights and air-conditioning vents
        B(-4.6, 3.4, 1.86, 1.9, s * 1.02 - .24, s * 1.02 + .24, CHROME, .008); B(-4.6, 3.4, 1.9, 1.96, s * .78 - .015, s * .78 + .015, CHROME, .008)
        for x in np.arange(-4.2, 3.4, 1.2):
            cyl(float(x), 1.85, s * .93, .05, .02, BLACK); cyl(float(x) + .14, 1.85, s * .93, .025, .02, LAMP)
        for i, x in enumerate(SEATX):
            if i % 2 == 0: B(x - .2, x + .25, 1.9, 2.06, s * 1.08 - .14, s * 1.08 + .14, (NAVY, RED, BLACK)[i % 3], .07)
            for zc in (s * .55, s * 1.05):
                B(x - .2, x + .24, .36, .46, zc - .19, zc + .19, SEAT, .05); B(x - .34, x - .22, .42, 1.14, zc - .19, zc + .19, SEAT, .07)
                B(x - .345, x - .235, 1.1, 1.26, zc - .12, zc + .12, NAVY, .06); B(x - .215, x - .19, .46, .5, zc - .2, zc - .12, CHROME, .005)
                B(x - .05, x + .05, 0, .36, zc - .04, zc + .04, BLACK, 0)
            B(x - .2, x + .2, .62, .66, s * .33 - .03, s * .33 + .03, BLACK, .01)
    B(-5, 5.2, 2.33, 2.38, -1.44, 1.44, WHITE, 0); B(-4.6, 3.4, 2.31, 2.335, -.16, .16, LAMP, 0)
    B(-5.05, -4.95, 0, 2.35, -1.44, 1.44, SKIN2, 0)
    B(5.15, 5.25, 0, .95, -1.44, 1.44, BLACK, .02); B(5.15, 5.25, 2.1, 2.35, -1.44, 1.44, SKIN2, 0)
    for z in (-1.42, 0, 1.42): B(5.16, 5.22, .95, 2.1, z - .03, z + .03, BLACK, 0)
    # driver's place (left-hand drive, -z side)
    B(3.75, 4.2, .36, .46, -.8, -.4, BLACK, .05); B(3.62, 3.75, .42, 1.2, -.8, -.4, BLACK, .07); B(3.9, 4.05, 0, .36, -.65, -.55, BLACK, 0)
    B(4.75, 5.15, .55, .95, -1.25, -.2, BLACK, .08); torus(4.58, .98, -.6, .21, .028, BLACK, (0, -65, 0)); cyl(4.7, .9, -.6, .03, .3, BLACK, rot=(0, -65, 0))
    B(5.0, 5.1, 1.82, 1.96, -.2, .2, BLACK, .02)

# ---------------- a Nigerian sedan taxi (yellow with green band), open windows
def taxi(open_boot=False):
    mats2()
    for s in (-1, 1):
        B(-2.1, 2.1, .32, .86, s * .83 - .05, s * .83 + .05, YELLOW, .04); B(-2.1, 2.1, .66, .74, s * .885 - .004, s * .885 + .004, GREEN, 0)
        for wx in (-1.35, 1.35): cyl(wx, .34, s * .84, .42, .08, BLACK, rot=(90, 0, 0), seg=28); wheel(wx, s * .8, .34, .22)
        B(-.93, .93, .05, .34, s * .83 - .03, s * .83 + .03, BLACK, .01)   # shadowed underbody: hides feet below the floor
        quad([(-1.55, .86, s * .83), (-1.05, 1.48, s * .76), (-.93, 1.48, s * .76), (-1.42, .86, s * .83)], YELLOW, .05)
        quad([(1.0, .86, s * .83), (.5, 1.48, s * .76), (.62, 1.48, s * .76), (1.13, .86, s * .83)], YELLOW, .05)
        B(-.2, -.12, .86, 1.48, s * .79 - .03, s * .79 + .03, BLACK, .01)
        B(1.95, 2.14, .6, .76, s * .55 - .14, s * .55 + .14, LAMP, .02); B(-2.14, -1.95, .62, .78, s * .55 - .14, s * .55 + .14, TAIL, .02)
    B(1.05, 2.12, .55, .9, -.82, .82, YELLOW, .12); B(-1.5, 1.05, .26, .36, -.82, .82, BLACK, .02)
    B(-1.05, .62, 1.46, 1.54, -.78, .78, YELLOW, .04); B(-.45, .05, 1.54, 1.68, -.18, .18, LAMP, .04); text('TAXI', -.2, 1.61, .183, .1, BLACK); text('TAXI', -.2, 1.61, -.183, .1, BLACK, '-z')
    B(2.08, 2.16, .34, .56, -.8, .8, BLACK, .04); B(-2.16, -2.08, .34, .56, -.8, .8, BLACK, .04)
    if not open_boot: B(-2.12, -1.5, .55, .9, -.82, .82, YELLOW, .1)
    else:                                                        # a real hollow boot (its lid is ls-bootlid)
        B(-2.12, -1.5, .36, .4, -.82, .82, BLACK, 0); B(-2.12, -2.06, .4, .9, -.82, .82, YELLOW, .02); B(-1.54, -1.5, .4, .9, -.82, .82, YELLOW, .01)
        for s in (-1, 1): B(-2.06, -1.54, .4, .9, s * .79 - .03, s * .79 + .03, YELLOW, .01)
    for x in (-.85, .35):
        B(x - .15, x + .3, .36, .5, -.7, .7, BLACK, .05); B(x - .3, x - .14, .45, 1.12, -.7, .7, BLACK, .08)
    torus(.78, .92, -.4, .16, .022, BLACK, (0, -65, 0))

# ---------------- home: bedroom (left) and living room (right), seen from the front
def home():
    mats2()
    B(-3.6, 3.6, -.06, 0, -3.0, 3.6, TILE, 0)
    B(-3.6, 1.55, 0, 2.9, -3.12, -3.0, WALLC, 0); B(2.65, 3.6, 0, 2.9, -3.12, -3.0, WALLC, 0); B(1.55, 2.65, 2.3, 2.9, -3.12, -3.0, WALLC, 0)
    for x in (1.55, 2.65): B(x - .06, x + .06, 0, 2.32, -3.02, -2.96, WOOD, .01)
    B(1.5, 2.7, 2.28, 2.38, -3.02, -2.96, WOOD, .01)
    B(-3.72, -3.6, 0, 2.9, -3.12, 3.6, WALLB, 0); B(3.6, 3.72, 0, 2.9, -3.12, 3.6, WALLC, 0)
    B(-.06, .06, 0, 2.9, -3.0, -1.9, WALLC, 0)
    B(-2.5, -1.3, 1.05, 2.15, -3.0, -2.97, SKYW, 0)
    for x in (-2.52, -1.9, -1.28): B(x - .03, x + .03, 1.02, 2.18, -2.97, -2.93, WOOD, 0)
    for y in (1.02, 1.6, 2.18): B(-2.55, -1.25, y - .03, y + .03, -2.97, -2.93, WOOD, 0)
    for x in (-2.85, -.95): B(x - .22, x + .22, .5, 2.35, -2.96, -2.88, CLOTH, .04)
    cyl(-1.9, 2.4, -2.9, .02, 2.5, BLACK, rot=(0, 90, 0))
    B(-3.55, -2.2, .12, .38, -2.6, -.5, WOOD, .02); B(-3.52, -2.23, .38, .56, -2.57, -.53, SHEET, .08); B(-3.5, -2.25, .5, .62, -1.6, -.55, BLUE, .06)
    B(-3.45, -2.75, .56, .68, -2.5, -2.05, WHITE, .09); B(-3.58, -2.18, .12, .95, -2.72, -2.6, WOOD, .02)
    B(-1.0, -.15, 0, 1.9, -2.98, -2.45, WOOD, .02); B(-.585, -.565, .1, 1.8, -2.45, -2.43, BLACK, 0)
    B(2.95, 3.55, .15, .45, -1.9, .1, GREEN, .08); B(3.35, 3.58, .4, 1.0, -1.9, .1, GREEN, .08)
    for z in (-1.9, .0): B(2.95, 3.55, .4, .68, z - .06, z + .1, GREEN, .06)
    B(1.9, 2.5, .34, .4, -1.3, -.5, WOOD, .01)
    for x, z in ((1.95, -1.25), (2.45, -1.25), (1.95, -.55), (2.45, -.55)): B(x - .025, x + .025, 0, .34, z - .025, z + .025, WOOD, 0)
    B(.35, 2.9, .006, .014, -1.7, .3, CLOTH, 0)
    B(.3, 1.3, 1.5, 2.2, -3.0, -2.97, WOOD, .005); B(.36, 1.24, 1.56, 2.14, -2.975, -2.955, SKYW, 0); B(.36, 1.24, 1.56, 1.75, -2.96, -2.95, GRASS, 0)
    cyl(3.6 - .08, 2.3, .6, .22, .06, WHITE, rot=(0, 90, 0)); B(3.5, 3.52, 2.28, 2.45, .59, .61, BLACK, 0)
    B(1.55, 2.65, -.05, 2.3, -3.9, -3.8, SKYW, 0); B(1.0, 3.2, -.07, -.01, -3.9, -3.0, CONCRETE, 0)

def homedoor():
    mats2()
    B(-.5, .5, 0, 2.24, -.025, .025, WOOD, .015)
    for y in (.55, 1.55): B(-.36, .36, y - .35, y + .35, .02, .034, WOOD, .02)
    cyl(.36, 1.05, .07, .035, .08, CHROME, rot=(90, 0, 0))

# ---------------- ground and nature
def tree(x, z, h=3.2, m=None, seed=0):
    cyl(x, h * .32, z, .14 + h * .015, h * .64, TRUNK, r2=.09, seg=9)
    r = np.random.default_rng(seed + int(abs(x * 13 + z * 7)))
    for i in range(4):
        rock(x + r.uniform(-.6, .6), h * .72 + r.uniform(-.25, .55), z + r.uniform(-.6, .6), h * .25, h * .2, h * .25, m or (LEAF1, LEAF2)[i % 2], .3, 2, i + seed)

def palm(x, z, h=4.5, seed=0):
    cyl(x, h / 2, z, .16, h, TRUNK, r2=.11, seg=9)
    for i in range(7):
        a = i * math.tau / 7 + seed; dx, dz = math.cos(a), math.sin(a)
        quad([(x, h, z), (x + dx * .9 - dz * .25, h + .25, z + dz * .9 + dx * .25), (x + dx * 1.9, h - .45, z + dz * 1.9), (x + dx * .9 + dz * .25, h + .25, z + dz * .9 - dx * .25)], LEAF2, .03)

def street():                                                    # morning neighbourhood: walkway z 0, road behind the camera side
    mats2()
    B(-40, 40, -.2, -.02, -30, 30, LATERITE, 0); B(-40, 40, -.02, -.005, 1.4, 6.6, ASPHALT, 0)
    for x in range(-39, 40, 3): B(x, x + 1.3, -.005, -.001, 3.95, 4.05, WHITE, 0)
    B(-40, 40, -.02, .0, -1.5, 1.3, CONCRETE, 0)
    for x in range(-40, 40, 2): B(x + .01, x + .02, 0, .002, -1.5, 1.3, BLACK, 0)
    for z in (1.3, 6.6): B(-40, 40, -.01, .09, z, z + .14, CONCRETE, .02)
    r = np.random.default_rng(5)
    for i in range(160):
        x, z = r.uniform(-30, 30), r.choice((-1.0, 1.0)) * r.uniform(0, 1)
        rock(x, -.01, -1.8 - abs(z) * .8 if z < 0 else 7.0 + z, .09, .045, .09, GRASS, .4, 2, i)

def highway():                                                   # 260 m of highway with country either side, runs along x
    mats2()
    B(-130, 130, -.3, -.04, -70, 40, GRASS, 0); B(-130, 130, -.04, -.01, -4.2, 4.2, ASPHALT, 0)
    for z in (-4.0, 4.0): B(-130, 130, -.01, -.006, z - .06, z + .06, WHITE, 0)
    for x in range(-129, 130, 4): B(x, x + 2, -.01, -.006, -.06, .06, YELLOW, 0)
    for z in (-5.4, 4.2): B(-130, 130, -.035, -.02, z, z + 1.2, LATERITE, 0)
    r = np.random.default_rng(9)
    for i in range(75):
        x = float(r.uniform(-125, 125)); z = float(-r.uniform(8, 34))
        if 22 < x < 34 and z > -16: continue
        (palm(x, z, float(r.uniform(3.5, 6)), i) if i % 6 == 0 else tree(x, z, float(r.uniform(2.4, 5)), seed=i))
    for i in range(14):                                          # hills on the horizon
        rock(float(-120 + i * 19 + r.uniform(-4, 4)), -3, float(-58 - r.uniform(0, 8)), 16, float(r.uniform(7, 13)), 8, (LEAF1, GRASS)[i % 2], .18, 4, i)
    def hut(x, z, w, wall, roof):
        B(x - w / 2, x + w / 2, 0, 2.3, z - 1.6, z + 1.6, wall, .03)
        for s in (-1, 1): quad([(x - w / 2 - .3, 2.25, z + s * 1.9), (x + w / 2 + .3, 2.25, z + s * 1.9), (x + w / 2 + .1, 3.3, z), (x - w / 2 - .1, 3.3, z)], roof, .08)
        B(x - .4, x + .4, 0, 1.7, z + 1.6, z + 1.63, BLACK, 0)
        for dx in (-w / 3, w / 3): B(x + dx - .35, x + dx + .35, .9, 1.6, z + 1.6, z + 1.63, GLASSD, 0)
    for k, x in enumerate((-62, -55, -47, 40, 46, 53, 92, 99)): hut(x, -10.5 - (k % 3), 3.6, (WALLC, WALLB, SKIN2)[k % 3], (ROOFR, ZINC)[k % 2])
    for k, x in enumerate((-30, -26.5, -23, -19.5)):             # roadside market stalls with produce
        B(x - 1.1, x + 1.1, .7, .8, -7.4, -6.4, WOOD, .02)
        for dx in (-1.0, 1.0): B(x + dx - .05, x + dx + .05, 0, 2.1, -6.5, -6.4, WOOD, 0)
        quad([(x - 1.35, 2.0, -5.9), (x + 1.35, 2.0, -5.9), (x + 1.2, 2.45, -7.6), (x - 1.2, 2.45, -7.6)], (RED, BLUE, YELLOW, GREEN)[k], .05)
        for i in range(14): rock(x - .9 + (i % 7) * .3, .92, -6.65 - (i // 7) * .35, .12, .12, .12, (RED, YELLOW, GREEN)[(i + k) % 3], .1, 2, i)
    B(58, 88, 3.0, 3.6, -26, -23, CONCRETE, .05)                  # distant bridge
    for x in range(60, 89, 7): B(x - .6, x + .6, 0, 3.0, -25.6, -23.4, CONCRETE, .1)
    for x in range(58, 89, 2): B(x - .07, x + .07, 3.6, 4.4, -23.2, -23.05, WHITE, 0)
    B(58, 88, 4.35, 4.45, -23.2, -23.05, WHITE, 0)
    for x in (-90, -10, 70):
        B(x - .07, x + .07, 0, 2.4, -5.9, -5.8, ZINC, 0); B(x - 1.1, x + 1.1, 2.0, 2.8, -5.86, -5.8, GREEN, .02); text(('IBADAN  72', 'DRIVE  SAFELY', 'ENUGU  40')[(x + 90) // 80], x, 2.4, -5.79, .27, WHITE)

def passing():                                                   # strip of countryside that slides past the bus windows
    mats2()
    B(-60, 60, -1.4, -1.2, -16, -2, GRASS, 0)
    r = np.random.default_rng(3)
    for i in range(55):
        x = float(r.uniform(-58, 58)); z = float(-r.uniform(4, 13))
        (palm(x, z, float(r.uniform(3, 5)), i) if i % 7 == 0 else tree(x, z, float(r.uniform(2, 3.8)), seed=i))
    for i in range(10): rock(float(-55 + i * 12), -2, -15.0, 9, float(r.uniform(3, 6)), 3, LEAF1, .2, 3, i)

# ---------------- a Nigerian city: ground with junction and crossing, plus towers with lit windows
def city():
    mats2()
    B(-60, 60, -.2, -.03, -70, 40, CONCRETE, 0); B(-60, 60, -.03, -.01, -4.5, 4.5, ASPHALT, 0); B(-4.5, 4.5, -.028, -.008, -70, 40, ASPHALT, 0)
    for x in range(-59, 60, 3):
        if abs(x) > 8: B(x, x + 1.4, -.008, -.004, -.06, .06, YELLOW, 0)
    for s in (-1, 1):
        for i in range(12): B(s * 6.4 - 1.0, s * 6.4 + 1.0, -.008, -.003, -4.2 + i * .72, -3.8 + i * .72, WHITE, 0)
    for z in (-6.6, 6.6): B(-60, 60, -.01, .04, z - 1.9, z + 1.9, CONCRETE, 0)
    r = np.random.default_rng(21)
    signs = ('CHIDI  PHONES', 'MAMA  PUT', 'GOD IS GOOD STORES', 'ADE  PHARMACY', 'UNITY BANK', 'BLESSING  FASHION', 'NEW  CITY  HOTEL', 'EMEKA  ELECTRICALS')
    k = 0
    for x in np.arange(-52, 55, 7.5):
        x = float(x)
        if abs(x) < 8: continue
        for z, far in ((-12.5, False), (-25, True), (-42, True)):
            w = float(r.uniform(4.6, 6.4)); h = float(r.uniform(3.6, 8) if not far else r.uniform(8, 19)); wall = (WALLC, WALLB, WHITE, SKIN2, ZINC)[int(r.integers(5))]
            B(x - w / 2, x + w / 2, 0, h, z - 2.6, z + 2.6, wall, .05); B(x - w / 2 - .1, x + w / 2 + .1, h, h + .25, z - 2.7, z + 2.7, (ROOFR, ZINC, BLACK)[int(r.integers(3))], .03)
            y = 3.3 if not far else 1.0
            while y < h - .9:
                for dx in np.arange(-w / 2 + .7, w / 2 - .5, 1.15): B(x + dx - .34, x + dx + .34, y, y + .85, z + 2.6, z + 2.63, LAMP if r.random() < .28 else GLASSD, 0)
                y += 1.6
            if not far:
                c = (RED, BLUE, GREEN, NAVY, YELLOW)[k % 5]
                B(x - w / 2 + .15, x + w / 2 - .15, 0, 2.2, z + 2.6, z + 2.66, BLACK, 0)
                B(x - w / 2, x + w / 2, 2.35, 2.95, z + 2.6, z + 2.74, c, .02); text(signs[k % len(signs)], x, 2.65, z + 2.75, .3, BLACK if c.name.endswith('yellow') else WHITE)
                quad([(x - w / 2, 2.35, z + 2.7), (x + w / 2, 2.35, z + 2.7), (x + w / 2, 2.05, z + 3.7), (x - w / 2, 2.05, z + 3.7)], c, .05)
                k += 1
    for x in np.arange(-54, 55, 9.0):
        if abs(x) > 8:
            tree(float(x) + 3.5, -7.6, 3.0, seed=int(x)); tree(float(x), 8.0, 2.8, seed=int(x) + 3)
            cyl(float(x) + 1.0, 2.6, -5.0, .07, 5.2, ZINC); B(float(x) + .75, float(x) + 1.25, 5.15, 5.3, -5.1, -4.5, LAMP, .04)
    for x in (-5.2, 5.2):
        cyl(x, 1.7, -5.2, .08, 3.4, BLACK); B(x - .16, x + .16, 3.1, 3.9, -5.3, -5.05, BLACK, .03)
        for j, m_ in enumerate((TAIL, YELLOW, GREEN)): cyl(x, 3.72 - j * .24, -5.04, .08, .03, m_, rot=(90, 0, 0), seg=12)

# ---------------- transport park and rest stop
def park():
    mats2()
    B(-30, 30, -.2, -.01, -22, 30, CONCRETE, 0)
    r = np.random.default_rng(31)
    for i in range(260): B(float(x := r.uniform(-20, 20)), float(x) + float(r.uniform(.2, .9)), -.01, -.008, float(z := r.uniform(-8, 12)), float(z) + .05, BLACK, 0)
    B(-14, 14, 0, 3.6, -11.4, -11, WALLC, 0); B(-14, 14, 3.6, 4.4, -11.3, -10.9, GREEN, .02); text('UNITY  MOTOR  PARK  -  CNG  TERMINAL', 0, 4.0, -10.88, .52, WHITE)
    for x in range(-12, 13, 4):
        B(x - 1.1, x + 1.1, 1.0, 2.3, -11.0, -10.96, GLASSD, 0); B(x - 1.2, x + 1.2, .9, 1.0, -11.0, -10.8, WOOD, .01)
        text(('TICKETS', 'LAGOS', 'IBADAN', 'ENUGU', 'BENIN', 'ABUJA', 'TICKETS')[(x + 12) // 4], x, 2.65, -10.95, .3, BLACK)
    for x in (-13, -6.5, 0, 6.5, 13): cyl(x, 1.7, -8.2, .09, 3.4, ZINC)
    quad([(-14, 3.35, -7.6), (14, 3.35, -7.6), (14, 3.75, -10.9), (-14, 3.75, -10.9)], ZINC, .06)
    for x in range(-28, 29, 7): tree(float(x), -15.0, 4.2, seed=x)

def reststop():
    mats2()
    B(-35, 35, -.2, -.02, -30, 30, LATERITE, 0); B(-16, 16, -.02, -.005, -3.5, 7, CONCRETE, 0); B(-35, 35, -.02, -.006, 8, 15, ASPHALT, 0)
    B(-13, -5.5, 0, 3.0, -8.6, -6.6, SKIN2, .03); quad([(-13.4, 3.0, -5.2), (-5.1, 3.0, -5.2), (-5.1, 3.7, -8.8), (-13.4, 3.7, -8.8)], ROOFR, .08)
    B(-12.2, -6.3, 1.0, 2.2, -6.6, -6.56, BLACK, 0); B(-12.4, -6.1, .9, 1.0, -6.6, -6.2, WOOD, .02); text('HIGHWAY  REST  STOP', -9.25, 2.62, -6.55, .42, BLACK)
    r = np.random.default_rng(41)
    for i in range(46):
        x = float(r.uniform(-32, 32)); z = float(-r.uniform(11, 24))
        (palm(x, z, float(r.uniform(3.5, 6)), i) if i % 5 == 0 else tree(x, z, float(r.uniform(3, 5.5)), seed=i))
    for i in range(12): rock(float(-55 + i * 10), -3, -36.0, 9, float(r.uniform(5, 9)), 4, LEAF1, .2, 3, i)
    for x in range(-15, 16, 3): B(x - .08, x + .08, 0, .5, -3.7, -3.5, WHITE, .02)

# ---------------- hand props
def travelbag():
    mats2()
    B(-.24, .24, 0, .26, -.11, .11, NAVY, .09); B(-.245, .245, .12, .14, -.115, .115, YELLOW, .004)
    torus(0, .26, 0, .09, .012, BLACK, (90, 0, 0))
def bottle():
    mats2()
    cyl(0, .09, 0, .033, .18, SKYW, seg=14); cyl(0, .2, 0, .014, .045, SKYW, seg=10); cyl(0, .23, 0, .016, .016, BLUE, seg=10); cyl(0, .1, 0, .0345, .06, BLUE, seg=14)
def biscuit():
    mats2()
    B(-.07, .07, 0, .035, -.035, .035, RED, .012); B(-.02, .02, .03, .038, -.035, .035, YELLOW, .002)
def bin_():
    mats2()
    cyl(0, .42, 0, .24, .84, GREEN, r2=.27, seg=20); torus(0, .84, 0, .27, .025, BLACK, (0, 0, 0))

def backpack():
    mats2(); teal = mat('ls_teal', '#1f6f78', 'plaster', rough=.85, per=3, bump=2)
    B(-.16, .16, 0, .4, -.09, .09, teal, .07); B(-.12, .12, .03, .22, .08, .14, teal, .04); B(-.1, .1, .2, .215, .14, .146, YELLOW, .003); torus(0, .41, 0, .05, .009, BLACK)
def belt():                                                      # lap belt with its buckle
    mats2(); B(-.04, .0, 0, .03, -.2, .2, BLACK, .006); B(-.055, .015, .008, .045, -.035, .035, CHROME, .008)

def birds():                                                     # a small flock, seen against the sky
    mats2()
    for i, (x, y, z) in enumerate(((0, 0, 0), (.7, .25, -.4), (-.8, .15, -.5), (1.5, .05, .2), (-1.6, .35, 0))):
        rock(x, y, z, .12, .05, .05, BLACK, 0, 2, i)
        for s in (-1, 1): quad([(x + .05, y, z), (x - .05, y, z), (x - .08, y + .12, z + s * .36)], BLACK, .012)

def taxiopen(): taxi(True)
def bootlid():
    mats2(); B(-.31, .31, 0, .04, -.82, .82, YELLOW, .015)

SETS = {'ls-taxiopen': taxiopen, 'ls-bootlid': bootlid, 'ls-birds': birds, 'ls-backpack': backpack, 'ls-belt': belt, 'ls-cngbus': cngbus, 'ls-busdoor': busdoor, 'ls-businside': businside, 'ls-taxi': taxi, 'ls-home': home, 'ls-homedoor': homedoor,
        'ls-street': street, 'ls-highway': highway, 'ls-passing': passing, 'ls-city': city, 'ls-park': park, 'ls-reststop': reststop,
        'ls-bag': travelbag, 'ls-bottle': bottle, 'ls-biscuit': biscuit, 'ls-bin': bin_}

if __name__ == '__main__':
    import json
    from mathutils import Vector
    meta = os.path.join(E.ROOT, 'tools', 'env_lastseat.json'); cen = json.load(open(meta)) if os.path.exists(meta) else {}
    E.ASSETS.update(SETS); names = sys.argv[1:] or list(SETS)
    for n in names:
        E.build(n, SETS[n]); bpy.context.view_layer.update()
        p = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects for c in o.bound_box]
        lo = [min(v[i] for v in p) for i in range(3)]; hi = [max(v[i] for v in p) for i in range(3)]
        cen[n] = dict(cx=round((lo[0] + hi[0]) / 2, 3), cz=round(-(lo[1] + hi[1]) / 2, 3), miny=round(lo[2], 3))
    json.dump(cen, open(meta, 'w'), indent=1)
    E.ASSETS.clear(); E.ASSETS.update({k: None for k in SETS}); E.register()
