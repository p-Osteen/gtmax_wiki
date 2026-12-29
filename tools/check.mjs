// Checks the release data. Used before every commit (tools/check-data.mjs).

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

function okDate(s) {
  s = String(s || '').trim();
  if (!s) return true;
  if (/^(\d{4}(-\d{2}(-\d{2})?)?|\d{4}-Q[1-4])$/.test(s)) return true;
  const mon = w => w.length >= 3 && MONTHS.some(m => m.startsWith(w.toLowerCase().slice(0, 3)));
  let m;
  if ((m = /^(\d{1,2})\/([A-Za-z]+)\/(\d{4})$/.exec(s))) return mon(m[2]) && +m[1] >= 1 && +m[1] <= 31;
  if ((m = /^([A-Za-z]+)\/(\d{4})$/.exec(s))) return mon(m[1]);
  return /^Q[1-4]\/\d{4}$/i.test(s);
}

function monthOver(s) {
  const q = /^Q([1-4])\/(\d{4})$/i.exec(s || ''), m = /([A-Za-z]{3,})\/(\d{4})$/.exec(s || '');
  if (!q && !m) return false;
  const month = q ? q[1] * 3 : MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase().slice(0, 3))) + 1;
  return new Date(+(q || m)[2], month, 1) <= new Date();
}

// `has(path)` says whether a photo exists.
export function checkData(d, has) {
const problems = [], notes = [];
if (!Array.isArray(d.events)) problems.push('"events" must be a list');
if (!Array.isArray(d.releases)) problems.push('"releases" must be a list');
const events = d.events || [], releases = d.releases || [];

const evIds = new Set();
events.forEach((e, i) => {
  const where = `events[${i}] "${e.name || e.id || '?'}"`;
  if (!e.id) problems.push(`${where}: missing "id"`);
  else if (evIds.has(e.id)) problems.push(`${where}: duplicate event id "${e.id}"`);
  evIds.add(e.id);
  if (!e.name) problems.push(`${where}: missing "name"`);
  if (e.dates) {
    const parts = String(e.dates).split(/\s*[–-]\s*(?=\d{1,2}\/)/);
    if (!parts.every(okDate)) problems.push(`${where}: dates "${e.dates}" should look like 21/August/2026 – 23/August/2026`);
  }
});

const seen = new Map(), ids = new Map();
const norm = s => String(s || '').toUpperCase().replace(/[\s()_\-]/g, '');
releases.forEach((r, i) => {
  const where = `releases[${i}] "${r.name || '?'}"`;
  if (!r.name) problems.push(`${where}: missing "name"`);
  if (!['Regular', 'Exclusive'].includes(r.type)) problems.push(`${where}: "type" must be "Regular" or "Exclusive"`);
  if (r.status && !['announced', 'preorder', 'released'].includes(r.status)) problems.push(`${where}: "status" must be announced, preorder or released`);
  if (r.type === 'Exclusive' && !r.event) problems.push(`${where}: exclusives need an "event"`);
  if (r.event && !evIds.has(r.event)) problems.push(`${where}: event "${r.event}" is not in the events list`);
  for (const k of ['po_date', 'release_date']) if (!okDate(r[k])) problems.push(`${where}: ${k} "${r[k]}" should look like 11/March/2026, March/2026 or Q1/2027`);

  if (r.delayed && r.status === 'released') problems.push(`${where}: is released, so remove "delayed"`);
  // (exclusives follow their event's dates on the site, so only regular releases can go out of date)
  if (r.type !== 'Exclusive' && r.status !== 'released' && monthOver(r.release_date)) notes.push(`${r.sku || r.id} ${r.name}: release date ${r.release_date} has passed but the status is still "${r.status}"`);
  // "check" says how well a release is known: { level, official: [], shops: [], unknown: [], sources: [{ name, url }] }
  if (!r.check || !['confirmed', 'partial', 'unverified'].includes(r.check.level)) problems.push(`${where}: needs a "check" with the "level" confirmed, partial or unverified`);
  else {
    if (r.check.level === 'confirmed' && !(r.check.official || []).length) problems.push(`${where}: is "confirmed", so "official" must say what GTMAX confirmed`);
    if (!(r.check.sources || []).length || !r.check.sources.every(x => x.name && /^https?:\/\//.test(x.url))) problems.push(`${where}: "check" needs "sources", each with a "name" and a "url"`);
  }
  const id = r.id || r.sku;
  if (!id) problems.push(`${where}: needs a "sku" or an "id"`);
  else if (ids.has(id)) problems.push(`${where}: has the same id as "${ids.get(id)}" (${id})`);
  else ids.set(id, r.name);
  // (a regular release and its event exclusive can share a code)
  const key = r.sku ? `${norm(r.sku)} ${r.type}` : id;
  if (key && seen.has(key)) problems.push(`${where}: duplicate of "${seen.get(key)}" (same product code / id)`);
  else if (key) seen.set(key, r.name);
  const imgs = Array.isArray(r.images) ? r.images : [];
  imgs.forEach(u => { if (!/^https?:/.test(u) && !has(u)) problems.push(`${where}: photo "${u}" is not in the repository`); });
  // optional notes: { title, text, wide, source, variants: [{ title, tag, correct, car, text, images: [] }] }
  if (r.notes) {
    if (!r.notes.title || !Array.isArray(r.notes.variants)) problems.push(`${where}: "notes" needs a "title" and a list of "variants"`);
    else r.notes.variants.forEach(v => {
      if (!v.title || !Array.isArray(v.images) || !v.images.length) problems.push(`${where}: every variant in "notes" needs a "title" and "images"`);
      else v.images.forEach(u => { if (!has(u)) problems.push(`${where}: notes photo "${u}" is not in the repository`); });
    });
  }
  if (r.thumb != null && r.thumb !== '') {
    if (typeof r.thumb === 'number' || /^\d+$/.test(r.thumb)) { if (!imgs[+r.thumb]) problems.push(`${where}: "thumb" ${r.thumb} — there is no photo number ${r.thumb} (photos are numbered from 0)`); }
    else if (!/^https?:/.test(r.thumb) && !has(r.thumb)) problems.push(`${where}: thumb "${r.thumb}" is not in the repository`);
  }
});

return { problems, notes };
}
