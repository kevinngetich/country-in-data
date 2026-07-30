/**
 * The whole app is driven by one small object:
 *
 *   { year, filters: { county: null, sector: null } }
 *
 * Clicking a cell in either treemap sets one entry in `filters`.
 * Both treemaps re-derive themselves from the same facts + filters.
 * That single idea is all the "linked treemap" behaviour is.
 */
export function createStore(initial) {
  let state = structuredClone(initial);
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) fn(state);
  }

  return {
    get() {
      return state;
    },

    /** Shallow-merge a patch and notify. */
    set(patch) {
      state = { ...state, ...patch };
      emit();
    },

    /** Set one dimension filter. Clicking the already-selected value clears it. */
    toggleFilter(dimension, value) {
      const current = state.filters[dimension];
      state = {
        ...state,
        filters: { ...state.filters, [dimension]: current === value ? null : value },
      };
      emit();
    },

    clearFilters() {
      const cleared = Object.fromEntries(Object.keys(state.filters).map((k) => [k, null]));
      state = { ...state, filters: cleared };
      emit();
    },

    subscribe(fn) {
      listeners.add(fn);
      fn(state);
      return () => listeners.delete(fn);
    },
  };
}

/** Serialise state into the URL so a view can be linked or bookmarked. */
export function syncUrl(store) {
  const apply = () => {
    const p = new URLSearchParams(location.hash.slice(1));
    const patch = {};
    if (p.get('year')) patch.year = +p.get('year');
    patch.filters = { county: p.get('county') || null, sector: p.get('sector') || null };
    store.set(patch);
  };

  window.addEventListener('hashchange', apply);
  apply();

  store.subscribe((s) => {
    const p = new URLSearchParams();
    p.set('year', s.year);
    if (s.filters.county) p.set('county', s.filters.county);
    if (s.filters.sector) p.set('sector', s.filters.sector);
    const next = `#${p}`;
    if (location.hash !== next) history.replaceState(null, '', next);
  });
}
