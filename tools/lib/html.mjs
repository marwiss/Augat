// Minimala HTML-hjälpare för att läsa in källsidor (inga beroenden).

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…' };

// Felkodade referenser i intervallet 128–159 avser Windows-1252.
const CP1252 = { 130: '‚', 132: '„', 133: '…', 139: '‹', 145: '‘', 146: '’', 147: '“', 148: '”', 150: '–', 151: '—', 155: '›' };
const cp = n => CP1252[n] ?? String.fromCodePoint(n);

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => cp(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => cp(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);
}

export function stripTags(s) {
  return decodeEntities(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
}

export function cleanLine(s) {
  return s.replace(/​/g, '').replace(/[ \t ]+/g, ' ').trim();
}
