// Panel där användaren väljer vilka lager som visas: språken grupperade efter gren
// (fornvästnordiska, fornöstnordiska, forngutniska, urnordiska …), äldst först inom varje gren.
import { h } from '../dom.js';
import { settings, save, presetLayers } from '../state.js';
import { getLayerPresets } from '../db.js';
import { t, uiLang, langName, layerLabel, layerDesc } from '../i18n.js';

const BRANCHES = ['west', 'east', 'gut', 'proto', 'other', 'modern'];

export function layerPicker(catalog, onChange) {
  const key = l => `${l.lang}:${l.layer}`;
  const selected = new Set(settings.layers);
  const boxes = new Map();

  const commit = () => {
    const ordered = catalog.map(key).filter(k => selected.has(k));
    save({ layers: ordered });
    for (const [k, cb] of boxes) cb.checked = selected.has(k);
    onChange();
  };

  const byLang = [];
  for (const l of catalog) {
    let g = byLang.find(x => x.lang === l.lang);
    if (!g) byLang.push((g = { lang: l.lang, name: langName(l.lang, l.lang_name), year: l.year, branch: l.branch ?? 'modern', sort: l.lang_sort, items: [] }));
    g.items.push(l);
  }
  // Historiska grenar: äldst först (urnordiska före runsvenska före fornsvenska); moderna språk i katalogordning.
  const order = (a, b) => (a.branch === 'modern' ? a.sort - b.sort : (a.year ?? 0) - (b.year ?? 0) || a.sort - b.sort);

  const option = l => {
    const cb = h('input', { type: 'checkbox', checked: selected.has(key(l)), onchange: e => {
      e.target.checked ? selected.add(key(l)) : selected.delete(key(l));
      commit();
    } });
    boxes.set(key(l), cb);
    const available = l.has_content || l.computed || l.layer === 'image';
    return h('label.layer-option', { title: layerDesc(l.layer, l.description) },
      cb,
      h('span', layerLabel(l, { short: true })),
      !available && h('span.soon', t('picker.soon')),
    );
  };

  return h('div.layer-picker',
    h('div.presets',
      h('span.muted', t('picker.presets')),
      getLayerPresets().map(p =>
        h('button.chip', { type: 'button', onclick: () => {
          selected.clear();
          presetLayers(p, uiLang()).forEach(k => selected.add(k));
          commit();
        } }, t(`preset.${p.id}`)),
      ),
    ),
    BRANCHES.filter(b => byLang.some(g => g.branch === b)).map(b => [
      h('h3.branch-head', t(`branch.${b}`)),
      h('div.lang-groups',
        byLang.filter(g => g.branch === b).sort(order).map(g =>
          h('fieldset.lang-group',
            h('legend', g.name, g.year && h('span.muted', ` · ${t('period', { y: g.year })}`)),
            g.items.map(option),
          ),
        ),
      ),
    ]),
    h('p.muted', h('a', { href: '#/lar/sprak' }, t('stages.link'))),
    h('label.layer-option.show-missing',
      h('input', { type: 'checkbox', checked: settings.showMissing, onchange: e => {
        save({ showMissing: e.target.checked });
        onChange();
      } }),
      h('span', t('picker.showMissing')),
    ),
  );
}
