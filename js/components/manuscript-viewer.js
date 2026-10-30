// Visar ett manuskriptblad med zoom (knappar, mushjul, nyp) och panorering (dra).
import { h, icon } from '../dom.js';
import { t } from '../i18n.js';

export function manuscriptViewer(pages) {
  // pages: [{ name: '3r', src: 'img/…' }]
  let scale = 1;
  let x = 0;
  let y = 0;
  const img = h('img', { alt: '', draggable: 'false' });
  const mark = h('div.ms-mark', { hidden: true });
  const canvas = h('div.ms-canvas', img, mark);
  const stage = h('div.ms-stage', canvas);
  const apply = () => (canvas.style.transform = `translate(${x}px, ${y}px) scale(${scale})`);
  let current = null;
  // Lägg ytan exakt över den del av scenen där bilden visas (object-fit: contain).
  const layout = () => {
    if (!img.naturalWidth) return;
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const k = Math.min(sw / img.naturalWidth, sh / img.naturalHeight);
    const w = img.naturalWidth * k, hgt = img.naturalHeight * k;
    Object.assign(canvas.style, { width: `${w}px`, height: `${hgt}px`, left: `${(sw - w) / 2}px`, top: `${(sh - hgt) / 2}px` });
    const r = current?.region;
    mark.hidden = !r;
    if (r) Object.assign(mark.style, { left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` });
  };
  img.addEventListener('load', layout);
  new ResizeObserver(layout).observe(stage);
  const zoom = (f, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) => {
    const next = Math.min(6, Math.max(1, scale * f));
    // Zooma kring pekaren: håll punkten under pekaren still (ytan är centrerad i scenen).
    const px = cx - canvas.offsetLeft;
    const py = cy - canvas.offsetTop;
    x = px - ((px - x) * next) / scale;
    y = py - ((py - y) * next) / scale;
    scale = next;
    if (scale === 1) x = y = 0;
    apply();
  };
  const show = p => {
    current = p;
    img.src = p.src;
    layout();
    img.alt = t('ms.alt', { name: p.name });
    scale = 1;
    x = y = 0;
    apply();
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.name === p.name);
  };

  stage.addEventListener(
    'wheel',
    e => {
      if (!e.ctrlKey && scale === 1 && e.deltaY > 0) return; // låt sidan scrolla
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );

  const pointers = new Map();
  let pinch = null;
  stage.addEventListener('pointerdown', e => {
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  stage.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoom(d / pinch);
      pinch = d;
    } else if (scale > 1) {
      x += cur.x - prev.x;
      y += cur.y - prev.y;
      apply();
    }
  });
  const up = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('dblclick', e => {
    const r = stage.getBoundingClientRect();
    zoom(scale > 1 ? 0 : 2.5, e.clientX - r.left, e.clientY - r.top);
  });

  const tabs = h('div.ms-tabs',
    pages.length > 1 &&
      pages.map(p => h('button', { type: 'button', dataset: { name: p.name }, onclick: () => show(p) }, t('ms.leaf', { name: p.name }))),
  );
  const controls = h('div.ms-controls',
    tabs,
    h('button.icon-btn', { type: 'button', title: t('ms.zoomOut'), 'aria-label': t('ms.zoomOut'), onclick: () => zoom(1 / 1.4) }, icon('minus')),
    h('button.icon-btn', { type: 'button', title: t('ms.zoomIn'), 'aria-label': t('ms.zoomIn'), onclick: () => zoom(1.4) }, icon('plus')),
    h('button.icon-btn', { type: 'button', title: t('ms.reset'), 'aria-label': t('ms.reset'), onclick: () => zoom(0) }, icon('reset')),
  );

  show(pages[0]);
  return h('div.ms-viewer', stage, controls);
}
