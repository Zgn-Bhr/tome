// Generates test comics (CBZ, CB7, CBT and a ZIP named .cbr): Electron draws the
// pages, `zip` and `bsdtar` (libarchive's tar, standard on macOS) pack them.
// Run: npx electron scripts/make-comic-fixtures.mjs  → fixtures/comics/*
// All art is drawn here, so the fixtures carry no third-party content.

import { app, BrowserWindow } from 'electron';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const out = resolve(import.meta.dirname, '../fixtures/comics');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const W = 800;
const H = 1200;
const PALETTE = ['#E4572E', '#29335C', '#F3A712', '#669BBC', '#A8C686', '#8D6A9F', '#C33C54', '#254E70', '#37718E', '#8EE3EF', '#AEF3E7'];

/** One page: panels, a big page number and an arrow saying which way the story goes. */
function pageHtml({ n, title, rtl, spread }) {
  const bg = PALETTE[n % PALETTE.length];
  const arrow = rtl ? '←' : '→';
  // A spread: one wide picture cut in half, so the halves only meet if the pages are in the right order.
  const art = spread
    ? `<div style="position:absolute;inset:0;overflow:hidden">
         <div style="position:absolute;top:0;height:${H}px;width:${2 * W}px;left:${spread === 'left' ? 0 : -W}px;
           background:linear-gradient(90deg,#0b3954 0%,#087e8b 30%,#bfd7ea 50%,#ff5a5f 70%,#c81d25 100%)">
           <div style="position:absolute;top:420px;left:${W - 300}px;width:600px;height:600px;border-radius:50%;background:#fff3b0;border:14px solid #1b1b1b"></div>
           <div style="position:absolute;top:120px;left:0;width:${2 * W}px;text-align:center;font:900 110px/1 Impact,sans-serif;color:#fff;letter-spacing:.1em">ONE PICTURE ${rtl ? '→ RIGHT TO LEFT' : 'ACROSS TWO PAGES'}</div>
         </div>
       </div>`
    : `<div style="position:absolute;inset:40px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr 1.3fr 1fr;gap:24px">
         ${[0, 1, 2, 3, 4].map((i) => `<div style="border:8px solid #111;background:${PALETTE[(n + i * 3) % PALETTE.length]};${i === 2 ? 'grid-column:span 2' : ''}"></div>`).join('')}
       </div>`;
  return `<!doctype html><html><body style="margin:0;width:${W}px;height:${H}px;position:relative;background:${bg};overflow:hidden">
    ${art}
    <div style="position:absolute;left:0;right:0;top:${H / 2 - 150}px;text-align:center;font:900 260px/1 Impact,sans-serif;color:#fff;-webkit-text-stroke:10px #111">${n}</div>
    <div style="position:absolute;left:40px;right:40px;bottom:50px;background:#fff;border:6px solid #111;border-radius:26px;padding:18px 26px;font:700 38px/1.2 'Comic Sans MS',sans-serif;color:#111">
      ${title} · page ${n} · read ${arrow}
    </div>
  </body></html>`;
}

async function shoot(win, html, type) {
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 60));
  const img = await win.webContents.capturePage();
  const sized = img.getSize().width === W ? img : img.resize({ width: W, height: H, quality: 'best' });
  return type === 'png' ? sized.toPNG() : sized.toJPEG(88);
}

const comicInfo = (fields) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n${Object.entries(fields)
    .map(([k, v]) => `  <${k}>${v}</${k}>`)
    .join('\n')}\n</ComicInfo>\n`;

const FORMAT = { zip: 'zip', '7z': '7zip', tar: 'ustar' };

function writeArchive(name, format, files) {
  const src = join(out, '.src', name);
  for (const [path, data] of files) {
    mkdirSync(dirname(join(src, path)), { recursive: true });
    writeFileSync(join(src, path), data);
  }
  const names = files.map(([path]) => path);
  if (format === 'zip') execFileSync('zip', ['-q', '-0', join(out, name), ...names], { cwd: src });
  else execFileSync('bsdtar', ['--format', FORMAT[format], '-cf', join(out, name), ...names], { cwd: src });
  console.log('wrote', name, files.length, 'files');
}

async function comic(win, { name, format, title, pages, rtl = false, spread = [], type = 'jpg', fileName, info }) {
  const files = [];
  for (let n = 1; n <= pages; n++) {
    const side = spread[0] === n ? (rtl ? 'right' : 'left') : spread[1] === n ? (rtl ? 'left' : 'right') : null;
    files.push([fileName(n), await shoot(win, pageHtml({ n, title, rtl, spread: side }), type)]);
  }
  if (info) files.push(['ComicInfo.xml', Buffer.from(comicInfo(info))]);
  // A stray file and macOS metadata that must not become pages.
  files.push(['__MACOSX/._001.jpg', Buffer.from('junk')], ['notes.txt', Buffer.from('not a page')]);
  writeArchive(name, format, files);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: false, frame: false, webPreferences: { sandbox: true } });
  const pad = (n) => String(n).padStart(3, '0');
  await comic(win, {
    name: 'harbour-patrol-01.cbz',
    format: 'zip',
    title: 'Harbour Patrol #1',
    pages: 9,
    spread: [2, 3],
    fileName: (n) => `Harbour Patrol 01/${pad(n)}.jpg`,
    info: { Title: 'The Fog Signal', Series: 'Harbour Patrol', Number: '1', Writer: 'Tome Fixtures', Manga: 'No' },
  });
  await comic(win, {
    name: 'tide-blade-vol1.cb7',
    format: '7z',
    title: 'Tide Blade 1',
    pages: 10,
    rtl: true,
    spread: [4, 5],
    type: 'png',
    fileName: (n) => `tide_blade_v01_p${pad(n)}.png`,
    info: { Series: 'Tide Blade', Volume: '1', Writer: 'Tome Fixtures', Manga: 'YesAndRightToLeft' },
  });
  await comic(win, {
    name: 'lighthouse-strips.cbt',
    format: 'tar',
    title: 'Lighthouse Strips',
    pages: 11,
    fileName: (n) => `page${n}.jpg`, // page1 … page11: natural order, not page1, page10, page11, page2
  });
  await comic(win, {
    name: 'zip-named-cbr.cbr',
    format: 'zip',
    title: 'Misnamed',
    pages: 3,
    fileName: (n) => `${pad(n)}.jpg`,
  });
  // More of the same series, named three ways: ComicInfo.xml, a file name with a gap (no Vol. 3), and issue numbers.
  await comic(win, {
    name: 'tide-blade-vol2.cbz',
    format: 'zip',
    title: 'Tide Blade 2',
    pages: 4,
    rtl: true,
    fileName: (n) => `${pad(n)}.jpg`,
    info: { Series: 'Tide Blade', Volume: '2', Writer: 'Tome Fixtures', Manga: 'YesAndRightToLeft' },
  });
  await comic(win, { name: 'Tide Blade v04 (2019) (Digital).cbz', format: 'zip', title: 'Tide Blade 4', pages: 3, rtl: true, fileName: (n) => `${pad(n)}.jpg` });
  for (const i of [2, 3]) {
    await comic(win, { name: `Harbour Patrol 0${i} (2014).cbz`, format: 'zip', title: `Harbour Patrol #${i}`, pages: 4, fileName: (n) => `${pad(n)}.jpg` });
  }
  rmSync(join(out, '.src'), { recursive: true, force: true });
  app.quit();
});
