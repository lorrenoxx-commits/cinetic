// Render stills at given seconds. usage: node scripts/shot.mjs <outdir> [--n 16] [--scale .3] t1 t2 ...
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : Number(a.splice(i, 2)[1]); };
const n = opt('--n', 16);
const scale = opt('--scale', 0.3);
const [dir, ...ts] = a;
fs.mkdirSync(dir, { recursive: true });
const b = await build({ entryPoints: ['src/films/main/shots.ts'], bundle: true, write: false, format: 'iife', globalName: 'S', target: 'es2022', logLevel: 'error', loader: { '.json': 'json' } });
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await br.newPage();
p.on('console', (m) => { if (!/GPU stall|Automatic fallback/.test(m.text())) console.log('page:', m.text().slice(0, 600)); });
p.on('pageerror', (e) => console.log('error:', e.message));
const font = fs.readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2').toString('base64');
await p.setContent(`<style>@font-face{font-family:"Inter Variable";src:url(data:font/woff2;base64,${font});font-weight:100 900}</style><canvas id=c></canvas>`);
await p.evaluate(() => document.fonts.load('600 92px "Inter Variable"'));
await p.addScriptTag({ content: b.outputFiles[0].text });
const times = [];
for (const k of ts.map(Number)) {
  const t = Date.now();
  const url = await p.evaluate(([k, n, s]) => S.frameAt(k, n, s), [k, n, scale]);
  fs.writeFileSync(path.join(dir, `t${k.toFixed(2).padStart(5, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  times.push(((Date.now() - t) / 1000).toFixed(1));
}
console.log('s/frame', times.join(' '));
await br.close();
