// Kommandoradsargument för verktygen i tools/: node tools/x.mjs <fil> --work voluspa --write
export const args = process.argv.slice(2);
// Värdet efter en flagga (--work voluspa → 'voluspa'), annars def.
export const option = (name, def = null) => (args.includes(name) ? args[args.indexOf(name) + 1] ?? def : def);
// Finns flaggan (--write)?
export const flag = name => args.includes(name);
// Argument som varken är flaggor eller värden till flaggor.
export const positional = (...valueFlags) => args.filter((a, i) => !a.startsWith('--') && !valueFlags.includes(args[i - 1]));
