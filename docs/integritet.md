# Integritet

**Augat samlar inte in några personuppgifter.** Webbplatsen har ingen analys, inga kakor, inga konton och inga anrop till andra webbplatser. Allt som appen behöver – kod, databas, typsnitt, bilder och ljud – hämtas från den webbplats där den ligger. Säkerhetspolicyn (Content-Security-Policy, se [drift.md](drift.md)) gör att webbläsaren vägrar hämta något annat.

## Det som sparas i din webbläsare

Följande sparas i webbläsarens lokala lagring (`localStorage` och IndexedDB) på din egen enhet och skickas aldrig någonstans:
- **inställningar**: språk, valda lager, senast läst strof;
- **bokmärken och anteckningar** till stroferna;
- **flashkortens schema** och dina resultat i övningarna;
- **granskningsförslag** (om du granskar AI-utkasten), med det namn du själv anger;
- **inspelningar** (om du läser in strofer), med det namn du själv anger.

Du raderar allt genom att rensa webbplatsens data i webbläsaren.

## När du själv skickar något

Granskningar och inspelningar lämnar bara din enhet om du själv exporterar dem som en fil och skickar filen till projektet. Inspelningarna publiceras då under licensen CC BY-NC-ND 4.0 med ditt namn som uppläsare, enligt villkoren i CONTRIBUTING.md. Det står också i appen innan du börjar. Mikrofonen används bara i inspelningsläget och bara när du har gett webbläsaren tillåtelse.

## Uppläsning

Uppläsning på moderna språk använder webbläsarens eller operativsystemets talsyntes. Vissa system (t.ex. vissa röster i Chrome) skickar texten till en molntjänst för att läsa upp den; det styrs av webbläsaren, inte av Augat. Förinspelade ljudfiler används när de finns.

## Länkar

Källförteckningen och strofvyn länkar till andra webbplatser (t.ex. Wikisource, heimskringla.no och handrit.is). De öppnas i en ny flik och omfattas av respektive webbplats villkor. Ingen information om vilken sida du kom från skickas med.

---

**English summary.** Augat collects no personal data. There is no analytics, no cookies, no accounts and no third-party requests. Settings, bookmarks, notes, flashcard progress, reviews and recordings are stored only in your own browser. They leave your device only if you export a file and send it to the project yourself.
