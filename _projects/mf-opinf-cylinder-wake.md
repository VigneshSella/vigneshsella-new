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

This page simulates a fluid flowing past a cylinder. The simulation runs live in your browser, so when you change a setting the flow is computed again on your own device. Reduced-order models from [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027) run directly in this browser tab.

The fluid moves from left to right. The colors show its speed, with yellow for fast and dark purple for slow. As the fluid passes the cylinder, swirls called vortices break away from the top and bottom in turn. They form the wavy pattern behind the cylinder, which is known as a vortex street. The top panel is a detailed simulation used as the reference, and the two panels below it are the reduced-order models.

<div class="cyl-demo" data-src="{{ '/assets/demos/cylinder-wake/' | relative_url }}">
  <div class="cyl-live">
    <div class="category">Full-order model (FOM)</div>
    <figure class="reference"><figcaption><span>Reference solution</span><span class="source">computed offline</span></figcaption><canvas class="field" data-model="hf"></canvas></figure>
    <div class="category">Reduced-order models (ROMs)</div>
    <figure><figcaption><span class="hf-opinf-name">HF OpInf</span><span class="source">computed live in your browser<span class="ms-hf"></span></span></figcaption><canvas class="field" data-model="hf_opinf"></canvas></figure>
    <figure><figcaption><span class="mf-name">MF-OpInf Alloc 1</span><span class="source">computed live in your browser<span class="ms-mf"></span></span></figcaption><canvas class="field" data-model="mf"></canvas></figure>
    <canvas class="cbar"></canvas>
    <div class="controls">
      <button type="button" class="b-play" aria-label="Play" aria-pressed="false" title="Play"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4 2.5l9 5.5-9 5.5z"/></svg></button>
      <button type="button" class="b-speed" title="10 frames/s (real time)" aria-label="Playback speed 1x, 10 frames per second">1x</button>
      <label class="time"><i>t</i> <input type="range" name="t" min="0" max="160" step="1" value="60" aria-label="t"> <output class="v-t">10.0</output></label>
      <label class="param"><span class="group">Inlet flow</span> weaker <span class="track"><input type="range" name="a" min="-0.225" max="0.225" step="0.001" value="0.15" aria-label="Inlet pulse amplitude a" autocomplete="off"><span class="ticks" aria-hidden="true"></span></span> stronger</label>
      <label><span class="group">MF-OpInf</span> <select name="alloc" autocomplete="off"><option value="mf_opinf_a1" selected>Alloc 1</option><option value="mf_opinf_a2">Alloc 2</option></select></label>
      <fieldset>
        <legend>View</legend>
        <label><input type="radio" name="view" value="field" checked> Field</label>
        <label><input type="radio" name="view" value="error"> Error</label>
      </fieldset>
      <span class="status" aria-live="polite"></span>
    </div>
    <canvas class="err"></canvas>
    <div class="legend">
      <span><i style="border-color: #7a6a5c"></i><span class="hf-legend">HF OpInf</span> <span class="e-val e-hf"></span></span>
      <span><i class="key-mf" style="border-color: #7b68b0"></i><span class="mf-legend">MF-OpInf Alloc 1</span> <span class="e-val e-mf"></span></span>
    </div>
  </div>
  <img
    class="cyl-fallback"
    src="{{ '/assets/demos/cylinder-wake/fallback.png' | relative_url }}"
    alt="Velocity magnitude at a = 0.15 and t = 10 for HF FOM, HF OpInf and MF-OpInf Alloc 1"
    loading="lazy"
  >
</div>

Keyboard shortcuts use Space for play or pause, Left and Right arrows to step frames (with Shift for 1 s), and E to switch between Field and Error view.

Engineers often need to simulate the same system many times, for example to improve a design or to account for uncertain conditions. Detailed simulations are usually too expensive to run that often. Reduced-order models are fast enough, but they have to learn from detailed simulations, and generating that training data is also expensive. Our method adds training data from cheaper, less accurate simulations. This can improve the predictions without increasing the cost of the training data.

## Reduced-order models and multifidelity data

The detailed simulation is called a full-order model (FOM). It computes the velocity of the fluid at every point of a mesh as the time _t_, in seconds, advances. Each simulation run is called a trajectory. A reduced-order model (ROM) approximates the velocity as the mean flow plus a weighted sum of a small number of fixed spatial patterns, called basis vectors. Only the weights change over time, so there is much less to compute. Operator Inference (OpInf) learns the equations for these weights from simulation data by solving a least squares regression problem. Instead of solving the full finite-element system for each query, Operator Inference learns compact quadratic operators that integrate each trajectory from _t_ = 4 to 20 in tens of milliseconds on your personal device. Changing parameters updates the trajectory in place and reconstructs the flow field in real time.

The training data come from two versions of the detailed simulation. The high-fidelity (HF) model uses a finer mesh and a smaller time step. The low-fidelity (LF) model uses a coarser mesh and a larger time step, which makes it 20 times cheaper to run. Multifidelity (MF) training combines a few HF trajectories with a larger number of LF trajectories, which cover more inlet conditions and later times.

The reference solution in the top panel is computed offline with the HF FOM. HF OpInf is trained only on HF data, and MF-OpInf is trained on both HF and LF data. The time beside each reduced-order model is how long your device took to solve it from _t_ = 4 to 20. Alloc 1 and Alloc 2 are two ways to allocate the same training budget between HF and LF trajectories.

The fluid enters through the inlet on the left, where a short pulse changes its velocity between _t_ = 2 and 3. The parameter _a_ sets the amplitude of the inlet pulse from -0.225 to 0.225. A negative value makes the inlet flow weaker during the pulse, and a positive value makes it stronger. The position along the channel is _x_, and the velocity magnitude is the speed of the fluid. Velocity magnitude is plotted over _x_ from 0 to 2.2. The inlet flow slider sets _a_, and the marks under it show the values with a reference solution. At any other value, only the reduced-order models are computed, because the HF FOM was not run there. HF FOM frames load on demand for each marked value of _a_, enabling both the top panel and Error view. In Error view, the lower two panels show the absolute difference in velocity magnitude between each reduced model and HF FOM, in m/s. Playback starts at 1x (10 frames/s, real time) and loops at _t_ = 20, while the speed button switches between 1x and 3x (30 frames/s).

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

The bottom plot shows the stored Relative error (%) against HF FOM for HF OpInf and the selected MF-OpInf allocation, with the training (4 to 6), validation (6 to 10), and prediction (10 to 20) windows shaded. The model in bold has the lower mean relative error over the prediction window. The relative error at time _t_ is

$$
\frac{\left\| \mathbf{q}_{\text{HF}}(t;a) - \widetilde{\mathbf{q}}(t;a) \right\|_{L^2}}{\left\| \mathbf{q}_{\text{HF}}(t;a) \right\|_{L^2}},
$$

where $$\mathbf{q}_{\text{HF}}(t;a)$$ is the HF state, here the velocity, and $$\widetilde{\mathbf{q}}(t;a)$$ is the reconstructed ROM solution. For _t_ from 10 to 20, MF-OpInf Alloc 1 has a lower mean relative error than HF OpInf at values of _a_ that were not used for training, with the same training cost.

The full formulation and results are in our paper, [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027).

<script src="{{ '/assets/demos/cylinder-wake/cyl.js' | relative_url }}" defer></script>
