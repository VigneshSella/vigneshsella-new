---
layout: post
title: A live simulation of flow past a cylinder in your browser
date: 2026-12-02 00:00:00
description: Fast reduced-order models of the flow behind a cylinder, running live in your browser. Based on our AIAA SciTech 2027 paper.
tags: [reduced-order-modeling, operator-inference, multifidelity]
categories: blog
---

I added a flow simulation to my website that runs live in your browser. Check out this [interactive demo]({{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}) based on [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027).

<p>
  <a href="{{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}">
    <img
      src="{{ '/assets/img/projects/cylinder_wake_channel.png' | relative_url }}"
      alt="Speed of a fluid flowing past a cylinder, with a vortex street behind it"
      class="img-fluid"
    >
  </a>
</p>

The picture shows the speed of a fluid moving from left to right past a cylinder, with yellow for fast and dark purple for slow. The swirls behind the cylinder form a pattern known as a vortex street. Engineers often need to simulate a flow like this under many different conditions, and detailed simulations are usually too expensive to run that often. The models in the demo approximate the detailed simulation and are fast enough to run on your personal device as you change the conditions.

These models are called reduced-order models. They describe the flow with a small number of weights instead of the velocity at every point of a mesh, and they learn how the weights change over time from simulation data. Our method uses multifidelity (MF) training data, which combine a few detailed, high-fidelity (HF) simulations with a larger number of cheaper, low-fidelity (LF) simulations. Each simulation run is called a trajectory, and each one starts from a different short pulse in the velocity of the incoming fluid. Each trajectory runs in tens of milliseconds on your personal device, allowing real-time playback and parameter changes across inlet pulse amplitudes _a_ from -0.225 to 0.225.

The models are learned with Operator Inference (OpInf) and have the quadratic form

$$
\frac{\text{d}}{\text{d}t}\mathbf{z}(t) = \widehat{\mathbf{c}} + \widehat{\mathbf{A}}\mathbf{z}(t) + \widehat{\mathbf{H}}\left[\mathbf{z}(t) \otimes \mathbf{z}(t)\right],
$$

where $$\mathbf{z}(t)$$ is the reduced state and $$\widehat{\mathbf{c}}$$, $$\widehat{\mathbf{A}}$$ and $$\widehat{\mathbf{H}}$$ are the learned operators. HF OpInf is trained only on HF data. MF-OpInf Alloc 1 and Alloc 2 allocate the same training budget between HF and LF data in two different ways. The page integrates quadratic reduced-order models for HF OpInf, MF-OpInf Alloc 1, and MF-OpInf Alloc 2 directly in the browser from _t_ = 4 to 20. You can also switch between Field and Error views to inspect where each reduced model differs from the HF FOM velocity magnitude in m/s, alongside the stored Relative error (%) curve over time.
