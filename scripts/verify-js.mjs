import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', '.data', '.next']);

const files = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
}

walk(ROOT);

const tsLeftovers = files.filter((filePath) => {
  const base = path.basename(filePath);
  return (
    filePath.endsWith('.ts') ||
    filePath.endsWith('.tsx') ||
    /^tsconfig.*\.json$/i.test(base)
  );
});

if (tsLeftovers.length > 0) {
  console.error('TypeScript files still exist:');
  for (const file of tsLeftovers) {
    console.error(` - ${path.relative(ROOT, file)}`);
  }
  process.exit(1);
}

const jsFiles = files.filter((filePath) => /\.(js|jsx|mjs)$/.test(filePath));
let checked = 0;

for (const filePath of jsFiles) {
  const rel = path.relative(ROOT, filePath);
  const code = fs.readFileSync(filePath, 'utf8');
  const loader = filePath.endsWith('.jsx') ? 'jsx' : 'js';

  try {
    esbuild.transformSync(code, {
      loader,
      jsx: 'automatic',
      sourcefile: rel,
    });
    checked += 1;
  } catch (err) {
    console.error(`Syntax check failed for ${rel}:`);
    console.error(err?.message || err);
    process.exit(1);
  }
}

console.log(`Verified ${checked} JavaScript/JSX files with zero TypeScript artifacts.`);
