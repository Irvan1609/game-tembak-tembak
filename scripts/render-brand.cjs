// Merender PNG ikon/splash dari SVG di brand/ memakai Chromium (Playwright).
// Jalankan setelah build-brand.mjs: node scripts/render-brand.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const bg = JSON.parse(read('replica/design/tokens.json')).color.bg;
const res = 'android/app/src/main/res';

async function render(page, svgFile, out, w, h, { round = false, fit = 'fill', markScale = 0 } = {}) {
  const svg = read(svgFile).replace(/ width="\d+" height="\d+"/, '');
  const inner = markScale
    ? `<div style="width:${Math.round(Math.min(w, h) * markScale)}px;height:${Math.round(Math.min(w, h) * markScale)}px">${svg}</div>`
    : svg;
  const html = `<!doctype html><html><body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden;background:${markScale ? bg : 'transparent'}">
    <div style="width:${markScale ? 'auto' : w + 'px'};height:${markScale ? 'auto' : h + 'px'};${round ? 'border-radius:50%;overflow:hidden;' : ''}">${inner}</div>
    <style>svg{display:block;width:100%;height:100%}</style></body></html>`;
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(html);
  fs.mkdirSync(path.dirname(path.join(root, out)), { recursive: true });
  await page.screenshot({ path: path.join(root, out), omitBackground: true });
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    await render(page, 'brand/kitar-app-icon.svg', `${res}/mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k);
    await render(page, 'brand/kitar-app-icon.svg', `${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k, { round: true });
    await render(page, 'brand/kitar-adaptive-fg.svg', `${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k);
  }
  // splash: ukuran persis yang dibuat Capacitor
  const splash = {
    'drawable/splash.png': [480, 320],
    'drawable-land-mdpi/splash.png': [480, 320], 'drawable-land-hdpi/splash.png': [800, 480],
    'drawable-land-xhdpi/splash.png': [1280, 720], 'drawable-land-xxhdpi/splash.png': [1600, 960],
    'drawable-land-xxxhdpi/splash.png': [1920, 1280],
    'drawable-port-mdpi/splash.png': [320, 480], 'drawable-port-hdpi/splash.png': [480, 800],
    'drawable-port-xhdpi/splash.png': [720, 1280], 'drawable-port-xxhdpi/splash.png': [960, 1600],
    'drawable-port-xxxhdpi/splash.png': [1280, 1920],
  };
  for (const [p, [w, h]] of Object.entries(splash)) await render(page, 'brand/kitar-mark.svg', `${res}/${p}`, w, h, { markScale: 0.34 });
  // web
  await render(page, 'brand/kitar-app-icon.svg', 'public/icons/icon-512.png', 512, 512);
  await render(page, 'brand/kitar-app-icon.svg', 'public/icons/icon-192.png', 192, 192);
  await render(page, 'brand/kitar-app-icon.svg', 'public/icons/apple-touch-icon.png', 180, 180);
  await render(page, 'public/favicon.svg', 'public/icons/favicon-32.png', 32, 32);
  await render(page, 'brand/kitar-app-icon.svg', 'brand/kitar-app-icon-1024.png', 1024, 1024);
  await render(page, 'brand/kitar-social.svg', 'public/og.png', 1200, 630);
  await render(page, 'brand/kitar-feature-graphic.svg', 'replica/launch/store/feature-graphic-1024x500.png', 1024, 500);
  await render(page, 'brand/kitar-logo-dark.svg', 'brand/kitar-logo-dark.png', ...(() => { const m = read('brand/kitar-logo-dark.svg').match(/viewBox="0 0 (\d+) (\d+)"/); return [+m[1] * 2, +m[2] * 2]; })());
  await browser.close();
  console.log('PNG selesai');
})();
