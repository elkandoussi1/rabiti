#!/usr/bin/env node
/* Builds _site/ for Cloudflare Pages: copies only the files the browser needs
   (no tests, SQL or docs) and writes _routes.json so the short-link Function in
   functions/[slug].js runs only for page links, never for real files.
   Usage: node scripts/build-site.mjs [outDir]   (default: _site) */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = resolve(process.argv[2] || join(root, '_site'));
const SITE_EXT = new Set(['.html', '.js', '.css', '.png', '.svg', '.ico', '.json', '.webmanifest', '.txt']);
const SKIP = new Set(['package.json', 'package-lock.json']);
const HOST_FILES = ['_headers'];
const DIRS = ['assets'];

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const files = [];
for (const name of readdirSync(root).sort()) {
  const src = join(root, name);
  if (name.startsWith('.') || SKIP.has(name) || !statSync(src).isFile()) continue;
  if (!SITE_EXT.has(extname(name)) && !HOST_FILES.includes(name)) continue;
  cpSync(src, join(out, name));
  files.push(name);
}
for (const dir of DIRS) if (existsSync(join(root, dir))) cpSync(join(root, dir), join(out, dir), { recursive: true });

// Real files skip the Function. Pages also serves page.html at /page, so list both.
const exclude = ['/', ...DIRS.map((d) => `/${d}/*`)];
for (const name of files) {
  if (name.startsWith('_')) continue;
  exclude.push('/' + name);
  if (name.endsWith('.html')) exclude.push('/' + name.slice(0, -5));
}
if (exclude.length > 99) throw new Error(`_routes.json allows 100 rules; this build needs ${exclude.length + 1}`);
writeFileSync(join(out, '_routes.json'), JSON.stringify({ version: 1, include: ['/*'], exclude }, null, 2) + '\n');

console.log(`built ${out}: ${files.length} files, ${DIRS.length} folder(s), ${exclude.length} excluded routes`);
