import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function collectJavaScript(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectJavaScript(fullPath));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files;
}

const files = await collectJavaScript(path.join(root, 'js'));
let failures = 0;
for (const file of files) {
  try {
    execFileSync(process.execPath, ['--input-type=module', '--check'], {
      input: await readFile(file),
      stdio: ['pipe', 'ignore', 'pipe']
    });
  } catch (error) {
    failures += 1;
    console.error(`Falha de sintaxe em ${path.relative(root, file)}:`);
    console.error(error.stderr?.toString() || error.message);
  }
}

if (failures) process.exit(1);
console.log(`Sintaxe validada em ${files.length} módulos JavaScript.`);
