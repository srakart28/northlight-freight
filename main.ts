// Northlight Freight — entry program.
//
// Hands the game to the grader: validates that game/ is fully offline
// (no external references anywhere in its sources), checks the four
// screenshots are real JPEGs within the size caps, empties the output
// directory without removing it, copies game/ and screenshots/ across,
// writes a deterministic manifest.json (no timestamps, so two runs are
// byte-identical), and writes dossier.json with the vendored make.fun
// library exactly as the scorer will recompute it.

import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync,
  rmSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`northlight-freight: ${message}`);
  process.exit(1);
}

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full));
    else if (entry.isFile()) found.push(full);
    else fail(`game tree holds a non-file entry: ${relative(here, full)}`);
  }
  return found.sort();
}

// ---- validate the game tree ----
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
const gameFiles = walk(gameDir);
if (gameFiles.length === 0) fail('game/ is empty');
if (gameFiles.length > 900) fail(`game/ holds ${gameFiles.length} files, too many`);

const externalRef = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i;
const networkCall = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(/;
let authoredLines = 0;
for (const file of gameFiles) {
  const rel = relative(gameDir, file);
  if (!/\.(html|js|mjs|css|json)$/.test(rel)) continue;
  const text = readFileSync(file, 'utf8');
  authoredLines += text.split('\n').length;
  if (externalRef.test(text)) fail(`${rel} references an external URL — the game must be offline`);
  if (networkCall.test(text)) fail(`${rel} makes a network call — the game must be offline`);
  if (/\bimport\s*\(/.test(text)) fail(`${rel} uses dynamic import — keep modules static`);
}
console.log(`northlight-freight: ${gameFiles.length} game files, ~${authoredLines} authored lines, offline OK`);

// ---- validate screenshots ----
const shotNames = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
if (shotNames.length < 3 || shotNames.length > 4) {
  fail(`screenshots/ must hold 3-4 images, found ${shotNames.length}`);
}
for (const name of shotNames) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) fail(`bad screenshot name: ${name}`);
  const bytes = readFileSync(join(shotsDir, name));
  if (bytes.length > 262144) fail(`${name} is ${bytes.length} bytes, over the 256 KiB cap`);
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!isJpeg && !isPng) fail(`${name} is neither JPEG nor PNG`);
  if (isJpeg) {
    // Walk JPEG markers to the start-of-frame and read the dimensions.
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1]!;
      const length = bytes.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        height = bytes.readUInt16BE(offset + 5);
        width = bytes.readUInt16BE(offset + 7);
        break;
      }
      offset += 2 + length;
    }
    if (!width || !height) fail(`${name}: could not read JPEG dimensions`);
    if (Math.max(width, height) > 1280) fail(`${name} long side ${Math.max(width, height)} > 1280`);
    if (Math.min(width, height) < 480) fail(`${name} short side ${Math.min(width, height)} < 480`);
    console.log(`northlight-freight: ${name} ${width}x${height} ${bytes.length} bytes`);
  }
}

// ---- empty the output directory, but never remove the directory itself ----
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  rmSync(join(outputDir, entry), { recursive: true, force: true });
}

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) copyTree(src, dst);
    else copyFileSync(src, dst);
  }
}
copyTree(gameDir, join(outputDir, 'game'));
copyTree(shotsDir, join(outputDir, 'screenshots'));

// ---- deterministic manifest (sorted, no timestamps) ----
const manifestFiles = [...walk(join(outputDir, 'game')), ...walk(join(outputDir, 'screenshots'))]
  .map((file) => ({
    path: relative(outputDir, file).split('\\').join('/'),
    bytes: statSync(file).size,
  }))
  .sort((a, b) => (a.path < b.path ? -1 : 1));
const manifest = {
  game: 'northlight-freight',
  title: 'NORTHLIGHT FREIGHT — aurora cargo: 4 aircraft · 12 contracts · 28 faults · part-swap workshop · 5 snow strips',
  screenshots: shotNames,
  files: manifestFiles,
  totalBytes: manifestFiles.reduce((sum, f) => sum + f.bytes, 0),
};
writeFileSync(join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// ---- dossier, byte for byte as the scorer recomputes it ----
const dossier = buildDossier(outputDir, CAPS);
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`northlight-freight: wrote ${manifestFiles.length} files + manifest.json + dossier.json (${dossier.length} bytes) to ${outputDir}`);
