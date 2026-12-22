---
layout: page
title: Automating Scientific Knowledge Extraction and Modeling (ASKEM)
description: "I tested PyCIEMSS, an open-source library for causal and probabilistic reasoning about dynamical systems, using climate and COVID-19 models."
img: assets/img/publication_preview/pyciemss.png
importance: 1
category: research
permalink: /projects/darpa-askem/
---

As part of [DARPA's ASKEM program](https://www.darpa.mil/program/automating-scientific-knowledge-extraction-and-modeling), I tested [PyCIEMSS](https://github.com/ciemss/pyciemss) using climate and COVID-19 models described by ordinary differential equations. The library supports probabilistic simulation, parameter estimation, and the evaluation of interventions in continuous-time dynamical systems.

The example notebook below illustrates how PyCIEMSS simulates baseline trajectories and compares them with trajectories under an intervention. Users can also interact with PyCIEMSS through [Terarium](https://app.terarium.ai/).

<iframe src="{{ '/assets/jupyter/ASKEM_example_notebook.html' | relative_url }}" width="100%" height="800px" style="border:none;"></iframe>
