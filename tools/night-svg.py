# Generates public/img/night.svg: a night clearing in a northern spruce forest (the arena of the dark theme).
# Same frame as the old arena.svg (1600x1000, anchored centre-bottom, "cover"), so the opponents still stand
# along the forest edge (y ~ 400-520) and the cards land on the trampled ground in the middle.
import random, math
random.seed(13)
W, H = 1600, 1000
o = []
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">')
o.append('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070b"/><stop offset=".5" stop-color="#0d1219"/><stop offset=".85" stop-color="#1c1f22"/><stop offset="1" stop-color="#26231f"/></linearGradient>
<radialGradient id="moonglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#d9d6c8" stop-opacity=".35"/><stop offset=".4" stop-color="#9aa3a8" stop-opacity=".12"/><stop offset="1" stop-color="#9aa3a8" stop-opacity="0"/></radialGradient>
<radialGradient id="moon" cx=".42" cy=".4" r=".6"><stop offset="0" stop-color="#efe9d8"/><stop offset=".7" stop-color="#cfc6ae"/><stop offset="1" stop-color="#a89f88"/></radialGradient>
<radialGradient id="ground" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#3a3128"/><stop offset=".5" stop-color="#241e18"/><stop offset="1" stop-color="#0d0a08"/></radialGradient>
<radialGradient id="fire" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff9a4a" stop-opacity=".55"/><stop offset=".35" stop-color="#c2402f" stop-opacity=".22"/><stop offset="1" stop-color="#c2402f" stop-opacity="0"/></radialGradient>
<radialGradient id="centre" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#8a3a22" stop-opacity=".28"/><stop offset="1" stop-color="#8a3a22" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx=".5" cy=".55" r=".78"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></radialGradient>
<linearGradient id="fog" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f979c" stop-opacity="0"/><stop offset=".5" stop-color="#8f979c" stop-opacity=".16"/><stop offset="1" stop-color="#8f979c" stop-opacity="0"/></linearGradient>
<filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
</defs>''')
o.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# stars
for i in range(130):
    x, y = random.uniform(0, W), random.uniform(0, 330)
    r = random.choice([.6, .8, 1, 1.2, 1.6])
    o.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{r}" fill="#d9d6c8" opacity="{random.uniform(.25, .8):.2f}"/>')
# moon (a bit off-centre, half-hidden by thin cloud)
o.append('<circle cx="1180" cy="150" r="190" fill="url(#moonglow)"/><circle cx="1180" cy="150" r="58" fill="url(#moon)"/>')
o.append('<g fill="#8b8f8c" opacity=".35"><circle cx="1165" cy="138" r="9"/><circle cx="1198" cy="168" r="6"/><circle cx="1188" cy="128" r="4"/></g>')
o.append('<g fill="#0d1219" opacity=".75" filter="url(#blur6)"><ellipse cx="1150" cy="176" rx="150" ry="14"/><ellipse cx="1260" cy="160" rx="90" ry="9"/><ellipse cx="420" cy="120" rx="220" ry="16"/></g>')

def spruce(x, base, h, col, lean=0):
    """A ragged northern spruce silhouette."""
    w = h * .32
    pts = [(x + lean, base - h)]
    tiers = int(h / 22) + 4
    for k in range(1, tiers + 1):
        t = k / tiers
        yy = base - h + t * h * .92
        ww = w * (t ** .85) * random.uniform(.8, 1.15)
        pts.append((x + lean * (1 - t) + ww, yy))
        pts.append((x + lean * (1 - t) + ww * .35, yy - h * .02))
    right = pts
    left = [(x + lean * (1 - (k / tiers)) - (px - (x + lean * (1 - (k / tiers)))), py) for k, (px, py) in enumerate(pts)]
    path = 'M' + ' L'.join(f'{px:.0f} {py:.0f}' for px, py in right)
    path += f' L{x + w * .12:.0f} {base} L{x - w * .12:.0f} {base} L' + ' L'.join(f'{px:.0f} {py:.0f}' for px, py in reversed(left[1:])) + 'Z'
    return f'<path d="{path}" fill="{col}"/>'

def dead_tree(x, base, h, col):
    s = f'<path d="M{x-6} {base} L{x-3} {base-h} L{x+3} {base-h} L{x+7} {base}Z" fill="{col}"/>'
    for k in range(5):
        y = base - h * random.uniform(.35, .9)
        d = random.choice([-1, 1]); L = random.uniform(30, 70)
        s += f'<path d="M{x} {y:.0f} q{d*L*.5:.0f} -{L*.3:.0f} {d*L:.0f} -{L*.6:.0f}" stroke="{col}" stroke-width="{random.uniform(2.5,5):.1f}" fill="none" stroke-linecap="round"/>'
    return s

# far forest (blue-grey), mid forest, near forest (black)
for layer, (base0, hmin, hmax, col, n) in enumerate([(380, 120, 210, '#151a1f', 46), (430, 160, 280, '#0e1114', 34), (470, 230, 380, '#07080a', 22)]):
    xs = sorted(random.uniform(-40, W + 40) for _ in range(n))
    for x in xs:
        # keep a gap in the middle so the clearing opens up
        if layer == 2 and 380 < x < 1220:
            continue
        if layer == 1 and 560 < x < 1040 and random.random() < .6:
            continue
        base = base0 + 50 * ((x - W / 2) / (W / 2)) ** 2
        o.append(spruce(x, base, random.uniform(hmin, hmax), col, random.uniform(-6, 6)))
    if layer == 0:
        o.append(f'<rect y="300" width="{W}" height="160" fill="url(#fog)"/>')
# a couple of dead trees at the edge
o.append(dead_tree(330, 520, 300, '#060606'))
o.append(dead_tree(1290, 515, 270, '#060606'))
# ground: trampled earth of the clearing
o.append(f'<path d="M0 470 Q{W/2} 430 {W} 470 L{W} {H} L0 {H}Z" fill="url(#ground)"/>')
o.append(f'<ellipse cx="{W/2}" cy="660" rx="620" ry="200" fill="url(#centre)"/>')
# low fog over the ground
o.append(f'<g filter="url(#blur6)" opacity=".55"><ellipse cx="400" cy="500" rx="420" ry="26" fill="#6f777c" opacity=".35"/><ellipse cx="1150" cy="505" rx="480" ry="30" fill="#6f777c" opacity=".3"/><ellipse cx="800" cy="540" rx="700" ry="22" fill="#6f777c" opacity=".2"/></g>')
# carved wooden idols (chury) at the edge of the clearing
def idol(x, base, h):
    w = h * .2
    s = f'<g><path d="M{x-w/2:.0f} {base} L{x-w/2:.0f} {base-h+w*.6:.0f} Q{x} {base-h-w*.2:.0f} {x+w/2:.0f} {base-h+w*.6:.0f} L{x+w/2:.0f} {base}Z" fill="#17120e" stroke="#000" stroke-width="2"/>'
    fy = base - h + w * 1.1
    s += f'<path d="M{x-w*.3:.0f} {fy:.0f} h{w*.22:.0f} M{x+w*.08:.0f} {fy:.0f} h{w*.22:.0f}" stroke="#3a2e24" stroke-width="3"/>'
    s += f'<path d="M{x-w*.25:.0f} {fy+w*.55:.0f} q{w*.25:.0f} {w*.18:.0f} {w*.5:.0f} 0" stroke="#3a2e24" stroke-width="3" fill="none"/>'
    for k in range(3):
        yy = fy + w * (1.1 + k * .55)
        s += f'<path d="M{x-w/2:.0f} {yy:.0f} h{w:.0f}" stroke="#2a211a" stroke-width="2"/>'
    s += f'<path d="M{x-w/2+3:.0f} {base-h+w*.7:.0f} L{x-w/2+3:.0f} {base-4}" stroke="#5a4a3a" stroke-opacity=".35" stroke-width="2"/></g>'
    return s
for x, h in [(470, 150), (610, 118), (990, 120), (1130, 152)]:
    base = 470 + 50 * ((x - W / 2) / (W / 2)) ** 2 + 6
    o.append(idol(x, base, h))
# bonfire pits (the flames themselves are animated in game.js, same x as before: 300 and 1300)
for x in (300, 1300):
    y = 395 + 40 * ((x - W / 2) / (W / 2)) ** 2
    o.append(f'<circle cx="{x}" cy="{y+40:.0f}" r="230" fill="url(#fire)"/>')
    o.append(f'<g fill="#2a2420" stroke="#000" stroke-width="2"><ellipse cx="{x-26}" cy="{y+42:.0f}" rx="14" ry="8"/><ellipse cx="{x}" cy="{y+46:.0f}" rx="16" ry="9"/><ellipse cx="{x+26}" cy="{y+42:.0f}" rx="14" ry="8"/></g>')
    o.append(f'<path d="M{x-30} {y+36:.0f} L{x+24} {y+20:.0f} M{x+30} {y+36:.0f} L{x-24} {y+20:.0f}" stroke="#1a120c" stroke-width="7" stroke-linecap="round"/>')
# (2 Dec) the ritual stone ring and the ash circle were removed: too close to a magic circle
# dry grass, bones of branches
for i in range(160):
    x = random.uniform(0, W); y = random.uniform(500, H)
    s = (y - 480) / 520
    if random.random() < .6:
        o.append(f'<path d="M{x:.0f} {y:.0f} l-{2+s*5:.1f} -{5+s*12:.1f} M{x:.0f} {y:.0f} l{1:.0f} -{7+s*14:.1f} M{x:.0f} {y:.0f} l{2+s*5:.1f} -{5+s*11:.1f}" stroke="#4a4436" stroke-width="{.8+s*1.6:.1f}" opacity=".55"/>')
    else:
        o.append(f'<path d="M{x:.0f} {y:.0f} l{(10+s*30)*random.choice([-1,1]):.0f} {random.uniform(-4,4):.0f}" stroke="#2a241c" stroke-width="{1+s*3:.1f}" stroke-linecap="round" opacity=".7"/>')
o.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
o.append('</svg>')
out = '\n'.join(o)
open('C:/Projects/WalrusBattle/public/img/night.svg', 'w', encoding='utf8').write(out)
print(len(out))
