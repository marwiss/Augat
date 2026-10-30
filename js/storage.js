// Personliga data i webbläsarens localStorage (inställningar, bokmärken, granskning, uppläsarens namn).
// Varje värde sparas som JSON under nyckeln <slug>.<namn>. Är lagringen blockerad (t.ex. privat läge)
// gäller ändringarna bara under sessionen. Värden under appens tidigare nycklar (auga.<namn>,
// havamal.<namn>) läses om den nya nyckeln saknas, så att inget försvinner när appen bytte namn.
import { APP } from './app-info.js';

const keyOf = name => `${APP.slug}.${name}`;
const KEYS = name => [APP.slug, ...APP.legacySlugs].map(slug => `${slug}.${name}`);

// Tolkar ett lagrat värde; äldre värden kan vara vanlig text (t.ex. uppläsarens namn).
function parse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function readStore(name, fallback) {
  try {
    for (const key of KEYS(name)) {
      const raw = localStorage.getItem(key);
      if (raw != null) return parse(raw);
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function writeStore(name, value) {
  try {
    localStorage.setItem(keyOf(name), JSON.stringify(value));
  } catch {
    /* blockerad lagring – gäller bara denna session */
  }
}
