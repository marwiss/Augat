// Hash-router: #/, #/w/havamal, #/w/havamal/12, #/sok?q=…, #/ord/gátt, #/kallor

const routes = [];
let fallback = null;

export function route(pattern, handler) {
  if (pattern === '*') {
    fallback = handler;
    return;
  }
  // '/w/:work/:n' → regex med namngivna grupper
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$');
  routes.push({ re, handler });
}

export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}

export function href(path, query) {
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== '')).toString() : '';
  return `#${path}${qs ? `?${qs}` : ''}`;
}

// Samma adress som nu ger ingen hashchange – då ritas vyn om direkt (t.ex. efter Ångra).
export function navigate(path, query, { replace = false } = {}) {
  const h = href(path, query);
  const before = location.hash;
  if (replace) history.replaceState(null, '', h);
  else location.hash = h;
  if (replace || location.hash === before) dispatch();
}

export function dispatch() {
  const { path, query } = parseHash();
  for (const { re, handler } of routes) {
    const m = path.match(re);
    if (m) {
      const params = Object.fromEntries(Object.entries(m.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      return handler(params, query);
    }
  }
  return fallback?.({}, query);
}

export function start() {
  window.addEventListener('hashchange', dispatch);
  dispatch();
}
