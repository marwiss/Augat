// Startar appen (klassiskt skript, laddas av index.html). Via webbserver laddas ES-modulerna i js/ och
// manifestet för installation som PWA. Öppnad direkt från disken (file://) blockerar webbläsaren moduler
// och fetch – då laddas den fristående varianten (tools/build-standalone.mjs) i stället.
if (location.protocol !== 'file:') document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest' }));
for (const src of location.protocol === 'file:' ? ['standalone/data.js', 'standalone/app.js'] : ['js/main.js']) {
  const s = document.createElement('script');
  if (src === 'js/main.js') s.type = 'module';
  s.src = src;
  s.async = false;
  document.head.append(s);
}
