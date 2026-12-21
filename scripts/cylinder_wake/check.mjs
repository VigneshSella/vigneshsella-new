// Integrates the three reduced models at a = 0.15 with the browser code (assets/demos/cylinder-wake/cyl.js)
// on the served files, and compares with the stored errors_<model> (adaptive RK45, rtol 1e-6).
//
//   node scripts/cylinder_wake/check.mjs
//
// The export has no FE mass matrix and no full HF velocity states, so the error itself cannot be recomputed here.
// What is checked: |e_RK4(t) - e_RK45(t)| <= ||V (q_RK4 - q_RK45)||_M / ||x(t)||_M (triangle inequality), with
// q_RK45, G = V^T M V and ||x||_M^2 from check_reference.py (M: lumped P1 mass on the export's triangles).
// Pass: bound < 0.05 percentage points at t = 4, 6, 10, 20 s for every model.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, "../../assets/demos/cylinder-wake");
const core = createRequire(import.meta.url)(join(assets, "cyl.js"));
const index = JSON.parse(readFileSync(join(assets, "index.json"), "utf8"));
const ref = JSON.parse(readFileSync(join(here, "check_reference.json"), "utf8"));
const read = async (name) => {
  const b = readFileSync(join(assets, name));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
};

const D = await core.loadData(index, read);
const a = index.ref_param_index,
  et = index.error_times;
const label = { hf_opinf: "HF OpInf", mf_opinf_a1: "MF-OpInf Alloc 1", mf_opinf_a2: "MF-OpInf Alloc 2" };
const pct = (v) => (100 * v).toFixed(4).padStart(8);
let pass = true;

console.log(`a = ${index.params[a]}, RK4 dt = ${core.DT} s, errors in percent, bound in percentage points\n`);
console.log("model              t   stored (served)  stored (export)  |e_RK4 - stored| <=   |q_RK4 - q_RK45|");
for (const m of core.MODELS) {
  const M = D.models[m],
    r = M.r,
    R = ref.models[m];
  const t0 = performance.now();
  const Q = core.integrate(M, M.q0.subarray(a * r, (a + 1) * r));
  const ms = performance.now() - t0;
  ref.times.forEach((t, k) => {
    const f = Math.round((t - core.T0) / core.DT_FRAME),
      q = Q.subarray(f * r, (f + 1) * r);
    const dq = q.map((v, i) => v - R.q_rk45[k][i]);
    let g = 0;
    for (let i = 0; i < r; i++) for (let j = 0; j < r; j++) g += dq[i] * R.gram_M[i][j] * dq[j];
    const bound = Math.sqrt(Math.max(g, 0) / ref.x_norm2_M[k]);
    const served = M.errors[a * et.count + Math.round((t - et.start) / et.step)];
    const ok = bound < 5e-4 && Math.abs(served - R.stored_errors[k]) < 1e-6;
    pass &&= ok;
    console.log(
      `${(k ? "" : label[m]).padEnd(17)}${String(t).padStart(4)}  ${pct(served)}         ${pct(R.stored_errors[k])}         ${(100 * bound).toExponential(2).padStart(9)}  ${ok ? "ok" : "FAIL"}     ${Math.hypot(...dq).toExponential(2)}`
    );
  });
  console.log(`${"".padEnd(17)}integration 4 to 20 s: ${ms.toFixed(1)} ms in node\n`);
}

// Interpolated initial conditions: leave out each stored parameter in turn (except the two ends of the range),
// interpolate its initial condition from the others and compare the two reduced trajectories at every frame.
// Pass: largest difference below 0.5 percent of the norm of the reconstructed velocity (V has orthonormal columns).
console.log("\nInitial condition interpolated in a, largest difference over all frames");
const P = index.params;
for (const m of core.MODELS) {
  const M = D.models[m],
    r = M.r,
    mean2 = M.mean.reduce((s, v) => s + v * v, 0);
  let worst = 0;
  for (let i = 0; i < P.length; i++) {
    if (P[i] === Math.min(...P) || P[i] === Math.max(...P)) continue;
    const Q = core.integrate(M, core.initialState(M, P, P[i])),
      R = core.integrate(M, core.initialState(M, P, P[i], i));
    for (let f = 0; f < Q.length; f += r) {
      let d = 0,
        n = mean2;
      for (let k = f; k < f + r; k++) {
        d += (Q[k] - R[k]) ** 2;
        n += Q[k] ** 2;
      }
      worst = Math.max(worst, Math.sqrt(d / n));
    }
  }
  if (!(worst < 0.005)) pass = false;
  console.log(`${label[m].padEnd(18)} ${(100 * worst).toFixed(3)} %`);
}

console.log(pass ? "PASS: all checks within their bounds" : "FAIL");
process.exit(pass ? 0 : 1);
