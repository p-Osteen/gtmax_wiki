// Builds a page for every car, which is also what search engines and link previews read. Used by tools/build.mjs.
// Links inside the pages are relative (see rel), so the site works in any folder: on GitHub Pages and on this computer.
//   r/<id>/  one per release (js/car.js makes it interactive) · r/  all releases · models/<model>/  one per model · sitemap.xml

export const SITE_URL = 'https://p-osteen.github.io/gtmax_wiki/';
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safe = id => String(id).replace(/[^A-Za-z0-9_.-]/g, '_');
const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function monthYear(s) {
  const m = /(?:^|\/)([A-Za-z]+)\/(\d{4})$/.exec(String(s || '').trim());
  if (!m) return String(s || '').replace('/', ' ');
  const i = MONTHS.findIndex(x => x.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3)));
  return i < 0 ? s : `${MONTHS[i]} ${m[2]}`;
}

// 27/March/2026 → 2026-03-27 · March/2026 → 2026-03 · Q1/2027 → 2027-03, its last month (for sorting)
function isoDate(s) {
  const t = String(s || '').trim(), q = /^Q([1-4])\/(\d{4})$/i.exec(t), m = /^(?:(\d{1,2})\/)?([A-Za-z]+)\/(\d{4})$/.exec(t), two = n => String(n).padStart(2, '0');
  if (q) return `${q[2]}-${two(q[1] * 3)}`;
  const i = m ? MONTHS.findIndex(x => x.toLowerCase().startsWith(m[2].toLowerCase().slice(0, 3))) : -1;
  return i < 0 ? '' : `${m[3]}-${two(i + 1)}${m[1] ? '-' + two(m[1]) : ''}`;
}

// The same icons as in js/app.js and js/car.js
const icon = (d, w = 1.8, n = 17) => `<svg width="${n}" height="${n}" viewBox="0 0 18 18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const PREV = icon('M11 4L6 9l5 5', 2), NEXT = icon('M7 4l5 5-5 5', 2), SHARE = icon('M9 11.5V2.5M5.5 6 9 2.5 12.5 6M4 9.5v5.5h10V9.5');
const HAVE = '<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const WANT = '<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s-5.5-3.3-5.5-7.2A3 3 0 0 1 8 4.6a3 3 0 0 1 5.5 2.2C13.5 10.7 8 14 8 14Z" fill="currentColor"/></svg>';
const LENS = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 1.5a5 5 0 1 0 3.1 8.9l3.5 3.5 1.1-1.1-3.5-3.5A5 5 0 0 0 6.5 1.5Zm0 1.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM5.75 4.5v1.25H4.5v1.5h1.25V8.5h1.5V7.25H8.5v-1.5H7.25V4.5Z" fill="currentColor"/></svg>';
const THEME = '<svg class="i-moon" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5a5.8 5.8 0 1 0 7.1 7.1Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg><svg class="i-sun" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';

// `has(path)` says whether a file exists. Gives back { files: Map(path → text) }.
export function buildPages(d, has, site = SITE_URL) {
const SITE = site.replace(/\/?$/, '/'), abs = u => SITE + String(u).replace(/^\//, '');
// Addresses are written from the root (/r/001/) and made relative to the page's own folder here
const rel = (html, path) => { const up = '../'.repeat(path.split('/').filter(Boolean).length); return html.replace(/(\s(?:href|src)=")\/(?!\/)/g, `$1${up}`).replace(/ srcset="([^"]*)"/g, (m, v) => ` srcset="${v.replace(/(^|,\s*)\//g, `$1${up}`)}"`).replaceAll("url('/", `url('${up}`); };
const events = new Map((d.events || []).map(e => [e.id, e]));
const eventDays = e => e && e.dates ? String(e.dates).split(/\s*[–-]\s*(?=\d{1,2}\/)/) : [];
const eventMonth = e => monthYear(eventDays(e)[0]);
const eventMonths = e => [...new Set(eventDays(e).map(monthYear))].join(' – ');
const idOf = r => r.id || r.sku;
const modelsOf = r => String(r.casting || '').split(/\s*\/\s*/).filter(Boolean);
const fullModel = (make, m) => [make, m].filter(Boolean).join(' ');
const leadOf = r => { const t = r.thumb, imgs = r.images || []; return t == null || t === '' ? imgs[0] : /^\d+$/.test(t) ? imgs[+t] || imgs[0] : t; };
const smallOf = u => { const small = String(u || '').replace(/^img\/releases\//, 'img/thumbs/'); return has(small) ? small : u; };
const thumbOf = r => smallOf(leadOf(r));
// 240 px, for the strip of small photos and as a preview while the big photo loads
const tinyOf = u => { const tiny = String(u || '').replace(/^img\/releases\//, 'img/tiny/'); return has(tiny) ? tiny : smallOf(u); };
// A CSS url() for an inline style. Image paths are system-made, but encode anyway so nothing can break out of the url().
const cssUrl = u => `url('/${encodeURI(String(u)).replace(/['"()\\;\r\n]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))}')`;
const filter = (k, v) => `/#${new URLSearchParams({ [k]: v })}`;
const releases = (d.releases || []).filter(idOf);
const exclusives = releases.filter(r => r.type === 'Exclusive').length;
const relUrl = r => `/r/${encodeURIComponent(idOf(r))}/`;
// Newest first, in the same order as the list on the home page (js/app.js)
const dayOf = r => isoDate(r.release_date) || (r.type !== 'Exclusive' && isoDate(r.po_date)) || isoDate(eventDays(r.event && events.get(r.event))[0]) || '';
const codeOf = r => r.sku || 'zz' + idOf(r);
const newest = releases.slice().sort((a, b) => { const x = dayOf(a), y = dayOf(b); return !x !== !y ? (x ? -1 : 1) : y.localeCompare(x) || codeOf(a).localeCompare(codeOf(b)); });
const place = new Map(newest.map((r, i) => [r, i]));

// One group per make + model
const models = new Map();
for (const r of releases) for (const m of modelsOf(r)) {
  const name = fullModel(r.make, m), key = slug(name);
  if (!models.has(key)) models.set(key, { key, name, make: r.make || '', list: [] });
  models.get(key).list.push(r);
}
const groups = [...models.values()].sort((a, b) => a.name.localeCompare(b.name));

const ld = o => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;
const crumbs = list => ({
  html: `<nav class="pcrumb" aria-label="You are here">${list.map(([n, u], i) => i < list.length - 1 ? `<a href="${esc(u)}">${esc(n)}</a><span aria-hidden="true">›</span>` : `<span aria-current="page">${esc(n)}</span>`).join('')}</nav>`,
  ld: ld({ '@type': 'BreadcrumbList', itemListElement: list.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: abs(u) })) })
});
// Search results cut titles at about 60 characters and descriptions at about 160
const cut = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[\s,.:;–-]+$/, '') + '…';
const titleOf = r => [r.sku && `${r.name} (${r.sku}) | GTMAX`, `${r.name} | GTMAX`].find(t => t && t.length <= 65) || `GTMAX ${r.name}`;
const itemList = (name, desc, path, list) => ld({ '@type': 'CollectionPage', name, description: desc, url: abs(path), mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.name, url: abs(relUrl(r)) })) } });
const cardsOf = list => `<ul class="pgrid">${list.map(r => `<li><a href="${esc(relUrl(r))}"><span class="pimg">${thumbOf(r) ? `<img src="/${esc(thumbOf(r))}" alt="" loading="lazy">` : ''}</span><b>${esc(r.name)}</b><small>${esc([r.sku, r.type].filter(Boolean).join(' · '))}</small></a></li>`).join('')}</ul>`;

function shell({ title, desc, path, img, alt, type = 'website', head = '', body, car = '' }) {
  const url = SITE.replace(/\/$/, '') + path;
  return rel(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="max-image-preview:large">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" type="image/png" href="/img/icons/icon-192.png">
<link rel="apple-touch-icon" href="/img/icons/apple-touch-icon.png">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="GTMAX Wiki">
<meta property="og:title" content="${esc(title.replace(/ \| GTMAX( Wiki)?$/, ''))}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(alt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="manifest" href="/manifest.webmanifest">
<script src="/js/site.js"></script>
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/page.css">
${head}
</head>
<body${car && ' class="is-car"'}>
<header class="top"><div class="wrap top-inner">
  ${car && `<a class="tback" href="/" data-act="back">${PREV}<span>All releases</span></a>`}<a class="brand" href="/"><img class="logo" src="/img/gm_logo.webp" alt="" width="32" height="32"><strong>GTMAX Wiki</strong></a>
  <nav class="tabs"><a href="/">All<span class="wide">releases</span> <span class="tcount">${releases.length}</span></a><a href="/#view=regular">Regular <span class="tcount">${releases.length - exclusives}</span></a><a href="/#view=exclusive">Exclusives <span class="tcount">${exclusives}</span></a><a href="/#view=collection"><span class="wide">My </span><span class="cap">collection</span> <span class="tcount" id="myCount"></span></a></nav>
  <button type="button" class="theme-btn" id="themeBtn" data-act="theme" aria-label="Switch theme" title="Switch theme">${THEME}</button>
</div></header>
<main class="wrap page${car && ' car'}"${car && ` data-id="${esc(car)}"`}>
${body}
</main>
<footer class="wrap foot"><a href="/">Search and filter</a> · <a href="/r/">All releases by model</a> · Unofficial fan site. Images belong to their owners.</footer>${car && '\n<dialog id="zoom" class="zoom" aria-label="Photo zoom"></dialog>\n<script src="/js/car.js"></script>'}
</body>
</html>
`, path);
}
const out = new Map(), save = (path, html) => out.set(`${path}/index.html`, html);

const siteImg = `${SITE}img/og/site.jpg`;
const urls = [{ loc: SITE }, { loc: `${SITE}r/` }];

const STATUS = { announced: 'Announced', preorder: 'Pre-order', released: 'Released' };
const link = (k, v, text = v) => `<a class="kvlink" href="${esc(filter(k, v))}">${esc(text)}</a>`;
const tidy = s => esc(s).replace(/ – /g, '\u00a0– ');
const shortName = r => r.make && r.name.startsWith(r.make + ' ') ? r.name.slice(r.make.length + 1) : r.name;
// Optional "notes": things to check on the model, each variant with its own close-up photos
// ("car": the id of the release a variant is, when it has its own page. "wide": true for photos of the whole thing, not close-ups)
function notes(n, here) {
  let i = 0;
  return `<section class="notes-sec"><h2>${esc(n.title)}</h2>${n.text ? `<p class="notes-lead">${esc(n.text)}</p>` : ''}
<div class="nvars${n.wide ? ' wide' : ''}">${n.variants.map(v => {
    const label = [v.tag, v.title].filter(Boolean).join(', '), own = v.car && releases.find(x => idOf(x) === v.car);
    return `<article class="nvar${v.images.length === 1 ? ' one' : ''}" style="--n:${v.images.length}"><div class="ntext">${v.tag ? `<span class="ntag ${v.correct === true ? 'ok' : v.correct === false ? 'bad' : v.tag === 'Regular' ? 'reg' : 'exc'}">${esc(v.tag)}</span>` : ''}<h3>${esc(v.title)}</h3>${v.text ? `<p>${esc(v.text)}</p>` : ''}${!own ? '' : v.car === here ? '<p class="nhere">Currently viewing</p>' : `<p><a class="kvlink" href="${esc(relUrl(own))}">View this release</a></p>`}</div><div class="nimgs">${v.images.map((u, k) => `<button type="button" class="nimg" data-act="noteZoom" data-id="${i++}" aria-label="Zoom photo: ${esc(label)}${v.images.length > 1 ? `, ${k + 1} of ${v.images.length}` : ''}"><img src="/${esc(u)}"${smallOf(u) === u ? '' : ` srcset="/${esc(smallOf(u))} 480w, /${esc(u)} 1200w" sizes="(max-width:720px) 45vw, 380px"`} alt="${esc(label)}" loading="lazy" decoding="async"></button>`).join('')}</div></article>`;
  }).join('')}</div>${n.source ? `<p class="notes-src">Source${/;/.test(n.source) ? 's' : ''}: ${esc(n.source)}</p>` : ''}</section>`;
}

// "check": what GTMAX itself has said about a release, what only shops say, and what nobody has announced yet, with the pages it was read on
const CHECK = {
  confirmed: ['Confirmed by GTMAX', 'GTMAX has announced this release itself.'],
  partial: ['Partly confirmed', 'GTMAX has published product images of this release, but no announcement with these details was found. The rest comes from shops and collectors.'],
  unverified: ['Unverified', 'This release is known from shops or collectors only.']
};
function checked(c) {
  const part = (tag, cls, list) => list && list.length ? `<div class="ckpart"><span class="ntag ${cls}">${tag}</span><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `<section class="notes-sec check" id="check"><h2>Sources and verification</h2><p class="notes-lead">${CHECK[c.level][1]}</p>
<div class="ckparts">${part('Confirmed by GTMAX', 'ok', c.official)}${part('Reported by shops', 'exc', c.shops)}${part('Not announced', 'none', c.unknown)}</div>${(c.sources || []).length ? `<p class="notes-src">Sources: ${c.sources.map(x => `<a class="kvlink" href="${esc(x.url)}" target="_blank" rel="nofollow noopener">${esc(x.name)}<span class="sr"> (opens in a new tab)</span></a>`).join(' · ')}</p>` : ''}</section>`;
}

for (const r of releases) {
  const id = idOf(r), ev = r.event && events.get(r.event), exclusive = r.type === 'Exclusive', model = modelsOf(r)[0];
  const group = model && models.get(slug(fullModel(r.make, model)));
  const when = r.release_date ? monthYear(r.release_date) : r.release_label || (exclusive ? eventMonth(ev) : r.status === 'released' ? 'Released' : 'TBA');
  const what = exclusive ? ev && ev.dates ? `event exclusive from ${ev.name}` : 'exclusive' : 'regular release';
  const desc = cut([`${r.name}: GTMAX 1:64 diecast model, ${what}.`, r.sku && `Product code ${r.sku}.`, /\d/.test(when) && `${exclusive || r.status === 'released' ? 'Released' : 'Expected'} ${when}.`, r.limited && `Limited to ${r.limited}.`].filter(Boolean).join(' '), 160);
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  const said = k => ((r.check || {}).unsure || []).includes(k) ? ' <span class="said">reported by shops</span>' : '';   // not from GTMAX itself
  const c = crumbs([['Home', '/'], ...(group ? [[group.name, `/models/${group.key}/`]] : [['All releases', '/r/']]), [r.name, relUrl(r)]]);
  const alt = `${r.name}, GTMAX 1:64 diecast`, images = r.images || [], n = r.notes;
  const others = group ? newest.filter(x => x !== r && group.list.includes(x)) : [];
  const lead = leadOf(r), photos = lead ? [lead, ...images.filter(u => u !== lead)] : [], many = photos.length > 1;
  const status = STATUS[r.status] || STATUS.released, [from, to = from] = eventDays(ev).map(isoDate), at = place.get(r), near = [newest[at - 1], newest[at + 1]];
  save(`r/${id}`, shell({
    car: id, title: titleOf(r), desc, path: relUrl(r), type: 'article', alt: r.name,
    img: has(`img/og/${safe(id)}.jpg`) ? `${SITE}img/og/${safe(id)}.jpg` : siteImg,
    // The small copies that stand in while a big photo loads. Written here, not as CSS variables: those would be looked for in the css folder
    head: `${photos.length ? `<style>${photos.map((u, i) => `.gslide:where(:nth-child(${i + 1})){background-image:${cssUrl(tinyOf(u))}}`).join('')}.from-list .gslide:where(:first-child):not(.done){background-image:${cssUrl(smallOf(lead))}}</style>\n` : ''}${c.ld}`,
    body: `<div class="cbar"><a class="cback" href="/" data-act="back">${PREV}<span>All releases</span></a>${c.html}</div>
<div class="cmain">
  <div class="gallery">${photos.length ? `
    <div class="gmain" id="gMain" role="group" aria-roledescription="carousel" aria-label="Photos">
      <div class="gtrack" id="gTrack">${photos.map((u, i) => `<div class="gslide"><img src="/${esc(u)}" alt="${esc(i ? `${alt}, photo ${i + 1}` : alt)}" draggable="false" ${i ? 'decoding="async" loading="lazy"' : 'class="in" fetchpriority="high"'}></div>`).join('')}</div>${many ? `
      <button type="button" class="gnav prev off" data-act="gStep" data-id="-1" aria-label="Previous photo" aria-hidden="true" tabindex="-1">${PREV}</button><button type="button" class="gnav next" data-act="gStep" data-id="1" aria-label="Next photo">${NEXT}</button><span class="gpos" id="gPos" aria-live="polite">1 / ${photos.length}</span>` : ''}
      <button type="button" class="gzoom" data-act="zoom" aria-label="Zoom photo">${LENS}</button>
    </div>${many ? `
    <div class="gthumbs">${photos.map((u, i) => `<button type="button" class="gthumb${i ? '' : ' on'}" data-act="gPick" data-id="${i}" aria-label="Show photo ${i + 1}"><img src="/${esc(tinyOf(u))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>` : ''}` : '<div class="gmain"><div class="noimg">Image not available</div></div>'}
  </div>
  <div class="cinfo">
    <p class="cpills"><span class="pill type ${esc(r.type)}">${esc(r.type)}</span><span class="pill st ${STATUS[r.status] ? r.status : 'released'}"${exclusive && from ? ` data-event="${from}|${to}|${r.delayed ? 1 : ''}"` : ''}><i></i>${status}</span>${r.delayed && r.status !== 'released' ? '<span class="pill delayed">Delayed</span>' : ''}${r.check ? `<a class="pill chk ${r.check.level}" href="#check">${CHECK[r.check.level][0]}</a>` : ''}</p>
    <h1>${tidy(r.name)}</h1>
    <div class="own-row" role="group" aria-label="My collection">
      <button type="button" class="ownbtn have" data-act="own" data-id="have" aria-pressed="false">${HAVE}<span><span class="verb">Add to </span>collection</span></button>
      <button type="button" class="ownbtn want" data-act="own" data-id="want" aria-pressed="false">${WANT}<span><span class="verb">Add to </span>wishlist</span></button>
      <button type="button" class="ownbtn sharebtn" data-act="share" aria-label="Share this release" title="Share">${SHARE}</button>
    </div>
    <dl class="kv">${[
      r.sku ? `<dt>Product code</dt><dd class="sku">${esc(r.sku)}${said('sku')}</dd>` : '',
      row('Other codes', esc((r.codes || []).join(', '))), row('Barcode', esc(r.barcode)),
      row('Model', [r.make && link('make', r.make), modelsOf(r).map(m => link('casting', m)).join(' / ')].filter(Boolean).join(' · ')),
      exclusive ? '' : row('Pre-order date', esc(monthYear(r.po_date))),
      row('Release date', esc(when) + said('release_date')),
      exclusive && ev ? row(ev.dates ? 'Event' : 'Availability', [link('event', ev.id, ev.name) + said('event'), eventMonths(ev) !== when && esc(eventMonths(ev)), esc(ev.location)].filter(Boolean).join('<br>')) : '',
      row('Limited to', r.limited && esc(r.limited) + said('limited')), row('Packaging', esc(r.packaging)),
      r.chase && !/^no$/i.test(r.chase) ? row('Chase chance', esc(r.chase)) : ''].join('')}</dl>
    ${r.description ? `<p class="desc">${esc(r.description)}</p>` : ''}
  </div>
</div>
${n && (n.variants || []).length ? notes(n, id) : ''}
${r.check ? checked(r.check) : ''}
${others.length ? `<section class="versions"><div class="vhead"><h2>More ${esc(group.name)} releases</h2>${others.length > 4 ? `<a class="kvlink${others.length > 6 ? '' : ' tab-only'}" href="${esc(filter('casting', model))}">View all ${others.length + 1}</a>` : ''}</div>
<div class="vrow">${others.map(x => `<a class="vcard" href="${esc(relUrl(x))}" data-id="${esc(idOf(x))}"><span class="vimg">${thumbOf(x) ? `<img src="/${esc(thumbOf(x))}" alt="" loading="lazy" decoding="async">` : ''}</span><span class="vname">${tidy(shortName(x))}</span><span class="vmeta">${esc([x.sku, x.type === 'Exclusive' && 'Exclusive'].filter(Boolean).join(' · '))}</span></a>`).join('')}</div></section>` : ''}
<nav class="cstep" aria-label="Browse releases">${[['prev', near[0], `${PREV}<span>Previous</span>`, 'Previous release'], ['next', near[1], `<span>Next</span>${NEXT}`, 'Next release']].map(([k, x, text, label]) => `<a class="btn"${x ? ` href="${esc(relUrl(x))}"` : ''} data-go="${k}" aria-label="${label}">${text}</a>`).join(`<span class="cstep-n">${at + 1} / ${newest.length}</span>`)}</nav>`
  }));
  urls.push({ loc: SITE.replace(/\/$/, '') + relUrl(r), images });
}

const many = k => `${k} release${k === 1 ? '' : 's'}`;
for (const g of groups) {
  const path = `/models/${g.key}/`, c = crumbs([['Home', '/'], ['All releases', '/r/'], [g.name, path]]), ex = g.list.filter(r => r.type === 'Exclusive').length, reg = g.list.length - ex;
  const counts = [reg && `${reg} regular`, ex && `${ex} exclusive${ex === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
  const og = g.list.map(r => `img/og/${safe(idOf(r))}.jpg`).find(has);
  const desc = `GTMAX 1:64 ${g.name}: ${many(g.list.length)} (${counts}) with photos, product codes and release dates.`;
  save(path.slice(1, -1), shell({
    title: `GTMAX ${g.name} 1:64, all releases`, path, desc, alt: `GTMAX ${g.name} 1:64`, img: og ? SITE + og : siteImg,
    head: c.ld + itemList(`GTMAX ${g.name} 1:64`, desc, path, g.list),
    body: `${c.html}\n<h1>GTMAX ${esc(g.name)} 1:64</h1>\n<p class="plead">${many(g.list.length)}: ${counts}.</p>\n${cardsOf(g.list)}`
  }));
  urls.push({ loc: SITE.replace(/\/$/, '') + path });
}

const hubDesc = `All ${releases.length} GTMAX 1:64 diecast releases by model: ${[...new Set(groups.map(g => g.make))].join(', ')}. Includes photos, product codes and release dates.`;
const hub = crumbs([['Home', '/'], ['All releases', '/r/']]);
save('r', shell({
  title: 'All GTMAX 1:64 releases by model', path: '/r/', img: siteImg, alt: 'GTMAX Wiki', desc: hubDesc,
  head: hub.ld + itemList('All GTMAX 1:64 releases', hubDesc, '/r/', releases),
  body: `${hub.html}\n<h1>All GTMAX 1:64 releases</h1>\n<p class="plead">${many(releases.length)} across ${groups.length} models.${d.updated ? ` Updated ${esc(monthYear(d.updated))}.` : ''}</p>\n${groups.map(g => `<section><h2><a href="/models/${g.key}/">${esc(g.name)}</a></h2>${cardsOf(g.list)}</section>`).join('\n')}`
}));

out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.map(u => `  <url><loc>${esc(u.loc)}</loc>${(u.images || []).map(i => `<image:image><image:loc>${esc(encodeURI(SITE + i))}</image:loc></image:image>`).join('')}</url>`).join('\n')}
</urlset>
`);
return { files: out, releases: releases.length, models: groups.length };
}
