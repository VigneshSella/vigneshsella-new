"""Reference values for check.mjs (not served to the browser).

Usage:
    python scripts/cylinder_wake/check_reference.py [EXPORT_DIR]

Writes scripts/cylinder_wake/check_reference.json with, for each model at a = 0.15:
  - q at t = 4, 6, 10, 20 s from scipy RK45 (rtol 1e-6, atol 1e-8), the integrator behind errors_<model>;
  - G = V^T M V, with M a lumped (row-sum) P1 mass matrix on the export's triangles;
  - ||x||_M^2 of the HF state at those times, from the HF nodal speed with the same lumped mass.
The export has no FE mass matrix and no full HF velocity states, so the browser cannot recompute the error.
check.mjs instead bounds |e_RK4 - e_RK45| <= ||V (q_RK4 - q_RK45)||_M / ||x||_M (triangle inequality),
with M approximated as above. Requires numpy and scipy.
"""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parents[1] / "demo_shell" / "cylinder"
TIMES = [4.0, 6.0, 10.0, 20.0]
load = lambda name: np.load(SRC / name)
man = json.loads((SRC / "manifest.json").read_text())
integ = man["integration"]

nodes, tris, dof = load("nodes.npy"), load("triangles.npy"), load("dof_map.npy")
p = nodes[tris]
area = 0.5 * np.abs((p[:, 1, 0] - p[:, 0, 0]) * (p[:, 2, 1] - p[:, 0, 1]) - (p[:, 2, 0] - p[:, 0, 0]) * (p[:, 1, 1] - p[:, 0, 1]))
mass = np.zeros(len(nodes))
np.add.at(mass, tris.ravel(), np.repeat(area / 3, 3))
w = mass[dof]  # weight per interleaved entry

params = load("params.npy")
ia = int(np.argmin(np.abs(params - 0.15)))
times = load("times.npy")
hf = load("hf_speed_a0.15.npy").astype(np.float64)
frames = [int(round((t - 4.0) / 0.1)) for t in TIMES]
xnorm2 = [float(mass @ hf[f] ** 2) for f in frames]

out = {"param": float(params[ia]), "times": TIMES, "x_norm2_M": xnorm2, "models": {}}
for m in ["hf_opinf", "mf_opinf_a1", "mf_opinf_a2"]:
    c, A, H, V = load(f"c_{m}.npy"), load(f"A_{m}.npy"), load(f"H_{m}.npy"), load(f"basis_{m}.npy")
    q0 = load(f"q0_{m}.npy")[ia]
    I = np.column_stack(np.tril_indices(len(c)))
    rhs = lambda t, q: c + A @ q + H @ np.prod(q[I], axis=1)
    sol = solve_ivp(rhs, (integ["start_s"], integ["end_s"]), q0, method=integ["method"], rtol=integ["rtol"], atol=integ["atol"], t_eval=TIMES)
    assert sol.success
    ti = [int(np.argmin(np.abs(times - t))) for t in TIMES]
    out["models"][m] = {
        "q_rk45": sol.y.T.tolist(),
        "gram_M": (V.T @ (w[:, None] * V)).tolist(),
        "stored_errors": load(f"errors_{m}.npy")[ia, ti].tolist(),
    }
(HERE / "check_reference.json").write_text(json.dumps(out) + "\n")
print("wrote", HERE / "check_reference.json")
