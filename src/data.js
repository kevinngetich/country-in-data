import { csv } from 'd3-fetch';
import { rollups, sum, ascending } from 'd3-array';

/**
 * The fact table. One row = one measurement of one cell of the cube.
 *
 *   year | region | county | sector_group | sector | value
 *
 * Every visualisation in the app is a GROUP BY over this table.
 * Add a dimension column (sub_county, gender, revenue_stream...) and the same
 * machinery renders it — you only add a new panel definition in main.js.
 */
export async function loadFacts(url) {
  return csv(url, (d) => ({
    year: +d.year,
    region: d.region,
    county: d.county,
    sector_group: d.sector_group,
    sector: d.sector,
    value: +d.value, // KSh million
  }));
}

/** Keep rows matching every non-null filter. */
export function applyFilters(facts, filters) {
  const active = Object.entries(filters).filter(([, v]) => v != null);
  if (active.length === 0) return facts;
  return facts.filter((row) => active.every(([dim, val]) => row[dim] === val));
}

/**
 * Two-level hierarchy: root -> group -> leaf, with values summed.
 * `groupKey` gives the coloured blocks (e.g. region, sector_group),
 * `leafKey` gives the individual clickable cells (e.g. county, sector).
 */
export function toHierarchy(facts, groupKey, leafKey) {
  const grouped = rollups(
    facts,
    (v) => sum(v, (d) => d.value),
    (d) => d[groupKey],
    (d) => d[leafKey]
  );

  return {
    name: 'root',
    children: grouped
      .map(([group, leaves]) => ({
        id: `g:${group}`,
        name: group,
        group,
        children: leaves
          .filter(([, value]) => value > 0)
          .map(([leaf, value]) => ({ id: `l:${leaf}`, name: leaf, group, value })),
      }))
      .sort((a, b) => ascending(a.name, b.name)),
  };
}

/** KSh million in, human-readable out. */
export function formatKsh(millions) {
  const v = millions;
  if (Math.abs(v) >= 1_000_000) return `KSh ${(v / 1_000_000).toFixed(2)}T`;
  if (Math.abs(v) >= 1_000) return `KSh ${(v / 1_000).toFixed(1)}B`;
  return `KSh ${v.toFixed(0)}M`;
}

export function formatShare(part, whole) {
  if (!whole) return '—';
  return `${((part / whole) * 100).toFixed(1)}%`;
}
