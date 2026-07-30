import './style.css';
import { sum } from 'd3-array';

import { loadFacts, applyFilters, toHierarchy, formatKsh, formatShare } from './data.js';
import { buildColorScale } from './colors.js';
import { createTreemap } from './treemap.js';
import { createStore, syncUrl } from './state.js';

const DATA_URL = `${import.meta.env.BASE_URL}data/gcp_county_sector.csv`;

/**
 * A panel = one dimension of the cube.
 * `dimension` is the column this panel filters on when you click a cell.
 * `groupKey` is the column that forms the coloured sections.
 *
 * To add a third panel later (sub-county, revenue stream, trading partner),
 * add a column to the CSV and an entry here. Nothing else changes.
 */
const PANELS = [
  { id: 'panel-county', dimension: 'county', groupKey: 'region', noun: 'County' },
  { id: 'panel-sector', dimension: 'sector', groupKey: 'sector_group', noun: 'Sector' },
];

const els = {
  years: document.querySelector('.years'),
  chips: document.querySelector('[data-role="chips"]'),
  reset: document.querySelector('[data-role="reset"]'),
  status: document.querySelector('[data-role="status"]'),
  tooltip: document.querySelector('[data-role="tooltip"]'),
};

boot();

async function boot() {
  els.status.textContent = 'Loading data…';

  let facts;
  try {
    facts = await loadFacts(DATA_URL);
  } catch (err) {
    els.status.textContent = `Could not load ${DATA_URL}. Run "npm run data" to generate it.`;
    console.error(err);
    return;
  }

  els.status.textContent = '';

  const years = [...new Set(facts.map((d) => d.year))].sort((a, b) => a - b);
  const color = buildColorScale(
    facts,
    PANELS.map(({ groupKey, dimension }) => ({ groupKey, leafKey: dimension }))
  );

  const store = createStore({
    year: years.at(-1),
    filters: { county: null, sector: null },
  });

  // Build one treemap per panel.
  const panels = PANELS.map((cfg) => {
    const root = document.getElementById(cfg.id);
    const chart = createTreemap({
      container: root.querySelector('[data-role="plot"]'),
      color,
      format: formatKsh,
      onSelect: (name) => store.toggleFilter(cfg.dimension, name),
      onHover: (node, event) => showTooltip(node, event),
    });
    return { ...cfg, root, chart, totalEl: root.querySelector('[data-role="total"]') };
  });

  renderYearControl(years, store);
  els.reset.addEventListener('click', () => store.clearFilters());

  store.subscribe((state) => {
    const yearFacts = facts.filter((d) => d.year === state.year);
    const grandTotal = sum(yearFacts, (d) => d.value);

    for (const panel of panels) {
      // THE KEY LINE.
      // A panel is filtered by every dimension EXCEPT its own, so you can still
      // see and click all the other counties while one county is selected.
      // This is what makes the two treemaps read as a single cross-filter.
      const otherFilters = Object.fromEntries(
        Object.entries(state.filters).filter(([dim]) => dim !== panel.dimension)
      );

      const rows = applyFilters(yearFacts, otherFilters);
      const data = toHierarchy(rows, panel.groupKey, panel.dimension);
      const total = sum(rows, (d) => d.value);

      panel.chart.update(data, { selected: state.filters[panel.dimension] });
      panel.totalEl.innerHTML =
        `<b>${formatKsh(total)}</b> · ${formatShare(total, grandTotal)} of national` +
        (Object.values(otherFilters).some(Boolean)
          ? ` · filtered to ${Object.values(otherFilters).filter(Boolean).join(', ')}`
          : '');
    }

    renderChips(state, store);
    updateYearControl(state.year);
  });

  syncUrl(store);
}

/* -------------------------------------------------------------- controls */

function renderYearControl(years, store) {
  els.years.innerHTML = '';
  for (const y of years) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = y;
    b.dataset.year = y;
    b.addEventListener('click', () => store.set({ year: y }));
    els.years.append(b);
  }
}

function updateYearControl(year) {
  for (const b of els.years.children) {
    b.setAttribute('aria-pressed', String(+b.dataset.year === year));
  }
}

function renderChips(state, store) {
  const active = PANELS.filter((p) => state.filters[p.dimension]);
  els.chips.innerHTML = '';

  for (const p of active) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.title = `Clear ${p.noun.toLowerCase()} filter`;
    chip.innerHTML = `<span class="chip__label">${p.noun}</span><span class="chip__value"></span>`;
    chip.querySelector('.chip__value').textContent = state.filters[p.dimension];
    chip.addEventListener('click', () => store.toggleFilter(p.dimension, state.filters[p.dimension]));
    els.chips.append(chip);
  }

  els.reset.hidden = active.length === 0;
}

/* --------------------------------------------------------------- tooltip */

function showTooltip(node, event) {
  if (!node) {
    els.tooltip.hidden = true;
    return;
  }

  const parentTotal = node.parent?.value ?? node.value;
  els.tooltip.innerHTML = '';

  const name = document.createElement('b');
  name.textContent = node.data.name;

  const detail = document.createElement('span');
  detail.textContent =
    `${formatKsh(node.value)} · ${formatShare(node.value, parentTotal)} of ${node.parent?.data?.name ?? 'total'}`;

  els.tooltip.append(name, detail);
  els.tooltip.hidden = false;

  // Pointer events give coordinates; keyboard focus does not, so fall back to
  // the focused cell's own position.
  const pad = 12;
  const rect = els.tooltip.getBoundingClientRect();
  let px = event?.clientX;
  let py = event?.clientY;
  if (px == null && event?.target?.getBoundingClientRect) {
    const cell = event.target.getBoundingClientRect();
    px = cell.left;
    py = cell.bottom;
  }
  const x = Math.min((px ?? 0) + pad, window.innerWidth - rect.width - 6);
  const y = Math.min((py ?? 0) + pad, window.innerHeight - rect.height - 6);
  els.tooltip.style.left = `${Math.max(6, x)}px`;
  els.tooltip.style.top = `${Math.max(6, y)}px`;
}
