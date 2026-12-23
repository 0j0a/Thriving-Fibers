// Draws the Thri-Fi logo (a placeholder: plaid stripes with circuit-board
// traces, 16 x 16 pixels) and writes every logo and icon file from it:
//   wardrobe-icon.svg      browser-tab icon and installable SVG icon
//   icons/logo-mark.svg    the logo on its own, used as a mask in the app
//   icons/*.png            home-screen icons (normal, maskable, iPhone)
// Run with: npm run icons. After changing the logo, bump CACHE_NAME in
// service-worker.js so installed apps pick up the new files.

import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const INK = [0x1b, 0x2a, 0x12];   // dark olive, --ink in light mode
const PAPER = [0xb4, 0xcc, 0x5a]; // pea green, --bg in light mode
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');

const N = 16;
const PADS = [[8, 7], [14, 7], [8, 14], [1, 7]];
const BANDS = [2, 3, 11, 12];

function isInk(x, y) {
  if ((x === 0 || x === N - 1) && (y === 0 || y === N - 1)) return false;
  for (const [px, py] of PADS) {
    const dx = Math.abs(x - px), dy = Math.abs(y - py);
    if (dx <= 1 && dy <= 1) return !(dx === 0 && dy === 0);
  }
  const hb = BANDS.includes(y), vb = BANDS.includes(x);
  if (hb && vb) return true;
  if (hb || vb) return (x + y) % 2 === 0;
  return (y === 7 && x >= 1 && x <= 14) || (x === 8 && y <= 14);
}

const cells = [];
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (isInk(x, y)) cells.push([x, y]);
const path = cells.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('');

writeFileSync(`${ROOT}icons/logo-mark.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><path d="${path}"/></svg>\n`);
writeFileSync(`${ROOT}wardrobe-icon.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="${hex(PAPER)}"/><path fill="${hex(INK)}" d="${path}"/></svg>\n`);

// Minimal PNG writer: 8-bit RGB, no transparency.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, cell) {
  const offset = Math.floor((size - N * cell) / 2);
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - offset) / cell), gy = Math.floor((y - offset) / cell);
      const inside = x >= offset && y >= offset && gx < N && gy < N;
      const rgb = inside && isInk(gx, gy) ? INK : PAPER;
      rgb.forEach((v, i) => { raw[y * (size * 3 + 1) + 1 + x * 3 + i] = v; });
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Maskable icons keep the logo inside the central safe circle (80%).
const ICONS = {
  'icon-512.png': [512, 24],
  'icon-192.png': [192, 9],
  'icon-maskable-512.png': [512, 18],
  'icon-maskable-192.png': [192, 7],
  'apple-touch-icon.png': [180, 9],
};
for (const [name, [size, cell]] of Object.entries(ICONS)) {
  writeFileSync(`${ROOT}icons/${name}`, png(size, cell));
}
console.log(`Wrote wardrobe-icon.svg, icons/logo-mark.svg and ${Object.keys(ICONS).length} PNG icons.`);
