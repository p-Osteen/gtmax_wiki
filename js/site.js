// Loaded first on every page: light/dark theme, and what the list and the car pages share.
(() => {
  const root = document.documentElement, read = k => { try { return localStorage.getItem(k); } catch { return null; } };
  // The folder the wiki is in: /gtmax_wiki/ on GitHub Pages, / on this computer
  const base = new URL('../', document.currentScript.src).pathname;

  const chosen = () => { const t = read('gm-theme'); return t === 'light' || t === 'dark' ? t : null; };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function showTheme(t = chosen() || (system.matches ? 'dark' : 'light')) {
    root.dataset.theme = t;
    const next = `Switch to ${t === 'dark' ? 'light' : 'dark'} theme`, b = document.getElementById('themeBtn'), meta = document.querySelector('meta[name="theme-color"]');
    if (b) { b.setAttribute('aria-label', next); b.title = next; }
    if (meta) meta.content = t === 'dark' ? '#1b1c1f' : '#ffffff';
  }
  function toggleTheme() {
    const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => { try { localStorage.setItem('gm-theme', t); } catch {} showTheme(t); };
    if (!document.startViewTransition || reduceMotion()) return apply();
    const vt = document.startViewTransition(apply);
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(p => p && p.catch(() => {}));
  }
  showTheme();
  // A car opened from the list gets a way back and Previous / Next in the top bar on phones. Anyone else sees the site's name there.
  try { if (/\/r\/[^/]+\/$/.test(location.pathname) && (history.state && history.state.step || +sessionStorage.getItem('gm-step'))) root.classList.add('from-list'); } catch {}
  document.addEventListener('DOMContentLoaded', () => { showTheme(); countMine(); });
  system.addEventListener('change', () => { if (!chosen()) showTheme(); });
  document.addEventListener('click', e => { if (e.target.closest('[data-act="theme"]')) toggleTheme(); });
  addEventListener('pageshow', e => { if (e.persisted) { showTheme(); countMine(); } });   // the browser kept this page: the theme may have changed since

  if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register(base + 'sw.js').catch(() => {}));

  // How many cars you own, beside "My collection" (the home page counts them itself)
  function countMine() { const el = document.getElementById('myCount'); if (el) el.textContent = Object.values(GM.readColl()).filter(v => v === 'have').length || ''; }

  let toastT = 0;
  // Photos fade in when they are there, and a missing one gives way to the full-size file or a short text.
  // Listened for here, not written into the pages: the site's security policy allows no code inside a page.
  document.addEventListener('load', e => {
    const i = e.target; if (!i.matches || !i.matches('.thumb img,.gslide img,.zimg')) return;
    i.classList.add('in'); if (i.parentNode.classList.contains('gslide')) i.parentNode.classList.add('done');
  }, true);
  document.addEventListener('error', e => {
    const i = e.target; if (!i.matches) return;
    if (i.matches('.logo')) i.replaceWith(Object.assign(document.createElement('span'), { className: 'logo logo-txt', textContent: 'GT' }));
    else if (i.dataset.full) {
      i.removeAttribute('srcset');
      if (!i.dataset.tried && i.dataset.full !== i.getAttribute('src')) { i.dataset.tried = 1; i.src = i.dataset.full; }
      else i.replaceWith(Object.assign(document.createElement('div'), { className: 'noimg', textContent: 'Image not available' }));
    }
  }, true);

  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = Object.assign(document.createElement('div'), { id: 'toast', className: 'toast' }); t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 1800);
  }
  function share(title, url) {
    if (navigator.share) { navigator.share({ title, text: `${title} — GTMAX Wiki`, url }).catch(() => {}); return; }
    const done = ok => toast(ok ? 'Link copied' : 'The link could not be copied');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => done(true), () => done(false)); else done(false);
  }

  const OWN_ICON = { have: '<svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
                     want: '<svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14s-5.5-3.3-5.5-7.2A3 3 0 0 1 8 4.6a3 3 0 0 1 5.5 2.2C13.5 10.7 8 14 8 14Z" fill="currentColor"/></svg>' };
  window.GM = {
    base, reduceMotion, toast, share,
    // The collection: { <car id>: 'have' | 'want' }, kept in this browser only
    readColl() { try { return JSON.parse(localStorage.getItem('gm-collection') || '{}') || {}; } catch { return {}; } },
    saveColl(c) { try { localStorage.setItem('gm-collection', JSON.stringify(c)); } catch {} countMine(); },
    badge: o => OWN_ICON[o] ? `<span class="obadge ${o}">${OWN_ICON[o]}${o === 'have' ? 'Owned' : 'Wishlist'}</span>` : '',
    // Exclusives follow their event's dates (2026-03-27 or 2026-03), so nobody has to update them by hand. "held" is one that comes after its event.
    eventStatus(start, end, held) {
      const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
      if (held || today.slice(0, start.length) < start) return 'upcoming';
      return today.slice(0, end.length) <= end ? 'live' : 'released';
    },
    STATUS: { announced: 'Announced', preorder: 'Pre-order', released: 'Released', upcoming: 'Upcoming event', live: 'Event ongoing' },
    // Small notes for this tab: where the list was ('gm-list') and how many steps back it is ('gm-step')
    note(k, v) { try { if (v === undefined) return JSON.parse(sessionStorage.getItem(k)); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch {} return null; }
  };
})();
