// Små DOM-hjälpare. h('div.card', { onclick }, ...barn)

export function h(tag, attrs = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs == null || typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs)) {
    children.unshift(attrs);
    attrs = {};
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function mount(el) {
  const main = document.getElementById('main');
  main.replaceChildren(el);
  main.focus({ preventScroll: true });
}

// Ladda ned en blob som fil. Adressen frigörs efter en stund (inte direkt – då kan nedladdningen avbrytas).
export function download(name, blob) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const icon = name => {
  const paths = {
    speaker: 'M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
    stop: 'M6 6h12v12H6z',
    left: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z',
    right: 'M8.6 16.6 10 18l6-6-6-6-1.4 1.4 4.6 4.6z',
    plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
    minus: 'M19 13H5v-2h14z',
    layers: 'm12 16 7.4-5.7L21 9l-9-7-9 7 1.6 1.3zm0 2.5-7.4-5.7L3 14l9 7 9-7-1.6-1.3z',
    search: 'M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z',
    reset: 'M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z',
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', paths[name]);
  svg.append(p);
  return svg;
};

// Översatta texter med enkel markering: *kursiv*, `kod`, [länk](#/adress) och {namn} → nod.
// rich(t('lexicon.notFound', …), { w: h('strong', ord) })
export function rich(text, nodes = {}) {
  const out = [];
  const re = /\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|\{(\w+)\}/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    out.push(text.slice(last, m.index));
    if (m[1]) out.push(h('em', m[1]));
    else if (m[2]) out.push(h('code', m[2]));
    else if (m[3]) out.push(h('a', { href: m[4] }, m[3]));
    else out.push(nodes[m[5]] ?? m[0]);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out.filter(x => x !== '');
}
