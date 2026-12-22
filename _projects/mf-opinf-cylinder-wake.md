---
layout: page
title: Live Simulation of Flow Past a Cylinder
description: "Fast reduced-order models predict the swirling flow behind a cylinder, live in your browser. Based on our AIAA SciTech 2027 paper on Multifidelity Operator Inference."
img: assets/img/projects/cylinder_wake_t14.2.png
importance: 0
category: research
permalink: /projects/mf-opinf-cylinder-wake/
---

<link rel="stylesheet" href="{{ '/assets/demos/cylinder-wake/cyl.css' | relative_url }}">

This is a live browser simulation of fluid flowing past a cylinder, powered by the reduced-order models from our AIAA SciTech 2027 paper, [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503). Whenever you change a setting, the flow is recomputed right in this tab.

Flow moves left to right, colored by speed (yellow is fast, dark purple is slow). As it passes the cylinder, alternating swirls (vortices) shed from the top and bottom to form a wavy wake called a vortex street. The top panel shows a high-detail reference simulation, and the two below it are fast approximations.

<div class="cyl-demo" data-src="{{ '/assets/demos/cylinder-wake/' | relative_url }}">
  <div class="cyl-live">
    <div class="category">Full-order model (FOM)</div>
    <figure class="reference"><figcaption><span>Reference solution</span><span class="source">computed offline</span></figcaption><canvas class="field" data-model="hf"></canvas></figure>
    <div class="category">Reduced-order models (ROMs)</div>
    <figure><figcaption><span class="hf-opinf-name">HF OpInf</span><span class="source">computed live in your browser<span class="ms-hf"></span></span></figcaption><canvas class="field" data-model="hf_opinf"></canvas></figure>
    <figure><figcaption><span class="mf-name">MF-OpInf</span><span class="source">computed live in your browser<span class="ms-mf"></span></span></figcaption><canvas class="field" data-model="mf"></canvas></figure>
    <canvas class="cbar"></canvas>
    <div class="controls">
      <button type="button" class="b-play" aria-label="Play" aria-pressed="false" title="Play"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4 2.5l9 5.5-9 5.5z"/></svg></button>
      <button type="button" class="b-speed" title="10 frames/s (real time)" aria-label="Playback speed 1x, 10 frames per second">1x</button>
      <label class="time"><i>t</i> <input type="range" name="t" min="0" max="160" step="1" value="60" aria-label="t"> <output class="v-t">10.0</output></label>
      <label class="param"><span class="group">Inlet flow</span> weaker <span class="track"><input type="range" name="a" min="-0.225" max="0.225" step="0.001" value="0.15" aria-label="Inlet pulse amplitude a" autocomplete="off"><span class="ticks" aria-hidden="true"></span></span> stronger</label>
      <label><span class="group">MF-OpInf</span> <select name="alloc" autocomplete="off"><option value="mf_opinf_a1" selected>Alloc 1</option><option value="mf_opinf_a2">Alloc 2</option></select></label>
      <div class="view" role="radiogroup" aria-label="View">
        <span class="group">View</span>
        <label><input type="radio" name="view" value="field" checked> Field</label>
        <label><input type="radio" name="view" value="error"> Error</label>
      </div>
      <span class="status" aria-live="polite"></span>
    </div>
    <canvas class="err"></canvas>
    <div class="legend">
      <span><i style="border-color: #7a6a5c"></i><span class="hf-legend">HF OpInf</span> <span class="e-val e-hf"></span></span>
      <span><i class="key-mf" style="border-color: #7b68b0"></i><span class="mf-legend">MF-OpInf</span> <span class="e-val e-mf"></span></span>
    </div>
  </div>
  <img
    class="cyl-fallback"
    src="{{ '/assets/demos/cylinder-wake/fallback.png' | relative_url }}"
    alt="Velocity magnitude at a = 0.15 and t = 10 for HF FOM, HF OpInf and MF-OpInf Alloc 1"
    loading="lazy"
  >
</div>

Shortcuts: Space plays or pauses, Left and Right step frames (hold Shift for 1 s), and E toggles between Field and Error view.

Engineers often need to simulate the same system many times, whether to optimize a design or quantify uncertainty. High-detail simulations are usually too slow to run that often. Reduced-order models solve the speed problem, but they're trained on those same expensive simulations. Our method brings in cheaper, less accurate simulations alongside the detailed ones, improving predictions without increasing the training-data budget.

## Reduced-order models and multifidelity data

The detailed simulation is a full-order model (FOM): it computes fluid velocity at every point of a mesh as time _t_ (in seconds) advances, and each run is a trajectory. A reduced-order model (ROM) instead writes the velocity as the mean flow plus a weighted sum of a few fixed spatial patterns (basis vectors). Only those weights vary with time, so there's far less to compute. Operator Inference (OpInf) learns the differential equation for the weights from snapshot data via least squares regression. Solving the resulting small quadratic ROM from _t_ = 4 to 20 takes only milliseconds in your browser, so changing parameters updates the wake and error curve in real time.

Training data come from two versions of the FOM: a high-fidelity (HF) model on a fine mesh with a small time step, and a low-fidelity (LF) model on a coarser mesh with a larger time step that's 20 times cheaper to run. Multifidelity (MF) training pairs a few HF trajectories with more LF trajectories covering additional inlet conditions and longer times.

The top panel shows the HF FOM reference solution, computed offline. HF OpInf trains on HF data alone, while MF-OpInf uses both HF and LF data. The millisecond timing next to each ROM is how long your browser took to solve it from _t_ = 4 to 20. Alloc 1 and Alloc 2 are two ways of splitting the same training budget between HF and LF trajectories.

Fluid enters on the left, where a short pulse perturbs the inlet velocity between _t_ = 2 and 3. The slider sets the pulse amplitude _a_ from -0.225 to 0.225: negative values weaken the pulse, and positive values strengthen it. Speed (velocity magnitude) is plotted along the channel from _x_ = 0 to 2.2. Tick marks under the slider mark the values of _a_ that have an HF FOM reference solution; at those values, the reference frames load on demand for the top panel and Error view. Elsewhere, only the ROMs run. Error view shows the absolute difference in speed between each ROM and the HF FOM (in m/s). Playback starts at 1x (10 frames/s, real time) and loops at _t_ = 20, and the speed button switches between 1x and 3x (30 frames/s).

## Model form, training data, and error

We approximate the HF velocity as

$$
\mathbf{u}(t;a) \approx \overline{\mathbf{u}} + \mathbf{V}\mathbf{z}(t;a),
$$

where $$\overline{\mathbf{u}}$$ is the mean velocity, the columns of $$\mathbf{V}$$ are the $$k$$ basis vectors, and $$\mathbf{z}(t;a) \in \mathbb{R}^{k}$$ is the reduced state for the inlet pulse amplitude _a_. HF OpInf uses proper orthogonal decomposition (POD) of the HF snapshots to construct the basis, and MF-OpInf uses weighted POD of the HF and LF snapshots. The ROM keeps the quadratic form of the incompressible Navier-Stokes equations,

$$
\frac{\text{d}}{\text{d}t}\mathbf{z}(t) = \widehat{\mathbf{c}} + \widehat{\mathbf{A}}\mathbf{z}(t) + \widehat{\mathbf{H}}\left[\mathbf{z}(t) \otimes \mathbf{z}(t)\right],
$$

where $$\widehat{\mathbf{c}} \in \mathbb{R}^{k}$$ is the constant term, $$\widehat{\mathbf{A}} \in \mathbb{R}^{k \times k}$$ is the linear operator, $$\widehat{\mathbf{H}} \in \mathbb{R}^{k \times \binom{k+1}{2}}$$ is the quadratic operator, and $$\otimes$$ is the compact Kronecker product. MF-OpInf learns these operators with a control-variate-based MF least squares objective. The pulse ends before the ROM starts at _t_ = 4, so there is no input term. The parameter _a_ enters only through the initial condition $$\mathbf{z}(4;a) = \mathbf{V}^\top\left(\mathbf{u}(4;a) - \overline{\mathbf{u}}\right)$$, and one set of operators is used for all values of _a_. At values of _a_ without HF data, we interpolate $$\mathbf{z}(4;a)$$ with a cubic polynomial in _a_ through the nearest values with data.

HF OpInf trains only on four high-fidelity trajectories up to _t_ = 6. MF-OpInf Alloc 1 pairs three high-fidelity trajectories up to _t_ = 6 with fifteen low-fidelity trajectories up to _t_ = 8. MF-OpInf Alloc 2 pairs four high-fidelity trajectories up to _t_ = 5 with eight low-fidelity trajectories up to _t_ = 10. The three training sets have the same cost, equivalent to 24 s of HF simulation. This includes the flow startup from _t_ = 0 to 4, which is not used for training.

The bottom plot tracks relative error (%) against the HF FOM for HF OpInf and the selected MF-OpInf allocation, with the training (4 to 6), validation (6 to 10), and prediction (10 to 20) windows shaded. The model name in bold has the lower mean relative error over the prediction window. The relative error at time _t_ is

$$
\frac{\left\| \mathbf{q}_{\text{HF}}(t;a) - \widetilde{\mathbf{q}}(t;a) \right\|_{L^2}}{\left\| \mathbf{q}_{\text{HF}}(t;a) \right\|_{L^2}},
$$

where $$\mathbf{q}_{\text{HF}}(t;a)$$ is the HF velocity state and $$\widetilde{\mathbf{q}}(t;a)$$ is the reconstructed ROM solution. Over the prediction window (_t_ = 10 to 20), MF-OpInf Alloc 1 cuts mean relative error at the 12 unseen test values of _a_ by about 28% relative to HF OpInf (from 5.27% to 3.77%), all at the same training cost. Because this problem primarily tests temporal extrapolation into the shedding wake, shortening the HF trajectories in Alloc 2 hurts its accuracy compared to Alloc 1.

The full formulation and results are in our paper, [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027).

<script src="{{ '/assets/demos/cylinder-wake/cyl.js' | relative_url }}" defer></script>
