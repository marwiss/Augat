// Uppläsning: vilken röst ett lager läses med och hur texten förbereds. Samma regler gäller för
// webbläsarens röster och för espeak-ng (js/espeak.js). Fornnordiska och de rekonstruerade språkformerna
// har inga egna röster; de läses omstavade med en nutida nordisk eller engelsk röst – ett ungefärligt uttal.
import { respellNorse } from './ipa.js';

const stripMarks = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
const plain = s => s.replace(/[{}]/g, '').replace(/[*_]/g, '');

// espeak-ng-röst → motsvarande röst i webbläsaren (BCP 47).
const BROWSER = { is: 'is-IS', sv: 'sv-SE', nb: 'nb-NO', da: 'da-DK', 'en-gb': 'en-GB', fo: 'fo-FO' };

// speed: ord per minut i espeak-ng (de forntida språken läses långsammare).
const PREP = {
  // Isländsk röst läser normaliserad fornisländska nästan som modern isländska.
  non: { voice: 'is', text: s => s.replace(/’s\b/g, ' es').replace(/ǫ/g, 'ö').replace(/ę/g, 'e').replace(/œ/g, 'æ') },
  'no-old': { voice: 'nb', text: s => stripMarks(respellNorse(s)) },
  'sv-old': { voice: 'sv', text: s => stripMarks(respellNorse(s)) },
  'da-old': { voice: 'da', text: s => stripMarks(respellNorse(s)) },
  // Runsvenska och forngutniska: svensk röst; urnordiska: isländsk röst (bevarar þ och ð). ʀ läses som r.
  'svr-old': { voice: 'sv', text: s => stripMarks(respellNorse(s.replace(/ʀ/g, 'r'))) },
  'gut-old': { voice: 'sv', text: s => stripMarks(respellNorse(s)) },
  'urn-old': { voice: 'is', text: s => stripMarks(s.replace(/ʀ/g, 'r').replace(/w/g, 'v')) },
  'en-old': {
    voice: 'en-gb',
    text: s => stripMarks(s.replace(/[þð]/g, 'th').replace(/[ǣæ]/g, 'a').replace(/\[[^\]]*\]/g, '').replace(/ge-/g, 'ye')),
  },
};
for (const [lang, voice] of Object.entries({ is: 'is', sv: 'sv', da: 'da', no: 'nb', en: 'en-gb', fo: 'fo' }))
  PREP[lang] = { voice, text: plain, speed: 150, modern: true };

// Hur ett lager läses: { voice (espeak-ng), bcp47 (webbläsaren), text, speed, prep }, eller null.
// prep förbereder ett enskilt ord på samma sätt som texten (för att hitta det i uppläsningen).
// Versrader läses med en kort paus (komma); i prosa räcker radbrytningen som mellanslag.
// Rad för rad: bara översättningen (före ¦), utan hakparenteser.
export function speechPlan(lang, layer, text) {
  const p = PREP[lang];
  if (!p || !text) return null;
  let t = text;
  if (layer === 'lines') t = t.split('\n').map(l => l.split(' ¦ ')[0].replace(/[[\]]/g, '')).join('\n');
  const verse = !p.modern || ['classic', 'modern', 'lines', 'wfw'].includes(layer);
  // Slutar raden redan med ett skiljetecken behövs inget komma.
  const spoken = p.text(t).replace(/([,.;:!?–])?\s*\n\s*/g, (_, mark) => (mark ? `${mark} ` : verse ? ', ' : ' ')).trim();
  return spoken ? { voice: p.voice, bcp47: BROWSER[p.voice], text: spoken, speed: p.speed ?? 125, prep: p.text } : null;
}
