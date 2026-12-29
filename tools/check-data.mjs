import { readFileSync, existsSync } from 'node:fs';
import { checkData } from './check.mjs';

const FILE = 'data/releases.json';
let text;
try { text = readFileSync(FILE, 'utf8'); } catch (e) { fail(`Can't read ${FILE}: ${e.message}`); }

let d;
try { d = JSON.parse(text); }
catch (e) {

  const m = /position (\d+)/.exec(e.message);
  const line = m ? text.slice(0, +m[1]).split('\n').length : '?';
  fail(`${FILE} is not valid JSON (around line ${line}): ${e.message}. Often a missing or extra comma.`);
}

const { problems, notes } = checkData(d, existsSync);
if (problems.length) {
  console.error(`✗ ${problems.length} problem${problems.length > 1 ? 's' : ''} in ${FILE}:`);
  problems.forEach(p => console.error('  - ' + p));
  console.error('\nFix these in data/releases.json and try again.');
  process.exit(1);
}
if (notes.length) console.log('Worth a look (does not stop the commit):\n' + notes.map(n => '  - ' + n).join('\n'));
console.log(`✓ ${FILE} looks good: ${d.releases.length} releases, ${d.events.length} events.`);

function fail(msg) { console.error('✗ ' + msg); process.exit(1); }
