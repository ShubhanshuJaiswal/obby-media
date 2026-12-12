// node render.mjs meta  <spec.json>                         -> prints META json (duration, events, marks)
// node render.mjs stills <spec.json> <t1,t2,..> <outprefix>   -> JPEG stills at those seconds
// node render.mjs video <spec.json> <out.mp4> [jobs=2]        -> renders in parallel chunks, joins with -c copy
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import puppeteer from 'puppeteer-core';

const root = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.ttf': 'font/ttf' };

async function openPage(spec) {
  const server = http.createServer((req, res) => {
    const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
  });
  await new Promise((r) => server.listen(0, r));
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.evaluateOnNewDocument((s) => { window.__SPEC = s; }, spec);
  await page.setViewport({ width: spec.w || 1080, height: spec.h || 1920 });
  await page.goto(`http://localhost:${server.address().port}/scene.html`);
  await page.waitForFunction('window.READY === true', { timeout: 90000 });
  const close = async () => { await browser.close(); server.close(); };
  const grab = async (i) => Buffer.from((await page.evaluate((i) => window.renderFrame(i), i)).split(',')[1], 'base64');
  return { page, grab, close };
}

async function renderChunk(spec, a, b, out) {
  const { grab, close } = await openPage(spec);
  const tmp = out.replace(/\.mp4$/, '.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '20', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', '-g', '60', tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = a; i < b; i++) { const buf = await grab(i); if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); const code = await new Promise((r) => ff.on('close', r)); await close();
  if (code !== 0) throw new Error('ffmpeg failed ' + out); fs.renameSync(tmp, out);
}

const [mode, specPath, arg3, arg4] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
if (mode === 'meta') {
  const { page, close } = await openPage(spec); console.log(JSON.stringify(await page.evaluate('window.META'))); await close();
} else if (mode === 'stills') {
  const { page, grab, close } = await openPage(spec);
  for (const s of arg3.split(',').map(Number)) fs.writeFileSync(`${arg4}_${s}.jpg`, await grab(Math.round(s * 30)));
  console.error('duration', await page.evaluate('window.META.duration')); await close();
} else if (mode === 'chunk') {
  const [a, b, out] = [Number(arg3), Number(arg4), process.argv[6]]; await renderChunk(spec, a, b, out);
} else if (mode === 'video') {
  const out = arg3, jobs = Number(arg4 || 2);
  const { page, close } = await openPage(spec); const meta = await page.evaluate('window.META'); await close();
  const n = meta.frames, step = Math.ceil(n / jobs); const parts = [];
  const procs = [];
  for (let j = 0; j < jobs; j++) { const a = j * step, b = Math.min(n, a + step); if (a >= b) continue; const pf = `${out}.c${j}.mp4`; parts.push(pf);
    procs.push(new Promise((res, rej) => { const p = spawn('node', [path.join(root, 'render.mjs'), 'chunk', specPath, String(a), String(b), pf], { stdio: 'inherit' }); p.on('close', (c) => c === 0 ? res() : rej(new Error('chunk ' + j))); })); }
  await Promise.all(procs);
  const list = `${out}.list.txt`; fs.writeFileSync(list, parts.map((p) => `file '${path.resolve(p)}'`).join('\n'));
  await new Promise((res, rej) => { const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out + '.tmp.mp4'], { stdio: 'inherit' }); p.on('close', (c) => c === 0 ? res() : rej(new Error('concat'))); });
  fs.renameSync(out + '.tmp.mp4', out); for (const p of parts) fs.unlinkSync(p); fs.unlinkSync(list);
  fs.writeFileSync(out.replace(/\.mp4$/, '.meta.json'), JSON.stringify(meta));
  console.error('done', out, meta.duration);
}
