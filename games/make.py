#!/usr/bin/env python3
"""Assembles games/<name>/index.html from games/_shell.html + games/<name>/meta.json + games/<name>/game.js. usage: make.py [name ...]"""
import json, os, sys
R = os.path.dirname(os.path.abspath(__file__)); shell = open(os.path.join(R, '_shell.html')).read()
names = sys.argv[1:] or sorted(d for d in os.listdir(R) if os.path.isfile(os.path.join(R, d, 'meta.json')))
for n in names:
    d = os.path.join(R, n); m = json.load(open(os.path.join(d, 'meta.json'))); js = open(os.path.join(d, 'game.js')).read()
    t = m['title']; a, b = (t.split(' ', 1) + [''])[:2]
    out = (shell.replace('%TITLE_HTML%', f'{a} <span>{b}</span>' if b else t).replace('%TITLE%', t).replace('%DESC%', m['desc']).replace('%KEYS%', m['keys'])
           .replace('%BG%', m.get('bg', '#101830')).replace('%NAME_JSON%', json.dumps(n)).replace('%MODES_JSON%', json.dumps(m['modes'])).replace('%PAD_JSON%', json.dumps(m.get('pad'))).replace('%TOUCH_JSON%', json.dumps(m.get('touch'))).replace('%PREC_JSON%', json.dumps(m.get('precise'))).replace('%SCRIPT%', '<\/script><script>' if False else js))
    open(os.path.join(d, 'index.html'), 'w').write(out); print('assembled', n)
