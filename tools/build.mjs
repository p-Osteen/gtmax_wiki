// Rebuilds r/, models/ and sitemap.xml. The pages themselves are made in tools/pages.mjs.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { SITE_URL, buildPages } from './pages.mjs';

const site = process.env.SITE_URL || SITE_URL;
const { files, releases, models } = buildPages(JSON.parse(readFileSync('data/releases.json', 'utf8')), existsSync, site);
for (const dir of ['r', 'models']) if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
for (const [path, text] of files) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }
console.log(`pages: ${releases} releases, ${models} models, sitemap written for ${site}`);
