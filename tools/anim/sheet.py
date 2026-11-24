"""Contact sheet of rendered check frames: python3 tools/anim/sheet.py out.png pattern ...

Run from tools/anim/.work after `node tools/anim/build.mjs <patterns> --frames`, which renders
eight evenly spaced frames per pattern (<pattern>-f0.png .. -f7.png).
"""
import glob
import re
import sys

from PIL import Image, ImageDraw

W = H = 360
S = 0.42
COLS = 8
CELL = int(W * S)
rows = []
for name in sys.argv[2:]:
    files = sorted(glob.glob(f"{name}-f*.png"), key=lambda f: int(re.search(r"-f(\d+)\.png$", f).group(1)))
    rows.append((name, files))
sheet = Image.new("RGB", (CELL * COLS + 10, (CELL + 16) * len(rows)), (16, 16, 18))
draw = ImageDraw.Draw(sheet)
for r, (name, files) in enumerate(rows):
    y = r * (CELL + 16)
    draw.text((4, y + 2), name, fill=(230, 230, 230))
    for c, f in enumerate(files[:COLS]):
        im = Image.open(f).convert("RGB").resize((CELL, CELL))
        sheet.paste(im, (c * CELL + 5, y + 14))
        draw.text((c * CELL + 8, y + 16), f"{c}/8", fill=(120, 120, 130))
sheet.save(sys.argv[1])
