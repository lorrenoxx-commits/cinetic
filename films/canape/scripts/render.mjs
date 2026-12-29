// Render the picture in resumable segments with several browsers side by side.
// A scale from 0.6 up to 1 is drawn smaller and enlarged to 1080 x 1920: --n 10 --scale 0.75 is about three times quicker.
// node scripts/render.mjs <outdir> [--n 20] [--scale 1] [--workers 4] [--seg 48] [--from 0] [--to <last frame+1>] [--step 1]
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const a = process.argv.slice(2);
const FRAMES = JSON.parse(fs.readFileSync('src/films/main/warp.json', 'utf8')).frames;
const opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : Number(a.splice(i, 2)[1]); };
const n = opt('--n', 20), scale = opt('--scale', 1), workers = opt('--workers', 4), seg = opt('--seg', 48), from = opt('--from', 0), to = opt('--to', FRAMES);
const dir = a[0];
fs.mkdirSync(dir, { recursive: true });
const b = await build({ entryPoints: ['src/films/main/shots.ts'], bundle: true, write: false, format: 'iife', globalName: 'S', target: 'es2022', logLevel: 'error', loader: { '.json': 'json' } });
const code = b.outputFiles[0].text;
const font = fs.readFileSync('node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2').toString('base64');
const jobs = [];
for (let f = from; f < to; f += seg) jobs.push(f);
const name = (f) => path.join(dir, `s${String(f).padStart(5, '0')}.mp4`);
const todo = jobs.filter((f) => !fs.existsSync(name(f)));
console.log(`${todo.length} of ${jobs.length} segments to render`);
const t0 = Date.now();
let done = 0;
const work = async () => {
  const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await br.newPage();
  p.on('pageerror', (e) => console.log('error:', e.message));
  await p.setContent(`<style>@font-face{font-family:"Inter Variable";src:url(data:font/woff2;base64,${font});font-weight:100 900}</style><canvas id=c></canvas>`);
  await p.evaluate(() => document.fonts.load('620 126px "Inter Variable"'));
  await p.addScriptTag({ content: code });
  while (todo.length) {
    const f0 = todo.shift();
    const tmp = name(f0) + '.part.mp4';
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '30', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', scale < 0.6 ? '20' : '9', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-vf', (scale >= 0.6 && scale < 1 ? 'scale=1080:1920:flags=lanczos:' : 'scale=') + 'in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
    const end = new Promise((ok) => ff.on('close', ok));
    for (let f = f0; f < Math.min(f0 + seg, to); f++) {
      const url = await p.evaluate(([t, n, s]) => S.frameAt(t, n, s, 'image/jpeg', 0.985), [f / 30, n, scale]);
      ff.stdin.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    ff.stdin.end();
    await end;
    fs.renameSync(tmp, name(f0));
    done++;
    const el = (Date.now() - t0) / 1000;
    console.log(`${f0} done, ${done} segments in ${el.toFixed(0)}s, about ${((el / done) * todo.length / 60).toFixed(0)} min left`);
  }
  await br.close();
};
await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, work));
fs.writeFileSync(path.join(dir, 'list.txt'), jobs.map((f) => `file '${path.resolve(name(f))}'`).join('\n'));
