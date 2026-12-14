// Appens identitet på ett ställe. Namnet Augat är fornnordiska för 'ögat' (auga 'öga' med efterhängd
// bestämd artikel) – Odens öga, som han offrade i Mimes brunn för visdomens skull – och är detsamma på
// alla gränssnittsspråk. Används av gränssnittet (t('…{app}…') fyller i namnet, se i18n.js),
// webbläsarlagringen och verktygen i tools/.
// Gränssnittsspråken och texterna finns i databasen (tabellerna ui_language och ui_text).
// Servicearbetaren (sw.js) är ett klassiskt skript och har kortnamnet och databasens sökväg som egna
// konstanter; testerna kontrollerar att de stämmer med APP.
export const APP = {
  name: 'Augat',
  version: '1.1.2',              // samma som i package.json (testerna kontrollerar)
  slug: 'augat',                 // i adresser, cachenamn, lagringsnycklar och säkerhetskopior
  dbFile: 'db/augat.sqlite',     // databasen, relativt appens rot
  legacySlugs: ['auga', 'havamal'], // tidigare prefix för lagringsnycklar (data läses därifrån), nyast först
};
