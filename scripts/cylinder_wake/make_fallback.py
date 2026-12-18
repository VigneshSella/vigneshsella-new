"""Static fallback image for very small screens: HF FOM, HF OpInf and MF-OpInf Alloc 1 at a = 0.15, t = 10.

Usage:
    python scripts/cylinder_wake/make_fallback.py [EXPORT_DIR] [OUT_PNG]

Defaults: EXPORT_DIR = demo_shell/cylinder, OUT_PNG = assets/demos/cylinder-wake/fallback.png.
Requires numpy, scipy, matplotlib (with Pillow). Reduced states from scipy RK45 as in the export manifest.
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
from scipy.integrate import solve_ivp

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "demo_shell" / "cylinder"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "assets" / "demos" / "cylinder-wake" / "fallback.png"
T = 10.0
load = lambda name: np.load(SRC / name)
man = json.loads((SRC / "manifest.json").read_text())
vmax = man["colors"]["speed"][2]
integ = man["integration"]

nodes, tris, dof = load("nodes.npy"), load("triangles.npy"), load("dof_map.npy")
tri = Triangulation(nodes[:, 0], nodes[:, 1], tris)
params = load("params.npy")
ia = int(np.argmin(np.abs(params - 0.15)))


def rom_speed(m):
    c, A, H, V, mean = (load(f"{k}_{m}.npy") for k in ("c", "A", "H", "basis", "mean"))
    I = np.column_stack(np.tril_indices(len(c)))
    sol = solve_ivp(lambda t, q: c + A @ q + H @ np.prod(q[I], axis=1), (integ["start_s"], T), load(f"q0_{m}.npy")[ia], method="RK45", rtol=integ["rtol"], atol=integ["atol"])
    x = mean + V @ sol.y[:, -1]
    u, v = np.zeros(len(nodes)), np.zeros(len(nodes))
    u[dof[0::2]], v[dof[1::2]] = x[0::2], x[1::2]
    return np.hypot(u, v)


fields = [("HF FOM", load("hf_speed_a0.15.npy")[int(round((T - 4) / 0.1))]), ("HF OpInf", rom_speed("hf_opinf")), ("MF-OpInf Alloc 1", rom_speed("mf_opinf_a1"))]
plt.rcParams.update({"font.family": "serif", "mathtext.fontset": "cm", "font.size": 8})
fig, axs = plt.subplots(3, 1, figsize=(3.4, 2.9), dpi=220, sharex=True, gridspec_kw={"hspace": 0.45})
for ax, (name, s) in zip(axs, fields):
    im = ax.tripcolor(tri, s, shading="gouraud", cmap="viridis", vmin=0, vmax=vmax, rasterized=True)
    ax.set_aspect("equal")
    ax.set_xlim(0, 2.2), ax.set_ylim(0, 0.41), ax.set_yticks([0, 0.4])
    ax.set_title(name, loc="left", fontsize=8, pad=2)
    for sp in ax.spines.values():
        sp.set_linewidth(0.6)
    ax.tick_params(width=0.6, length=2.5, labelsize=7)
axs[-1].set_xticks([0, 1, 2]), axs[-1].set_xlabel("$x$", labelpad=1)
cb = fig.colorbar(im, ax=axs, orientation="horizontal", fraction=0.05, pad=0.16, aspect=30, ticks=np.linspace(0, vmax, 5))
cb.ax.set_xticklabels(["0"] + [f"{v:.2g}" for v in np.linspace(0, vmax, 5)[1:]], fontsize=7)
cb.set_label(f"Velocity magnitude, $a = {params[ia]:g}$, $t = {T:g}$", fontsize=7)
cb.outline.set_linewidth(0.6)
buf = io.BytesIO()
fig.savefig(buf, format="png", dpi=220, bbox_inches="tight", pad_inches=0.03)
Image.open(buf).convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT).save(OUT, optimize=True)
print("wrote", OUT, OUT.stat().st_size, "bytes")
