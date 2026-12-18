#!/usr/bin/env python3
"""Regenerates the mini-game cards between <!--GAMES-->...<!--/GAMES--> in depth-arcade/previews.html and arcade-hub/pages-cards.html from games/*/meta.json."""
import json, os, re
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ms = []
for n in sorted(os.listdir(os.path.join(R, 'games'))):
    f = os.path.join(R, 'games', n, 'meta.json')
    if os.path.isfile(f): m = json.load(open(f)); ms.append((n, m))
def sub(path, block, anchor_before=None):
    s = open(os.path.join(R, path)).read(); pat = re.compile(r'<!--GAMES-->.*?<!--/GAMES-->', re.S); new = f'<!--GAMES-->{block}<!--/GAMES-->'
    if pat.search(s): s = pat.sub(lambda m: new, s)
    else: assert anchor_before in s, anchor_before; s = s.replace(anchor_before, new + anchor_before, 1)
    open(os.path.join(R, path), 'w').write(s)
prev = '<h2>Mini games (new, 1-2 players)</h2>' + ''.join(f'<a class="c" href="{n}/preview1/"><b>{m["emoji"]} {m["title"]}<i>PREVIEW</i></b><span>{m["blurb"]}</span></a>' for n, m in ms)
sub('depth-arcade/previews.html', prev, '<h2>Brawl</h2>')
HEAD = ('<style>.card.mini{padding:12px 14px}.card.mini h2{font-size:1rem;margin:0 0 4px}.card.mini p{font-size:.78rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.card.mini .badge{display:none}'
        '@media(max-width:640px){main{grid-template-columns:repeat(2,1fr)!important;gap:10px!important;padding:10px!important}.card{padding:14px}.card.mini{padding:10px 12px}}</style>'
        '<input type="search" placeholder="🔎 Search games (e.g. chess, race, puzzle)" style="grid-column:1/-1;padding:12px 14px;border-radius:12px;border:1px solid #2a3558;background:#0f1530;color:#e8ecf4;font-size:1rem" '
        'oninput="var q=this.value.toLowerCase();document.querySelectorAll(\'a.card.mini\').forEach(function(a){a.style.display=a.textContent.toLowerCase().indexOf(q)<0?\'none\':\'\'})"> ')
cards = HEAD + ''.join(f'<a class="card live mini" href="{n}/preview1/"><h2>{m["emoji"]} {m["title"]}</h2><p>{m["blurb"]}</p><span class="badge">New · try it</span></a> ' for n, m in ms)
sub('arcade-hub/pages-cards.html', cards, '<a class="card live" href="splat/preview1/">')
