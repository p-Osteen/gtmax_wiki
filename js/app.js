(function () {
  'use strict';

  const DATA_URL = 'data/releases.json';
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

  const { reduceMotion, toast, share, badge, eventStatus, STATUS, note } = window.GM;
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normCode = s => String(s || '').toUpperCase().replace(/[\s()_\-]/g, '');

  let db = { events: [], releases: [] };
  const eventById = id => db.events.find(e => e.id === id);
  const eventName = id => (eventById(id) || {}).name || id || '';

  function parseDate(s) {
    s = String(s || '').trim();
    if (!s) return '';
    if (/^(\d{4}(-\d{2}(-\d{2})?)?|\d{4}-Q[1-4])$/.test(s)) return s;
    const mon = w => { const i = MONTHS.findIndex(m => m.toLowerCase().startsWith(w.toLowerCase().slice(0, 3))); return i < 0 || w.length < 3 ? null : String(i + 1).padStart(2, '0'); };
    let m;
    if ((m = /^(\d{1,2})\/([A-Za-z]+)\/(\d{4})$/.exec(s)) && mon(m[2]) && +m[1] >= 1 && +m[1] <= 31) return `${m[3]}-${mon(m[2])}-${m[1].padStart(2, '0')}`;
    if ((m = /^([A-Za-z]+)\/(\d{4})$/.exec(s)) && mon(m[1])) return `${m[2]}-${mon(m[1])}`;
    if ((m = /^Q([1-4])\/(\d{4})$/i.exec(s))) return `${m[2]}-Q${m[1]}`;
    return null;
  }

  function fmtDate(d, short) {
    if (!d) return '';
    let m;
    if ((m = /^(\d{4})-(\d{2})(-\d{2})?$/.exec(d))) { const n = MONTHS[+m[2] - 1]; return `${short ? n.slice(0, 3) : n} ${m[1]}`; }
    if ((m = /^(\d{4})-(Q[1-4])$/.exec(d))) return `${m[2]} ${m[1]}`;
    return d;
  }
  const sortKey = d => !d ? '' : /^\d{4}-Q(\d)/.test(d) ? d.slice(0, 4) + '-' + String((+d[6]) * 3).padStart(2, '0') : d;
  const periodKey = d => !d ? 'unknown' : /^\d{4}-Q[1-4]$/.test(d) ? d : /^\d{4}-\d{2}/.test(d) ? d.slice(0, 7) : 'unknown';
  const periodLabel = k => k === 'unknown' ? 'Date not announced' : fmtDate(k);
  const dateCell = (d, short) => d ? esc(fmtDate(d, short)) : '—';

  const releaseCell = (r, short) => r.release_date ? dateCell(r.release_date, short) : (r.release_label ? esc(r.release_label) : r.status === 'released' ? 'Released' : 'TBA');
  const statusLabel = s => STATUS[s] || s || '';

  // How well a release is known ("check" in data/releases.json)
  const CHECK = { confirmed: 'Confirmed by GTMAX', partial: 'Partly confirmed', unverified: 'Unverified' };
  const STATUSES = ['announced', 'preorder', 'released'];
  // Exclusives follow their event's dates. "delayed": true holds one back after its event.
  const hasDates = e => e && /^\d{4}-\d{2}/.test(e.start) && /^\d{4}-\d{2}/.test(e.end);
  function prepare(raw) {
    const problems = [];
    const events = (raw.events || []).map((e, i) => {
      const where = `events[${i}] "${e.name || e.id || '?'}"`;
      if (!e.id) problems.push(`${where}: missing "id"`);
      let start = '', end = '';
      if (e.dates) {
        const [a, b] = String(e.dates).split(/\s*[–-]\s*(?=\d{1,2}\/)/);
        start = parseDate(a); end = b ? parseDate(b) : start;
        if (start === null || end === null) { problems.push(`${where}: dates "${e.dates}" should look like 21/August/2026 – 23/August/2026`); start = end = ''; }
      }
      return Object.assign({}, e, { start, end });
    });
    const evIds = new Set(events.map(e => e.id));
    const seen = new Map();
    const releases = (raw.releases || []).map((r, i) => {
      const where = `releases[${i}] "${r.name || '?'}"`;
      const o = Object.assign({}, r);
      o.id = r.id || r.sku || String(r.name || 'item-' + i).toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (!r.name) problems.push(`${where}: missing "name"`);
      if (!['Regular', 'Exclusive'].includes(r.type)) problems.push(`${where}: "type" must be "Regular" or "Exclusive"`);
      if (r.status && !STATUSES.includes(r.status)) problems.push(`${where}: "status" must be one of ${STATUSES.join(', ')}`);
      if (r.type === 'Exclusive' && !r.event) problems.push(`${where}: exclusives need an "event"`);
      if (r.event && !evIds.has(r.event)) problems.push(`${where}: event "${r.event}" is not in the events list`);
      for (const k of ['po_date', 'release_date']) {
        const v = parseDate(r[k]);
        if (v === null) { problems.push(`${where}: ${k} "${r[k]}" should look like 11/March/2026, March/2026 or Q1/2027`); o[k] = ''; }
        else o[k] = v;
      }
      if (r.type === 'Exclusive') { o.po_date = ''; const e = events.find(e => e.id === r.event); if (hasDates(e)) o.status = eventStatus(e.start, e.end, r.delayed); }
      o.images = (Array.isArray(r.images) ? r.images : [r.images || r.image]).filter(Boolean);

      o.image = o.images[0] || '';
      if (r.thumb != null && r.thumb !== '') {
        if (typeof r.thumb === 'number' || /^\d+$/.test(r.thumb)) {
          const t = o.images[+r.thumb];
          if (t) o.image = t; else problems.push(`${where}: "thumb" ${r.thumb} — there is no photo number ${r.thumb} (photos are numbered from 0)`);
        } else o.image = String(r.thumb);
      }
      const key = o.sku ? `${normCode(o.sku)} ${o.type}` : o.id;   // a regular release and its event exclusive can share a code
      if (seen.has(key)) problems.push(`${where}: duplicate of "${seen.get(key)}" (same product code / id)`);
      else seen.set(key, r.name);
      return o;
    });
    return { updated: raw.updated || '', events, releases, problems };
  }

  let layout = 'grid';
  try { if (localStorage.getItem('gm-layout') === 'list') layout = 'list'; } catch (e) {}

  const st = { view: 'releases', q: '', basis: 'release', year: '', month: '', type: '', status: '', event: '', make: '', casting: '', check: '', own: '', sort: 'desc' };

  let coll = GM.readColl();
  const ownOf = r => coll[r.id] || '';
  const OWN_LABELS = { have: 'Owned', want: 'Wishlist', missing: 'Not owned' };
  const collCount = v => db.releases.filter(r => v === 'missing' ? ownOf(r) !== 'have' : ownOf(r) === v).length;

  let shared = null;
  let beforeAdd = null;
  const saveColl = () => GM.saveColl(coll);
  const collIds = v => db.releases.filter(r => ownOf(r) === v).map(r => r.id);
  function listParams(p, list) { for (const k of ['have', 'want']) if (list[k] && list[k].length) p.set(k, list[k].join('.')); return p; }
  function readShared(p) {
    const known = new Set(db.releases.map(r => r.id));
    const ids = k => [...new Set((p.get(k) || '').split('.'))].slice(0, 2000).filter(id => known.has(id));
    const have = ids('have'), want = ids('want').filter(id => !have.includes(id));
    return have.length || want.length ? { have, want } : null;
  }
  const castingsOf = r => String(r.casting || '').split(/\s*\/\s*/).filter(Boolean);
  function readHash() {
    const p = new URLSearchParams(location.hash.slice(1));
    shared = p.get('view') === 'shared' ? readShared(p) : null;
    beforeAdd = null;
    for (const k of Object.keys(st)) if (p.has(k)) st[k] = p.get(k);
    if (!['releases', 'regular', 'exclusive', 'collection'].includes(st.view) && !(st.view === 'shared' && shared)) st.view = 'releases';

    if (!['release', 'po'].includes(st.basis)) st.basis = 'release';
    if (!['desc', 'asc', 'sku'].includes(st.sort)) st.sort = 'desc';
    if (st.type && !['Regular', 'Exclusive'].includes(st.type)) st.type = '';
    if (st.status && ![...STATUSES, 'upcoming', 'live'].includes(st.status)) st.status = '';
    if (st.check && !CHECK[st.check]) st.check = '';
    if (st.own && (!OWN_LABELS[st.own] || inList())) st.own = '';
  }
  function writeHash() {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(st)) if (v && !(k === 'view' && v === 'releases') && !(k === 'basis' && v === 'release') && !(k === 'sort' && v === 'desc')) p.set(k, v);
    if (st.view === 'shared' && shared) listParams(p, shared);
    listAt = p.toString();
    const h = listAt;
    history.replaceState(history.state, '', h ? '#' + h : location.pathname + location.search);
  }
  let listAt = '';                                  // what the address says about the list

  const dateOf = r => st.basis === 'po' ? r.po_date : r.release_date;

  let search = null, look = { q: null };
  function looking() {
    search ||= carSearch(db.releases, {
      text: r => { const ev = eventById(r.event); return [r.name, r.casting, 'GT-MAX', r.make, ev && ev.name, ev && ev.location, r.limited, r.sku, ...(r.codes || []), r.barcode, r.packaging, r.description, CHECK[(r.check || {}).level], ...((r.check || {}).shops || []), ...((r.notes && r.notes.variants) || []).map(v => `${v.title} ${v.text || ''}`), r.delayed && r.status !== 'released' ? 'delayed' : ''].join(' '); },
      names: r => `${r.name} ${r.make} ${r.casting}`, codes: r => [r.sku, r.id, ...(r.codes || []), r.barcode]
    });
    return look.q === st.q ? look : look = search(st.q);
  }
  function matches(r, ignoreType) {
    if (st.q && !looking().has(r)) return false;
    const d = dateOf(r) || '';
    if (st.year && d.slice(0, 4) !== st.year) return false;
    if (st.month && !(/^\d{4}-\d{2}/.test(d) && d.slice(5, 7) === st.month)) return false;
    if (!ignoreType && st.type && r.type !== st.type) return false;
    if (st.status && (r.status !== st.status || (st.status === 'preorder' && r.type === 'Exclusive'))) return false;
    if (st.event && r.event !== st.event) return false;
    if (st.make && r.make !== st.make) return false;
    if (st.check && (r.check || {}).level !== st.check) return false;
    if (st.casting && !castingsOf(r).includes(st.casting)) return false;
    if (st.own === 'missing' ? ownOf(r) === 'have' : st.own && ownOf(r) !== st.own) return false;
    return true;
  }

  const eventStart = r => (eventById(r.event) || {}).start || '';
  const groupDate = r => dateOf(r) || (st.basis === 'po' ? r.release_date : r.po_date) || eventStart(r) || '';
  const codeCmp = (a, b) => (a.sku || 'zz' + a.id).localeCompare(b.sku || 'zz' + b.id);
  function sorted(list) {
    const dir = st.sort === 'asc' ? 1 : -1;
    return list.slice().sort((a, b) => {
      if (st.sort === 'sku') return codeCmp(a, b);
      const da = sortKey(groupDate(a)), dbb = sortKey(groupDate(b));
      if (!da && dbb) return 1; if (da && !dbb) return -1;
      return (da.localeCompare(dbb) * dir) || codeCmp(a, b);
    });
  }
  function orderGroups(groups) {
    const dir = st.sort === 'asc' ? 1 : -1;
    return groups.sort((a, b) => a.k === 'unknown' ? 1 : b.k === 'unknown' ? -1 : sortKey(a.k).localeCompare(sortKey(b.k)) * dir);
  }
  function groupBy(list, keyFn, labelFn) {
    const m = new Map();
    list.forEach(r => { const k = keyFn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
    return [...m.entries()].map(([k, items]) => ({ k, label: labelFn(k), items }));
  }

  const eventDates = e => {
    if (!e.start) return '';
    const a = fmtDate(e.start), b = e.end ? fmtDate(e.end) : a;
    return a === b ? a : `${a} – ${b}`;
  };

  function fillSelect(sel, opts, cur, allLabel) {
    sel.innerHTML = `<option value="">${allLabel}</option>` + opts.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  }
  function populateFilters() {
    const years = new Set();
    db.releases.forEach(r => [r.po_date, r.release_date].forEach(d => d && years.add(d.slice(0, 4))));
    fillSelect($('#fYear'), [...years].sort().map(y => [y, y]), st.year, 'All');
    fillSelect($('#fMonth'), MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m]), st.month, 'All');
    fillSelect($('#fEvent'), db.events.slice().sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999') || a.name.localeCompare(b.name)).map(e => [e.id, e.name]), st.event, 'All events');
    fillSelect($('#fMake'), [...new Set(db.releases.map(r => r.make).filter(Boolean))].sort().map(m => [m, m]), st.make, 'All');
    fillSelect($('#fCasting'), [...new Set(db.releases.flatMap(castingsOf))].sort().map(c => [c, c]), st.casting, 'All');
    populateOwnFilter();
  }
  function populateOwnFilter() {
    fillSelect($('#fOwn'), Object.entries(OWN_LABELS).map(([v, l]) => [v, `${l} (${collCount(v)})`]), st.own, 'All');
  }
  function renderControls() {
    if ($('#q').value !== st.q) $('#q').value = st.q;
    $('#basis').value = st.basis; $('#fYear').value = st.year; $('#fMonth').value = st.month;
    $('#fType').value = st.type; ['upcoming', 'live'].forEach(s => { $(`#fStatus [value="${s}"]`).hidden = st.status !== s && !db.releases.some(r => r.status === s); }); $('#fStatus').value = st.status; $('#fEvent').value = st.event;
    $('#fMake').value = st.make; $('#fCasting').value = st.casting; $('#fCheck').value = st.check; $('#fOwn').value = st.own; $('#sort').value = st.sort;
    $('#basis').closest('label').classList.toggle('hidden', inList());
    $('#fType').closest('label').classList.toggle('hidden', st.view === 'regular' || st.view === 'exclusive');
    $('#fOwn').closest('label').classList.toggle('hidden', inList());
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === st.view));
    const n = ['year', 'month', 'type', 'status', 'event', 'make', 'casting', 'check', 'own'].filter(k => st[k]).length;
    $('#filtersLbl').innerHTML = n ? `Filters <span class="nbadge">${n}</span>` : 'Filters';
    $('#filtersBtn').classList.toggle('has', n > 0);

    const cnt = { releases: db.releases.filter(r => matches(r)).length,
      regular: db.releases.filter(r => r.type === 'Regular' && matches(r, true)).length,
      exclusive: db.releases.filter(r => r.type === 'Exclusive' && matches(r, true)).length,
      collection: db.releases.filter(r => ownOf(r) === 'have').length || '' };
    document.querySelectorAll('.tcount').forEach(el => { el.textContent = cnt[el.dataset.count]; });
    document.querySelectorAll('[data-act="layout"]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === layout));
    renderChips();
  }

  const CHIP_LABELS = { q: 'Search', year: 'Year', month: 'Month', type: 'Type', status: 'Status', event: 'Event', make: 'Make', casting: 'Model', check: 'Information', own: 'My collection' };
  function chipValue(k) {
    const v = st[k];
    if (k === 'own') return OWN_LABELS[v] || v;
    if (k === 'month') return MONTHS[+v - 1] || v;
    if (k === 'status') return statusLabel(v);
    if (k === 'event') return eventName(v);
    if (k === 'check') return CHECK[v];
    if (k === 'q') return `“${v}”`;
    return v;
  }
  function renderChips() {
    const keys = Object.keys(CHIP_LABELS).filter(k => st[k]);
    const el = $('#chips');
    el.classList.toggle('hidden', !keys.length);
    el.innerHTML = keys.map(k => `<button type="button" class="chip" data-act="unchip" data-id="${k}" aria-label="Remove ${CHIP_LABELS[k]} filter: ${esc(chipValue(k))}"><span class="chip-k">${CHIP_LABELS[k]}</span> ${esc(chipValue(k))}<span class="chip-x" aria-hidden="true">×</span></button>`).join('')
      + (keys.length > 1 ? `<button type="button" class="chip-clear" data-act="clear">Clear all</button>` : '');
  }

  const thumbOf = u => /^img\/releases\//.test(u || '') ? u.replace(/^img\/releases\//, 'img/thumbs/') : u;
  let nth = 0;   // the first photos on the page load at once, the rest when they come near
  const smallImg = (u, alt, extra = '') => `<img ${nth++ < 4 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" src="${esc(thumbOf(u))}"${thumbOf(u) === u ? '' : ` srcset="${esc(thumbOf(u).replace('/thumbs/', '/tiny/'))} 240w, ${esc(thumbOf(u))} 480w" sizes="(max-width:720px) 116px, 480px"`} data-full="${esc(u)}" alt="${esc(alt)}" ${extra}>`;
  const ownBadge = r => badge(ownOf(r));
  const carUrl = id => `${GM.base}r/${encodeURIComponent(id)}/`;
  function card(r) {
    const evTxt = r.event ? '★ ' + eventName(r.event) + (r.limited ? ' · ' + r.limited : '') : '';
    const img = r.image ? smallImg(r.image, r.name) : `<div class="noimg">Image not available</div>`;
    const delayed = r.delayed && r.status !== 'released' ? '<span class="pill delayed">Delayed</span>' : '';
    return `<a class="card${r.type === 'Exclusive' ? ' exc' : ''}" href="${carUrl(r.id)}" data-id="${esc(r.id)}">
      <div class="thumb">${img}${ownBadge(r)}<span class="tbadge ${r.type === 'Exclusive' ? 'exc' : 'reg'}">${esc(r.type)}</span>${r.images.length > 1 ? `<span class="pcount" aria-label="${r.images.length} photos"><svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 2 4.3 3.5H2.5A1.5 1.5 0 0 0 1 5v7.5A1.5 1.5 0 0 0 2.5 14h11a1.5 1.5 0 0 0 1.5-1.5V5a1.5 1.5 0 0 0-1.5-1.5h-1.8L10.5 2h-5ZM8 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" fill="currentColor"/></svg>${r.images.length}</span>` : ''}</div>
      <div class="cbody">
        <div class="pills"><span class="pill st ${esc(r.status)}"><i></i>${esc(statusLabel(r.status))}</span>${delayed}${r.check && r.check.level !== 'confirmed' ? `<span class="pill chk ${r.check.level}">${CHECK[r.check.level]}</span>` : ''}</div>
        <h3 title="${esc(r.name)}">${esc(r.name).replace(/ – /g, '\u00a0– ')}</h3>
        <div class="sku">${r.sku ? `<code>${esc(r.sku)}</code>` : ''}${r.make ? `<span>${esc(r.make)}</span>` : ''}</div>
        <div class="evt" title="${esc(evTxt)}">${esc(evTxt) || '&nbsp;'}</div>
        <dl class="dates">${r.po_date ? `<div><dt>Pre-order</dt><dd>${dateCell(r.po_date, true)}</dd></div>` : ''}<div><dt>Release</dt><dd>${releaseCell(r, true)}</dd></div></dl>
      </div></a>`;
  }

  const groupBody = items => `<div class="grid ${layout}">${items.map(card).join('')}</div>`;
  const groupId = k => 'g-' + String(k).replace(/[^a-z0-9-]/gi, '');

  function renderReleases(forceType) {
    const list = sorted(db.releases.filter(r => (!forceType || r.type === forceType) && matches(r, !!forceType)));
    if (!list.length) return NO_MATCH();
    if (forceType === 'Exclusive' && !st.event) {
      const groups = groupBy(list, r => r.event || 'none', k => eventName(k) || 'No event recorded');
      groups.sort((a, b) => ((eventById(b.k) || {}).start || '').localeCompare((eventById(a.k) || {}).start || '') * (st.sort === 'asc' ? -1 : 1));
      return groups.map(g => {
        const e = eventById(g.k) || {};
        return `<section class="group" id="${groupId(g.k)}" data-label="${esc(g.label)}"><h2>${esc(g.label)} <small>${[eventDates(e), e.location, g.items.length].filter(Boolean).map(esc).join(' · ')}</small></h2>${groupBody(g.items)}</section>`;
      }).join('');
    }
    const groups = orderGroups(groupBy(list, r => periodKey(groupDate(r)), periodLabel));
    return groups.map(g => `<section class="group" id="${groupId(g.k)}" data-label="${esc(g.label)}"><h2>${esc(g.label).replace(/ (\d{4})$/, ' <span class="yr">$1</span>')} <small>${g.items.length}</small></h2>${groupBody(g.items)}</section>`).join('');
  }

  function renderJump() {
    const sel = $('#jump'); if (!sel) return;
    const groups = [...document.querySelectorAll('#view .group')];
    sel.innerHTML = `<option value="">Jump to…</option>` + groups.map(g => `<option value="${g.id}">${esc(g.dataset.label)} (${g.querySelectorAll('.card').length})</option>`).join('');
    sel.disabled = groups.length < 2;
  }

  const inList = () => st.view === 'collection' || st.view === 'shared';
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const listGroup = (id, label, items) => items.length ? `<section class="group" id="g-${id}" data-label="${label}"><h2>${label} <small>${items.length}</small></h2>${groupBody(sorted(items))}</section>` : '';

  function progress() {
    const m = new Map();
    db.releases.forEach(r => castingsOf(r).forEach(c => {
      const own = ownOf(r) === 'have';
      if (r.status !== 'released' && r.status !== 'live' && !own) return;
      const x = m.get(c) || { c, have: 0, total: 0 };
      x.total++; if (own) x.have++;
      m.set(c, x);
    }));
    return [...m.values()].filter(x => x.have).sort((a, b) => b.have / b.total - a.have / a.total || b.total - a.total || a.c.localeCompare(b.c));
  }
  function renderCollection() {
    const have = db.releases.filter(r => ownOf(r) === 'have'), want = db.releases.filter(r => ownOf(r) === 'want');
    if (!have.length && !want.length) return `<div class="empty"><p><b>Your collection is empty.</b></p><p>Open a release and select “Add to collection” or “Add to wishlist”. This page then shows your progress by model, with options to share and back up your collection.</p><div class="coll-empty-acts"><button type="button" class="btn" data-view="releases">Browse releases</button><button type="button" class="btn" data-act="importColl">Restore backup</button></div></div>`;
    const head = `<section class="coll-head"><div><h2>My collection</h2><p>${have.length} owned · ${want.length} on wishlist. Your collection is stored in this browser only. Save a backup to keep a copy or move it to another device.</p></div>
      <div class="coll-acts"><button type="button" class="btn" data-act="shareList" data-id="all">${ICON_SHARE}Share collection</button>${have.length && want.length ? `<button type="button" class="btn" data-act="shareList" data-id="want">Share wishlist</button>` : ''}<button type="button" class="btn" data-act="exportColl">Save backup</button><button type="button" class="btn" data-act="importColl">Restore backup</button>${beforeAdd ? `<button type="button" class="btn" data-act="undoAdd">Undo</button>` : ''}<button type="button" class="btn danger" data-act="clearColl">Clear</button></div></section>`;
    const bars = filtering() || !have.length ? '' : `<section class="prog" aria-label="Progress by model"><h3>Progress by model</h3><ul>${progress().map(x => {
      const done = x.have === x.total, inner = `<span class="prog-k">${esc(x.c)}</span><span class="prog-n">${x.have} of ${x.total}</span><span class="prog-bar" aria-hidden="true"><i style="width:${Math.round(x.have / x.total * 100)}%"></i></span><span class="prog-go">${done ? 'Complete' : `Show ${x.total - x.have} missing`}</span>`;
      return `<li>${done ? `<div class="prog-row done">${inner}</div>` : `<button type="button" class="prog-row" data-act="missing" data-id="${esc(x.c)}">${inner}</button>`}</li>`;
    }).join('')}</ul></section>`;
    const lists = listGroup('have', 'Owned', have.filter(r => matches(r))) + listGroup('want', 'Wishlist', want.filter(r => matches(r)));
    return head + bars + (lists || NO_MATCH());
  }
  function renderShared() {
    const pick = k => db.releases.filter(r => shared[k].includes(r.id));
    const have = pick('have'), want = pick('want');
    const news = have.some(r => ownOf(r) !== 'have') || want.some(r => !ownOf(r));
    const btn = beforeAdd ? `<button type="button" class="btn" data-act="undoAdd">Undo</button>` : news ? `<button type="button" class="btn" data-act="addList">Add to my collection</button>` : '';
    const head = `<section class="coll-head"><div><h2>Shared list</h2><p>${[have.length && `${have.length} owned`, want.length && `${want.length} on wishlist`].filter(Boolean).join(' · ')}. ${beforeAdd ? 'Added to your collection.' : news ? 'Labels on the photos show the status in your own collection.' : 'All of these releases are already in your collection.'}</p></div>
      <div class="coll-acts">${btn}<button type="button" class="btn" data-view="collection">My collection</button></div></section>`;
    return head + (listGroup('have', 'Owned', have.filter(r => matches(r))) + listGroup('want', 'Wishlist', want.filter(r => matches(r))) || NO_MATCH());
  }
  function shareList(which) {
    const p = listParams(new URLSearchParams({ view: 'shared' }), { have: which === 'want' ? [] : collIds('have'), want: collIds('want') });
    share(which === 'want' ? 'My GTMAX wishlist' : 'My GTMAX collection', `${location.origin}${GM.base}#${p}`);
  }
  function addList() {
    beforeAdd = Object.assign({}, coll);
    shared.want.forEach(id => { if (!coll[id]) coll[id] = 'want'; });
    shared.have.forEach(id => { coll[id] = 'have'; });
    saveColl(); populateOwnFilter(); renderAll();
  }
  function undoAdd() { coll = beforeAdd; beforeAdd = null; saveColl(); populateOwnFilter(); renderAll(); }
  function showMissing(casting) {
    st.view = 'releases'; Object.assign(st, NO_FILTERS, { casting, own: 'missing', status: 'released' });
    renderAll(); toResults();
  }
  const NO_FILTERS = { q: '', year: '', month: '', type: '', status: '', event: '', make: '', casting: '', check: '', own: '' };
  const NO_MATCH = () => `<div class="empty"><p>No releases match ${st.q ? `“${esc(st.q)}”` : 'these filters'}.</p><button type="button" class="btn" data-act="clear">Clear search and filters</button></div>`;

  const filtering = () => !!(st.q || ['year', 'month', 'type', 'status', 'event', 'make', 'casting', 'check', 'own'].some(k => st[k]));
  // iPhones and iPads can delete what a site has saved after about a week without a visit, and collections are kept only there.
  // So people with cars saved there are asked to back up: once a day at most, and not while their last backup is still up to date.
  const onApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function offerBackup() {
    if (!onApple || navigator.standalone || !Object.keys(coll).length || document.querySelector('dialog[open]')) return;
    try {
      const today = new Date().toLocaleDateString('en-CA');
      if (localStorage.getItem('gm-backup-asked') === today || localStorage.getItem('gm-backup') === JSON.stringify(coll)) return;
      localStorage.setItem('gm-backup-asked', today);
    } catch (e) { return; }
    $('#tip').showModal();
  }
  function exportColl() {
    try { localStorage.setItem('gm-backup', JSON.stringify(coll)); } catch (e) {}
    const data = { have: collIds('have'), want: collIds('want') };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `gtmax-collection-${new Date().toLocaleDateString('en-CA')}.json` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function importColl() {
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(txt => {
        let parsed;
        try { parsed = JSON.parse(txt); } catch (e) { return toast('This file is not a valid backup'); }
        const known = new Set(db.releases.map(r => r.id));
        const next = {};
        if (!parsed || typeof parsed !== 'object') return toast('This file is not a valid backup');
        if (Array.isArray(parsed.have) || Array.isArray(parsed.want)) {
          (parsed.want || []).forEach(id => { if (known.has(id)) next[id] = 'want'; });
          (parsed.have || []).forEach(id => { if (known.has(id)) next[id] = 'have'; });
        } else {
          Object.entries(parsed).forEach(([id, v]) => { if (known.has(id) && (v === 'have' || v === 'want')) next[id] = v; });
        }
        if (!Object.keys(next).length) return toast('No releases found in this file');
        // Adds to what's here, never removes: a car you have stays "have" even if the file says "want".
        const added = Object.keys(next).filter(id => coll[id] !== next[id] && coll[id] !== 'have');
        if (!added.length) return toast('All releases in this file are already in your collection');
        const before = Object.assign({}, coll);
        added.forEach(id => { coll[id] = next[id]; });
        beforeAdd = before; saveColl(); populateOwnFilter(); renderAll();
        toast(`${plural(added.length, 'release')} restored`);
      }).catch(() => toast('The file could not be read'));
    };
    inp.click();
  }
  let clearArmed = 0;
  function clearColl(btn) {
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1'; btn.textContent = 'Confirm clear';
      clearTimeout(clearArmed);
      clearArmed = setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Clear'; } }, 3000);
      return;
    }
    clearTimeout(clearArmed);
    coll = {}; beforeAdd = null; saveColl(); populateOwnFilter(); renderAll();
    toast('Collection cleared');
  }
  const countLine = (shown, all) => filtering() && shown ? `<p class="status" role="status">Showing ${shown} of ${all} releases${st.q && looking().fixed ? ` for “${esc(looking().fixed)}”` : ''}</p>` : '';
  function renderView() {
    nth = 0;
    if (inList()) {
      const scope = st.view === 'shared'
        ? db.releases.filter(r => shared.have.includes(r.id) || shared.want.includes(r.id))
        : db.releases.filter(r => ownOf(r));
      const shown = scope.filter(r => matches(r)).length;
      const status = countLine(shown, scope.length);
      $('#view').innerHTML = status + (st.view === 'shared' ? renderShared() : renderCollection());
      renderJump(); return;
    }
    const forceType = st.view === 'regular' ? 'Regular' : st.view === 'exclusive' ? 'Exclusive' : null;
    const scope = db.releases.filter(r => !forceType || r.type === forceType);
    const shown = scope.filter(r => matches(r, !!forceType)).length;
    const status = countLine(shown, scope.length);
    $('#view').innerHTML = status + renderReleases(forceType);
    renderJump();
  }
  function renderStats() {
    const el = $('#stats'); if (!el) return;
    const total = db.releases.length;
    const castings = new Set(db.releases.flatMap(r => String(r.casting || '').split(/\s*\/\s*/).filter(Boolean))).size;
    const po = db.releases.filter(r => r.status === 'preorder' && r.type !== 'Exclusive').length;
    const exc = db.releases.filter(r => r.type === 'Exclusive').length;
    const rel = db.releases.filter(r => r.status === 'released').length;

    const items = [
      { id: 'all', cls: 'all', n: total, label: 'Total releases', sub: `${castings} models${collCount('have') ? ` · ${collCount('have')} owned` : ''}`, on: false },
      { id: 'po', cls: 'po', n: po, label: 'Pre-orders', sub: '', on: st.status === 'preorder' },
      { id: 'rel', cls: 'rel', n: rel, label: 'Released', sub: '', on: st.status === 'released' },
      { id: 'exc', cls: 'exc', n: exc, label: 'Exclusives', sub: '', on: st.view === 'exclusive' || st.type === 'Exclusive' }
    ];
    el.innerHTML = items.map(c => `<button type="button" class="stat ${c.cls}${c.on ? ' on' : ''}" data-act="stat" data-id="${c.id}" aria-pressed="${c.on}">
      <span class="stat-n">${c.n}</span><span class="stat-row"><span class="stat-k">${c.label}</span>${c.sub ? `<span class="stat-sub">${c.sub}</span>` : ''}</span></button>`).join('');
  }
  function updateClear() { $('#clearBtn').disabled = !filtering(); }
  function renderAll() {
    renderStats(); populateOwnFilter(); renderControls(); renderView(); writeHash(); updateClear();
    $('#snap').textContent = db.updated ? 'Updated ' + (fmtDate(parseDate(db.updated)) || db.updated) + ' · ' : '';
  }

  const ICON_SHARE = '<svg width="17" height="17" viewBox="0 0 18 18" aria-hidden="true"><path d="M9 11.5V2.5M5.5 6 9 2.5 12.5 6M4 9.5v5.5h10V9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // Every car has its own page (/r/<id>/). This remembers the list for it: the order for Previous and Next, and the spot to come back to.
  function keepPlace() { note('gm-list', { at: location.hash, y: scrollY, ids: [...document.querySelectorAll('#view .card')].map(c => c.dataset.id) }); }
  let pin = () => {};
  addEventListener('pagehide', keepPlace);
  function backToPlace() {
    const nav = performance.getEntriesByType('navigation')[0], was = note('gm-list');
    if (!nav || nav.type !== 'back_forward' || !was || was.at !== location.hash) return;
    const go = () => scrollTo({ top: was.y, behavior: 'instant' });
    go(); pin(); go();                              // the search bar gets lower once it sticks to the top
    offerBackup();
  }
  // The photo grows into the car's page and shrinks back into its card
  function namePhoto(id) {
    document.querySelectorAll('.thumb[style]').forEach(t => t.removeAttribute('style'));
    const c = id && document.querySelector(`.card[data-id="${CSS.escape(id)}"] .thumb`); if (c) c.style.viewTransitionName = 'car-photo';
  }
  addEventListener('pagereveal', e => {
    const from = e.viewTransition && window.navigation && navigation.activation && navigation.activation.from, m = from && /\/r\/([^/]+)\/$/.exec(new URL(from.url).pathname);
    if (m) namePhoto(decodeURIComponent(m[1]));
  });
  // The browser may keep this page as it was. The collection can have changed on a car's page, or in another tab.
  function collChanged() {
    const now = GM.readColl(); if (JSON.stringify(now) === JSON.stringify(coll) || !db.releases.length) return;
    coll = now; beforeAdd = null;
    const y = scrollY; renderAll(); scrollTo({ top: y, behavior: 'instant' });
  }
  addEventListener('pageshow', e => { note('gm-step', null); if (e.persisted) { collChanged(); offerBackup(); } });
  addEventListener('storage', e => { if (e.key === 'gm-collection' || e.key === null) collChanged(); });

  // Links from before cars had their own pages: #r=<id>
  function oldLink() {
    const id = new URLSearchParams(location.hash.slice(1)).get('r'), ok = id && db.releases.some(r => r.id === id);
    if (ok) location.replace(carUrl(id));
    return ok;
  }

  function showProblems(list) {
    const box = $('#problems');
    if (!list.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = `<b>${list.length} problem${list.length > 1 ? 's' : ''} in data/releases.json</b><ul>${list.map(p => `<li>${esc(p)}</li>`).join('')}</ul>`;
    list.forEach(p => console.warn('[releases.json]', p));
  }

  let filtersAnim = null;
  function setFilters(open) {
    const c = $('#controls'), panel = $('#filters');
    $('#filtersBtn').setAttribute('aria-expanded', open);
    if (filtersAnim) { filtersAnim.cancel(); filtersAnim = null; }
    if (open || reduceMotion() || !c.classList.contains('open')) { c.classList.toggle('open', open); return; }

    const a = filtersAnim = panel.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px) scale(.97)' }], { duration: 160, easing: 'cubic-bezier(.4,0,1,1)' });
    Promise.race([a.finished.catch(() => {}), new Promise(r => setTimeout(r, 240))]).then(() => {
      if (filtersAnim !== a) return;
      c.classList.remove('open'); a.cancel(); filtersAnim = null;
    });
  }
  document.addEventListener('click', e => {
    if (!$('#controls').classList.contains('open') || narrow.matches || e.target.closest('#filters,#filtersBtn')) return;
    setFilters(false);

    if (!e.target.closest('#controls')) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#controls').classList.contains('open') && !document.querySelector('dialog[open]')) { setFilters(false); $('#filtersBtn').focus(); }
  });

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-act],[data-view],.card');
    if (!t) return;
    if (t.dataset.view) { e.preventDefault(); st.view = t.dataset.view; if (st.view !== 'releases') st.type = ''; if (st.view === 'collection') Object.assign(st, NO_FILTERS); renderAll(); if (t.classList.contains('brand')) window.scrollTo(0, 0); else toResults(); if (st.view === 'collection') offerBackup(); return; }
    if (t.classList.contains('card')) {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // opens in a new tab or window
      keepPlace(); note('gm-step', 1); namePhoto(t.dataset.id); return;
    }
    const id = t.dataset.id;
    switch (t.dataset.act) {
      case 'filters': setFilters(!!filtersAnim || !$('#controls').classList.contains('open')); break;
      case 'clear': clearFilters(); break;
      case 'stat': pickStat(id); toResults(); break;
      case 'unchip': st[id] = ''; if (id === 'q') $('#q').value = ''; renderAll(); break;
      case 'layout': setLayout(id); break;
      case 'shareList': shareList(id); break;
      case 'exportColl': exportColl(); break;
      case 'tip': $('#tip').close(); if (id === 'save') exportColl(); break;
      case 'importColl': importColl(); break;
      case 'clearColl': clearColl(t); break;
      case 'missing': showMissing(id); break;
      case 'addList': addList(); break;
      case 'undoAdd': undoAdd(); break;
      case 'top': window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' }); break;
    }
  });

  function toResults() {
    const c = $('#controls'), head = $('.top');
    const headH = getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
    const y = c.getBoundingClientRect().top + scrollY - headH - 8;
    const viewTop = $('#view').getBoundingClientRect().top;
    if (scrollY > y || viewTop > innerHeight * 0.75) window.scrollTo({ top: y, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }

  function setLayout(v) {
    layout = v === 'list' ? 'list' : 'grid';
    try { localStorage.setItem('gm-layout', layout); } catch (e) {}
    renderControls(); renderView();
  }

  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector('dialog[open]') && !e.target.closest('input,select,textarea,[contenteditable]')) {
      e.preventDefault(); $('#q').focus(); $('#q').select();
    }
  });
  $('#q').addEventListener('keydown', e => {
    if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; st.q = ''; renderAll(); }
  });

  const toTop = $('#toTop');
  let topRaf = 0;
  window.addEventListener('scroll', () => {
    if (topRaf) return;
    topRaf = requestAnimationFrame(() => { topRaf = 0; const on = scrollY > 900; toTop.classList.toggle('on', on); toTop.tabIndex = on ? 0 : -1; });
  }, { passive: true });
  function clearFilters() { Object.assign(st, NO_FILTERS); renderAll(); }
  function pickStat(id) {
    if (id === 'all') { st.view = 'releases'; return clearFilters(); }
    if (id === 'exc') {
      const was = (st.view === 'exclusive' || st.type === 'Exclusive') && !st.event;
      Object.assign(st, { view: was ? 'releases' : 'exclusive', type: '', status: '', event: '' });
      return renderAll();
    }
    const target = id === 'po' ? 'preorder' : 'released';
    st.view = 'releases'; st.type = ''; st.event = '';
    st.status = st.status === target ? '' : target;
    renderAll();
  }
  $('#clearBtn').onclick = clearFilters;

  let qRaf = 0;
  $('#q').addEventListener('input', e => { cancelAnimationFrame(qRaf); qRaf = requestAnimationFrame(() => { st.q = e.target.value; renderView(); writeHash(); updateClear(); renderControls(); }); });
  [['#basis', 'basis'], ['#fYear', 'year'], ['#fMonth', 'month'], ['#fType', 'type'], ['#fStatus', 'status'], ['#fEvent', 'event'], ['#fMake', 'make'], ['#fCasting', 'casting'], ['#fCheck', 'check'], ['#fOwn', 'own'], ['#sort', 'sort']]
    .forEach(([sel, k]) => $(sel).addEventListener('change', e => { st[k] = e.target.value; renderAll(); }));
  const DEFAULTS = Object.assign({}, st);
  for (const e of ['popstate', 'hashchange']) window.addEventListener(e, () => {   // after Back, Forward or a new address: show what it says
    if (!db.releases.length || oldLink() || location.hash.slice(1) === listAt) return;
    Object.assign(st, DEFAULTS); readHash(); renderAll();
  });

  $('#jump').addEventListener('change', e => {
    const g = e.target.value && document.getElementById(e.target.value);
    if (g) g.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
    e.target.value = '';
  });

  (() => {
    const c = $('#controls'), head = $('.top');
    const syncHead = () => {
      if (!head) return;
      const h = getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0;
      document.documentElement.style.setProperty('--head-h', h + 'px');
    };
    syncHead();
    if (head && window.ResizeObserver) new ResizeObserver(syncHead).observe(head);
    if (!c) return;
    let raf = 0;
    const check = pin = () => { raf = 0; syncHead(); const pinTop = parseFloat(getComputedStyle(c).top); c.classList.toggle('stuck', scrollY > 0 && !isNaN(pinTop) && getComputedStyle(c).position === 'sticky' && c.getBoundingClientRect().top <= pinTop + 0.5); };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(check); }, { passive: true });
    window.addEventListener('resize', check);
  })();
  const narrow = matchMedia('(max-width: 720px)');
  const setPlaceholder = () => { $('#q').placeholder = narrow.matches ? 'Search' : 'Search name, model or code'; };
  setPlaceholder(); narrow.addEventListener('change', setPlaceholder);

  // People who keep a collection, or have the wiki on their home screen, can open every car without internet (at a show, say).
  function saveForOffline(text) {
    const sw = navigator.serviceWorker, c = navigator.connection;
    if (!sw || c && c.saveData || !Object.keys(coll).length && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) return;
    let mark = 7; for (let i = 0; i < text.length; i++) mark = (mark * 31 + text.charCodeAt(i)) | 0;
    sw.ready.then(reg => reg.active && reg.active.postMessage({ save: db.releases.map(r => carUrl(r.id)), mark: String(mark) })).catch(() => {});
  }

  // Tried up to three times: a request can get lost, on a weak signal or while the offline helper (sw.js) starts up
  const load = (left = 2) => fetch(DATA_URL, { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .catch(err => { if (!left) throw err; return new Promise(r => setTimeout(r, 400)).then(() => load(left - 1)); });
  load()
    .then(text => {
      let raw;
      try { raw = JSON.parse(text); }
      catch (err) { throw new Error('releases.json is not valid JSON: ' + err.message + ' (often a missing or extra comma)'); }
      const p = prepare(raw);
      db = p; showProblems(p.problems);
      if (oldLink()) return;
      readHash(); populateFilters(); renderAll(); backToPlace(); saveForOffline(text);
    })
    .catch(err => {
      console.error(err);
      const fileMode = location.protocol === 'file:';
      $('#view').innerHTML = `<div class="empty"><b>The releases could not be loaded.</b><br>Check your internet connection and refresh the page.${fileMode
        ? '<br><br>Browsers block reading data files when a page is opened straight from disk. Double-click <b>serve.bat</b> in the gtmax folder, which opens the wiki at http://localhost:8000.'
        : ''}</div>`;
    });
})();
