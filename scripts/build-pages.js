// Build the static GitHub Pages site into docs/.
// The Node server stays available for local development; this copy is fully
// client-side (Poly Haven direct assets + localStorage palaces).

import { cp, copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DOCS_DIR = path.join(ROOT, 'docs');
const INDEX = path.join(ROOT, 'server', 'data', 'polyhaven.json');

await rm(DOCS_DIR, { recursive: true, force: true });
await cp(PUBLIC_DIR, DOCS_DIR, { recursive: true });
await mkdir(path.join(DOCS_DIR, 'data'), { recursive: true });
await copyFile(INDEX, path.join(DOCS_DIR, 'data', 'polyhaven.json'));
await writeFile(path.join(DOCS_DIR, '.nojekyll'), '');

const indexSize = (await stat(path.join(DOCS_DIR, 'data', 'polyhaven.json'))).size;
console.log(`Built docs/ (${(indexSize / 1024).toFixed(0)} KB search index).`);
console.log('GitHub Pages: deploy the docs/ folder from the main branch.');
