// Render named stills of the 3D world. usage: node scripts/shot.mjs <outdir> [--n 32] [--scale .5] [name ...]
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : Number(a.splice(i, 2)[1]); };
const n = opt('--n', 32);
const scale = opt('--scale', 0.5);
const [dir, ...names] = a;
fs.mkdirSync(dir, { recursive: true });
const b = await build({ entryPoints: ['src/films/main/shots.ts'], bundle: true, write: false, format: 'iife', globalName: 'S', target: 'es2022', logLevel: 'error' });
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await br.newPage();
p.on('console', (m) => { if (!/GPU stall|Automatic fallback/.test(m.text())) console.log('page:', m.text().slice(0, 400)); });
p.on('pageerror', (e) => console.log('error:', e.message));
await p.setContent('<canvas id=c></canvas>');
await p.addScriptTag({ content: b.outputFiles[0].text });
for (const k of names.length ? names : await p.evaluate(() => Object.keys(S.SHOTS))) {
  const t = Date.now();
  const url = await p.evaluate(([k, n, s]) => S.shot(k, n, s), [k, n, scale]);
  fs.writeFileSync(path.join(dir, `${k}.png`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(k, ((Date.now() - t) / 1000).toFixed(1) + 's');
}
await br.close();
