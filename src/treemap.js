import { select } from 'd3-selection';
import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
import { easeCubicOut } from 'd3-ease';
import 'd3-transition'; // adds selection.transition()

const GROUP_HEADER = 19; // px reserved at the top of each group block for its label
const MIN_NAME = { w: 46, h: 24 };
const MIN_VALUE = { w: 74, h: 44 };

const reduceMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Cells are absolutely-positioned <button> elements rather than SVG <rect>s.
 * Reasons: text wrapping and ellipsis come free, CSS handles hover/focus,
 * and each cell is a real focusable control so keyboard users get the same
 * drill-down as mouse users. The layout maths is identical either way —
 * d3-hierarchy just hands back x0/y0/x1/y1 and does not care what draws them.
 */
export function createTreemap({ container, color, format, onSelect, onHover }) {
  const root = select(container).classed('treemap', true);
  let current = null; // last hierarchy data, kept so resize can re-layout
  let selectedName = null;
  let first = true;

  const layout = treemap()
    .tile(treemapSquarify.ratio(1))
    .round(true)
    .paddingInner(2)
    .paddingOuter((d) => (d.depth === 1 ? 1 : 0))
    .paddingTop((d) => (d.depth === 1 ? GROUP_HEADER : 0));

  function draw() {
    const { clientWidth: w, clientHeight: h } = container;
    if (!current || w < 10 || h < 10) return;

    const nodes = hierarchy(current)
      .sum((d) => d.value || 0)
      .sort((a, b) => b.value - a.value);

    layout.size([w, h])(nodes);

    const groups = nodes.children ?? [];
    const leaves = nodes.leaves().filter((d) => d.x1 - d.x0 > 0.5 && d.y1 - d.y0 > 0.5);
    const dur = first || reduceMotion ? 0 : 520;

    // ---- group blocks (the coloured sections behind the cells) ----
    root
      .selectAll('div.group')
      .data(groups, (d) => d.data.id)
      .join(
        (enter) =>
          enter
            .append('div')
            .attr('class', 'group')
            .style('opacity', 0)
            .call(place)
            .call((s) => s.append('span').attr('class', 'group__label')),
        (update) => update,
        (exit) => exit.transition().duration(dur / 2).style('opacity', 0).remove()
      )
      .style('--group-color', (d) => color(d.data))
      .call((s) =>
        s.select('.group__label').text((d) => (d.x1 - d.x0 > 60 ? d.data.name : ''))
      )
      .transition()
      .duration(dur)
      .ease(easeCubicOut)
      .style('opacity', 1)
      .call(place);

    // ---- leaf cells ----
    root
      .selectAll('button.cell')
      .data(leaves, (d) => d.data.id)
      .join(
        (enter) => {
          const el = enter
            .append('button')
            .attr('class', 'cell')
            .attr('type', 'button')
            .style('opacity', 0)
            .call(place)
            .on('click', (_, d) => onSelect?.(d.data.name, d))
            .on('pointerenter', (event, d) => onHover?.(d, event))
            .on('pointermove', (event, d) => onHover?.(d, event))
            .on('pointerleave', () => onHover?.(null))
            .on('focus', (event, d) => onHover?.(d, event))
            .on('blur', () => onHover?.(null));
          el.append('span').attr('class', 'cell__name');
          el.append('span').attr('class', 'cell__value');
          return el;
        },
        (update) => update,
        (exit) => exit.transition().duration(dur / 2).style('opacity', 0).remove()
      )
      .style('--cell-color', (d) => color(d.data))
      .attr('aria-pressed', (d) => String(d.data.name === selectedName))
      .classed('is-selected', (d) => d.data.name === selectedName)
      .attr('title', (d) => `${d.data.name} · ${format(d.value)}`)
      .call((s) => {
        s.select('.cell__name').text((d) => (fits(d, MIN_NAME) ? d.data.name : ''));
        s.select('.cell__value').text((d) => (fits(d, MIN_VALUE) ? format(d.value) : ''));
      })
      .transition()
      .duration(dur)
      .ease(easeCubicOut)
      .style('opacity', 1)
      .call(place);

    first = false;
  }

  function place(selection) {
    return selection
      .style('left', (d) => `${d.x0}px`)
      .style('top', (d) => `${d.y0}px`)
      .style('width', (d) => `${Math.max(0, d.x1 - d.x0)}px`)
      .style('height', (d) => `${Math.max(0, d.y1 - d.y0)}px`);
  }

  function fits(d, min) {
    return d.x1 - d.x0 >= min.w && d.y1 - d.y0 >= min.h;
  }

  const ro = new ResizeObserver(() => draw());
  ro.observe(container);

  return {
    /** Swap in new hierarchy data and animate to the new layout. */
    update(data, { selected = null } = {}) {
      current = data;
      selectedName = selected;
      draw();
    },
    destroy() {
      ro.disconnect();
      root.selectAll('*').remove();
    },
  };
}
