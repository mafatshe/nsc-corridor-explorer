# North-South Corridor Explorer

An interactive dashboard for the NSC-ALFA multimodal freight model of Africa's North-South Corridor
(Copperbelt and Katanga to Durban, Dar es Salaam and Lobito). Sliders for border reform, load matching,
rail revival, fleet transition and a carbon levy rerun the full model in the browser for every year from
2024 to 2050 and redraw the corridor map, border queues, CO2 pathways, cost per tonne by route, an LMDI
decomposition of the CO2 change and a comparison of the levers alone and together.

The site is static: plain HTML and JavaScript, no build step and no server.

## Files

| File | Purpose |
|---|---|
| `index.html` | The dashboard (layout, map outlines, charts, controls) |
| `nscmodel.js` | The NSC-ALFA model, a line-by-line JavaScript port of the Python model. Usable on its own in Node: `const N = require('./nscmodel.js'); N.simulate(N.preset('all'))` |
| `vendor/chart.umd.js` | Chart.js 4.4.1 (MIT licence), bundled so the site has no runtime dependency on a CDN |
| `.github/workflows/pages.yml` | Publishes the repository to GitHub Pages on every push to `main` |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

Fonts load from Google Fonts; without a connection the page falls back to system fonts and still works.

## Deploy on GitHub Pages

1. Create a new repository on GitHub (for example `nsc-corridor-explorer`).
2. Upload the contents of this folder to the repository root, including the hidden `.github` folder and
   `.nojekyll` file. From a terminal:
   ```
   git init
   git add .
   git commit -m "North-South Corridor Explorer"
   git branch -M main
   git remote add origin https://github.com/<your-account>/nsc-corridor-explorer.git
   git push -u origin main
   ```
   (Uploading through the GitHub web page skips hidden folders, so use the terminal or GitHub Desktop.)
3. In the repository, open Settings, then Pages, and set Source to "GitHub Actions".
4. The workflow runs on the push (or run it from the Actions tab). After about a minute the dashboard is live at
   `https://<your-account>.github.io/nsc-corridor-explorer/`.

Alternative without Actions: in Settings, Pages, choose "Deploy from a branch", branch `main`, folder `/ (root)`.

## Run locally

Open `index.html` directly in a browser, or serve the folder:
```
python3 -m http.server 8000
```
and visit http://localhost:8000.

## Model and validation

The JavaScript model reproduces the published Python model (NSC-ALFA, `nscmodel/model.py`) to within
1e-12 relative difference for every scenario in the paper and for randomly drawn lever and context settings.
Each preset gives the paper's results: border reform 2.1 Mt of CO2 avoided over 2025 to 2050, rail revival
5.8 Mt, fleet transition 10.2 Mt, carbon levy 0.9 Mt, rail and fleet 14.8 Mt, all combined 15.4 Mt
(business as usual 75.0 Mt).

Non-copper freight volumes are fitted to border truck counts and stay fixed when context assumptions change.
Border capacity, idling fuel and infrastructure investment costs are not modelled. Results compare scenarios;
they are not forecasts.

## Citation

Tamasiga, P., Wabukala, B. M., Gitari, B. M., Waisman, H. and Diemuodeke, O. Decarbonising Africa's
North-South Corridor: a multimodal model of border reform, rail revival and fleet transition. Manuscript, 2026.

Country outlines: Natural Earth (public domain). Chart.js: MIT licence, see `vendor/`.
