# Updating the cylinder wake demo data

Replace the files inside `demo_shell/cylinder/` with a new export (same filenames and `manifest.json` structure), then run these commands from the repository root using a Python environment outside the repo that has `numpy`, `scipy`, and `matplotlib` (with Pillow).

```bash
python -I scripts/cylinder_wake/convert.py demo_shell/cylinder assets/demos/cylinder-wake
python -I scripts/cylinder_wake/check_reference.py demo_shell/cylinder
node scripts/cylinder_wake/check.mjs
python -I scripts/cylinder_wake/make_fallback.py demo_shell/cylinder assets/demos/cylinder-wake/fallback.png
python -I scripts/cylinder_wake/make_card_image.py demo_shell/cylinder assets/img/projects
```

## Notes when updating paper results

- `convert.py` regenerates `assets/demos/cylinder-wake/*.bin` and `index.json` dynamically from `demo_shell/cylinder/` (ranks, parameters, splits, window bounds, color max, and error curves). If per-parameter `hf_speed_a<val>.npy` files are present, it converts them to float16 and records them under `hf_speed_by_param` for lazy loading in the viewer.
- `check.mjs` must print `PASS` before committing regenerated binaries.
- If the new error magnitude distribution shifts significantly, set `"err_max"` under `colors` in `assets/demos/cylinder-wake/index.json` (or update `ERR_VMAX` in `assets/demos/cylinder-wake/cyl.js`).
- If the trajectory counts, end times, parameter range, or paper link change, update the short description paragraphs in `_projects/mf-opinf-cylinder-wake.md`.
- After updating, format edited code/markdown with `npx prettier --write <files>` and verify `http://localhost:8080/projects/mf-opinf-cylinder-wake/` in both light and dark modes.
