/*
 * Cylinder wake viewer for the MF-OpInf quadratic reduced models
 *   dq/dt = c + A q + H s(q),   s[j(j+1)/2 + i] = q_i q_j  (0 <= i <= j < r; order 00, 01, 11, 02, 12, 22, ...)
 *   x_hat = mean + V q,  state rows node-major: 2n = u, 2n + 1 = v at node n.
 * Data: files listed in index.json, written by scripts/cylinder_wake/convert.py. No libraries.
 * The numerical core is also loaded by scripts/cylinder_wake/check.mjs (CommonJS export at the end).
 */
(function () {
  "use strict";

  const T0 = 4,
    T1 = 20,
    DT = 0.005,
    DT_FRAME = 0.1; // RK4 step; frames match the HF reference frames
  const MODELS = ["hf_opinf", "mf_opinf_a1", "mf_opinf_a2"];

  // ------------------------------------------------------------------ data loading
  const F16 = (() => {
    const t = new Float32Array(65536);
    for (let h = 0; h < 65536; h++) {
      const s = h & 0x8000 ? -1 : 1,
        e = (h >> 10) & 31,
        f = h & 1023;
      t[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? (f ? NaN : s * Infinity) : s * (1 + f / 1024) * 2 ** (e - 15);
    }
    return t;
  })();

  function view(buf, dtype, keepHalf) {
    switch (dtype) {
      case "float32":
        return new Float32Array(buf);
      case "uint16":
        return new Uint16Array(buf);
      case "int32":
        return new Int32Array(buf);
      case "float16": {
        const h = new Uint16Array(buf);
        if (keepHalf) return h;
        const out = new Float32Array(h.length);
        for (let i = 0; i < h.length; i++) out[i] = F16[h[i]];
        return out;
      }
      default:
        throw new Error("unknown dtype " + dtype);
    }
  }

  // read(name) -> Promise<ArrayBuffer>. Returns everything needed for integration and drawing.
  async function loadData(index, read) {
    const F = index.files,
      get = async (key, keepHalf) => view(await read(F[key].file), F[key].dtype, keepHalf);
    const D = { index, nNodes: index.n_nodes, params: index.params, models: {} };
    const jobs = [
      get("nodes").then((v) => (D.xy = v)),
      get("triangles").then((v) => (D.tris = v)),
      get("hf_speed", true).then((v) => (D.hf = v)), // float16 kept as bits, decoded per frame
    ];
    for (const m of MODELS) {
      const M = (D.models[m] = { r: index.models[m].r });
      jobs.push(
        get("basis_" + m).then((v) => (M.V = v)),
        get("mean_" + m).then((v) => (M.mean = v)),
        get("c_" + m).then((v) => (M.c = Float64Array.from(v))),
        get("A_" + m).then((v) => (M.A = Float64Array.from(v))),
        get("H_" + m).then((v) => (M.H = Float64Array.from(v))),
        get("q0_" + m).then((v) => (M.q0 = v)),
        get("errors_" + m).then((v) => (M.errors = v))
      );
    }
    await Promise.all(jobs);
    return D;
  }

  // ------------------------------------------------------------------ reduced model integration
  function rhs(m, q, out) {
    const r = m.r,
      A = m.A,
      H = m.H,
      c = m.c,
      s = m.s,
      K = s.length;
    let k = 0;
    for (let j = 0; j < r; j++) {
      const qj = q[j];
      for (let i = 0; i <= j; i++) s[k++] = q[i] * qj;
    }
    for (let a = 0; a < r; a++) {
      let v = c[a];
      const Aa = a * r,
        Ha = a * K;
      for (let b = 0; b < r; b++) v += A[Aa + b] * q[b];
      for (let b = 0; b < K; b++) v += H[Ha + b] * s[b];
      out[a] = v;
    }
  }

  // Classical RK4 with fixed step dt from t0 to t1; returns q at t0 + f * dtFrame as one Float64Array (frames x r).
  // Stops (NaN from then on) if the state stops being finite.
  function integrate(m, q0, t0 = T0, t1 = T1, dt = DT, dtFrame = DT_FRAME) {
    const r = m.r;
    m.s = m.s || new Float64Array((r * (r + 1)) / 2);
    const nF = Math.round((t1 - t0) / dtFrame) + 1,
      every = Math.round(dtFrame / dt);
    const out = new Float64Array(nF * r).fill(NaN);
    const q = Float64Array.from(q0),
      k1 = new Float64Array(r),
      k2 = new Float64Array(r),
      k3 = new Float64Array(r),
      k4 = new Float64Array(r),
      y = new Float64Array(r);
    const h2 = 0.5 * dt,
      h6 = dt / 6;
    out.set(q, 0);
    for (let f = 1; f < nF; f++) {
      for (let st = 0; st < every; st++) {
        rhs(m, q, k1);
        for (let i = 0; i < r; i++) y[i] = q[i] + h2 * k1[i];
        rhs(m, y, k2);
        for (let i = 0; i < r; i++) y[i] = q[i] + h2 * k2[i];
        rhs(m, y, k3);
        for (let i = 0; i < r; i++) y[i] = q[i] + dt * k3[i];
        rhs(m, y, k4);
        for (let i = 0; i < r; i++) q[i] += h6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      }
      let ok = true;
      for (let i = 0; i < r; i++) if (!Number.isFinite(q[i])) ok = false;
      if (!ok) break;
      out.set(q, f * r);
    }
    return out;
  }

  // Reduced initial condition at any parameter a: the stored state where one exists, otherwise a cubic
  // (Lagrange) in a through two stored parameters on each side, shifted inward at the ends of the range.
  // skip: index of a stored parameter to leave out (used by check.mjs).
  function initialState(M, params, a, skip = -1) {
    const r = M.r,
      at = (i) => M.q0.subarray(i * r, (i + 1) * r),
      ord = params.map((_, i) => i).filter((i) => i !== skip);
    const hit = ord.find((i) => Math.abs(params[i] - a) < 1e-9);
    if (hit !== undefined) return at(hit);
    ord.sort((i, j) => params[i] - params[j]);
    const above = ord.findIndex((i) => params[i] > a),
      first = Math.max(0, Math.min(ord.length - 4, (above < 0 ? ord.length : above) - 2)),
      nb = ord.slice(first, first + 4),
      out = new Float64Array(r);
    for (const j of nb) {
      let w = 1;
      for (const l of nb) if (l !== j) w *= (a - params[l]) / (params[j] - params[l]);
      const qj = at(j);
      for (let k = 0; k < r; k++) out[k] += w * qj[k];
    }
    return out;
  }

  // Speed at the nodes for reduced state q (r values starting at q[o]).
  function speed(M, q, o, out) {
    const N = out.length,
      r = M.r,
      V = M.V,
      mu = M.mean;
    for (let n = 0; n < N; n++) {
      const bu = 2 * n * r,
        bv = bu + r;
      let u = mu[2 * n],
        v = mu[2 * n + 1];
      for (let k = 0; k < r; k++) {
        const qk = q[o + k];
        u += V[bu + k] * qk;
        v += V[bv + k] * qk;
      }
      out[n] = Math.sqrt(u * u + v * v);
    }
    return out;
  }

  // ------------------------------------------------------------------ mesh to image lookup
  // For each pixel centre: the containing triangle's three nodes (0xffff outside the mesh) and barycentric weights.
  function rasterLookup(xy, tris, W, H, box) {
    const idx = new Uint16Array(W * H * 3).fill(0xffff),
      wts = new Float32Array(W * H * 3);
    const sx = W / (box[0][1] - box[0][0]),
      sy = H / (box[1][1] - box[1][0]);
    const px = (n) => (xy[2 * n] - box[0][0]) * sx,
      py = (n) => (box[1][1] - xy[2 * n + 1]) * sy;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t],
        b = tris[t + 1],
        c = tris[t + 2];
      const ax = px(a),
        ay = py(a),
        bx = px(b),
        by = py(b),
        cx = px(c),
        cy = py(c);
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-12) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5)),
        x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5)),
        y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let j = y0; j <= y1; j++) {
        const y = j + 0.5;
        for (let i = x0; i <= x1; i++) {
          const x = i + 0.5;
          const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
          const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
          const l3 = 1 - l1 - l2;
          if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
          const p = 3 * (j * W + i);
          idx[p] = a;
          idx[p + 1] = b;
          idx[p + 2] = c;
          wts[p] = l1;
          wts[p + 1] = l2;
          wts[p + 2] = l3;
        }
      }
    }
    return { idx, wts, W, H };
  }

  // matplotlib viridis, 256 entries
  const VIRIDIS_HEX =
    "44015444025645045745055946075a46085c460a5d460b5e470d60470e6147106347116447136548146748166848176948186a481a6c481b6d481c6e481d6f481f70482071482173482374482475482576482677482878482979472a7a472c7a472d7b472e7c472f7d46307e46327e46337f463480453581453781453882443983443a83443b84433d84433e85423f854240864241864142874144874045884046883f47883f48893e49893e4a893e4c8a3d4d8a3d4e8a3c4f8a3c508b3b518b3b528b3a538b3a548c39558c39568c38588c38598c375a8c375b8d365c8d365d8d355e8d355f8d34608d34618d33628d33638d32648e32658e31668e31678e31688e30698e306a8e2f6b8e2f6c8e2e6d8e2e6e8e2e6f8e2d708e2d718e2c718e2c728e2c738e2b748e2b758e2a768e2a778e2a788e29798e297a8e297b8e287c8e287d8e277e8e277f8e27808e26818e26828e26828e25838e25848e25858e24868e24878e23888e23898e238a8d228b8d228c8d228d8d218e8d218f8d21908d21918c20928c20928c20938c1f948c1f958b1f968b1f978b1f988b1f998a1f9a8a1e9b8a1e9c891e9d891f9e891f9f881fa0881fa1881fa1871fa28720a38620a48621a58521a68522a78522a88423a98324aa8325ab8225ac8226ad8127ad8128ae8029af7f2ab07f2cb17e2db27d2eb37c2fb47c31b57b32b67a34b67935b77937b87838b9773aba763bbb753dbc743fbc7340bd7242be7144bf7046c06f48c16e4ac16d4cc26c4ec36b50c46a52c56954c56856c66758c7655ac8645cc8635ec96260ca6063cb5f65cb5e67cc5c69cd5b6ccd5a6ece5870cf5773d05675d05477d1537ad1517cd2507fd34e81d34d84d44b86d54989d5488bd6468ed64590d74393d74195d84098d83e9bd93c9dd93ba0da39a2da37a5db36a8db34aadc32addc30b0dd2fb2dd2db5de2bb8de29bade28bddf26c0df25c2df23c5e021c8e020cae11fcde11dd0e11cd2e21bd5e21ad8e219dae319dde318dfe318e2e418e5e419e7e419eae51aece51befe51cf1e51df4e61ef6e620f8e621fbe723fde725";
  function makeLutFromHex(hex) {
    const lut = new Uint8Array(768);
    const lut32 = new Uint32Array(256); // packed RGBA as stored in ImageData on little-endian machines
    for (let i = 0; i < 768; i++) lut[i] = parseInt(hex.substr(2 * i, 2), 16);
    for (let i = 0; i < 256; i++) lut32[i] = (255 << 24) | (lut[3 * i + 2] << 16) | (lut[3 * i + 1] << 8) | lut[3 * i];
    return { lut, lut32 };
  }
  const { lut: LUT, lut32: LUT32 } = makeLutFromHex(VIRIDIS_HEX);
  // matplotlib magma, 256 entries
  const MAGMA_HEX =
    "00000401000501010601010802010902020b02020d03030f03031204041405041606051806051a07061c08071e0907200a08220b09240c09260d0a290e0b2b100b2d110c2f120d31130d34140e36150e38160f3b180f3d19103f1a10421c10441d11471e114920114b21114e22115024125325125527125829115a2a115c2c115f2d11612f116331116533106734106936106b38106c390f6e3b0f703d0f713f0f72400f74420f75440f764510774710784910784a10794c117a4e117b4f127b51127c52137c54137d56147d57157e59157e5a167e5c167f5d177f5f187f601880621980641a80651a80671b80681c816a1c816b1d816d1d816e1e81701f81721f817320817521817621817822817922827b23827c23827e24828025828125818326818426818627818827818928818b29818c29818e2a81902a81912b81932b80942c80962c80982d80992d809b2e7f9c2e7f9e2f7fa02f7fa1307ea3307ea5317ea6317da8327daa337dab337cad347cae347bb0357bb2357bb3367ab5367ab73779b83779ba3878bc3978bd3977bf3a77c03a76c23b75c43c75c53c74c73d73c83e73ca3e72cc3f71cd4071cf4070d0416fd2426fd3436ed5446dd6456cd8456cd9466bdb476adc4869de4968df4a68e04c67e24d66e34e65e44f64e55064e75263e85362e95462ea5661eb5760ec5860ed5a5fee5b5eef5d5ef05f5ef1605df2625df2645cf3655cf4675cf4695cf56b5cf66c5cf66e5cf7705cf7725cf8745cf8765cf9785df9795df97b5dfa7d5efa7f5efa815ffb835ffb8560fb8761fc8961fc8a62fc8c63fc8e64fc9065fd9266fd9467fd9668fd9869fd9a6afd9b6bfe9d6cfe9f6dfea16efea36ffea571fea772fea973feaa74feac76feae77feb078feb27afeb47bfeb67cfeb77efeb97ffebb81febd82febf84fec185fec287fec488fec68afec88cfeca8dfecc8ffecd90fecf92fed194fed395fed597fed799fed89afdda9cfddc9efddea0fde0a1fde2a3fde3a5fde5a7fde7a9fde9aafdebacfcecaefceeb0fcf0b2fcf2b4fcf4b6fcf6b8fcf7b9fcf9bbfcfbbdfcfdbf";
  const MAGMA = makeLutFromHex(MAGMA_HEX);
  const ERR_VMAX = 0.2; // default cap; overridden by index.colors.err_max if present

  // Fill a Uint32 pixel buffer from nodal values. Outside the mesh: bg (packed).
  function paint(L, nodal, vmax, px, bg, lut32 = LUT32) {
    const idx = L.idx,
      w = L.wts,
      P = L.W * L.H,
      s = 255 / vmax;
    for (let p = 0, k = 0; p < P; p++, k += 3) {
      const a = idx[k];
      if (a === 0xffff) {
        px[p] = bg;
        continue;
      }
      let c = (w[k] * nodal[a] + w[k + 1] * nodal[idx[k + 1]] + w[k + 2] * nodal[idx[k + 2]]) * s;
      c = c < 0 ? 0 : c > 255 ? 255 : c | 0;
      px[p] = lut32[c];
    }
  }

  const core = { T0, T1, DT, DT_FRAME, MODELS, loadData, rhs, integrate, initialState, speed, rasterLookup, paint, F16 };
  if (typeof module === "object" && module.exports) {
    module.exports = core;
    return;
  }

  // ------------------------------------------------------------------ viewer
  // Shared plot left/right margins (aligned with --cyl-ml in cyl.css). On phones the canvases extend 14px into the page gutter.
  const PHONE = window.matchMedia("(max-width: 575px)");
  const marginLeft = () => (PHONE.matches ? 26 : 48),
    MR = 12;
  const SERIF = '"Latin Modern Roman", "CMU Serif", Georgia, "Times New Roman", serif';
  const COLS = { hf_opinf: "#7a6a5c", mf: "#7b68b0" };
  const NAMES = { hf_opinf: "HF OpInf", mf: "MF-OpInf" };

  const ICON_PLAY = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4 2.5l9 5.5-9 5.5z"/></svg>';
  const ICON_PAUSE =
    '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M3.5 2.5h3.5v11H3.5zm5.5 0h3.5v11H9z"/></svg>';
  const NO_REFERENCE = "No reference solution available at this parameter.";
  const SPEEDS = [
    { fps: 10, label: "1x", note: "10 frames/s (real time)" },
    { fps: 30, label: "3x", note: "30 frames/s" },
  ];

  function init(el) {
    const base = el.dataset.src.replace(/\/?$/, "/");
    let speedIdx = 0;
    const customFps = +el.dataset.fps;
    if (customFps > 0) {
      const match = SPEEDS.findIndex((s) => s.fps === customFps);
      if (match >= 0) speedIdx = match;
    }
    let fps = customFps > 0 ? customFps : SPEEDS[speedIdx].fps;
    const live = el.querySelector(".cyl-live");
    const panels = [...el.querySelectorAll("canvas.field")];
    const err = el.querySelector("canvas.err"),
      cbar = el.querySelector("canvas.cbar");
    const play = el.querySelector(".b-play"),
      speedBtn = el.querySelector(".b-speed"),
      slider = el.querySelector("[name=t]"),
      tout = el.querySelector(".v-t");
    const aSlider = el.querySelector("[name=a]"),
      aTicks = el.querySelector(".ticks"),
      status = el.querySelector(".status");
    const allocSel = el.querySelector("[name=alloc]");
    const views = [...el.querySelectorAll("[name=view]")];
    const hfOpInfName = el.querySelector(".hf-opinf-name"),
      mfName = el.querySelector(".mf-name"),
      mfLegend = el.querySelector(".mf-legend"),
      eHfEl = el.querySelector(".e-hf"),
      eMfEl = el.querySelector(".e-mf"),
      msHfEl = el.querySelector(".ms-hf"),
      msMfEl = el.querySelector(".ms-mf"),
      hfLegend = el.querySelector(".hf-legend"),
      refSource = el.querySelector(".reference .source");

    function updateSpeedLabel() {
      if (!speedBtn) return;
      const s = SPEEDS[speedIdx];
      speedBtn.textContent = s.label;
      speedBtn.title = s.note;
      speedBtn.setAttribute("aria-label", "Playback speed " + s.label + ", " + s.fps + " frames per second");
    }
    updateSpeedLabel();

    let index = null,
      D = null,
      loading = null,
      trajCache = new Map(),
      solveMs = new Map(), // measured integration time of each cached trajectory
      hfCache = new Map(),
      hfPending = new Map(),
      activeTraj = { hf_opinf: null, mf: null },
      unavailableDrawn = [false, false, false],
      frame = Math.round((10 - T0) / DT_FRAME),
      nF = 161;
    let L = null,
      layout = null,
      nodal = null,
      hfNodal = null,
      imgs = [],
      errLayer = null,
      errScale = 10,
      playing = false;
    const stats = { frames: 0, total: 0, max: 0, solveMs: 0 };

    const alloc = () => allocSel.value;
    const errorView = views.find((r) => r.value === "error"),
      fieldView = views.find((r) => r.value === "field");
    let errorWanted = false; // the reader's choice, restored when a reference solution is available again
    const viewMode = () => (errorView.checked ? "error" : "field");
    const hfEntry = (a) =>
      index && index.hf_speed_by_param ? index.hf_speed_by_param[a] : index && a === index.ref_param_index ? index.files.hf_speed : null;
    const resetUnavailable = () => {
      unavailableDrawn[0] = unavailableDrawn[1] = unavailableDrawn[2] = false;
    };
    const updatePanelLabels = () => {
      const suffix = viewMode() === "error" ? " Error" : "";
      if (hfOpInfName) hfOpInfName.textContent = NAMES.hf_opinf + suffix;
      mfName.textContent = NAMES.mf + suffix;
      mfLegend.textContent = NAMES.mf;
    };
    let aVal = 0; // current parameter; the reference solution and errors exist only at index.params
    const aIndex = () => (index ? index.params.findIndex((p) => Math.abs(p - aVal) < 1e-9) : -1);

    // Mean stored relative error over the prediction window (the last entry of index.windows).
    function predictionError(m, a) {
      const et = index.error_times,
        [, w0, w1] = index.windows[index.windows.length - 1],
        i0 = Math.round((w0 - et.start) / et.step),
        i1 = Math.min(et.count - 1, Math.round((w1 - et.start) / et.step)),
        E = D.models[m].errors;
      let s = 0;
      for (let i = i0; i <= i1; i++) s += E[a * et.count + i];
      return s / (i1 - i0 + 1);
    }

    // Solve times beside the panel names; bold for the model with the lower prediction error at this parameter.
    function updateComparison() {
      const m = alloc(),
        a = aIndex(),
        ms = (k) => {
          const v = Math.round(solveMs.get(k + ":" + aVal));
          return " in " + (v < 1 ? "under 1" : v) + " ms";
        },
        mfLower = a >= 0 && predictionError(m, a) < predictionError("hf_opinf", a);
      msHfEl.textContent = ms("hf_opinf");
      msMfEl.textContent = ms(m);
      for (const e of [mfName, mfLegend]) e.classList.toggle("lower", mfLower);
      for (const e of [hfOpInfName, hfLegend]) e.classList.toggle("lower", a >= 0 && !mfLower);
    }
    const dark = () => document.documentElement.getAttribute("data-theme") === "dark";
    let cachedInk = "#000",
      cachedBgPacked = 0xffffffff;
    function refreshThemeColors() {
      cachedInk = getComputedStyle(el).color;
      const m = getComputedStyle(document.body).backgroundColor.match(/\d+(\.\d+)?/g) || [255, 255, 255];
      const [r, g, b, a] = m.map(Number);
      const [br, bgG, bb] = a === 0 ? (dark() ? [28, 28, 29] : [255, 255, 255]) : [r, g, b];
      cachedBgPacked = (255 << 24) | (bb << 16) | (bgG << 8) | br;
    }
    refreshThemeColors();
    const ink = () => cachedInk;

    function errAtFrame(modelKey, f) {
      if (!D || !index || aIndex() < 0) return null;
      const et = index.error_times,
        t = T0 + f * DT_FRAME,
        idx = Math.round((t - et.start) / et.step);
      if (idx < 0 || idx >= et.count) return null;
      return D.models[modelKey].errors[aIndex() * et.count + idx] * 100;
    }

    // index.json is small: read it now for the parameter list. The binaries load on first view or Play.
    fetch(base + "index.json")
      .then((r) => r.json())
      .then((ix) => {
        index = ix;
        nF = ix.hf_frames.count;
        slider.max = nF - 1;
        const lo = Math.min(...ix.params),
          hi = Math.max(...ix.params);
        aSlider.min = lo;
        aSlider.max = hi;
        // Inline rather than var() inside calc() in cyl.css, which the CSS minifier of the production build breaks.
        // 16px is the thumb width.
        aTicks.innerHTML = ix.params.map((p) => `<i style="left: calc(8px + ${(p - lo) / (hi - lo)} * (100% - 16px))"></i>`).join("");
        showParam(ix.params[ix.ref_param_index]);
        resize();
      });

    function load() {
      if (!loading) {
        status.textContent = "loading data";
        loading = (async () => {
          while (!index) await new Promise((r) => setTimeout(r, 50));
          D = await loadData(index, (name) =>
            fetch(base + name).then((r) => {
              if (!r.ok) throw new Error(name);
              return r.arrayBuffer();
            })
          );
          nodal = new Float32Array(D.nNodes);
          hfNodal = new Float32Array(D.nNodes);
          hfCache.set(index.ref_param_index, D.hf);
          solve();
          status.textContent = "";
          resize();
          ensureHf(aIndex());
        })().catch((e) => {
          status.textContent = "data failed to load";
          console.error(e);
        });
      }
      return loading;
    }

    function getTraj(m) {
      const key = m + ":" + aVal;
      let q = trajCache.get(key);
      if (!q) {
        const M = D.models[m],
          t0 = performance.now();
        q = integrate(M, initialState(M, index.params, aVal));
        if (trajCache.size >= 200) {
          trajCache.clear();
          solveMs.clear();
        }
        solveMs.set(key, performance.now() - t0);
        trajCache.set(key, q);
      }
      return q;
    }

    function ensureHf(a) {
      if (!D || !index || hfCache.has(a)) return Promise.resolve(hfCache.get(a) || null);
      if (hfPending.has(a)) return hfPending.get(a);
      const entry = hfEntry(a);
      if (!entry) return Promise.resolve(null);
      if (aIndex() === a) status.textContent = "loading reference solution";
      const job = fetch(base + entry.file)
        .then((r) => {
          if (!r.ok) throw new Error(entry.file);
          return r.arrayBuffer();
        })
        .then((buf) => {
          const bits = view(buf, entry.dtype, true);
          hfCache.set(a, bits);
          hfPending.delete(a);
          if (aIndex() === a) {
            status.textContent = "";
            resetUnavailable();
            drawFrame();
          }
          return bits;
        })
        .catch((e) => {
          hfPending.delete(a);
          if (aIndex() === a) status.textContent = "reference solution failed to load";
          console.error(e);
          return null;
        });
      hfPending.set(a, job);
      return job;
    }

    function solve() {
      const t0 = performance.now();
      activeTraj.hf_opinf = getTraj("hf_opinf");
      activeTraj.mf = getTraj(alloc());
      stats.solveMs = performance.now() - t0;
      updateComparison();
      resetUnavailable();
      buildErrLayer();
    }

    // ---------------------------------------------------------------- layout
    function resize() {
      if (!index || !live.offsetParent) return;
      const dpr = window.devicePixelRatio || 1,
        cw = panels[0].clientWidth;
      const box = index.geometry.window,
        aspect = (box[1][1] - box[1][0]) / (box[0][1] - box[0][0]);
      const m = { l: marginLeft(), r: MR, t: 4, b: 6 },
        mLast = 34;
      const pw = cw - m.l - m.r,
        ph = Math.round(pw * aspect);
      const W = Math.round(pw * dpr),
        H = Math.round(ph * dpr);
      const key = W + "x" + H;
      if (!layout || layout.key !== key || layout.dpr !== dpr) {
        layout = { key, dpr, m, pw, ph, W, H, ox: Math.round(m.l * dpr), oy: Math.round(m.t * dpr) };
        L = null;
        imgs = panels.map((cv, k) => {
          const hb = m.t + ph + (k === panels.length - 1 ? mLast : m.b);
          cv.width = Math.round(cw * dpr);
          cv.height = Math.round(hb * dpr);
          cv.style.height = hb + "px";
          const img = cv.getContext("2d").createImageData(W, H);
          return { img, px: new Uint32Array(img.data.buffer) };
        });
      }
      if (D && !L) L = rasterLookup(D.xy, D.tris, W, H, box);
      drawAxes();
      drawColorbar();
      buildErrLayer();
      drawFrame();
    }

    function drawAxes() {
      const { m, pw, ph, dpr } = layout,
        c = ink();
      resetUnavailable();
      panels.forEach((cv, k) => {
        const g = cv.getContext("2d");
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, cv.width, cv.height);
        g.strokeStyle = c;
        g.fillStyle = c;
        g.lineWidth = 0.8;
        g.strokeRect(m.l - 0.5, m.t - 0.5, pw + 1, ph + 1);
        g.font = "11px " + SERIF;
        g.textAlign = "right";
        g.textBaseline = "middle";
        const box = index.geometry.window,
          Y = (y) => m.t + ((box[1][1] - y) / (box[1][1] - box[1][0])) * ph;
        for (const y of [0, 0.4]) {
          g.beginPath();
          g.moveTo(m.l - 4, Y(y));
          g.lineTo(m.l, Y(y));
          g.stroke();
          g.fillText(y.toFixed(1), m.l - 6, Y(y));
        }
        if (k === panels.length - 1) {
          const X = (x) => m.l + ((x - box[0][0]) / (box[0][1] - box[0][0])) * pw;
          g.textAlign = "center";
          g.textBaseline = "top";
          for (const x of [0, 1, 2]) {
            g.beginPath();
            g.moveTo(X(x), m.t + ph);
            g.lineTo(X(x), m.t + ph + 4);
            g.stroke();
            g.fillText(String(x), X(x), m.t + ph + 6);
          }
          g.font = "italic 12px " + SERIF;
          g.fillText("x", m.l + pw / 2, m.t + ph + 20);
        }
        if (!D) {
          g.fillStyle = dark() ? "#2a2a2c" : "#f2f2f2";
          g.fillRect(m.l, m.t, pw, ph);
        }
      });
    }

    function hidpi(cv, h) {
      const w = cv.clientWidth,
        r = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) {
        cv.width = Math.round(w * r);
        cv.height = Math.round(h * r);
        cv.style.height = h + "px";
      }
      const g = cv.getContext("2d");
      g.setTransform(r, 0, 0, r, 0, 0);
      g.clearRect(0, 0, w, h);
      return { g, w, h };
    }

    function drawBarRow(g, w, yTop, lut, vmax, label, narrow, c, ticks, tickLabels) {
      const l = layout.m.l,
        bw = Math.min(w - l - layout.m.r, 360),
        bh = 9,
        x0 = narrow ? l : w - layout.m.r - bw;
      for (let i = 0; i < bw; i++) {
        const k = 3 * Math.round((i / (bw - 1)) * 255);
        g.fillStyle = `rgb(${lut[k]},${lut[k + 1]},${lut[k + 2]})`;
        g.fillRect(x0 + i, yTop, 1.5, bh);
      }
      g.strokeStyle = c;
      g.fillStyle = c;
      g.lineWidth = 0.8;
      g.strokeRect(x0 - 0.5, yTop - 0.5, bw + 1, bh + 1);
      g.font = "11.5px " + SERIF;
      if (narrow) {
        g.textBaseline = "top";
        g.textAlign = "center";
        g.fillText(label, x0 + bw / 2, yTop + bh + 20);
      } else {
        g.textBaseline = "middle";
        g.textAlign = "right";
        g.fillText(label, x0 - 10, yTop + bh / 2);
      }
      g.font = "11px " + SERIF;
      g.textBaseline = "top";
      for (let k = 0; k < ticks.length; k++) {
        const v = ticks[k],
          x = x0 + (v / vmax) * bw,
          txt = tickLabels ? tickLabels[k] : k ? String(+v.toPrecision(2)) : "0";
        g.beginPath();
        g.moveTo(x, yTop + bh);
        g.lineTo(x, yTop + bh + 3);
        g.stroke();
        const half = g.measureText(txt).width / 2;
        g.textAlign = x + half > w - 1 ? "right" : x - half < 1 ? "left" : "center";
        g.fillText(txt, x, yTop + bh + 5);
      }
    }

    function drawColorbar() {
      const isErr = viewMode() === "error",
        narrow = cbar.clientWidth < 560,
        rowH = narrow ? 50 : 36,
        { g, w } = hidpi(cbar, isErr ? rowH * 2 + 2 : rowH - 2),
        c = ink(),
        vmax = index.colors.max;
      const speedTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * vmax);
      drawBarRow(g, w, 4, LUT, vmax, "Velocity magnitude (m/s)", narrow, c, speedTicks);
      if (isErr) {
        const errMax = (index.colors && index.colors.err_max) || ERR_VMAX;
        const errTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => +(f * errMax).toFixed(4));
        const errLabels = errTicks.map((v, k) => (k === 0 ? "0" : (k === errTicks.length - 1 ? "\u2265" : "") + v.toFixed(2)));
        drawBarRow(g, w, 4 + rowH, MAGMA.lut, errMax, "Absolute velocity magnitude error (m/s)", narrow, c, errTicks, errLabels);
      }
    }

    // ---------------------------------------------------------------- per-frame drawing
    function drawFrame() {
      if (!index || !layout) return;
      const t = T0 + frame * DT_FRAME;
      tout.textContent = t.toFixed(1);
      slider.value = frame;
      slider.setAttribute("aria-valuetext", "t = " + t.toFixed(1));
      if (!D || !L) return;
      const t0 = performance.now();
      const vmax = index.colors.max,
        isErr = viewMode() === "error",
        a = aIndex(),
        hfBits = hfCache.get(a),
        hasHf = !!hfBits,
        hfMsg = hfEntry(a) ? "loading reference solution" : NO_REFERENCE,
        bg = cachedBgPacked;
      const { ox, oy } = layout;
      if (hasHf) {
        const o = frame * D.nNodes;
        for (let n = 0; n < D.nNodes; n++) hfNodal[n] = F16[hfBits[o + n]];
      }
      panels.forEach((cv, k) => {
        const which = cv.dataset.model,
          g = cv.getContext("2d");
        if (which === "hf") {
          if (!hasHf) {
            if (!unavailableDrawn[k]) {
              drawUnavailable(g, hfMsg);
              unavailableDrawn[k] = true;
            }
            return;
          }
          unavailableDrawn[k] = false;
          paint(L, hfNodal, vmax, imgs[k].px, bg, LUT32);
        } else if (isErr) {
          if (!hasHf) {
            if (!unavailableDrawn[k]) {
              drawUnavailable(g, hfMsg);
              unavailableDrawn[k] = true;
            }
            return;
          }
          unavailableDrawn[k] = false;
          const m = which === "mf" ? alloc() : which,
            M = D.models[m];
          speed(M, activeTraj[which], frame * M.r, nodal);
          for (let n = 0; n < D.nNodes; n++) nodal[n] = Math.abs(nodal[n] - hfNodal[n]);
          paint(L, nodal, (index.colors && index.colors.err_max) || ERR_VMAX, imgs[k].px, bg, MAGMA.lut32);
        } else {
          unavailableDrawn[k] = false;
          const m = which === "mf" ? alloc() : which,
            M = D.models[m];
          speed(M, activeTraj[which], frame * M.r, nodal);
          paint(L, nodal, vmax, imgs[k].px, bg, LUT32);
        }
        g.putImageData(imgs[k].img, ox, oy);
      });
      drawErr();
      const dt = performance.now() - t0;
      stats.frames++;
      stats.total += dt;
      stats.max = Math.max(stats.max, dt);
      stats.last = dt;
    }

    // Centered note, made smaller when the plot is too narrow for it.
    function noteFont(g, text, width) {
      g.font = "15px " + SERIF;
      g.font = Math.min(15, (15 * (width - 16)) / g.measureText(text).width) + "px " + SERIF;
      g.textAlign = "center";
      g.textBaseline = "middle";
    }

    function drawUnavailable(g, text) {
      const { m, pw, ph, dpr } = layout;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = dark() ? "#3a3a3c" : "#e4e4e4";
      g.fillRect(m.l, m.t, pw, ph);
      g.fillStyle = dark() ? "#9a9a9a" : "#6a6a6a";
      noteFont(g, text, pw);
      g.fillText(text, m.l + pw / 2, m.t + ph / 2);
    }

    // Static part of the error plot (axes, windows, curves) drawn once per parameter/allocation/size/theme.
    function buildErrLayer() {
      if (!index || !layout) return;
      const r = window.devicePixelRatio || 1,
        w = err.clientWidth,
        phone = PHONE.matches,
        titleH = phone ? 18 : 0, // on phones the axis title is a row above the plot
        h = Math.round(Math.max(170, Math.min(260, w * 0.3))) + titleH;
      if (err.width !== Math.round(w * r) || err.height !== Math.round(h * r)) {
        err.width = Math.round(w * r);
        err.height = Math.round(h * r);
        err.style.height = h + "px";
      }
      errLayer = errLayer && errLayer.width === err.width && errLayer.height === err.height ? errLayer : document.createElement("canvas");
      errLayer.width = err.width;
      errLayer.height = err.height;
      const g = errLayer.getContext("2d"),
        c = ink();
      g.setTransform(r, 0, 0, r, 0, 0);
      g.clearRect(0, 0, w, h);
      const m = { l: marginLeft(), r: MR, t: 20 + titleH, b: 36 };
      const X = (t) => m.l + ((t - T0) / (T1 - T0)) * (w - m.l - m.r);
      const a = aIndex(),
        et = index.error_times,
        curves =
          D && a >= 0
            ? [
                ["hf_opinf", COLS.hf_opinf, 1.4],
                [alloc(), COLS.mf, 2.4],
              ]
            : [];
      let hi = 0;
      for (const [k] of curves) {
        const E = D.models[k].errors;
        for (let i = 0; i < et.count; i++) hi = Math.max(hi, E[a * et.count + i] * 100);
      }
      hi = hi > 0 ? hi * 1.08 : errScale; // without curves, keep the last axis
      errScale = hi;
      const Y = (v) => m.t + (1 - v / hi) * (h - m.t - m.b);
      const shades = dark()
        ? ["rgba(255,255,255,0.12)", "rgba(255,255,255,0.06)", "rgba(255,255,255,0)"]
        : ["rgba(0,0,0,0.09)", "rgba(0,0,0,0.045)", "rgba(0,0,0,0)"];
      g.font = "12px " + SERIF;
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      index.windows.forEach(([label, a0, a1], i) => {
        g.fillStyle = shades[i];
        g.fillRect(X(a0), m.t, X(a1) - X(a0), h - m.t - m.b);
        g.fillStyle = c;
        g.fillText(label, (X(a0) + X(a1)) / 2, m.t - 6);
      });
      g.strokeStyle = c;
      g.fillStyle = c;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(m.l, m.t);
      g.lineTo(m.l, h - m.b);
      g.lineTo(w - m.r, h - m.b);
      g.stroke();
      g.textBaseline = "top";
      for (let t = 4; t <= 20; t += 2) {
        g.beginPath();
        g.moveTo(X(t), h - m.b);
        g.lineTo(X(t), h - m.b + 4);
        g.stroke();
        g.fillText(String(t), X(t), h - m.b + 6);
      }
      g.font = "italic 13px " + SERIF;
      g.fillText("t", (m.l + w - m.r) / 2, h - 15);
      g.font = "12px " + SERIF;
      g.textAlign = "right";
      g.textBaseline = "middle";
      const step = Math.pow(10, Math.floor(Math.log10(hi / 3)));
      const st = [1, 2, 5].map((k) => k * step).find((s) => hi / s <= 5) || 10 * step;
      for (let v = 0; v <= hi + 1e-9; v += st) {
        g.beginPath();
        g.moveTo(m.l - 4, Y(v));
        g.lineTo(m.l, Y(v));
        g.stroke();
        g.fillText(String(+v.toFixed(2)), m.l - 6, Y(v));
      }
      if (phone) {
        g.textAlign = "left";
        g.fillText("Relative error (%)", m.l, 8);
      } else {
        g.save();
        g.translate(13, (m.t + h - m.b) / 2);
        g.rotate(-Math.PI / 2);
        g.textAlign = "center";
        g.fillText("Relative error (%)", 0, 0);
        g.restore();
      }
      for (const [k, col, lw] of curves) {
        const E = D.models[k].errors;
        g.strokeStyle = col;
        g.lineWidth = w < 560 ? 0.65 * lw : lw;
        g.beginPath();
        for (let i = 0; i < et.count; i++) {
          const x = X(et.start + i * et.step),
            y = Y(E[a * et.count + i] * 100);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.stroke();
      }
      if (D && a < 0) {
        g.fillStyle = dark() ? "#9a9a9a" : "#6a6a6a";
        noteFont(g, NO_REFERENCE, w - m.l - m.r);
        g.fillText(NO_REFERENCE, (m.l + w - m.r) / 2, (m.t + h - m.b) / 2);
      }
      errLayer.geom = { m, X, Y, w, h };
    }

    function drawErr() {
      if (!errLayer) return;
      const g = err.getContext("2d"),
        r = window.devicePixelRatio || 1,
        { m, X, Y, h } = errLayer.geom;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, err.width, err.height);
      g.drawImage(errLayer, 0, 0);
      g.setTransform(r, 0, 0, r, 0, 0);
      if (D && aIndex() < 0) return; // the note replaces the time marker and the errors
      const t = T0 + frame * DT_FRAME,
        x = X(t);
      g.strokeStyle = ink();
      g.globalAlpha = 0.55;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, m.t);
      g.lineTo(x, h - m.b);
      g.stroke();
      g.globalAlpha = 1;
      if (D) {
        const eHf = errAtFrame("hf_opinf", frame),
          mfKey = alloc(),
          eMf = errAtFrame(mfKey, frame);
        if (eHf !== null) {
          g.fillStyle = COLS.hf_opinf;
          g.beginPath();
          g.arc(x, Y(eHf), 3, 0, Math.PI * 2);
          g.fill();
          if (eHfEl) eHfEl.textContent = eHf.toFixed(2) + "%";
        }
        if (eMf !== null) {
          g.fillStyle = COLS.mf;
          g.beginPath();
          g.arc(x, Y(eMf), 3, 0, Math.PI * 2);
          g.fill();
          if (eMfEl) eMfEl.textContent = eMf.toFixed(2) + "%";
        }
      }
    }

    // ---------------------------------------------------------------- playback and controls
    let startTime = 0,
      startFrame = 0;
    function tick(now) {
      if (!playing) return;
      if (!startTime) {
        startTime = now;
        startFrame = frame;
      }
      const f = (startFrame + Math.floor(((now - startTime) * fps) / 1000)) % nF;
      if (f !== frame) {
        frame = f;
        drawFrame();
      }
      requestAnimationFrame(tick);
    }
    function setPlaying(on) {
      playing = on;
      play.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
      play.setAttribute("aria-label", on ? "Pause" : "Play");
      play.setAttribute("aria-pressed", String(on));
      play.title = on ? "Pause" : "Play";
      if (on) {
        if (frame >= nF - 1) frame = 0;
        startTime = 0;
        requestAnimationFrame(tick);
      }
    }

    play.addEventListener("click", async () => {
      if (playing) return setPlaying(false);
      await load();
      if (D) setPlaying(true);
    });
    if (speedBtn) {
      speedBtn.addEventListener("click", () => {
        speedIdx = (speedIdx + 1) % SPEEDS.length;
        fps = SPEEDS[speedIdx].fps;
        updateSpeedLabel();
        if (playing) startTime = 0;
      });
    }
    slider.addEventListener("input", () => {
      frame = +slider.value;
      drawFrame();
      if (playing) startTime = 0;
    });
    // The slider moves freely, and settles on a parameter with a reference solution when it is close to one.
    let aPending = 0,
      hfTimer = 0;
    function showParam(a) {
      aVal = +a.toFixed(3) + 0; // + 0 turns -0 into 0
      aSlider.value = aVal;
      aSlider.title = "a = " + aVal.toFixed(3);
      aSlider.setAttribute("aria-valuetext", "a = " + aVal.toFixed(3) + (aIndex() < 0 ? ", no reference solution" : ""));
      const none = aIndex() < 0;
      errorView.disabled = none;
      if (none) eHfEl.textContent = eMfEl.textContent = "";
      refSource.style.visibility = none ? "hidden" : "";
      errorView.checked = errorWanted && !none;
      fieldView.checked = !errorView.checked;
    }
    function setParam(a) {
      const wasError = viewMode() === "error";
      showParam(a);
      if (wasError !== (viewMode() === "error")) {
        updatePanelLabels();
        if (layout) drawColorbar();
      }
      clearTimeout(hfTimer);
      if (!D || aPending) return;
      aPending = requestAnimationFrame(() => {
        aPending = 0;
        solve();
        drawFrame();
        if (playing) startTime = 0;
        // Wait until the slider rests before downloading the reference frames.
        clearTimeout(hfTimer);
        status.textContent = "";
        if (aIndex() >= 0) hfTimer = setTimeout(() => ensureHf(aIndex()), 250);
      });
    }
    aSlider.addEventListener("input", () => {
      const v = +aSlider.value,
        near = index.params.find((p) => Math.abs(p - v) <= 0.0035);
      setParam(near === undefined ? v : near);
    });
    aSlider.addEventListener("keydown", (ev) => {
      const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key];
      if (!dir) return;
      ev.preventDefault();
      const next = Math.round(aVal / 0.005 + dir) * 0.005;
      setParam(Math.max(+aSlider.min, Math.min(+aSlider.max, next)));
    });
    allocSel.addEventListener("change", () => {
      const m = alloc();
      updatePanelLabels();
      if (D) {
        const t0 = performance.now();
        activeTraj.mf = getTraj(m);
        stats.solveMs = performance.now() - t0;
        updateComparison();
        resetUnavailable();
        buildErrLayer();
        drawFrame();
        if (playing) startTime = 0;
      }
    });
    views.forEach((r) =>
      r.addEventListener("change", () => {
        errorWanted = errorView.checked;
        updatePanelLabels();
        resetUnavailable();
        if (layout) {
          drawColorbar();
          drawFrame();
        }
      })
    );
    document.addEventListener("keydown", async (ev) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const tag = ev.target && ev.target.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || (tag === "BUTTON" && ev.code === "Space")) return;
      if (!live.offsetParent) return;
      if (ev.code === "Space") {
        ev.preventDefault();
        if (playing) return setPlaying(false);
        await load();
        if (D) setPlaying(true);
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
        ev.preventDefault();
        const step = (ev.shiftKey ? 10 : 1) * (ev.key === "ArrowRight" ? 1 : -1);
        frame = Math.max(0, Math.min(nF - 1, frame + step));
        drawFrame();
        if (playing) startTime = 0;
      } else if (ev.key === "e" || ev.key === "E") {
        const next = views.find((r) => !r.checked);
        if (next && !next.disabled) {
          next.checked = true;
          next.dispatchEvent(new Event("change"));
        }
      }
    });
    let rt = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(rt);
      rt = requestAnimationFrame(resize);
    }).observe(live);
    new MutationObserver(() => {
      refreshThemeColors();
      if (layout) {
        drawAxes();
        drawColorbar();
        buildErrLayer();
        drawFrame();
      }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    // Load when the figure is about to scroll into view. A hidden figure (small-screen fallback) never intersects.
    new IntersectionObserver(
      (es, ob) => {
        if (es.some((e) => e.isIntersecting)) {
          ob.disconnect();
          load();
        }
      },
      { rootMargin: "300px" }
    ).observe(live);

    // For measurements in the browser console: document.querySelector(".cyl-demo")._cyl
    el._cyl = {
      stats,
      load,
      get cacheSize() {
        return trajCache.size;
      },
      get hfCacheSize() {
        return hfCache.size;
      },
      ensureHf,
      get D() {
        return D;
      },
      get layout() {
        return layout;
      },
      timing(n = 60) {
        const t = [];
        for (let i = 0; i < n; i++) {
          frame = i % nF;
          const a = performance.now();
          drawFrame();
          t.push(performance.now() - a);
        }
        t.sort((a, b) => a - b);
        return { median: t[n >> 1], p95: t[Math.floor(n * 0.95)], max: t[n - 1] };
      },
    };
  }

  document.querySelectorAll(".cyl-demo").forEach(init);
})();
