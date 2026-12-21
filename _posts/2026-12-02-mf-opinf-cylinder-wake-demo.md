---
layout: post
title: A live simulation of flow past a cylinder in your browser
date: 2026-12-02 00:00:00
description: Fast reduced-order models of the flow behind a cylinder, running live in your browser. Based on our AIAA SciTech 2027 paper.
tags: [reduced-order-modeling, operator-inference, multifidelity]
categories: blog
---

I put together an [interactive flow simulation]({{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}) that runs live in your browser, built from our AIAA SciTech 2027 paper, [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503).

<p>
  <a href="{{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}">
    <img
      src="{{ '/assets/img/projects/cylinder_wake_channel.png' | relative_url }}"
      alt="Speed of a fluid flowing past a cylinder, with a vortex street behind it"
      class="img-fluid"
    >
  </a>
</p>

The snapshot above shows fluid moving left to right past a cylinder, shedding alternating vortices into a wake (colored by speed, with faster flow in yellow). Simulating unsteady flows like this with a full-order model (FOM) is slow when you want to sweep over many conditions, so we build reduced-order models (ROMs) that track a handful of time-varying weights instead of velocity at every point on the mesh.

Usually you'd train a ROM purely on expensive high-fidelity (HF) data. With MF-OpInf, we combine a few HF trajectories with more cheaper, low-fidelity (LF) trajectories under the same training-data budget. Each trajectory starts from rest and gets a different short pulse in the incoming flow during startup; once the pulse ends at _t_ = 4, the ROM predicts the developing wake through _t_ = 20 across inlet pulse amplitudes _a_ from -0.225 to 0.225.

The ROMs are learned with Operator Inference (OpInf) and keep the quadratic structure of incompressible Navier-Stokes:

$$
\frac{\text{d}}{\text{d}t}\mathbf{z}(t) = \widehat{\mathbf{c}} + \widehat{\mathbf{A}}\mathbf{z}(t) + \widehat{\mathbf{H}}\left[\mathbf{z}(t) \otimes \mathbf{z}(t)\right],
$$

where $$\mathbf{z}(t)$$ is the reduced state and $$\widehat{\mathbf{c}}$$, $$\widehat{\mathbf{A}}$$, and $$\widehat{\mathbf{H}}$$ are the learned operators. The demo lets you compare HF-only OpInf against either of two equal-budget multifidelity allocations (Alloc 1 and Alloc 2), both solved live in your browser in milliseconds. Under Alloc 1, adding LF data cuts mean relative error over the prediction window (_t_ = 10 to 20) by about 28% on unseen test parameters. You can drag the inlet slider, toggle between Field and Error views, and scrub along the relative error curve over time.
