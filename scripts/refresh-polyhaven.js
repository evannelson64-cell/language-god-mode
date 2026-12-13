#!/usr/bin/env node
// Refresh the searchable Poly Haven index. Safe to run any time; the server
// only reads server/data/polyhaven.json and never calls the index API itself.

import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(HERE, '..', 'server', 'data', 'polyhaven.json');

const res = await fetch('https://api.polyhaven.com/assets?t=models');
if (!res.ok) {
  console.error('Poly Haven index failed:', res.status);
  process.exit(1);
}
const data = await res.json();
await mkdir(path.dirname(target), { recursive: true });
await writeFile(target, JSON.stringify(data));
console.log(`wrote ${Object.keys(data).length} models to ${path.relative(process.cwd(), target)}`);
