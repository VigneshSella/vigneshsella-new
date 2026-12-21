"""Project card, post and publication images: HF reference velocity magnitude at a = 0.15.

Usage:
    python scripts/cylinder_wake/make_card_image.py [EXPORT_DIR] [OUT_DIR] [TIME ...]

Defaults: EXPORT_DIR = demo_shell/cylinder, OUT_DIR = assets/img/projects, time 14.2 s (the card image).
Writes cylinder_wake_t<TIME>.png for each time (frames exist every 0.1 s from t = 4 to 20), cropped to the wake.
For the first time it also writes cylinder_wake_channel.png (whole channel, blog post) and, in the sibling folder
publication_preview, cylinder_wake.png (the card crop at a smaller size, `preview` in _bibliography/papers.bib).
Requires numpy, matplotlib and Pillow. Colours are those of the demo: viridis, 0 to the export's color max.

Size: al-folio cards set only `width: 100%` with automatic height (_sass/_components.scss, `.projects .card img`),
so the image sets the card's aspect ratio. 1204:644 is the ratio of the neighbouring research card (pyciemss.png);
1400 px is the largest width in `imagemagick.widths` (_config.yml).
"""

import io
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.tri import Triangulation
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "demo_shell" / "cylinder"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "assets" / "img" / "projects"
TIMES = [float(t) for t in sys.argv[3:]] or [14.2]
W, H = 1400, 749
CHANNEL_X = (0.0, 2.2)
CHANNEL_W = 1800
PREVIEW_W = 800
OVERSAMPLE = 2
Y0, Y1 = 0.0, 0.41  # full channel height
X0 = 0.1  # the cylinder spans x = 0.15 to 0.25
X1 = X0 + (Y1 - Y0) * W / H

vmax = json.loads((SRC / "manifest.json").read_text())["colors"]["speed"][2]
nodes, tris, hf = (np.load(SRC / f"{k}.npy") for k in ("nodes", "triangles", "hf_speed_a0.15"))
tri = Triangulation(nodes[:, 0], nodes[:, 1], tris)
PREVIEW = OUT.parent / "publication_preview"
OUT.mkdir(parents=True, exist_ok=True)
PREVIEW.mkdir(parents=True, exist_ok=True)


def render(speed, path, x0, x1, w, h):
    fig = plt.figure(figsize=(w / 100, h / 100), dpi=100 * OVERSAMPLE)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_axis_off()
    ax.tripcolor(tri, speed, shading="gouraud", cmap="viridis", vmin=0, vmax=vmax)
    ax.set_xlim(x0, x1), ax.set_ylim(Y0, Y1)
    buf = io.BytesIO()
    fig.savefig(buf, format="png", transparent=True)  # the cylinder stays transparent, as in the demo
    plt.close(fig)
    Image.open(buf).convert("RGBA").resize((w, h), Image.Resampling.LANCZOS).save(path, optimize=True)
    print(f"wrote {path}: {w} x {h}, {path.stat().st_size / 1e3:.0f} kB")


for t in TIMES:
    i = int(round((t - 4) / 0.1))
    if not 0 <= i < len(hf) or abs(4 + 0.1 * i - t) > 1e-6:
        sys.exit(f"no HF frame at t = {t:g}")
    render(hf[i], OUT / f"cylinder_wake_t{t:.1f}.png", X0, X1, W, H)
    if t == TIMES[0]:
        channel_h = round(CHANNEL_W * (Y1 - Y0) / (CHANNEL_X[1] - CHANNEL_X[0]))
        render(hf[i], OUT / "cylinder_wake_channel.png", *CHANNEL_X, CHANNEL_W, channel_h)
        render(hf[i], PREVIEW / "cylinder_wake.png", X0, X1, PREVIEW_W, round(PREVIEW_W * H / W))
