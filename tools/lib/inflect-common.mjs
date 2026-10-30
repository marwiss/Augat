// Gemensamt för böjningsmodulerna (sv-, da-, no-, en-, fo-inflect.mjs): ett släktord i grundform böjs efter
// den fornisländska formens morfologikod (t.ex. m.pl.gen, pret.ind.3sg), se js/grammar.js.
// Varje språk ger sina regler per ordklass; reglerna får ordet, morfologikodens delar och sammanhanget
// { lemma, form } (det fornisländska uppslagsordet och ordformen i texten, med gemener).
// Flerordsuttryck och ord utan morfologi lämnas som de är.
export function inflector(rules) {
  return (word, pos, morph, onLemma = '', onForm = '') => {
    if (!word || /\s/.test(word) || !morph) return word;
    const rule = rules[pos];
    return rule ? rule(word, morph.split('.'), { lemma: onLemma, form: onForm.toLowerCase() }) : word;
  };
}
