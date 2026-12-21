// Builds the portal-specific index.html variants from the Vite `dist/` output
// and packages each one into a zip whose root is index.html.
//
//   npm run build          (vite build -> dist/ with the CrazyGames SDK)
//   npm run build:portals  (this script -> dist-itch/, dist-poki/ and *.zip)
//   npm run build:all      (both)
//
// Why this exists: the itch/blog build must not load portal SDK scripts, while
// CrazyGames must load only its own SDK. Doing the swap in Node keeps the
// UTF-8 em dash in <title> intact (PowerShell round-trips corrupted it before).

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const CG_SDK_BLOCK =
  /^[ \t]*<!-- CrazyGames HTML5 SDK v3[^\n]*-->\r?\n[ \t]*<script src="https:\/\/sdk\.crazygames\.com\/crazygames-sdk-v3\.js"><\/script>\r?\n/m;
const POKI_SDK_BLOCK =
  '    <!-- Poki HTML5 SDK v2 — loaded before the game code -->\n' +
  '    <script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script>\n';
const CONFIG_SCRIPT = '<script src="./config.js"></script>\n';

function fail(message) {
  console.error(`\n[build-portals] ${message}`);
  process.exit(1);
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function variantHtml(baseHtml, variant) {
  if (!CG_SDK_BLOCK.test(baseHtml)) {
    fail('dist/index.html does not contain the expected CrazyGames SDK block.');
  }
  if (baseHtml.includes('./config.js')) {
    fail('dist/index.html already references ./config.js — unexpected state.');
  }

  let html = baseHtml;
  if (variant === 'itch') {
    // Neutral build for itch.io + blog iframe embedding: no portal SDKs, runtime config.js.
    html = html.replace(CG_SDK_BLOCK, '');
    html = html.replace(/([ \t]*)(<script type="module")/, `$1${CONFIG_SCRIPT}$2`);
  } else if (variant === 'poki') {
    html = html.replace(CG_SDK_BLOCK, POKI_SDK_BLOCK);
  }
  return html;
}

// ---------- Minimal ZIP writer (deflate, UTF-8 names, forward slashes) ----------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function listFiles(dir, relBase = '') {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(abs, rel));
    else if (entry.isFile()) out.push({ rel, abs });
  }
  return out;
}

function writeZip(sourceDir, zipPath, portal) {
  // Hosting rules and the shared Blogger leaderboard config do not belong in portal uploads.
  const files = listFiles(sourceDir).filter(({ rel }) =>
    rel !== '_headers' && (!portal || rel !== 'config.js')
  );
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.rel, 'utf8');
    const raw = fs.readFileSync(file.abs);
    const crc = crc32(raw);
    const deflated = zlib.deflateRawSync(raw, { level: 9 });
    const useDeflate = deflated.length < raw.length;
    const data = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localChunks.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30); // extra
    central.writeUInt16LE(0, 32); // comment
    central.writeUInt16LE(0, 34); // disk
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); // external attrs
    central.writeUInt32LE(offset, 42);
    centralChunks.push(central, name);

    offset += local.length + name.length + data.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(zipPath, Buffer.concat([...localChunks, ...centralChunks, eocd]));
  return { count: files.length, bytes: fs.statSync(zipPath).size };
}

// ---------------------------------- main ----------------------------------

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  fail('dist/index.html not found. Run `npm run build` first.');
}

const baseHtml = stripBom(fs.readFileSync(path.join(DIST, 'index.html'), 'utf8'));
if (!baseHtml.includes('\u2014')) fail('dist/index.html is missing the em dash in <title> (encoding problem).');
if (!fs.existsSync(path.join(DIST, 'config.js'))) {
  fail('dist/config.js not found. Is public/config.js present?');
}

const variants = [
  { name: 'crazygames', dir: 'dist', zip: 'bloomies-crazygames.zip', html: null },
  { name: 'itch', dir: 'dist-itch', zip: 'bloomies-itch.zip', html: variantHtml(baseHtml, 'itch') },
  { name: 'poki', dir: 'dist-poki', zip: 'bloomies-poki.zip', html: variantHtml(baseHtml, 'poki') },
];

for (const variant of variants) {
  if (variant.html !== null) {
    const targetDir = path.join(ROOT, variant.dir);
    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.cpSync(DIST, targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'index.html'), variant.html, 'utf8');
  } else {
    // Normalise the CrazyGames build to UTF-8 without BOM as well.
    fs.writeFileSync(path.join(DIST, 'index.html'), baseHtml, 'utf8');
  }
}

// Sanity checks on the generated variants before zipping.
const itchHtml = fs.readFileSync(path.join(ROOT, 'dist-itch', 'index.html'), 'utf8');
if (/poki-sdk|crazygames-sdk/.test(itchHtml)) fail('itch build still references a portal SDK.');
if (!itchHtml.includes('./config.js')) fail('itch build is missing ./config.js.');
if (!itchHtml.includes('\u2014')) fail('itch build lost the em dash in <title>.');

const pokiHtml = fs.readFileSync(path.join(ROOT, 'dist-poki', 'index.html'), 'utf8');
if (!pokiHtml.includes('poki-sdk.js') || pokiHtml.includes('crazygames-sdk')) {
  fail('poki build has the wrong SDK script tags.');
}

console.log('\n[build-portals] Variants ready:');
for (const variant of variants) {
  const { count, bytes } = writeZip(path.join(ROOT, variant.dir), path.join(ROOT, variant.zip), variant.name !== 'itch');
  console.log(
    `  ${variant.zip.padEnd(26)} ${String(count).padStart(2)} files  ${(bytes / 1024).toFixed(1)} KB  (from ${variant.dir}/)`
  );
}
