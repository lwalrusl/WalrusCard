# Generates public/img/arena.svg: a cosy fairy-tale arena seen from the first person.
import random, math
random.seed(7)
W, H = 1600, 1000
o = []
o.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice">')
o.append('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b5ba5"/><stop offset=".45" stop-color="#8f7fc7"/><stop offset=".8" stop-color="#f4a76a"/><stop offset="1" stop-color="#fcd9a0"/></linearGradient>
<linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a98663"/><stop offset="1" stop-color="#6e5238"/></linearGradient>
<linearGradient id="stand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b4330"/><stop offset="1" stop-color="#3d2b1d"/></linearGradient>
<radialGradient id="sand" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#f3d9a4"/><stop offset=".55" stop-color="#dcb37a"/><stop offset="1" stop-color="#9c7246"/></radialGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff3c4" stop-opacity=".9"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient>
<radialGradient id="vig" cx=".5" cy=".55" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1b0f05" stop-opacity=".65"/></radialGradient>
<pattern id="bricks" width="60" height="30" patternUnits="userSpaceOnUse"><rect width="60" height="30" fill="none"/><path d="M0 29.5H60M30 0V15M0 15H60M0 15V30M60 15V30" stroke="#4a3524" stroke-opacity=".35" stroke-width="2"/></pattern>
</defs>''')
o.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# clouds
for cx, cy, s in [(220, 90, 1), (760, 60, .8), (1300, 110, 1.2), (1050, 40, .6)]:
    o.append(f'<g fill="#fff" opacity=".55" transform="translate({cx} {cy}) scale({s})"><ellipse cx="0" cy="0" rx="70" ry="22"/><ellipse cx="-35" cy="-12" rx="34" ry="22"/><ellipse cx="25" cy="-18" rx="40" ry="26"/></g>')
# far towers
for x in (120, 1480):
    o.append(f'<rect x="{x-45}" y="120" width="90" height="300" fill="url(#wall)"/><rect x="{x-45}" y="120" width="90" height="300" fill="url(#bricks)"/>')
    o.append(f'<path d="M{x-58} 125 L{x} 40 L{x+58} 125Z" fill="#b4413a"/><path d="M{x} 40 V10" stroke="#5b3a1c" stroke-width="4"/><path d="M{x} 12 L{x+34} 22 L{x} 32Z" fill="#fde047"/>')
# stands: curved tiers of crowd
def arc_y(x, base, depth):
    t = (x - W / 2) / (W / 2)
    return base + depth * t * t
colors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#eab308', '#84cc16']
skins = ['#fde0c2', '#f1c27d', '#c68642', '#8d5524', '#ffd9b3', '#a7f3d0', '#bfdbfe']
o.append(f'<path d="M0 {arc_y(0,170,150)} Q{W/2} 110 {W} {arc_y(W,170,150)} L{W} 470 L0 470Z" fill="url(#stand)"/>')
for row in range(6):
    base = 190 + row * 42
    for i in range(70):
        x = i * (W / 69) + random.uniform(-6, 6) + (row % 2) * 10
        y = arc_y(x, base, 140 - row * 8) + random.uniform(-3, 3)
        c = random.choice(colors); sk = random.choice(skins)
        r = 9 + row * 0.8
        o.append(f'<g><rect x="{x-r*.9:.1f}" y="{y+r*.6:.1f}" width="{r*1.8:.1f}" height="{r*1.6:.1f}" rx="{r*.6:.1f}" fill="{c}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}" fill="{sk}"/></g>')
        if random.random() < .08:
            o.append(f'<path d="M{x+r*.7:.1f} {y-r*.3:.1f} l{r*.6:.1f} -{r*1.2:.1f}" stroke="{sk}" stroke-width="{r*.45:.1f}" stroke-linecap="round"/>')
    # rail between rows
    o.append(f'<path d="M0 {arc_y(0, base+28, 140-row*8):.1f} Q{W/2} {base+28-40:.1f} {W} {arc_y(W, base+28, 140-row*8):.1f}" stroke="#2b1a0e" stroke-opacity=".35" stroke-width="5" fill="none"/>')
# arena wall (front barrier) with banners
o.append(f'<path d="M0 420 Q{W/2} 380 {W} 420 L{W} 520 Q{W/2} 480 0 520Z" fill="url(#wall)"/>')
o.append(f'<path d="M0 420 Q{W/2} 380 {W} 420 L{W} 520 Q{W/2} 480 0 520Z" fill="url(#bricks)"/>')
o.append(f'<path d="M0 420 Q{W/2} 380 {W} 420" stroke="#e9c46a" stroke-width="6" fill="none"/>')
bcol = ['#b91c1c', '#1d4ed8', '#15803d', '#7c3aed', '#c2410c', '#0e7490']
for k in range(9):
    x = 110 + k * 172
    y = 400 + 40 * ((x - W / 2) / (W / 2)) ** 2 - 5
    c = bcol[k % len(bcol)]
    o.append(f'<path d="M{x-28:.0f} {y:.0f} h56 v70 l-28 -16 l-28 16Z" fill="{c}" stroke="#2b1a0e" stroke-width="3"/><circle cx="{x:.0f}" cy="{y+28:.0f}" r="10" fill="#fde047" stroke="#2b1a0e" stroke-width="2"/>')
# torches
for x in (300, 1300):
    y = 395 + 40 * ((x - W / 2) / (W / 2)) ** 2
    o.append(f'<circle cx="{x}" cy="{y-30:.0f}" r="70" fill="url(#glow)"/><rect x="{x-6}" y="{y-20:.0f}" width="12" height="40" fill="#5b3a1c"/><path d="M{x} {y-62:.0f} q18 22 0 42 q-18 -20 0 -42Z" fill="#f97316"/><path d="M{x} {y-50:.0f} q9 12 0 26 q-9 -12 0 -26Z" fill="#fde047"/>')
# sand floor (first person: it rises towards us)
o.append(f'<path d="M0 515 Q{W/2} 475 {W} 515 L{W} {H} L0 {H}Z" fill="url(#sand)"/>')
# raked rings in perspective
for k, (ry, rx) in enumerate([(90, 420), (170, 700), (260, 980), (360, 1280)]):
    o.append(f'<ellipse cx="{W/2}" cy="640" rx="{rx}" ry="{ry}" fill="none" stroke="#9c7246" stroke-opacity="{.32-k*.05:.2f}" stroke-width="{3+k}" stroke-dasharray="{14+k*6} {10+k*4}"/>')
# pebbles & tufts
for i in range(140):
    x = random.uniform(0, W); y = random.uniform(530, H)
    s = (y - 500) / 500
    if random.random() < .7:
        o.append(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{2+s*6:.1f}" ry="{1+s*3:.1f}" fill="#7c5a36" opacity=".35"/>')
    else:
        o.append(f'<path d="M{x:.0f} {y:.0f} l-{3+s*5:.1f} -{6+s*10:.1f} M{x:.0f} {y:.0f} l0 -{8+s*12:.1f} M{x:.0f} {y:.0f} l{3+s*5:.1f} -{6+s*10:.1f}" stroke="#6b8e23" stroke-width="{1+s*2:.1f}" opacity=".55"/>')
o.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
o.append('</svg>')
open('C:/Projects/WalrusBattle/public/img/arena.svg', 'w', encoding='utf8').write('\n'.join(o))
print(len('\n'.join(o)))
