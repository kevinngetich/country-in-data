import { hsl } from 'd3-color';

/**
 * Colour is assigned ONCE from the full dataset, never from the filtered view.
 * If Nairobi is teal when nothing is selected it must still be teal after you
 * filter to Manufacturing — otherwise the two panels stop reading as one object.
 */

// One hue per grouping level. Earth-leaning but fully separable at small sizes.
export const GROUP_PALETTE = {
  // former provinces — the county treemap's sections
  Nairobi: '#B3452B',
  Central: '#2F6F4E',
  Coast: '#2C6C93',
  Eastern: '#C08A16',
  'North Eastern': '#8A5A2B',
  Nyanza: '#157C74',
  'Rift Valley': '#6B4E8F',
  Western: '#A63C63',

  // sector groups — the sector treemap's sections
  Primary: '#3E7A3A',
  Secondary: '#A8452C',
  Services: '#2A5F87',
};

const FALLBACK = ['#4A5FB0', '#7D8236', '#0F8FA8', '#6E7B85', '#8C4F72'];

/**
 * Build a name -> hex lookup covering both group names and leaf names.
 * Leaves get a lightness ramp around their group's hue, so a block reads as
 * one family while individual cells stay distinguishable.
 */
export function buildColorScale(facts, levels) {
  const lookup = new Map();
  let fallbackIndex = 0;

  for (const { groupKey, leafKey } of levels) {
    const byGroup = new Map();
    for (const row of facts) {
      const g = row[groupKey];
      if (!byGroup.has(g)) byGroup.set(g, new Set());
      byGroup.get(g).add(row[leafKey]);
    }

    for (const [group, leafSet] of byGroup) {
      let base = GROUP_PALETTE[group];
      if (!base) base = FALLBACK[fallbackIndex++ % FALLBACK.length];
      lookup.set(group, base);

      const leaves = [...leafSet].sort();
      const n = Math.max(leaves.length - 1, 1);
      leaves.forEach((leaf, i) => {
        const c = hsl(base);
        // ramp lightness across the group, keep it inside a legible band
        c.l = 0.30 + (0.34 * i) / n;
        c.s = Math.max(0.22, c.s - 0.10 * (i / n));
        lookup.set(leaf, c.formatHex());
      });
    }
  }

  return (dataNode) => lookup.get(dataNode.name) ?? lookup.get(dataNode.group) ?? '#8A8F8B';
}
