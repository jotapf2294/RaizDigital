import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const toPosix = value => value.split(path.sep).join('/');
const relativeToRoot = file => toPosix(path.relative(root, file));

async function read(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8');
}

async function addFile(file, active, { followImports = true } = {}) {
  const relativePath = relativeToRoot(file);
  if (active.has(relativePath)) return;
  active.add(relativePath);
  if (!followImports || !relativePath.endsWith('.js')) return;

  const source = await read(relativePath);
  const patterns = [
    /\bimport\s+(?:[^'";]+?\sfrom\s*)?['"]([^'"]+)['"]/g,
    /\bexport\s+[^'";]+?\sfrom\s*['"]([^'"]+)['"]/g
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source))) {
      const specifier = match[1];
      if (!specifier.startsWith('.')) continue;
      await addFile(path.resolve(path.dirname(file), specifier), active);
    }
  }
}

function normalisePrecachePath(value) {
  const cleaned = value.replace(/^\.\//, '');
  return cleaned || 'index.html';
}

const active = new Set();
await addFile(path.join(root, 'index.html'), active, { followImports: false });
active.add('manifest.json');

const html = await read('index.html');
for (const match of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
  await addFile(path.resolve(root, match[1]), active);
}

const manifest = JSON.parse(await read('manifest.json'));
for (const icon of manifest.icons || []) {
  if (typeof icon.src === 'string') await addFile(path.resolve(root, icon.src), active);
}

const sw = await read('sw.js');
const precacheBlock = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
if (!precacheBlock) {
  console.error('Não foi possível encontrar a lista PRECACHE em sw.js.');
  process.exit(1);
}
const precache = new Set([...precacheBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map(match => normalisePrecachePath(match[1])));

const missing = [...active].filter(file => !precache.has(file)).sort();
const extra = [...precache].filter(file => !active.has(file)).sort();

if (missing.length || extra.length) {
  if (missing.length) console.error(`Em falta no PRECACHE:\n- ${missing.join('\n- ')}`);
  if (extra.length) console.error(`No PRECACHE mas já não usados:\n- ${extra.join('\n- ')}`);
  process.exit(1);
}

console.log(`PRECACHE sincronizado (${active.size} recursos ativos).`);
