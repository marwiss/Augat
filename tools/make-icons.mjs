// Gör PNG-ikoner av icon.svg (för hemskärmar, PWA-installation och webbläsare utan SVG-ikoner):
//   icons/icon-192.png, icons/icon-512.png       – vanliga ikoner (genomskinlig bakgrund)
//   icons/icon-maskable-512.png                  – maskbar ikon (svart bakgrund, motivet inom säkerhetszonen)
//   icons/apple-touch-icon.png (180), icons/favicon-32.png
// Ritar med en lokal Chrome eller Edge utan fönster (Chrome DevTools Protocol). Kör efter ändringar i icon.svg.
// Användning: node tools/make-icons.mjs
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib/paths.mjs';

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
];
const browser = BROWSERS.find(existsSync);
if (!browser) throw new Error('Hittade varken Chrome eller Edge.');

const svg = readFileSync(join(ROOT, 'icon.svg'), 'utf8');
// [fil, storlek, maskbar]
const ICONS = [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true], ['favicon-32.png', 32, false]];

const port = 9400 + Math.floor(Math.random() * 400);
const proc = spawn(browser, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'icons-'))}`, 'about:blank']);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let page;
for (let i = 0; i < 50 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { /* startar fortfarande */ }
  await sleep(200);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); });
const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });

mkdirSync(join(ROOT, 'icons'), { recursive: true });
for (const [file, size, maskable] of ICONS) {
  // Maskbara ikoner beskärs av systemet: motivet krymps till 80 % på svart bakgrund.
  const inner = maskable ? Math.round(size * 0.8) : size;
  const html = `<html><body style="margin:0;background:${maskable ? '#000' : 'transparent'}">
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
    <img style="width:${inner}px;height:${inner}px" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"></div></body></html>`;
  await send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  await send('Page.navigate', { url: `data:text/html;base64,${Buffer.from(html).toString('base64')}` });
  await sleep(400);
  const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
  writeFileSync(join(ROOT, 'icons', file), Buffer.from(shot.result.data, 'base64'));
  console.log(`icons/${file} (${size}×${size})`);
}
ws.close();
proc.kill();
