---
layout: page
title: Cylinder wake with MF-OpInf
description: "Live reduced-order models of two-dimensional flow past a cylinder with a parametrized inlet pulse, from MF-OpInf (AIAA SciTech 2027)."
img: assets/img/publication_preview/cylinder_velocity_comparison-1.png
importance: 0
category: research
permalink: /projects/mf-opinf-cylinder-wake/
---

<link rel="stylesheet" href="{{ '/assets/demos/cylinder-wake/cyl.css' | relative_url }}">

Reduced-order models from [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027) run directly in this browser tab. Instead of solving the full finite-element system for each query, Operator Inference learns compact quadratic operators that integrate each trajectory from _t_ = 4 to 20 in tens of milliseconds on a laptop. Changing parameters updates the trajectory in place and reconstructs the flow field in real time.

<div class="cyl-demo" data-src="{{ '/assets/demos/cylinder-wake/' | relative_url }}">
  <div class="cyl-live">
    <figure><figcaption>HF FOM</figcaption><canvas class="field" data-model="hf"></canvas></figure>
    <figure><figcaption class="hf-opinf-name">HF OpInf</figcaption><canvas class="field" data-model="hf_opinf"></canvas></figure>
    <figure><figcaption class="mf-name">MF-OpInf Alloc 1</figcaption><canvas class="field" data-model="mf"></canvas></figure>
    <canvas class="cbar"></canvas>
    <div class="controls">
      <button type="button" class="b-play" aria-label="Play" aria-pressed="false" title="Play"><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path fill="currentColor" d="M4 2.5l9 5.5-9 5.5z"/></svg></button>
      <button type="button" class="b-speed" title="10 frames/s (real time)" aria-label="Playback speed 1x, 10 frames per second">1x</button>
      <label class="time"><i>t</i> <input type="range" name="t" min="0" max="160" step="1" value="60" aria-label="t"> <output class="v-t">10.0</output></label>
      <label><i>a</i> <select name="a" aria-label="a"></select></label>
      <fieldset>
        <legend>MF-OpInf</legend>
        <label><input type="radio" name="alloc" value="mf_opinf_a1" checked> Alloc 1</label>
        <label><input type="radio" name="alloc" value="mf_opinf_a2"> Alloc 2</label>
      </fieldset>
      <fieldset>
        <legend>View</legend>
        <label><input type="radio" name="view" value="field" checked> Field</label>
        <label><input type="radio" name="view" value="error"> Error</label>
      </fieldset>
      <span class="status" aria-live="polite"></span>
    </div>
    <canvas class="err"></canvas>
    <div class="legend">
      <span><i style="border-color: #7a6a5c"></i>HF OpInf <span class="e-val e-hf"></span></span>
      <span><i style="border-color: #7b68b0"></i><span class="mf-legend">MF-OpInf Alloc 1</span> <span class="e-val e-mf"></span></span>
    </div>
  </div>
  <img
    class="cyl-fallback"
    src="{{ '/assets/demos/cylinder-wake/fallback.png' | relative_url }}"
    alt="Velocity magnitude at a = 0.15, t = 10: HF FOM, HF OpInf, MF-OpInf Alloc 1"
    loading="lazy"
  >
</div>

The parameter _a_ sets the amplitude of the inlet pulse from -0.225 to 0.225. HF OpInf trains only on four high-fidelity trajectories up to _t_ = 6. MF-OpInf Alloc 1 pairs three high-fidelity trajectories up to _t_ = 6 with fifteen low-fidelity trajectories up to _t_ = 8. MF-OpInf Alloc 2 pairs four high-fidelity trajectories up to _t_ = 5 with eight low-fidelity trajectories up to _t_ = 10.

Velocity magnitude is plotted over _x_ from 0 to 2.2. HF FOM frames are stored only for _a_ = 0.15, so the top panel and the Error view are unavailable at other values of _a_. In Error view, the lower two panels show the absolute difference in velocity magnitude between each reduced model and HF FOM, in m/s. The bottom plot shows the stored Relative error (%) against HF FOM for HF OpInf and the selected MF-OpInf allocation, with the training (4 to 6), validation (6 to 10), and prediction (10 to 20) windows shaded. Playback starts at 1x (10 frames/s, real time) and loops at _t_ = 20, while the speed button switches between 1x and 3x (30 frames/s). Keyboard shortcuts use Space for play or pause, Left and Right arrows to step frames (with Shift for 1 s), and E to switch between Field and Error view.

<script src="{{ '/assets/demos/cylinder-wake/cyl.js' | relative_url }}" defer></script>
