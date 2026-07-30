# Kenya GCP Explorer

Two linked treemaps over Kenyan statistical data, in the spirit of the OEC's
country/product view. Click a county and the sector panel re-aggregates to that
county's output; click a sector and the county panel re-aggregates to the
counties producing it.

First dataset: **Gross County Product** — national GVA broken down by county × economic activity.

> ⚠️ The CSV in `public/data/` is **placeholder data based on an AI-extracted dataset from GCP Report 2025** and as such may have some flaws
> shape. Only the headline national shares of the four largest counties reflect
> published KNBS figures. See [Replacing the data](#replacing-the-data).

---

## Setup on Ubuntu 20.04

Use nvm:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
exec $SHELL                 # or: source ~/.bashrc
nvm install 20
nvm use 20
node -v                     # expect v20.x
```

Then:

```bash
git clone git@github.com:<you>/kenya-treemap.git
cd kenya-treemap
npm install
npm run dev                 # http://localhost:5173
```

Regenerate the sample CSV at any time with `npm run data` (needs `python3`, no packages).


## How it works

### One fact table, two projections

Everything reads from a single long-format CSV:

```
year, region, county, sector_group, sector, value
2023, Nairobi, Nairobi City, Services, Wholesale and retail trade, 535100.2
```

That's a cube with dimensions `{year, county, sector}` and measure `value` (KSh
million). `region` and `sector_group` are attributes of `county` and `sector`
respectively — they only exist to give the treemaps their coloured sections.

Each panel is a `GROUP BY` over that table:

| Panel    | groups by      | leaves are | filters on |
| -------- | -------------- | ---------- | ---------- |
| Counties | `region`       | `county`   | `county`   |
| Sectors  | `sector_group` | `sector`   | `sector`   |

### The cross-filter

State is one object:

```js
{ year: 2023, filters: { county: null, sector: null } }
```

Clicking a cell sets one entry. Both panels then re-derive from the same facts.
The one rule that makes it behave like the OEC:

> **A panel is filtered by every dimension *except* its own.**

So with `county: "Nairobi City"` selected, the sector panel shows Nairobi's
sector mix, while the county panel still shows *all* counties (with Nairobi
outlined) so you can switch selection without clearing first. That's
`src/main.js`, the block marked `THE KEY LINE`.

Clicking the selected cell again clears the filter. State is mirrored into the
URL hash, so any view is linkable.

### Rendering

`src/treemap.js` uses `d3-hierarchy` for layout only. `d3.treemap()` returns
`x0/y0/x1/y1` per node and does not care what draws them — here they're
absolutely-positioned `<button>` elements rather than SVG `<rect>`s. Text
ellipsis, hover states and keyboard focus all come free from CSS, and every cell
is a real focusable control, so tab + Enter drills down exactly like clicking.

The data join is keyed on a stable node id, so when the data changes D3 matches
old cells to new ones and interpolates position and size. That is where the
OEC's characteristic "cells slide into their new arrangement" feel comes from.

Colours are assigned **once from the full dataset** (`src/colors.js`), never from
the filtered view — if Nairobi is rust before you filter it must stay rust
after, or the two panels stop reading as one object. Each group gets a hue and
its leaves get a lightness ramp within it.

### Files

```
src/
  main.js      panel definitions, cross-filter wiring, tooltip, year control
  state.js     tiny pub/sub store + URL sync
  data.js      CSV load, filter, hierarchy shaping, number formatting
  colors.js    stable name -> hex assignment
  treemap.js   the reusable treemap component
  style.css    design tokens and layout
scripts/
  make_sample_data.py   generates the placeholder CSV
```

---

## Replacing the data

Sources, in order of usefulness:

1. **KNBS Gross County Product reports** — `knbs.or.ke/reports/`. The 2024
   edition covers 2019–2023 for all 47 counties. Published as PDF; the county ×
   activity GVA tables are in the annexes.
2. **KNBS Economic Survey** (annual) — national GDP by activity, useful for
   reconciling your county sums against the national total.
3. **Kenya Data Portal** (`kenya.opendataforafrica.org`) — CC-BY 4.0, machine
   readable, though GCP coverage lags the PDF reports.
4. **KNBS microdata / statistical abstracts** for anything below county level.

Getting tables out of the GCP PDFs:

```bash
pip install camelot-py[cv]     # or tabula-py if you prefer the Java route
python -c "
import camelot
t = camelot.read_pdf('2024-Gross-County-Product.pdf', pages='40-95', flavor='lattice')
t.export('gcp_raw.csv', f='csv')
"
```

Then reshape wide → long so one row is one (year, county, sector) cell, and
write it to `public/data/gcp_county_sector.csv` with the same six columns. The
app needs no changes.

Two things to check before trusting a build:

- **Sum reconciliation.** County GVA totals will not equal national GDP. GDP =
  total GCP + extra-regional GVA + taxes on products − subsidies. Decide whether
  you show GVA or GDP and label it accordingly.
- **Current vs constant prices.** Don't mix them across years in one view.

Attribute KNBS as the source and link the report — that's the CC-BY condition.

---

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds on push to `main` and publishes `dist/`.
Enable it in **Settings → Pages → Source → GitHub Actions**. The workflow passes
the repo name to Vite as `REPO_NAME` so asset paths resolve under
`/<repo>/`.

---

## Where to take it next

- **A third dimension.** Add a column (sub-county, revenue stream, trading
  partner), add an entry to `PANELS` in `main.js`, and you get a third linked
  panel. The filter logic already generalises to N dimensions.
- **Drill-down instead of cross-filter.** Keep a `path` array in state
  (`Kenya → Rift Valley → Nakuru`) and zoom the treemap into the clicked node.
- **Other datasets with the same shape.** County budget allocations by vote,
  exports by partner × HS section, health facilities by county × level,
  population by county × age band. All fit the same fact table; only the CSV and
  the `PANELS` array change.
- **Bigger data.** Past a few hundred thousand rows, pre-aggregate at build time
  or move the roll-up server-side and ship JSON per view.

In short, "So much to do, so little time"

## Licence

Code: MIT. Data: whatever the upstream source requires — KNBS material on the
Kenya Data Portal is CC-BY 4.0 and must be attributed with a link.
