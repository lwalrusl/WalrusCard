// Performance check: page weight against the budget, the JS module preload list, and CSS animations that
// repaint every frame. Rules behind it: PERFORMANCE.md.
// Usage: node tools/perf-check.mjs          — report; exit code 1 if over budget or the preload list is stale
//        node tools/perf-check.mjs --fix    — also rewrite the <link rel="modulepreload"> list in index.html
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUB = path.join(ROOT, 'public');
const fileOf = (url) => (url.startsWith('/shared/') ? path.join(ROOT, url) : path.join(PUB, url));
const kb = (n) => (n / 1024).toFixed(0).padStart(5) + ' KB';
const br = (buf) => zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10 } }).length;

// Budgets for what a phone downloads on the first visit (compressed, as the server sends it). Raise only on purpose.
const BUDGET = { js: 150 * 1024, css: 75 * 1024, firstLoad: 400 * 1024, image: 200 * 1024, fonts: 600 * 1024 };
let fail = false;
const problem = (msg) => { fail = true; console.log('  ✗ ' + msg); };

// ---------- 1. JS module graph ----------
const graph = [];
const seen = new Set();
function walk(url) {
  if (seen.has(url)) return;
  seen.add(url);
  const src = fs.readFileSync(fileOf(url), 'utf8');
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g;
  for (let m; (m = re.exec(src));) {
    let s = m[1] || m[2];
    if (s.startsWith('.')) s = path.posix.join(path.posix.dirname(url), s);
    walk(s);
  }
  graph.push(url);
}
walk('/js/main.js');

const indexPath = path.join(PUB, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
const listed = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
const want = graph.filter((u) => u !== '/js/main.js');
const stale = want.length !== listed.length || want.some((u) => !listed.includes(u));
console.log(`\nJS-модули: ${graph.length} (от main.js)`);
if (process.argv.includes('--fix')) {
  html = html.replace(/\n?\s*<link rel="modulepreload" href="[^"]+">/g, '');
  const tags = want.map((u) => `  <link rel="modulepreload" href="${u}">`).join('\n');
  html = html.replace(/(\n\s*<script type="module" src="\/js\/main.js"><\/script>)/, `\n${tags}$1`);
  // keep the preloads in <head>: move the block right before </head>
  html = html.replace(`\n${tags}`, '').replace('</head>', `  <!-- every module main.js imports: fetched in parallel instead of a chain (tools/perf-check.mjs --fix) -->\n${tags}\n</head>`);
  html = html.replace(/\s*<!-- every module main.js imports[^>]*-->(?=\s*<!-- every module)/, '');
  fs.writeFileSync(indexPath, html);
  console.log('  ✓ список modulepreload в index.html обновлён');
} else if (stale) problem('список <link rel="modulepreload"> в index.html устарел — запусти с --fix');
else console.log('  ✓ modulepreload: все модули предзагружаются параллельно');

// ---------- 2. weight ----------
const css = [...html.matchAll(/<link rel="stylesheet" href="(\/css\/[^"]+)"/g)].map((m) => m[1]);
const sum = (urls) => urls.reduce((a, u) => { const b = fs.readFileSync(fileOf(u)); return { raw: a.raw + b.length, br: a.br + br(b) }; }, { raw: 0, br: 0 });
const js = sum(graph), cs = sum(css), page = sum(['/index.html']);
const svgBg = [...new Set(css.flatMap((u) => [...fs.readFileSync(fileOf(u), 'utf8').matchAll(/url\(['"]?(\/img\/[^'")]+)/g)].map((m) => m[1])))].filter((u) => fs.existsSync(fileOf(u)));
const img = sum(svgBg);
// own fonts (public/css/fonts.css): woff2 is already compressed; the browser fetches only the files it needs
const fontCss = fileOf('/css/fonts.css');
const fontFiles = fs.existsSync(fontCss) ? [...new Set([...fs.readFileSync(fontCss, 'utf8').matchAll(/url\((\/fonts\/[^)]+)\)/g)].map((m) => m[1]))] : [];
const fontsKB = fontFiles.reduce((s, u) => s + fs.statSync(fileOf(u)).size, 0);
const first = js.br + cs.br + page.br + img.br;
console.log('\nВес первой загрузки (как отдаёт сервер, brotli):');
console.log(`  JS   ${kb(js.raw)} → ${kb(js.br)}   (бюджет ${kb(BUDGET.js)})`);
console.log(`  CSS  ${kb(cs.raw)} → ${kb(cs.br)}   (бюджет ${kb(BUDGET.css)}, файлов ${css.length})`);
console.log(`  фоны ${kb(img.raw)} → ${kb(img.br)}   (${svgBg.length} картинок из CSS)`);
console.log(`  всё  ${kb(first)}   (бюджет ${kb(BUDGET.firstLoad)}; шрифты и картинки карт — сверху)`);
console.log(`  шрифты ${kb(fontsKB)} всего, ${fontFiles.length} файлов (бюджет ${kb(BUDGET.fonts)}; качаются только нужные)`);
if (fontsKB > BUDGET.fonts) problem('шрифты больше бюджета');
if (js.br > BUDGET.js) problem('JS больше бюджета');
if (cs.br > BUDGET.css) problem('CSS больше бюджета');
if (first > BUDGET.firstLoad) problem('первая загрузка больше бюджета');

// heavy images anywhere in public/img
const big = [];
(function scan(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) scan(p);
    else if (/\.(png|jpe?g|webp|avif|gif|svg)$/i.test(e.name) && fs.statSync(p).size > BUDGET.image) big.push([path.relative(PUB, p), fs.statSync(p).size]);
  }
})(path.join(PUB, 'img'));
const pngs = [];
(function scan(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) scan(p); else if (/\.(png|jpe?g)$/i.test(e.name)) pngs.push(path.relative(PUB, p)); } })(path.join(PUB, 'img'));
if (big.length) for (const [f, s] of big) problem(`картинка ${f} — ${kb(s)} (больше ${kb(BUDGET.image)})`);
if (pngs.length) console.log(`  ! PNG/JPEG в public/img (лучше WebP): ${pngs.slice(0, 5).join(', ')}${pngs.length > 5 ? '…' : ''}`);

// ---------- 3. animations that repaint every frame ----------
// Cheap to animate: transform / translate / rotate / scale / opacity (the compositor does it on the GPU).
// Everything else (box-shadow, width, background-position, filter, colour…) is a repaint each frame.
const CHEAP = new Set(['transform', 'translate', 'rotate', 'scale', 'opacity', 'offset', 'visibility', 'animation-timing-function']);
const kf = new Map(); // name -> props (the LAST definition wins, like in the browser)
const uses = []; // [file, line, name]
for (const u of css) {
  const src = fs.readFileSync(fileOf(u), 'utf8');
  for (const m of src.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)) {
    const props = new Set([...m[2].matchAll(/([a-z-]+)\s*:/g)].map((x) => x[1]));
    kf.set(m[1], props);
  }
  src.split('\n').forEach((line, i) => {
    if (!/infinite/.test(line) || /^\s*html\.lite/.test(line)) return;
    for (const a of line.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) for (const part of a[1].split(',')) if (/infinite/.test(part)) {
      const name = part.trim().split(/\s+/).find((w) => kf.has(w) || /^[a-z][\w-]*$/i.test(w) && !/^(infinite|linear|ease|ease-in|ease-out|ease-in-out|alternate|both|forwards|backwards|reverse|normal)$/.test(w));
      if (name) uses.push([u, i + 1, name]);
    }
  });
}
const costly = uses.filter(([, , n]) => kf.has(n) && [...kf.get(n)].some((p) => !CHEAP.has(p)));
console.log(`\nБесконечные анимации в CSS: ${uses.length}; перерисовывают каждый кадр: ${costly.length}`);
const byName = {};
for (const [f, l, n] of costly) (byName[n] ||= []).push(`${f.replace('/css/', '')}:${l}`);
for (const [n, at] of Object.entries(byName)) console.log(`  · ${n} [${[...kf.get(n)].filter((p) => !CHEAP.has(p)).join(', ')}] — ${at.join(', ')}`);
console.log('  (в «Экономии заряда» все они останавливаются; новые бесконечные анимации делай на transform/opacity)');

console.log(fail ? '\nЕсть превышения ✗' : '\nВсё в бюджете ✓');
process.exit(fail ? 1 : 0);
