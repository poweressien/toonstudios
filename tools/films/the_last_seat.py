"""Scene script for "The Last Seat" (180 s, 9:16). usage: python3 tools/films/the_last_seat.py out.json
World units = metres x 1.75. face: 0 looks at the front (+z), 90 looks +x."""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
CEN = json.load(open(os.path.join(HERE, '..', 'env_lastseat.json'))); K = 1.75
WALK = 2.3

class Scene:
    def __init__(s, name, dur, start, sky, **extra):
        s.d = dict(name=name, width=1080, height=1920, fps=24, set='avenue', duration=dur, footsteps=False, duck=dict(amount=.55),
                   look=dict(sky=sky, faceFill=1.6, vignette=.14, fog=[140, 520]), cast=[], props=[], timeline=[], audio=[dict(id='naija-road-trip', t=0, offset=start, dur=dur, vol=.3)], **extra)
        s.dur = dur; s.pos = {}; s.n = 0; s.sits = {}
    def snd(s, id, t, vol, dur=None, loop=False):
        a = dict(id=id, t=t, vol=vol, loop=loop)
        if dur: a['dur'] = dur
        s.d['audio'].append(a)
    def prop(s, id, glb, x=0, z=0, y=0, face=0, scale=None, raw=False):
        c = dict(cx=0, cz=0, miny=0) if raw else CEN.get(glb, dict(cx=0, cz=0, miny=0))
        d = dict(id=id, glb=glb, at=[round(x + c['cx'] * K, 3), round(z + c['cz'] * K, 3)], y=round(y + c['miny'] * K, 3), face=face, solid=False)
        if scale: d['scale'] = scale
        s.d['props'].append(d); s.pos[id] = [d['at'][0], d['y'], d['at'][1]]; return id
    def person(s, id, avatar, x, z, face=0, **k):
        k.setdefault('hair', 'black') if avatar != 'male_adult_04' else None
        if avatar != 'male_adult_04': k.setdefault('skin', ('brown', 'dark', 'brown', 'deep')[s.n % 4])
        s.n += 1; s.d['cast'].append(dict(id=id, avatar=avatar, at=[x, z], face=face, **k)); s.pos[id] = [x, 0, z]; return id
    def c(s, who, do, t, **k): s.d['timeline'].append(dict(who=who, do=do, t=round(t, 2), **k))
    def cam(s, t, pos, look, fov, to=None, dur=None, lto=None, fto=None, ease='ease'):
        s.c('camera', 'cut', t, pos=pos, look=look, fov=fov)
        if to: s.c('camera', 'move', t + .04, dur=round(dur - .1, 2), pos=to, look=lto or look, fov=fto or fov, ease=ease)
    def fol(s, t, dur, target, off, lookoff, fov):       # camera travels with someone; list after their walk
        s.c('camera', 'follow', t, target=target, dur=round(dur - .05, 2), step=.1, rel=False, off=off, lookoff=lookoff, fov=fov)
    def ots(s, t, x, z, face, fov=36):                   # over the right shoulder of someone at (x, z), down at the phone
        a = math.radians(face); fx, fz = math.sin(a), math.cos(a); rx, rz = -fz, fx
        s.cam(t, [round(x - fx * .95 + rx * .95, 2), 3.75, round(z - fz * .95 + rz * .95, 2)], [round(x + fx * .55 + rx * .2, 2), 2.05, round(z + fz * .55 + rz * .2, 2)], fov)
    def walk(s, who, t, *pts, speed=WALK, clip='walk_neutral_01'):
        x, _, z = s.pos[who]
        for px, pz in pts:
            s.c(who, 'walk', t, to=[px, pz], speed=speed, clip=clip); t += math.hypot(px - x, pz - z) / speed + .03; x, z = px, pz
        s.pos[who] = [x, 0, z]; return t
    def play(s, who, t, clip, dur, loop=True, **k):
        s.c(who, 'play', t, clip=clip, dur=round(dur, 2), loop=loop, **k)
        base = s.sits.get(who)
        if base is None and clip.startswith('sit_chair'): s.sits[who] = clip
        elif base and t + dur < s.dur - .1: s.c(who, 'play', t + dur, clip=base, dur=round(s.dur - t - dur, 2), loop=True, fade=.4)
    def face(s, who, t, x, z): s.c(who, 'face', t, to=[x, z])
    def say(s, who, t, text, voice): s.c(who, 'say', t, text=text, voice='kokoro', voiceName=voice, **({'gesture': 'none'} if who in s.sits else {}))
    def mood(s, who, t, mood, dur): s.c(who, 'express', t, mood=mood, dur=dur)
    def fly(s, id, t, dur, dx=0, dy=0, dz=0, ease='ease', arc=0):
        x, y, z = s.pos[id]; to = [round(x + dx, 3), round(y + dy, 3), round(z + dz, 3)]; s.pos[id] = to
        s.c(id, 'fly', t, to=to, dur=dur, ease=ease, arc=arc)
    def put(s, id, t, x, y, z, ry=None):
        ch = dict(px=round(x, 3), py=round(y, 3), pz=round(z, 3))
        if ry is not None: ch['ry'] = ry
        s.c(id, 'set', t, ch=ch, dur=.02 if t > 0 else 0); s.pos[id] = [x, y, z]
    def away(s, id, t): s.put(id, t, 900 + 3 * len(s.d['timeline']), 0, -60)
    def attach(s, prop, to, t=0, bone='rhand', **k): s.c(prop, 'attach', t, to=to, bone=bone, **k)
    def done(s):
        s.d['timeline'].sort(key=lambda e: e['t']); return s.d

DANIEL = 'male_adult_04'
def daniel(s, x, z, face=0, pack=True, id='daniel'):
    return s.person(id, DANIEL, x, z, face, acc=['backpack'] if pack else [])
V_DAN, V_WOMAN, V_VENDOR, V_DRIVER = 'am_puck', 'af_bella', 'am_adam', 'bm_george'

# ====================================================================== 1. THE MORNING ESCAPE  0:00-0:25
def scene1():
    s = Scene('1 The morning escape', 25, 0, 'golden', fade=[1.0, 0])
    s.snd('birds-loop', 0, .35, 25, True); s.snd('city-ambience', 0, .12, 9.6, True); s.snd('motorbike-pass', 5.6, .2)
    s.prop('st', 'ls-street')
    for i, (g, x, z, f) in enumerate((('bungalow-tile', -34, -20, 0), ('duplex-modern', -15, -24, 0), ('bungalow-zinc', 9, -20, 0), ('house-two-storey', 29, -25, 0), ('bungalow-tile', 51, -20, 0),
                                      ('house-two-storey', -46, -36, 0), ('bungalow-zinc', -20, -40, 0), ('duplex-modern', 4, -42, 0), ('bungalow-tile', 24, -40, 0), ('duplex-modern', 44, -38, 0),
                                      ('bungalow-zinc', -30, 24, 180), ('house-two-storey', 24, 26, 180))):
        s.prop(f'h{i}', g, x, z, face=f, raw=True)
    for i, (g, x, z) in enumerate((('coconut-palm', -23, -11), ('mango-tree', -3, -11), ('coconut-palm', 18, -11), ('mango-tree', 39, -12), ('palm-tree', 2, -30), ('big-tree-shade', -36, -10), ('water-tank-stand', -26, -29), ('water-tank-stand', 17, -32), ('electric-pole', -12, -5), ('electric-pole', 12.6, -5))):
        s.prop(f't{i}', g, x, z, raw=True)
    s.prop('wall1', 'compound-wall-4m', -18, -7, raw=True); s.prop('wall2', 'compound-wall-4m', -11, -7, raw=True); s.prop('gate', 'metal-gate', -3.8, -7, raw=True)
    s.prop('kiosk', 'kiosk-shop', 6, -7.5, raw=True); s.prop('table', 'market-table-goods', 9.8, -5.4, raw=True)
    s.prop('canopy', 'mama-put-canopy', 18, -6, raw=True); s.prop('pot', 'cooking-pot-stove', 16.2, -3.6, raw=True); s.prop('pot2', 'cooking-pot-stove', 19.4, -3.8, raw=True)
    s.prop('bird', 'ls-birds', -30, -14, y=14)
    s.fly('bird', 0, 9, dx=38, dy=2.5, dz=4, ease='linear')
    # --- street life
    s.person('sweeper', 'female_adult_05', -10, -4.4, 20); s.prop('broom', 'broom-standing', -9.4, -3.9, raw=True)
    s.attach('broom', 'sweeper', mode='upright', anchor='top'); s.play('sweeper', 0, 'cmu_chores_sweep_floor_13_23', 25)
    s.person('shopman', 'male_adult_08', 9.8, -7.0, 0); s.play('shopman', 0, 'work_table', 25)
    s.person('cook', 'female_adult_10', 16.2, -5.2, 0); s.play('cook', 0, 'work_table', 25)
    s.person('buyer', 'male_adult_12', 19.0, -2.6, 215); s.play('buyer', 0, 'gestic_talk_relaxed_01', 25)
    s.person('kid1', 'male_child_01', -2, -1.2, 90, skin='brown'); s.person('kid2', 'female_child_01', -2.2, .1, 90, skin='dark')
    s.walk('kid1', 0, (19, -1.2), speed=1.9); s.walk('kid2', 0, (18.8, .1), speed=1.9)
    s.mood('kid1', 1, 'laugh', 6); s.mood('kid2', 3, 'happy', 6)
    s.prop('okada', 'okada-motorbike', -34, 9, face=90, raw=True); s.person('rider', 'male_adult_17', -34, 9, 90, skin='dark')
    s.play('rider', 0, 'sit_chair_idle_neutral_02', 25)
    s.put('rider', 0, -34, -.12, 9, 90); s.fly('okada', 3.0, 6.5, dx=62, ease='linear'); s.fly('rider', 3.0, 6.5, dx=62, ease='linear')
    # --- aerial, then glide down to the compound
    s.cam(0, [-26, 30, 34], [-4, 2, -18], 50, to=[-4, 20, 26], dur=4.5, lto=[2, 2, -12], ease='linear')
    s.cam(4.5, [-19, 4.6, 9], [-8, 1.8, -5], 38, to=[-13, 4.0, 8], dur=1.9)
    s.cam(6.4, [1, 3.6, 4.5], [8, 2.0, -5], 40, to=[4, 3.4, 4], dur=1.5)
    s.cam(7.9, [24, 4.2, 6], [15, 1.8, -3], 40, to=[21, 3.8, 5], dur=1.4)
    # --- inside the house (built far to the right, x = 200)
    H = 200
    s.prop('home', 'ls-home', H, 0); s.prop('door', 'ls-homedoor', H + 3.68, -5.35); s.d['props'][-1]['clip'] = False   # a door sits inside its frame
    s.prop('bag', 'ls-bag', H - 4.3, -1.6, y=1.1)
    daniel(s, H - 3.2, -1.4, 250, pack=False)
    s.person('dan2', DANIEL, H + 500, -60, 0, acc=['backpack'])
    s.prop('phone', 'mobile-phone', H + 300, -60, scale=1.3, raw=True)
    s.cam(9.3, [H + .5, 4.6, 6.6], [H - 3.6, 1.6, -2.0], 46, to=[H - .6, 3.9, 4.6], dur=2.7)
    s.play('daniel', 9.3, 'work_table', 1.6); s.mood('daniel', 9.3, 'happy', 15)
    s.ots(12.3, H - 3.2, -1.4, 0, 40)          # phone: time check
    s.face('daniel', 10.7, H - 3.2, 6); s.attach('phone', 'daniel', 11.0, mode='palm', anchor='center'); s.play('daniel', 11.0, 'cell_phone_textmessage', 3.0)
    s.away('phone', 14.0)
    s.cam(14.0, [H - .4, 1.6, 2.6], [H - 3.2, .9, -1.4], 38)            # sneakers
    s.c('daniel', 'play', 14.1, clip='crouch_in', dur=.6, loop=False); s.play('daniel', 14.7, 'crouch_idle', 1.1); s.c('daniel', 'play', 15.8, clip='crouch_out', dur=.6, loop=False)
    s.c('bag', 'set', 16.3, ch=dict(py=-30), dur=.02)
    # backpack on (cut hides the change), walks into the living room
    s.away('daniel', 16.6); s.put('dan2', 16.6, H - 2.4, 0, -.9, 90)
    s.attach('bag', 'dan2', 16.65, mode='upright', anchor='top', bone='lhand', off=[.08, 0, 0], rot=90)
    s.cam(16.6, [H + 1.4, 3.6, 6.4], [H + .2, 2.0, -.8], 46, to=[H + 2.4, 3.4, 6.0], dur=3.2)
    t = s.walk('dan2', 16.7, (H + 1.6, -.6), speed=2.2)
    s.face('dan2', t, H + 1.0, 8)
    s.mood('dan2', t, 'happy', 8); s.say('dan2', 19.1, 'Finally! Vacation mode activated.', V_DAN)
    s.play('dan2', 19.0, 'gestic_talk_excited_01', 2.4)
    s.cam(19.8, [H + 2.6, 3.0, 3.6], [H + 1.6, 2.5, -.6], 34)
    s.cam(22.0, [H - .2, 3.6, 3.8], [H + 3.4, 1.9, -5.0], 44)
    s.walk('dan2', 22.2, (H + 3.6, -4.6), (H + 3.7, -7.4), speed=2.0)
    s.snd('oc-front-door-open-1', 22.9, .5)
    s.c('door', 'set', 23.0, ch=dict(px=H + 4.8, pz=-6.3, ry=80), dur=.6)
    return s.done()

# ====================================================================== 2. THE JOURNEY TO THE PARK  0:25-0:45
def scene2():
    s = Scene('2 The journey to the park', 20, 25, 'golden')
    s.snd('city-ambience', 0, .2, 9, True); s.snd('birds-loop', 0, .15, 9, True); s.snd('market-ambience-loop', 9, .22, 11, True)
    s.snd('car-door', 6.2, .3); s.snd('engine-idle-loop', 9, .12, 11, True)
    s.prop('st', 'ls-street')
    for i, (g, x, z) in enumerate((('shop-row-3', -18, -11), ('duplex-modern', -1, -15), ('shop-row-3', 17, -11), ('bungalow-zinc', 34, -13), ('house-two-storey', 55, -13))): s.prop(f'h{i}', g, x, z, raw=True)
    for i, (g, x, z) in enumerate((('coconut-palm', -13, -7), ('mango-tree', -30, -7), ('palm-tree', 26, -7), ('electric-pole', 3, -3.6), ('electric-pole', 23, -3.6))): s.prop(f't{i}', g, x, z, raw=True)
    s.prop('fruit', 'fruit-stand-cart', -5.5, -4.4, raw=True); s.person('seller', 'female_adult_14', -5.6, -6.2, 10, acc=['gele'])
    s.person('haggler', 'female_adult_02', -3.6, -3.0, 215); s.play('seller', 0, 'gestic_talk_neutral_02', 9); s.play('haggler', 0, 'gestic_talk_neutral_01', 9)
    s.person('porter', 'male_adult_09', 14, -3.6, 270, skin='dark'); s.prop('carton', 'trunk-box', 14, -3.6, scale=.55, raw=True)
    s.attach('carton', 'porter', mode='upright', anchor='center', off=[0, .16, .45], carry=True); s.walk('porter', 0, (6, -3.6), (5.6, -7.2), speed=1.8)
    s.prop('cycle', 'bicycle', 24, 8.6, face=270, raw=True); s.person('cyclist', 'male_adult_10', 24, 8.6, 270)
    s.play('cyclist', 0, 'sit_chair_idle_neutral_01', 9); s.put('cyclist', 0, 24, .12, 8.6, 270)
    s.fly('cycle', 0, 9, dx=-42, ease='linear'); s.fly('cyclist', 0, 9, dx=-42, ease='linear')
    s.prop('cab', 'ls-taxi', -30, 5.4); s.fly('cab', 1.5, 4.2, dx=38)
    s.person('fare', 'female_adult_11', 9.0, .6, 250); s.walk('fare', 4.6, (8.6, 3.4), speed=2.0); s.play('fare', 0, 'idle_waiting_01', 4.6)
    s.person('pal1', 'male_adult_13', 3.6, -1.9, 90); s.person('pal2', 'male_adult_16', 11.6, -1.9, 270)
    s.walk('pal1', .2, (6.9, -1.9), speed=1.6); s.walk('pal2', .2, (8.4, -1.9), speed=1.6)
    s.play('pal1', 2.4, 'wave_01', 2.0, loop=False); s.play('pal2', 2.6, 'gestic_talk_excited_01', 6); s.play('pal1', 4.4, 'gestic_talk_relaxed_01', 4.6)
    daniel(s, -15, -.2, 90); s.prop('bag', 'ls-bag', -15, -.2); s.attach('bag', 'daniel', mode='upright', anchor='top', bone='lhand', off=[.08, 0, 0], rot=90)
    s.mood('daniel', 0, 'happy', 20)
    s.walk('daniel', 0, (-1.2, -.2), speed=2.4, clip='walk_cool_01')
    s.fol(0, 5.6, 'daniel', [3.6, 3.0, 8.2], [.2, 2.0, 0], 38)
    s.cam(5.6, [15.5, 4.4, 12.5], [6, 1.6, 1], 40, to=[14, 4.0, 11.5], dur=1.6)
    s.prop('phone', 'mobile-phone', 500, -60, raw=True); s.attach('phone', 'daniel', 6.0, bone='rhand', mode='palm', anchor='center')
    s.play('daniel', 5.9, 'cell_phone_textmessage', 3.1); s.ots(7.2, -1.2, -.2, 90)
    # --- the CNG terminal (x = 300)
    P = 300
    s.prop('park', 'ls-park', P, 0)
    s.prop('bus', 'ls-cngbus', P + 3, -5.0); s.prop('bus2', 'ls-cngbus', P - 19, -10.4); s.prop('bus3', 'coach-bus', P + 27, -13, face=90, raw=True)
    s.prop('cooler', 'cooler-box', P - 8.6, 2.6, raw=True); s.person('hawker', 'female_adult_07', P - 9.6, 1.8, 60, acc=['gele']); s.play('hawker', 9, 'gestic_presentation_right_01', 11)
    s.person('thirsty', 'male_adult_15', P - 7.0, 2.4, 260); s.play('thirsty', 9, 'gestic_listen_accept_01', 11)
    s.person('marshal', 'male_adult_20', P - 3.4, -1.3, 40, skin='dark', acc=['cap']); s.play('marshal', 9, 'cmu_gesture_direct_traffic_wave_13_26', 11)
    s.person('driver', 'male_adult_07', P + 13.2, -1.6, 250); s.play('driver', 9, 'documents_idle', 11)
    s.person('lug1', 'female_adult_15', P - 13, -.4, 90); s.prop('case1', 'travel-suitcase', P - 13, -.4, raw=True); s.attach('case1', 'lug1', mode='upright', anchor='top', off=[-.16, 0, 0], rot=90)
    s.walk('lug1', 9, (P + .4, -1.4), speed=1.9)
    s.person('lug2', 'male_adult_12', P + 14, -1.4, 90); s.prop('case2', 'travel-suitcase', P + 17, 3.6, raw=True); s.attach('case2', 'lug2', mode='upright', anchor='top', off=[-.16, 0, 0], rot=90)
    s.walk('lug2', 11.5, (P + 24, -1.4), speed=2.0)
    s.person('ask1', 'female_adult_11', P - 15, -3, 80); s.person('ask2', 'male_adult_11', P - 12.6, -2.6, 260); s.play('ask1', 9, 'gestic_talk_neutral_03', 11); s.play('ask2', 9, 'gestic_presentation_left_01', 11)
    s.away('daniel', 9.1)
    daniel2 = s.person('dan2', DANIEL, P - 6.5, 7.0, 140, acc=['backpack']); s.attach('bag', 'dan2', 9.1, mode='upright', anchor='top', bone='lhand', off=[.08, 0, 0], rot=90)
    s.away('phone', 10.0)
    s.cam(9.0, [P - 16, 9.5, 19], [P - 1, 1.6, -5], 48, to=[P - 9, 6.5, 16], dur=2.95, lto=[P, 1.8, -4])
    t = s.walk('dan2', 9.2, (P + 1.0, 1.6), (P + 7.2, -1.7), speed=2.7)
    s.cam(12.0, [P + 2.8, 3.0, 10.7], [P - .9, 2.1, 3.1], 40, to=[P + 9.9, 3.0, 6.6], dur=3.4, lto=[P + 6.1, 2.1, -.95], ease='linear')
    s.face('dan2', t, P + 9.5, 4); s.mood('dan2', t, 'happy', 5)
    s.cam(15.4, [P + 9.8, 3.0, 2.6], [P + 7.1, 2.5, -1.8], 34)
    s.say('dan2', 15.8, 'Na this one. Make we move!', V_DAN); s.play('dan2', 15.6, 'gestic_talk_excited_01', 2.2)
    s.cam(18.0, [P + 1.5, 3.4, 6.0], [P + 9.0, 1.8, -4.0], 42)
    s.walk('dan2', 18.0, (P + 9.9, -1.2), (P + 9.9, -2.4), speed=2.4)
    return s.done()

# ====================================================================== 3. THE BUS EXPERIENCE  0:45-1:15
SIT = ('sit_chair_idle_neutral_01', 'sit_chair_idle_neutral_02', 'sit_chair_idle_relaxed_01', 'sit_chair_idle_look_around')
def seatxz(ox, row, z):                      # seat rows of ls-businside (metres) -> world
    return ox + (row + .02) * K, z * K
def interior(s, ox, scroll_t=0, scroll_dur=None, moving=True):
    s.prop('cabin', 'ls-businside', ox, 0)
    s.prop('wheelman', 'ls-belt', 900, -90)
    s.d['cast'] and None
    s.prop('view', 'ls-passing', ox + 40, -2.6); s.prop('view2', 'ls-passing', ox - 40, 2.6, face=180, raw=True)
    s.d['props'][-1]['at'] = [round(ox - 40 - CEN['ls-passing']['cx'] * K, 3), round(2.6 - CEN['ls-passing']['cz'] * K, 3)]; s.d['props'][-1]['y'] = round(CEN['ls-passing']['miny'] * K, 3)
    s.pos['view2'] = [s.d['props'][-1]['at'][0], s.d['props'][-1]['y'], s.d['props'][-1]['at'][1]]
    if moving:
        for v in ('view', 'view2'): s.fly(v, scroll_t, scroll_dur, dx=-72, ease='linear')
    x, z = seatxz(ox, 3.9, -.6)
    s.person('pilot', 'male_adult_07', ox + 3.98 * K, -.6 * K, 90); s.play('pilot', 0, 'sit_chair_idle_neutral_01', s.dur, fade=0)
def seated(s, id, avatar, ox, row, z, clip, dur, **k):
    x, wz = seatxz(ox, row, z); s.person(id, avatar, round(x, 3), round(wz, 3), 90, **k); s.play(id, 0, clip, dur, fade=0); return id
def passengers(s, ox, dur, skip=()):
    if 'elder' not in skip:
        seated(s, 'elder', 'female_adult_17', ox, 1.2, -.55, 'sit_chair_idle_neutral_02', dur, hair='grey', elder=True, acc=['glasses'])
        s.prop('purse', 'handbag', ox + 1.45 * K, -.55 * K, y=1.2, raw=True)
    seated(s, 'phoneman', 'male_adult_13', ox, 0.0, .98, 'sit_chair_idle_neutral_01', dur)
    seated(s, 'mum', 'female_adult_05', ox, -1.2, -.55, 'sit_chair_gestic_shrug_01', dur)
    seated(s, 'child', 'female_child_01', ox, -1.2, -1.05, 'sit_chair_idle_look_around', dur, skin='brown')
    cx_, cz_ = seatxz(ox, -1.2, -1.05); s.put('child', 0, cx_, .24, cz_, 90)
    seated(s, 'vent', 'male_adult_09', ox, -2.4, .55, 'sit_chair_idle_waiting_01', dur)
    seated(s, 'chat1', 'female_adult_11', ox, 2.4, .55, 'sit_chair_gestic_shrug_02', dur)
    seated(s, 'chat2', 'male_adult_16', ox, 2.4, -.55, 'sit_chair_idle_relaxed_01', dur)
    seated(s, 'back', 'female_adult_02', ox, -3.6, -.55, 'sit_chair_idle_scratch_head', dur)

def scene3():
    s = Scene('3 The bus experience', 30, 45, 'day')
    P = 0
    s.snd('engine-idle-loop', 0, .2, 26, True); s.snd('oc-car-door-open-1', .3, .25); s.snd('crowd-murmur-loop', 6, .1, 18, True)
    s.snd('oc-switch-small-on', 17.6, .5); s.snd('oc-switch-small-off', 17.95, .35); s.snd('oc-hydraulic', 24.4, .3); s.snd('oc-car-engine-slow', 25.6, .3, 4.4)
    # --- boarding (terminal)
    s.prop('park', 'ls-park', P, 0); s.prop('bus', 'ls-cngbus', P + 3, -5.0); s.prop('bus2', 'ls-cngbus', P - 19, -10.4)
    s.person('marshal', 'male_adult_20', P + 13.6, -2.0, 250, skin='dark', acc=['cap']); s.play('marshal', 0, 'cmu_gesture_direct_traffic_wave_13_26', 30)
    s.person('q1', 'female_adult_15', P - 4, -1.6, 90); s.walk('q1', 0, (P + 4.4, -2.0), speed=1.6)
    s.person('seller2', 'female_adult_07', P - 9.6, 1.8, 60, acc=['gele']); s.play('seller2', 0, 'gestic_presentation_right_01', 30)
    daniel(s, P + 9.6, .9, 190); s.prop('bag', 'ls-bag', P + 9.6, .9); s.attach('bag', 'daniel', mode='upright', anchor='top', bone='lhand', off=[.08, 0, 0], rot=90)
    s.mood('daniel', 0, 'happy', 30)
    s.cam(0, [P + 14.5, 3.2, 3.8], [P + 9.4, 2.0, -3.0], 40, to=[P + 13.6, 3.0, 2.6], dur=4.0)
    s.walk('daniel', .3, (P + 9.9, -2.4), (P + 9.9, -3.9), speed=1.5)
    # --- inside (x = 300)
    B_ = 300
    interior(s, B_, 0, 30, moving=False)
    passengers(s, B_, 30)
    ax = B_ - .6 * K
    dn = s.person('dan2', DANIEL, B_ + 3.3, 0, 270); s.prop('pack', 'ls-backpack', 900, -90, scale=.55)
    s.attach('pack', 'dan2', 0, bone='lhand', mode='upright', anchor='top', off=[-.08, .05, .2], rot=90)
    s.away('daniel', 4.6)
    s.cam(4.6, [B_ - 7.2, 3.35, .25], [B_ + 3.0, 2.0, -.1], 52, to=[B_ - 6.2, 3.25, .25], dur=3.6)
    s.walk('dan2', 4.7, (ax, 0), speed=1.6)
    s.cam(8.4, [B_ + 2.4, 3.2, -.35], [ax, 2.55, .1], 46)
    s.face('dan2', 8.3, ax, 3); s.play('dan2', 8.6, 'take_picture', 2.6, loop=False)     # both arms up to the rack
    s.c('pack', 'detach', 9.6); s.c('pack', 'set', 9.61, ch=dict(px=round(ax + .2, 2), py=2.5, pz=.3), dur=.02)
    s.c('pack', 'fly', 9.65, to=[round(ax - .1 + CEN['ls-backpack']['cx'] * K, 2), 3.34, 1.78], dur=1.0, arc=.25)
    s.cam(11.6, [B_ + .9, 3.95, -.9], [ax, 3.45, 1.75], 42)
    # sits by the window
    x, z = seatxz(B_, -.0 - .0, 1.05)
    dx, dz = seatxz(B_, -.0, -1.05)
    wx, wz = seatxz(B_, -.0, -1.05)
    s.person('dsit', DANIEL, B_ + 900, -70, 90)
    s.play('dsit', 0, 'sit_chair_idle_relaxed_01', 30, fade=0)
    s.away('dan2', 13.2); s.put('dsit', 13.2, wx, 0, wz, 90); s.away('bag', 13.2)
    s.cam(13.2, [B_ + 2.3, 3.0, .05], [wx, 2.0, wz + .2], 40, to=[B_ + 1.8, 2.9, -.1], dur=4.2)
    s.prop('belt', 'ls-belt', 900, -95); s.d['props'][-1]['clip'] = False   # a seatbelt lies on the body
    s.c('belt', 'set', 17.6, ch=dict(px=round(wx + .32, 2), py=1.22, pz=round(wz, 2)), dur=.02)
    s.cam(17.3, [wx + 1.9, 3.0, wz + 1.9], [wx + .2, 1.45, wz], 34)
    s.cam(19.3, [wx + 3.0, 2.8, wz + 1.6], [wx, 2.2, wz], 36, to=[wx + 2.7, 2.75, wz + 1.45], dur=4.6)
    s.mood('dsit', 19, 'happy', 8)
    s.say('dsit', 19.5, 'Comfortable seat, good weather, and no stress. This vacation is already making sense.', V_DAN)
    s.cam(24.0, [B_ + 8.6, 3.0, .5], [B_ + 7.0, 2.2, -1.1], 46)                          # driver checks his mirrors
    s.play('pilot', 24.0, 'sit_chair_idle_look_around', 2.0)
    # --- pulls out of the terminal
    s.cam(25.8, [P + 19, 4.6, 9.5], [P + 5, 1.8, -5], 40, to=[P + 21, 4.6, 9.5], dur=4.2, lto=[P + 12, 1.8, -5])
    s.fly('bus', 26.0, 4.0, dx=13, ease='ease')
    return s.done()

# ====================================================================== 4. THE OPEN ROAD  1:15-1:45
def scene4():
    s = Scene('4 The open road', 30, 75, 'day')
    s.snd('engine-idle-loop', 0, .22, 30, True); s.snd('wind-loop', 0, .1, 30, True); s.snd('traffic-loop', 0, .12, 30, True); s.snd('birds-loop', 5, .1, 12, True)
    s.prop('road', 'ls-highway', 0, 0)
    V = 9.0
    s.prop('bus', 'ls-cngbus', -110, 3.4); s.fly('bus', 0, 30, dx=V * 30, ease='linear')
    s.prop('car1', 'sedan-car', -40, -5.0, face=270, raw=True); s.fly('car1', 0, 30, dx=-240, ease='linear')
    s.prop('car2', 'ls-taxi', -175, -1.1); s.fly('car2', 0, 30, dx=V * 30 + 90, ease='linear')
    s.prop('truck', 'tipper-truck', 90, -5.0, face=270, raw=True); s.fly('truck', 0, 30, dx=-150, ease='linear')
    for i, (x, z) in enumerate(((-52, -9.6), (-46, -9.2), (-41, -9.8))):
        s.person(f'mk{i}', ('female_adult_14', 'male_adult_08', 'female_adult_11')[i], x, -9.6, 0); s.play(f'mk{i}', 0, ('gestic_talk_neutral_01', 'work_table', 'gestic_presentation_left_01')[i], 30)
    bx = lambda t: -110 + V * t
    # aerial, side tracking, front tracking
    s.cam(0, [bx(0) + 26, 17, 24], [bx(0) + 2, 1, -2], 48, to=[bx(5.6) + 14, 10, 20], dur=5.6, lto=[bx(5.6) + 2, 1.5, -2], ease='linear')
    s.cam(5.6, [bx(5.6) + 24, 5.0, 24], [bx(5.6) + 1, 2.4, 2], 40, to=[bx(10.2) + 19, 4.4, 25], dur=4.6, lto=[bx(10.2) + 1, 2.4, 2], ease='linear')
    # inside: Daniel rests his head by the window
    B_ = 700
    interior(s, B_, 10.2, 14.8)
    passengers(s, B_, 30, skip=())
    wx, wz = seatxz(B_, 0, -1.05)
    daniel(s, round(wx, 3), round(wz, 3), 90, pack=False); s.play('daniel', 0, 'sit_chair_idle_relaxed_01', 30, fade=0)
    s.prop('pack', 'ls-backpack', B_ - .7 * K, 1.78, y=3.34)
    s.cam(10.2, [wx + 2.7, 2.75, wz + 1.7], [wx, 2.15, wz], 32, to=[wx + 2.3, 2.7, wz + 1.5], dur=3.8)
    s.mood('daniel', 10, 'happy', 16); s.play('daniel', 11.0, 'sit_chair_idle_look_around', 4.0)
    s.cam(14.0, [wx + .2, 2.9, wz + 1.0], [wx + 3.5, 2.0, wz - 3.0], 56)                # POV: the scenery
    # the neighbour offers biscuits
    px, pz = seatxz(B_, 0, -.44)
    s.person('giver', 'female_adult_15', round(px, 3), round(pz, 3), 90, skin='brown'); s.play('giver', 0, 'sit_chair_idle_neutral_02', 17.0, fade=0)
    s.prop('biscuit', 'ls-biscuit', 900, -90)
    s.attach('biscuit', 'giver', 16.6, mode='upright', anchor='center')
    s.cam(16.6, [B_ + 2.6, 3.1, .75], [wx + .1, 2.0, wz + .45], 38)
    s.play('giver', 17.0, 'sit_chair_gestic_shrug_01', 5.0); s.face('giver', 17.2, wx + 2.0, wz)
    s.mood('giver', 17, 'happy', 6); s.say('giver', 17.6, 'You want some?', V_WOMAN)
    s.say('daniel', 19.6, 'Ah, thank you!', V_DAN); s.play('daniel', 19.4, 'sit_chair_idle_neutral_02', 3.0); s.mood('daniel', 19.4, 'laugh', 3)
    s.c('biscuit', 'attach', 20.4, to='daniel', bone='rhand', mode='upright', anchor='center')
    s.cam(21.4, [wx + 3.1, 2.8, wz + 1.6], [wx, 2.05, wz + .2], 34)
    s.cam(23.2, [B_ + 8.6, 3.0, .5], [B_ + 7.0, 2.2, -1.1], 46)
    # outside again: the bridge
    s.cam(25.0, [bx(25) - 6, 8.5, 26], [bx(25) + 12, 3, -20], 46, to=[bx(30) - 14, 7.0, 24], dur=5.0, lto=[bx(30) + 4, 3, -18], ease='linear')
    return s.done()

# ====================================================================== 5. AN UNEXPECTED STOP  1:45-2:15
def scene5():
    s = Scene('5 An unexpected stop', 30, 105, 'day')
    s.snd('birds-loop', 0, .25, 30, True); s.snd('market-ambience-loop', 3, .2, 25, True); s.snd('oc-light-wind-trees-birds', 0, .2, 30, True)
    s.snd('oc-car-engine-slow', 0, .25, 4.2); s.snd('oc-hydraulic', 4.6, .3); s.snd('camera-shutter', 21.0, .4); s.snd('oc-car-engine-slow', 28.2, .2, 1.8)
    s.prop('rs', 'ls-reststop')
    s.prop('bus', 'ls-cngbus', -36, -.5); s.fly('bus', 0, 4.4, dx=36)
    door = (6.9, 2.4)
    s.prop('stall', 'market-stall-umbrella', -13.2, 5.6, raw=True); s.prop('cool', 'cooler-box', -7.4, 7.0, raw=True); s.prop('cool2', 'cooler-box', 14.6, 6.2, raw=True)
    s.person('vendor', 'male_adult_15', -10.4, 5.0, 40); s.play('vendor', 0, 'gestic_talk_neutral_02', 30)
    s.person('pourer', 'female_adult_14', -18, 3.0, 20, acc=['gele']); s.prop('jug', 'ls-bottle', -18, 3, raw=False, scale=1.3); s.attach('jug', 'pourer', mode='upright', anchor='center'); s.play('pourer', 0, 'work_table', 30)
    s.prop('ptable', 'plastic-table', -18, 4.6, raw=True); s.person('drinker', 'male_adult_11', -15.8, 4.8, 250); s.play('drinker', 0, 'drink_drinking', 30)
    s.person('stocker', 'male_adult_09', 14.6, 4.4, 10, skin='dark'); s.play('stocker', 0, 'work_table', 30)
    s.person('photo1', 'female_adult_15', -14, -3.6, 200); s.person('photo2', 'male_adult_12', -11.8, -3.2, 215)
    s.play('photo1', 6, 'take_picture', 6, loop=False); s.play('photo2', 0, 'gestic_presentation_right_01', 30); s.play('photo1', 12, 'cell_phone_textmessage', 18)
    s.prop('phone2', 'mobile-phone', 900, -90, scale=1.3, raw=True); s.attach('phone2', 'photo1', 6.0, bone='rhand', mode='palm', anchor='center')
    s.person('parent', 'female_adult_11', 18, -4.2, 270); s.person('kid', 'male_child_01', 18.2, -5.2, 270, skin='brown')
    s.walk('parent', 2, (-2, -4.3), speed=1.5); s.walk('kid', 2, (-1.2, -5.5), speed=1.5)
    s.person('attendant', 'male_adult_20', -4.6, 2.9, 180, acc=['cap'], skin='dark'); s.away('attendant', 0); s.put('attendant', 4.8, -4.6, 0, 2.9, 180); s.play('attendant', 4.9, 'work_mid', 25)
    s.person('driver', 'male_adult_07', 900, -60, 0); s.person('worker', 'male_adult_11', 12.6, -2.6, 250, acc=['cap'], skin='dark')
    s.put('driver', 5.4, 10.2, 0, -2.6, 90); s.play('driver', 5.5, 'gestic_talk_relaxed_01', 17.6); s.play('worker', 0, 'gestic_talk_relaxed_02', 30)
    # passengers step down one after another
    for i, (av, t0, pts) in enumerate((('female_adult_17', 4.8, ((6.9, 4.2), (4, 9), (-1, 12.5))), ('male_adult_13', 5.8, ((6.9, 4.2), (13, 8.6))), ('female_adult_05', 7.4, ((6.9, 3.8), (2, 3.2), (-2.2, 3.2))), ('male_adult_16', 8.5, ((6.9, 3.8), (13, 3.6), (19, 4.8))))):
        k = dict(hair='grey', elder=True) if i == 0 else {}
        s.person(f'p{i}', av, 600 + i * 8, -60, 0, **k); s.put(f'p{i}', t0, door[0], 0, door[1] - 1.0, 0)
        e = s.walk(f'p{i}', t0 + .1, *pts, speed=2.3 if i == 3 else 1.7); s.play(f'p{i}', e + .1, ('idle_stretch_arms_01', 'idle_look_around_01', 'gestic_talk_neutral_03', 'idle_stretch_arms_01')[i], 30 - e - .1)
    s.cam(0, [-2, 8.0, 27], [-7, 2, 0], 54, to=[2, 6.0, 23], dur=4.6, lto=[2, 2, 0])
    daniel(s, 700, -60, 0, pack=False); s.put('daniel', 9.75, door[0], 0, door[1] - 1.0, 0); s.mood('daniel', 9.4, 'happy', 20)
    s.cam(4.6, [14.5, 3.8, 13], [4, 1.8, 1], 40, to=[12.5, 3.6, 12], dur=4.6)
    e = s.walk('daniel', 9.9, (6.9, 4.2), (4.4, 4.6), speed=1.8)
    s.cam(9.4, [8.6, 3.0, 11], [5.4, 2.2, 3], 36)
    s.face('daniel', e, 6, 12); s.play('daniel', e + .1, 'idle_stretch_arms_01', 2.0, loop=False)
    s.play('daniel', e + 2.1, 'idle_look_around_01', .9)
    s.cam(12.6, [-21, 6, 17], [-9, 1.5, 2], 46, to=[-18, 5.4, 15], dur=2.0)          # the lively rest stop
    s.put('daniel', 12.55, -1.8, 0, 5.0, 270)
    e = s.walk('daniel', 12.6, (-7.6, 5.2), speed=2.7)
    e = max(e, 15.6); s.face('daniel', e - .2, -10.4, 5.0); s.face('vendor', 15.4, -7.6, 5.2)
    s.cam(15.4, [-10.1, 3.1, 7.9], [-7.7, 2.6, 5.2], 34)
    s.cam(18.1, [-4.3, 3.7, 7.0], [-10.2, 2.3, 4.9], 36)
    s.say('daniel', 15.8, 'Boss, how much be this cold water?', V_DAN); s.play('daniel', 15.6, 'gestic_talk_neutral_01', 2.4)
    s.say('vendor', 18.2, 'Five hundred naira.', V_VENDOR)
    s.prop('water', 'ls-bottle', -7.9, 6.3, y=1.0); s.attach('water', 'daniel', 19.4, bone='rhand', mode='upright', anchor='center')
    s.play('daniel', 19.2, 'documents_take', .9, loop=False); s.play('daniel', 20.0, 'drink_drinking', 1.6)
    s.cam(19.6, [-5.6, 3.2, 9.4], [-7.6, 2.5, 5.2], 32)
    s.prop('phone', 'mobile-phone', 900, -80, raw=True); s.face('daniel', 21.0, -7, 20); s.attach('water', 'daniel', 21.0, bone='lhand', mode='upright', anchor='center')
    s.attach('phone', 'daniel', 21.0, bone='rhand', mode='palm', anchor='center'); s.play('daniel', 21.1, 'take_picture', 1.6, loop=False)
    s.cam(21.1, [-9.8, 3.3, 2.2], [-6.6, 2.5, 8.0], 42)                                  # over the shoulder, the landscape
    s.cam(22.6, [-7.2, 2.9, 9.2], [-7.6, 2.55, 5.2], 30)
    s.away('phone', 22.7); s.mood('daniel', 22.6, 'laugh', 2.4); s.say('daniel', 23.0, 'Omo, this life sweet!', V_DAN); s.play('daniel', 22.8, 'gestic_talk_excited_01', 1.9)
    s.cam(24.8, [13.8, 3.2, 4.8], [10.4, 2.4, -2.4], 36); s.face('driver', 24.7, 6, 8)
    s.say('driver', 25.2, 'Everybody, make we move!', V_DRIVER)
    s.prop('bin', 'ls-bin', -3.2, 6.2)
    s.cam(26.7, [-1.8, 3.7, 12.8], [-4.2, 1.8, 5.6], 40)
    e = s.walk('daniel', 26.2, (-3.9, 5.4), speed=2.9)
    s.c('water', 'detach', e); s.c('water', 'set', e + .01, ch=dict(px=-3.6, py=1.9, pz=5.7), dur=.02); s.c('water', 'fly', e + .05, to=[-3.2, .95, 6.2], dur=.35, arc=.4); s.c('water', 'set', e + .42, ch=dict(py=-20), dur=.02)
    s.put('daniel', 28.3, 4.4, 0, 3.4, 124)
    s.walk('daniel', 28.35, (6.9, 3.3), (6.9, 1.4), speed=2.8)
    s.cam(28.3, [12.0, 3.8, 10.0], [5.6, 1.9, 2.4], 40)
    for i in range(4): s.away(f'p{i}', 27.0 + i * .02)
    return s.done()

# ====================================================================== 6. ARRIVAL IN A NEW CITY  2:15-2:45
def scene6():
    s = Scene('6 Arrival in a new city', 30, 135, 'golden')
    s.snd('city-ambience', 0, .25, 30, True); s.snd('traffic-loop', 0, .18, 14, True); s.snd('crowd-murmur-loop', 8, .12, 22, True)
    s.snd('car-horn', 3.4, .12); s.snd('bus-brake', 11.2, .25); s.snd('oc-car-trunk-close-1', 27.6, .35); s.snd('oc-car-door-close-1', 28.6, .3)
    s.prop('city', 'ls-city')
    def drive(id, glb, x, z, dx, face, t=0, dur=14, raw=True):
        s.prop(id, glb, x, z, face=face, raw=raw); s.fly(id, t, dur, dx=dx, ease='linear')
    def stop_at_lights(id, glb, x, z, x1, face, raw=True):
        s.prop(id, glb, x, z, face=face, raw=raw); s.fly(id, 0, 3.4, dx=x1 - x)
    stop_at_lights('c1', 'ls-taxi', -34, 4.0, -19, 0, raw=False); stop_at_lights('c4', 'sedan-car', -56, 4.0, -31, 90)
    stop_at_lights('c2', 'sedan-car', 36, -4.0, 20, 270); stop_at_lights('c3', 'danfo-bus', 62, -4.0, 32, 270)
    drive('c5', 'keke-tricycle', -18, -4.0, -40, 270)
    for i, (av, x, z, tx, tz) in enumerate((('female_adult_15', -11.2, -10, -11.2, 10), ('male_adult_16', -10.2, 10.5, -10.2, -10), ('female_adult_11', 11.4, -9.5, 11.4, 10.5), ('male_adult_08', 10.6, 11, 10.6, -10), ('male_adult_12', -24, -7.7, 2, -7.7), ('female_adult_10', 24, -8.3, -1, -8.3))):
        s.person(f'w{i}', av, x, z, 0); s.walk(f'w{i}', 0, (tx, tz), speed=1.9)
    s.prop('sstall', 'market-stall-umbrella', 16, -13, raw=True); s.person('svend', 'female_adult_14', 16, -16.2, 0, acc=['gele']); s.play('svend', 0, 'gestic_presentation_right_01', 30)
    s.person('scust', 'male_adult_11', 18.2, -10.0, 210); s.play('scust', 0, 'gestic_talk_neutral_02', 30)
    s.cam(0, [-55, 34, 46], [0, 4, -18], 50, to=[-16, 22, 34], dur=5.2, lto=[2, 3, -14], ease='linear')
    s.cam(5.2, [-18, 5, 10.5], [-9, 2.4, -6], 46, to=[-12, 4.6, 9.8], dur=2.6)
    s.cam(7.8, [24, 4.0, 2], [13, 2.2, -13], 44, to=[21, 3.8, 1], dur=2.0)
    # the terminal (x = 300)
    P = 300
    s.prop('park', 'ls-park', P, 0); s.prop('bus', 'ls-cngbus', P - 32, -5.0); s.fly('bus', 9.8, 3.4, dx=35); s.prop('bus2', 'ls-cngbus', P - 19, -10.4)
    cx = P + 19
    s.prop('cab', 'ls-taxiopen', cx, 0, face=180); s.prop('lid', 'ls-bootlid', cx + 1.81 * K, 0, y=1.575); s.d['props'][-1]['partOf'] = 'cab'
    s.person('tdriver', 'male_adult_12', P + 23.9, 1.0, 270); s.play('tdriver', 9.8, 'idle_waiting_01', 14)
    s.person('tm', 'male_adult_20', P - 8, 2.2, 60, acc=['cap'], skin='dark'); s.play('tm', 9.8, 'cmu_gesture_direct_traffic_wave_13_26', 20)
    s.person('tv', 'female_adult_07', P - 10, 5.5, 60, acc=['gele']); s.play('tv', 9.8, 'gestic_presentation_left_01', 20)
    for i, (av, t0, pts) in enumerate((('female_adult_17', 13.6, ((P + 9.9, -1.2), (P + 6, 3.0), (P - 18, 4.0))), ('male_adult_13', 14.7, ((P + 9.9, -.8), (P + 6, -.6), (P - 9, -.8))))):
        k = dict(hair='grey', elder=True) if i == 0 else {}
        s.person(f'p{i}', av, 800 + i * 8, -60, 0, **k); s.put(f'p{i}', t0, P + 9.9, 0, -3.4, 0)
        if i != 1: s.prop(f'cs{i}', 'travel-suitcase', 850 + i, -60, raw=True); s.attach(f'cs{i}', f'p{i}', t0, mode='upright', anchor='top', off=[-.16, 0, 0], rot=90)
        s.walk(f'p{i}', t0 + .1, *pts, speed=1.7)
    s.cam(9.8, [P + 18, 6.5, 14], [P + 1, 1.6, -4], 44, to=[P + 16, 4.4, 9.5], dur=4.4, lto=[P + 9, 1.8, -2.6])
    daniel(s, 900, -90, 0); s.prop('bag', 'ls-bag', 900, -95); s.attach('bag', 'daniel', 0, mode='upright', anchor='top', bone='lhand', off=[.08, 0, 0], rot=90)
    s.put('daniel', 16.7, P + 9.7, 0, -3.5, 0); s.mood('daniel', 16, 'happy', 14)
    e = s.walk('daniel', 16.8, (P + 9.7, -.4), (P + 10.2, 1.2), speed=2.0)
    s.cam(15.8, [P + 13.1, 3.0, 7.4], [P + 9.9, 2.1, -.8], 38)
    s.face('daniel', e, P + 11.6, 8); s.play('daniel', e + .1, 'idle_stretch_arms_01', 1.4, loop=False)
    s.cam(18.6, [P + 12.2, 2.9, 6.2], [P + 10.2, 2.5, 1.2], 32)
    s.say('daniel', 19.2, "New city. New memories. Let's go!", V_DAN); s.play('daniel', 19.0, 'gestic_talk_excited_01', 2.6)
    s.prop('phone', 'mobile-phone', 900, -80, raw=True); s.attach('phone', 'daniel', 20.5, bone='rhand', mode='palm', anchor='center')
    s.face('daniel', 20.5, P + 10.2, 9); s.play('daniel', 20.4, 'cell_phone_textmessage', 2.3); s.ots(21.4, P + 10.2, 1.2, 0)
    s.away('phone', 22.7)
    s.put('daniel', 22.75, P + 16.6, 0, 3.6, 90)                         # cut: he is nearly at the taxi
    e = s.walk('daniel', 22.8, (P + 23.2, 2.9), speed=2.8)
    s.cam(22.75, [P + 13, 4.4, 12.0], [P + 20.5, 1.8, 1.5], 42)
    # the driver opens the boot, the bag goes in, the lid closes
    s.face('daniel', e, P + 23.9, 1.0); s.face('tdriver', e - .4, P + 23.2, 2.9)
    s.cam(e, [P + 27.6, 4.3, 5.6], [P + 22.4, 1.5, .9], 40)
    s.play('tdriver', e + .05, 'work_mid', 1.0)
    s.c('lid', 'set', e + .2, ch=dict(px=round(cx + 2.77, 3), py=2.1, rz=75), dur=.45)
    s.c('bag', 'attach', e + .5, to='tdriver', bone='lhand', mode='upright', anchor='top', off=[.03, 0, 0], rot=90)
    s.walk('tdriver', e + .55, (cx + 4.55, .25), speed=2.0); s.face('tdriver', e + 1.4, cx + 3.0, 0)     # he carries it round to the boot
    s.play('tdriver', e + 1.5, 'work_mid', .9)
    s.c('bag', 'detach', e + 1.6); s.c('bag', 'set', e + 1.61, ch=dict(px=round(cx + 4.5, 3), py=.75, pz=.8, ry=90), dur=.02)
    s.c('bag', 'fly', e + 1.65, to=[round(cx + 3.17, 3), 1.75, 0], dur=.3, arc=.25)
    s.c('bag', 'fly', e + 1.97, to=[round(cx + 3.17, 3), .72, 0], dur=.35)
    s.c('lid', 'set', e + 2.5, ch=dict(px=round(cx + 3.168, 3), py=1.575, rz=0), dur=.4)
    # he takes his seat
    s.person('dsit6', DANIEL, 900, -120, 270); s.play('dsit6', 0, 'sit_chair_idle_relaxed_01', 30, fade=0)
    seat = max(e + 3.15, 28.4)
    s.away('daniel', seat); s.put('dsit6', seat, cx + .75 * K, -.16, .28 * K, 270)
    s.put('tdriver', seat, cx - .4 * K, -.16, -.4 * K, 270); s.play('tdriver', seat, 'sit_chair_idle_neutral_01', 30 - seat, fade=0)
    s.cam(seat, [cx + .6, 2.55, 6.4], [cx + 1.2, 1.95, .2], 30)
    return s.done()

# ====================================================================== 7. THE PERFECT ENDING  2:45-3:00
def scene7():
    s = Scene('7 The perfect ending', 15, 165, 'dusk', fade=[0, 1.4])
    s.d['audio'][0]['vol'] = .36
    s.snd('city-ambience', 0, .16, 15, True); s.snd('oc-car-engine-slow', 0, .14, 11, True)
    s.prop('city', 'ls-city'); V = 5.5
    s.prop('cab', 'ls-taxi', -30, 4.0); s.fly('cab', 0, 15, dx=V * 15, ease='linear')
    s.prop('c2', 'sedan-car', 40, -4.0, face=270, raw=True); s.fly('c2', 0, 15, dx=-80, ease='linear')
    s.prop('c3', 'keke-tricycle', -5, -4.0, face=270, raw=True); s.fly('c3', 0, 15, dx=-45, ease='linear')
    daniel(s, -30 - .75 * K, 4.0 + .28 * K, 90, pack=False); s.put('daniel', 0, -30 - .75 * K, -.16, 4.0 + .28 * K, 90)
    s.play('daniel', 0, 'sit_chair_idle_relaxed_01', 15, fade=0); s.fly('daniel', .05, 14.95, dx=V * 14.95, ease='linear')
    s.person('tdriver', 'male_adult_12', -30 + .4 * K, 4.0 - .4 * K, 90); s.put('tdriver', 0, -30 + .4 * K, -.16, 4.0 - .4 * K, 90)
    s.play('tdriver', 0, 'sit_chair_idle_neutral_01', 15, fade=0); s.fly('tdriver', .05, 14.95, dx=V * 14.95, ease='linear')
    for i, (av, x, tx) in enumerate((('female_adult_15', -14, 6), ('male_adult_16', 22, 4), ('female_adult_11', 34, 48))):
        z = -13.4 if i == 1 else -11.2
        s.person(f'w{i}', av, x, z, 0); s.walk(f'w{i}', 0, (tx, z), speed=1.6)
    cx = lambda t: -30 + V * t
    s.mood('daniel', 0, 'happy', 15)
    s.cam(0, [cx(0) + 9, 4.6, 17], [cx(0), 1.8, 4], 40, to=[cx(3.6) + 3.5, 2.9, 10.5], dur=3.6, lto=[cx(3.6) - .8, 2.1, 4.4], ease='linear')
    s.cam(3.6, [cx(3.6) + .2, 2.45, 8.4], [cx(3.6) - 1.3, 2.05, 4.5], 30, to=[cx(8.8) + .2, 2.45, 8.4], dur=5.2, lto=[cx(8.8) - 1.3, 2.05, 4.5], ease='linear')
    s.person('narrator', DANIEL, 900, -200, 0)                               # voice-over: nobody on screen moves their lips
    s.say('narrator', 1.0, "Sometimes, you don't need a perfect plan. You just need to pack your bag, leave the house and experience something new.", V_DAN)
    s.cam(8.8, [cx(8.8) - 1.2, 2.5, 8.6], [cx(8.8) - 1.55, 2.1, 4.5], 28, to=[cx(11.2) - 1.2, 2.5, 8.6], dur=2.4, lto=[cx(11.2) - 1.55, 2.1, 4.5], ease='linear')
    s.c('daniel', 'set', 8.9, ch=dict(ry=32), dur=.6); s.mood('daniel', 9.0, 'happy', 2.2); s.say('daniel', 9.4, 'Vacation has officially begun!', V_DAN)
    s.cam(11.2, [cx(11.2) - 6, 8, 18], [cx(11.2), 2, -2], 46, to=[cx(15) - 26, 34, 48], dur=3.8, lto=[cx(15) - 6, 3, -16])
    s.d['captions'] = [dict(t=11.8, dur=3.2, text='THE LAST SEAT', pos='top'), dict(t=12.4, dur=2.6, text='Every journey has a story.', pos='bottom')]
    return s.done()

SCENES = [scene1, scene2, scene3, scene4, scene5, scene6, scene7]
def film():
    sc = [f() for f in SCENES]
    for d in sc[1:]: d['transition'] = 'crossfade'; d['transitionDur'] = .6
    return dict(name='The Last Seat', fps=24, width=1080, height=1920, scenes=sc)

if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'the_last_seat.json'
    f = film(); assert sum(x['duration'] for x in f['scenes']) == 180
    json.dump(f, open(out, 'w')); print(out, [x['duration'] for x in f['scenes']])
