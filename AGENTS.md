# Agent Guidelines

Personal academic website built from the [al-folio](https://github.com/alshedivat/al-folio) Jekyll theme, served at https://www.vsella.com.

## Local development (Docker)

```bash
docker compose pull && docker compose up   # site at http://localhost:8080
docker compose up --build                  # rebuild after changing deps/Dockerfile
docker compose down
```

## Before every commit

1. Format: `npx prettier . --write` (first time: `npm install --save-dev prettier @shopify/prettier-plugin-liquid`)
2. Build locally and check http://localhost:8080 (navigation, pages, images, dark mode).

## Notes

- `_config.yml`: `url: https://www.vsella.com`, `baseurl:` empty. Quote YAML strings containing special characters.

<!-- Old CV setup, no longer used:
- The /cv/ page is rendered from `_data/cv.yml`. The downloadable CV PDF is maintained separately on Google Drive (`cv_pdf` in `_data/socials.yml` and `_pages/cv.md`).
-->

- The CV is the PDF `assets/pdf/Vignesh_Sella_CV.pdf`, maintained outside this repository. To update it, replace the file and keep the filename. The navbar "CV" item (`nav_url` in `_pages/cv.md`) and the CV social icon (`cv_pdf` in `_data/socials.yml`) link to it, and `/cv/` redirects to it (`redirect` in `_pages/cv.md`). `nav_url` is a local addition to `_includes/header.liquid`: any nav page can use it to point its navbar link somewhere other than its own URL.
- The rendered CV page was removed: `_layouts/cv.liquid`, `_includes/cv/` and `_sass/_cv.scss` are deleted (recover them from git history or upstream al-folio). `_data/cv.yml` is kept fully commented out for reference; nothing reads it.
- Projects: new projects go in `_projects/` with `category: research`. Retired ones live in `_projects/archive/` with `category: archive` and an explicit `permalink: /projects/<name>/` so their old URLs keep working. `_pages/projects.md` lists sections in `display_categories`, hides any section with no projects, and shows sections named in `collapsed_categories` as a click-to-expand block.

- Google Scholar citations are updated by `.github/workflows/update-citations.yml`.
- Commit conventions: see [.github/GIT_WORKFLOW.md](.github/GIT_WORKFLOW.md).
