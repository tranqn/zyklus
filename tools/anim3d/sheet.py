"""Contact sheet of 3D key poses: python3 tools/anim3d/sheet.py out.png exercise [exercise ...]

Renders nothing itself: run `blender -b --factory-startup -P tools/anim3d/build.py -- <ex> --stills --size 300`
first; the key frames land in tools/anim3d/.work/<ex>-<theme>/. Up to 6 frames per row.
"""
import glob
import os
import sys

from PIL import Image, ImageDraw

here = os.path.dirname(os.path.abspath(__file__))
theme = os.environ.get("THEME", "light")
CELL, COLS = 220, 6
rows = []
for name in sys.argv[2:]:
    files = sorted(glob.glob(os.path.join(here, ".work", f"{name}-{theme}", "*.png")))
    if len(files) > COLS:
        files = [files[round(i * (len(files) - 1) / (COLS - 1))] for i in range(COLS)]
    rows.append((name, files))
sheet = Image.new("RGB", (CELL * COLS, (CELL + 18) * len(rows)), (20, 22, 26))
draw = ImageDraw.Draw(sheet)
for r, (name, files) in enumerate(rows):
    y = r * (CELL + 18)
    draw.text((6, y + 3), name, fill=(235, 235, 235))
    for c, f in enumerate(files):
        sheet.paste(Image.open(f).convert("RGB").resize((CELL, CELL)), (c * CELL, y + 18))
sheet.save(sys.argv[1])
print(sys.argv[1])
