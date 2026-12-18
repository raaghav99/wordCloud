#!/usr/bin/env python3
"""Assembles games/<name>/index.html from games/_shell.html + games/<name>/meta.json + games/<name>/game.js. usage: make.py [name ...]"""
import json, os, sys, colorsys
R = os.path.dirname(os.path.abspath(__file__)); shell = open(os.path.join(R, '_shell.html')).read()
names = sys.argv[1:] or sorted(d for d in os.listdir(R) if os.path.isfile(os.path.join(R, d, 'meta.json')))
def hsl(h, sat, l):
    r, g, b = colorsys.hls_to_rgb(h, l, sat); return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))
def tint(bg):
    bg = bg.lstrip('#'); bg = ''.join(c * 2 for c in bg) if len(bg) == 3 else bg[:6]
    r, g, b = (int(bg[i:i + 2], 16) / 255 for i in (0, 2, 4)); h, l, sat = colorsys.rgb_to_hls(r, g, b)
    return hsl(h, 0.80, 0.64), hsl(h, 0.30, 0.09), hsl(h, 0.28, 0.13)
for n in names:
    d = os.path.join(R, n); m = json.load(open(os.path.join(d, 'meta.json'))); js = open(os.path.join(d, 'game.js')).read()
    t = m['title']; a, b = (t.split(' ', 1) + [''])[:2]
    out = (shell.replace('%TITLE_HTML%', f'{a} <span>{b}</span>' if b else t).replace('%TITLE%', t).replace('%DESC%', m['desc']).replace('%KEYS%', m['keys'])
           .replace('%ACC%', tint(m.get('bg', '#101830'))[0]).replace('%SURF%', tint(m.get('bg', '#101830'))[1]).replace('%PANEL%', tint(m.get('bg', '#101830'))[2]).replace('%BG%', m.get('bg', '#101830')).replace('%NAME_JSON%', json.dumps(n)).replace('%MODES_JSON%', json.dumps(m['modes'])).replace('%PAD_JSON%', json.dumps(m.get('pad'))).replace('%TOUCH_JSON%', json.dumps(m.get('touch'))).replace('%PREC_JSON%', json.dumps(m.get('precise'))).replace('%SCRIPT%', '<\/script><script>' if False else js))
    open(os.path.join(d, 'index.html'), 'w').write(out); print('assembled', n)
