// Projektets rotkatalog, så att verktygen fungerar oavsett vilken katalog de körs från.
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
