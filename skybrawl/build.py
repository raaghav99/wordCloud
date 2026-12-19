#!/usr/bin/env python3
"""Assembles skybrawl/src/* into skybrawl/index.html and copies it to depth-arcade/skybrawl/preview1/index.html (single static file, no dependencies)."""
import os, shutil
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = os.path.join(R, 'skybrawl', 'src')
head = open(os.path.join(S, 'head.html')).read()
js = '\n'.join(open(os.path.join(S, f)).read() for f in ['engine.js', 'world.js', 'fight.js', 'render.js', 'ui.js'])
out = head + js + '\n</script></body></html>\n'
open(os.path.join(R, 'skybrawl', 'index.html'), 'w').write(out)
d = os.path.join(R, 'depth-arcade', 'skybrawl', 'preview1'); os.makedirs(d, exist_ok=True); shutil.copy(os.path.join(R, 'skybrawl', 'index.html'), os.path.join(d, 'index.html'))
print('built', len(out) // 1024, 'KB')
