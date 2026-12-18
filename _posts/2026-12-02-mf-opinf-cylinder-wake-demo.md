---
layout: post
title: Interactive cylinder wake demo with MF-OpInf
date: 2026-12-02 00:00:00
description: Reduced-order models of flow past a cylinder from MF-OpInf (AIAA SciTech 2027), running live in the browser.
tags: [reduced-order-modeling, operator-inference, multifidelity]
categories: blog
---

Check out this [interactive demo]({{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}) based on [_Multifidelity Operator Inference for Dynamical Systems_](https://arxiv.org/abs/2611.17503) (AIAA SciTech 2027).

The page integrates quadratic reduced-order models for HF OpInf, MF-OpInf Alloc 1, and MF-OpInf Alloc 2 directly in the browser from _t_ = 4 to 20. Each trajectory runs in tens of milliseconds on a laptop, allowing real-time playback and parameter changes across inlet pulse amplitudes _a_ from -0.225 to 0.225. You can also switch between Field and Error views to inspect where each reduced model differs from the HF FOM velocity magnitude in m/s, alongside the stored Relative error (%) curve over time.

<p>
  <a href="{{ '/projects/mf-opinf-cylinder-wake/' | relative_url }}">
    <img
      src="{{ '/assets/img/publication_preview/cylinder_velocity_comparison-1.png' | relative_url }}"
      alt="Velocity magnitude and error comparison for the cylinder wake"
      class="img-fluid"
    >
  </a>
</p>
