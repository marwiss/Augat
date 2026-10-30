// Versmått och stavrim (allitteration) i fornnordisk poesi, heuristiskt.
// Ljóðaháttr: långrad (två halvrader som binds av stavrim) + fullrad, upprepat.
// Fornyrðislag och málaháttr: par av halvrader.
// Stavrim: betonade ord som börjar med samma konsonant (sk, st, sp bara med sig själva)
// eller med vokal (alla vokaler rimmar med varandra).

const FUNCTION_POS = new Set(['prt', 'konj', 'prep', 'art', 'rel', 'inf']);

// Versmått för en strof enligt verkets beskrivning (work.meter), t.ex.
// 'ljóðaháttr;81-83:málaháttr;85-88,90:fornyrðislag': standard följt av undantag.
export function meterOf(spec, number) {
  const [standard, ...rules] = (spec || 'ljóðaháttr').split(';');
  for (const rule of rules) {
    const [ranges, meter] = rule.split(':');
    for (const r of ranges.split(',')) {
      const [a, b = a] = r.split('-').map(Number);
      if (number >= a && number <= b) return meter;
    }
  }
  return standard;
}

function initialSound(norm) {
  const s = norm.toLowerCase().normalize('NFC');
  if (/^[aeiouyáéíóúýæœøöǫj]/.test(s)) return 'V';
  const cl = s.match(/^s[ktp]/);
  if (cl) return cl[0];
  if (s.startsWith('hv')) return 'h';
  return s[0];
}

// lines: [{ tokens: [{ norm, lemma_pos }] }] → [{ unit, tokens: [{ ...t, stave }] }]
export function scanAlliteration(lines, meter) {
  const units = [];
  let i = 0;
  while (i < lines.length) {
    const size = meter === 'ljóðaháttr' ? (units.length % 2 === 0 ? 2 : 1) : 2;
    units.push(lines.slice(i, i + size).map((_, k) => i + k));
    i += size;
  }
  const marks = lines.map(l => l.tokens.map(() => false));
  units.forEach(unit => {
    const counts = new Map();
    const cands = [];
    for (const li of unit)
      lines[li].tokens.forEach((t, ti) => {
        if (FUNCTION_POS.has(t.lemma_pos)) return;
        const snd = initialSound(t.norm);
        counts.set(snd, (counts.get(snd) ?? 0) + 1);
        cands.push({ li, ti, snd });
      });
    for (const c of cands) if (counts.get(c.snd) > 1) marks[c.li][c.ti] = c.snd;
  });
  return { units, marks };
}
