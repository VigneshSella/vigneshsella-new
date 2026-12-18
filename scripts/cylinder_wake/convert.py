"""Convert the MF-OpInf cylinder wake export (.npy + manifest.json) to compact browser files.

Usage:
    python scripts/cylinder_wake/convert.py [EXPORT_DIR] [OUT_DIR]

Defaults: EXPORT_DIR = demo_shell/cylinder, OUT_DIR = assets/demos/cylinder-wake.
Requires numpy. All binaries are little-endian, C order, no header; index.json lists dtype and shape.
"""

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "demo_shell" / "cylinder"
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "assets" / "demos" / "cylinder-wake"
MODELS = ["hf_opinf", "mf_opinf_a1", "mf_opinf_a2"]
REF_PARAM = 0.15
ERROR_STRIDE = 4  # keep every 4th error sample (0.02 s); includes t = 4, 6, 10, 20
F16_LIMIT = 1e-3  # float16 allowed only if added speed error < 0.1 % of the color range

man = json.loads((SRC / "manifest.json").read_text())
load = lambda name: np.load(SRC / name)
OUT.mkdir(parents=True, exist_ok=True)
index = {"files": {}}


def write(key, arr, dtype):
    arr = np.ascontiguousarray(arr, dtype=np.dtype(dtype).newbyteorder("<"))
    name = f"{key}.bin"
    (OUT / name).write_bytes(arr.tobytes())
    index["files"][key] = {"file": name, "dtype": np.dtype(dtype).name, "shape": list(arr.shape)}
    return arr


def speed(V, mean, q):
    """Nodal speed for node-major state rows (2n = u, 2n+1 = v). q: (frames, r)."""
    x = mean[None, :] + q @ V.T
    return np.hypot(x[:, 0::2], x[:, 1::2])


# ---------------------------------------------------------------- mesh and state layout
nodes = load("nodes.npy")
tris = load("triangles.npy")
dof = load("dof_map.npy")
n_nodes = nodes.shape[0]
assert tris.min() == 0 and tris.max() == n_nodes - 1
# Manifest: x[2*i] = u_i, x[2*i+1] = v_i at node dof_map[2*i] = dof_map[2*i+1].
# Reorder rows so that row 2n is u and row 2n+1 is v at node n.
perm = np.empty(2 * n_nodes, dtype=np.int64)
perm[2 * dof[0::2]] = np.arange(0, 2 * n_nodes, 2)
perm[2 * dof[1::2] + 1] = np.arange(1, 2 * n_nodes, 2)
assert np.array_equal(np.sort(perm), np.arange(2 * n_nodes))

write("nodes", nodes, "f4")
write("triangles", tris, "u2" if n_nodes < 65536 else "i4")

params = load("params.npy")
split = load("param_split.npy")
times = load("times.npy")
ia = int(np.argmin(np.abs(params - REF_PARAM)))
assert abs(params[ia] - REF_PARAM) < 1e-12
cmax = float(man["colors"]["speed"][2])

# ---------------------------------------------------------------- HF reference frames
hf = load("hf_speed_a0.15.npy")
hf16 = hf.astype("<f2").astype(np.float64)
hf_err = float(np.abs(hf16 - hf).max() / cmax)
hf_dtype = "f2" if hf_err < F16_LIMIT else "f4"
write("hf_speed", hf, hf_dtype)

# Optional per-parameter HF speed frames (lazy-loaded by the viewer).
hf_by_param = []
hf_f16_errs = {}
for i, a in enumerate(params):
    if i == ia:
        hf_by_param.append(index["files"]["hf_speed"])
        hf_f16_errs[str(float(a))] = hf_err
        continue
    name = f"hf_speed_a{float(a):g}.npy"
    if float(a) == 0.0 and not (SRC / name).exists():
        name = "hf_speed_a0.0.npy"
    p = SRC / name
    if not p.exists():
        hf_by_param.append(None)
        continue
    arr = np.load(p)
    err = float(np.abs(arr.astype("<f2").astype(np.float64) - arr).max() / cmax)
    dt = "f2" if err < F16_LIMIT else "f4"
    out_name = f"{p.stem}.bin"
    np.ascontiguousarray(arr, dtype=np.dtype(dt).newbyteorder("<")).tofile(OUT / out_name)
    hf_by_param.append({"file": out_name, "dtype": np.dtype(dt).name, "shape": list(arr.shape)})
    hf_f16_errs[str(float(a))] = err

# ---------------------------------------------------------------- reduced models
report = {"hf_speed": hf_err, "hf_speed_by_param": hf_f16_errs}
models = {}
for m in MODELS:
    V = load(f"basis_{m}.npy")[perm]
    mean = load(f"mean_{m}.npy")[perm]
    r = V.shape[1]
    H = load(f"H_{m}.npy")
    assert H.shape == (r, r * (r + 1) // 2)
    # Float16 check on the reconstructed speed along the HF projection at a = 0.15 (typical q range),
    # using the float32 mean that is actually served.
    q = load(f"hf_q_a0.15_{m}.npy")
    mean32 = mean.astype("<f4").astype(np.float64)
    ref = speed(V, mean, q)
    s16 = speed(V.astype("<f2").astype(np.float64), mean32, q)
    s32 = speed(V.astype("<f4").astype(np.float64), mean32, q)
    e16 = float(np.abs(s16 - ref).max() / cmax)
    e32 = float(np.abs(s32 - ref).max() / cmax)
    report[f"basis_{m}"] = e16
    bdtype = "f2" if e16 < F16_LIMIT else "f4"
    write(f"basis_{m}", V, bdtype)
    write(f"mean_{m}", mean, "f4")
    write(f"c_{m}", load(f"c_{m}.npy"), "f4")
    write(f"A_{m}", load(f"A_{m}.npy"), "f4")
    write(f"H_{m}", H, "f4")
    write(f"q0_{m}", load(f"q0_{m}.npy"), "f4")
    write(f"errors_{m}", load(f"errors_{m}.npy")[:, ::ERROR_STRIDE], "f4")
    mm = man["models"][m]
    models[m] = {"r": r, "verification_a0.15": mm["verification_a0.15"]}
    print(f"{m}: r = {r}, basis {bdtype}, max speed error float16 {100 * e16:.4f} %, float32 {100 * e32:.5f} % of color range")

print(f"hf_speed: {hf_dtype}, max speed error float16 {100 * hf_err:.4f} % of color range")

etimes = times[::ERROR_STRIDE]
for t in (4.0, 6.0, 10.0, 20.0):
    assert np.isclose(etimes, t).any()
geo = man["geometry"]
index.update(
    {
        "source": {"commit": man["commit"], "notebook": man["notebook"], "preset": man["preset"]},
        "n_nodes": int(n_nodes),
        "state": "Node-major after dof_map: row 2n = u, row 2n+1 = v at node n. x_hat = mean + V q. Speed = hypot(u, v).",
        "quadratic": "dq/dt = c + A q + H s, s[j*(j+1)/2 + i] = q[i] q[j] for 0 <= i <= j < r (order 00, 01, 11, 02, 12, 22, ...).",
        "params": [float(a) for a in params],
        "param_split": [str(s) for s in split],
        "ref_param_index": ia,
        "t0": float(man["integration"]["start_s"]),
        "t1": float(man["integration"]["end_s"]),
        "error_times": {"start": float(etimes[0]), "step": float(etimes[1] - etimes[0]), "count": int(len(etimes))},
        "error": man["error"],
        "hf_frames": {"start": 4.0, "step": 0.1, "count": int(hf.shape[0])},
        "hf_speed_by_param": hf_by_param,
        "windows": [["training", 4, 6], ["validation", 6, 10], ["prediction", 10, 20]],
        "colors": {"map": man["colors"]["speed"][0], "min": float(man["colors"]["speed"][1]), "max": cmax},
        "geometry": {"center": geo["center"], "radius": geo["radius"], "window": geo["domain_and_plot_window"]},
        "models": models,
        "float16_max_speed_error_fraction_of_range": report,
    }
)
(OUT / "index.json").write_text(json.dumps(index, indent=1) + "\n")

total = sum(p.stat().st_size for p in OUT.glob("*.bin")) + (OUT / "index.json").stat().st_size
print(f"data files: {len(index['files'])} binaries + index.json, {total / 1e6:.3f} MB ({total / 2**20:.3f} MiB)")
