// A car's own page (/r/<id>/). The page itself is made by tools/pages.mjs; this adds swiping and zooming the photos,
// "Add to collection" / "Add to wishlist", sharing, and moving between cars in the order of the list you came from.
(() => {
  'use strict';
  const { reduceMotion, share, badge, eventStatus, STATUS, note, readColl, saveColl } = window.GM;
  const $ = s => document.querySelector(s), page = $('main.car'), id = page.dataset.id, name = $('h1').textContent.replace(/\u00a0/g, ' ');

  // How many steps back the list is. 0: this page was opened some other way (a shared link, Google, a new tab).
  const step = history.state && history.state.step != null ? history.state.step : +note('gm-step') || 0;
  if (!history.state || history.state.step == null) history.replaceState({ step }, '');
  note('gm-step', null);
  const list = note('gm-list');

  // Photos: swipe, arrows, or pick a small one
  function spring({ from, to, velocity = 0, damping = 1, response = 0.35, onUpdate, onDone }) {
    const k = Math.pow(2 * Math.PI / response, 2), c = 4 * Math.PI * damping / response;
    let x = from, v = velocity, last = performance.now(), raf = 0, stopped = false;
    const step = now => {
      if (stopped) return;

      const dt = Math.min(0.25, (now - last) / 1000); last = now;
      const steps = Math.max(1, Math.ceil(dt / 0.004)), h = dt / steps;
      for (let i = 0; i < steps; i++) { const a = -k * (x - to) - c * v; v += a * h; x += v * h; }
      if (Math.abs(x - to) < 0.3 && Math.abs(v) < 8) { onUpdate(to); onDone && onDone(); return; }
      onUpdate(x); raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return { stop() { stopped = true; cancelAnimationFrame(raf); }, get value() { return x; }, get velocity() { return v; } };
  }

  const project = (v, rate = 0.998) => (v / 1000) * rate / (1 - rate);

  const rubberband = (over, dim, c = 0.55) => (over * dim * c) / (dim + c * Math.abs(over));

  let G = null;
  function initGallery() {
    const main = $('#gMain'), track = $('#gTrack');
    if (!main || !track) { G = null; return; }
    const n = track.children.length;
    G = { main, track, n, index: 0, pos: 0, anim: null, width: () => main.clientWidth };
    const set = p => { G.pos = p; track.style.transform = `translate3d(${-p}px,0,0)`; };
    G.set = set;
    G.imgs = [...track.querySelectorAll('img')].map(i => i.getAttribute('src'));
    G.alt = (track.querySelector('img') || {}).alt || '';
    let drag = null;
    main.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.target.closest('.gnav,.gzoom')) return;
      if (G.anim) { G.anim.stop(); G.anim = null; }
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: G.pos, hist: [{ x: e.clientX, t: e.timeStamp }], live: false };
    });
    main.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.live) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (n < 2 || Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.live = true; main.classList.add('dragging');
        try { main.setPointerCapture(e.pointerId); } catch (err) {}
      }
      drag.hist.push({ x: e.clientX, t: e.timeStamp }); if (drag.hist.length > 6) drag.hist.shift();
      const max = (n - 1) * G.width();
      let p = drag.p0 - dx;
      if (p < 0) p = -rubberband(-p, G.width()); else if (p > max) p = max + rubberband(p - max, G.width());
      set(p);
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null; main.classList.remove('dragging');
      if (!d.live) { if (e.type === 'pointerup') openZoom(G.index); return; }
      const h = d.hist, a = h[0], b = h[h.length - 1];
      const vFinger = b.t > a.t ? (b.x - a.x) / ((b.t - a.t) / 1000) : 0;
      const vPos = -vFinger;
      const w = G.width(), projected = G.pos + project(vPos);
      let target = Math.round(projected / w);
      target = Math.max(G.index - 1, Math.min(G.index + 1, target));
      goTo(target, { velocity: vPos, flick: Math.abs(vPos) > 300 });
    };
    main.addEventListener('pointerup', end);
    main.addEventListener('pointercancel', end);
    new ResizeObserver(() => { if (G && !G.anim) set(G.index * G.width()); }).observe(main);
  }
  function goTo(i, { velocity = 0, flick = false } = {}) {
    if (!G) return;
    i = Math.max(0, Math.min(G.n - 1, i));
    G.index = i;

    [i, i + 1].forEach(j => { const im = G.track.children[j] && G.track.children[j].querySelector('img'); if (im) im.loading = 'eager'; });
    const row = $('.gthumbs');
    document.querySelectorAll('.gthumb').forEach((t, j) => { t.classList.toggle('on', j === i); if (j === i) row.scrollTo({ left: t.offsetLeft - row.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: reduceMotion() ? 'auto' : 'smooth' }); });
    const pos = $('#gPos'); if (pos) pos.textContent = (i + 1) + ' / ' + G.n;
    setEnds(G.main, i, G.n);
    const target = i * G.width();
    if (G.anim) G.anim.stop();
    if (reduceMotion()) { G.set(target); G.anim = null; return; }
    G.anim = spring({ from: G.pos, to: target, velocity, damping: flick ? 0.85 : 1, response: 0.38, onUpdate: G.set, onDone: () => { G.anim = null; } });
  }

  function setEnds(scope, i, n) {
    const p = scope.querySelector('.gnav.prev, .znav.prev'), nx = scope.querySelector('.gnav.next, .znav.next');
    [[p, i <= 0], [nx, i >= n - 1]].forEach(([b, off]) => {
      if (!b) return;
      if (off && b === document.activeElement) (b === p ? nx : p || scope).focus({ preventScroll: true });
      b.classList.toggle('off', off); b.tabIndex = off ? -1 : 0; b.setAttribute('aria-hidden', off);
    });
  }

  // A photo on the whole screen: pinch, double-tap or scroll to zoom
  const zdlg = $('#zoom');
  const Z = { imgs: [], i: 0, s: 1, x: 0, y: 0, pts: new Map(), pinch: null, pan: null, swipe: null, lastTap: 0 };
  function zApply(animate) {
    const im = $('#zImg'); if (!im) return;
    im.classList.toggle('zanim', !!animate && !reduceMotion());
    im.style.transform = `translate3d(${Z.x}px,${Z.y}px,0) scale(${Z.s})`;
    $('#zStage').classList.toggle('zoomed', Z.s > 1.01);
  }

  function zClamp() {
    const im = $('#zImg'), st = $('#zStage'); if (!im || !st) return;
    const W = st.clientWidth, H = st.clientHeight, iw = im.naturalWidth || W, ih = im.naturalHeight || H;
    const f = Math.min(W / iw, H / ih), fw = iw * f * Z.s, fh = ih * f * Z.s;
    const mx = Math.max(0, (fw - W) / 2), my = Math.max(0, (fh - H) / 2);
    Z.x = Math.max(-mx, Math.min(mx, Z.x)); Z.y = Math.max(-my, Math.min(my, Z.y));
    if (Z.s <= 1.001) { Z.s = 1; Z.x = 0; Z.y = 0; }
  }

  function zZoomAt(s1, px, py, animate) {
    s1 = Math.max(1, Math.min(5, s1));
    const k = s1 / Z.s;
    Z.x = px - (px - Z.x) * k; Z.y = py - (py - Z.y) * k; Z.s = s1;
    zClamp(); zApply(animate);
  }
  const zCentre = (cx, cy) => { const r = $('#zStage').getBoundingClientRect(); return [cx - (r.left + r.width / 2), cy - (r.top + r.height / 2)]; };
  function zShow(i, dir) {
    const next = Math.max(0, Math.min(Z.imgs.length - 1, i));
    const im = $('#zImg');
    if (next === Z.i && im.getAttribute('src')) { Z.x = 0; zApply(true); return; }
    Z.i = next; Z.s = 1; Z.y = 0;
    im.classList.remove('in'); im.src = Z.imgs[Z.i]; im.alt = `${Z.alt} (zoomed)`;

    Z.x = dir && !reduceMotion() ? dir * 60 : 0;
    zApply(false);
    if (Z.x) { void im.offsetWidth; Z.x = 0; zApply(true); }
    $('#zPos').textContent = Z.imgs.length > 1 ? `${Z.i + 1} / ${Z.imgs.length}` : '';
    setEnds(zdlg, Z.i, Z.imgs.length);
    $('#zHint').classList.remove('gone');
  }

  const svg = d => `<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const ICON_X = svg('M4.5 4.5l9 9M13.5 4.5l-9 9'), ICON_PREV = svg('M11 4L6 9l5 5'), ICON_NEXT = svg('M7 4l5 5-5 5');
  const EASE = 'cubic-bezier(.2,.9,.25,1)';
  function openZoom(i, imgs, alt) {                 // the gallery's photos, or a given set (notes)
    if (!imgs && (!G || !G.imgs.length)) return;
    Z.own = !!imgs;
    Z.imgs = imgs || G.imgs; Z.alt = imgs ? alt : (G.alt || '').replace(/, photo .*$/, '');
    const many = Z.imgs.length > 1;
    zdlg.innerHTML = `
      <div class="zstage" id="zStage"><img id="zImg" class="zimg" decoding="async" draggable="false" alt=""></div>
      <button type="button" class="zbtn zclose" data-act="zclose" aria-label="Close zoom">${ICON_X}</button>
      ${many ? `<button type="button" class="zbtn znav prev" data-act="zStep" data-id="-1" aria-label="Previous photo">${ICON_PREV}</button><button type="button" class="zbtn znav next" data-act="zStep" data-id="1" aria-label="Next photo">${ICON_NEXT}</button>` : ''}
      <div class="zbar">
        <button type="button" class="ztool" data-act="zZoom" data-id="-1" aria-label="Zoom out" title="Zoom out (−)">−</button>
        <span id="zPos" aria-live="polite"></span>
        <button type="button" class="ztool" data-act="zZoom" data-id="0" aria-label="Reset zoom" title="Reset zoom (0)">1:1</button>
        <button type="button" class="ztool" data-act="zZoom" data-id="1" aria-label="Zoom in" title="Zoom in (+)">+</button>
        <span id="zHint" class="zhint">${matchMedia('(pointer:fine)').matches ? 'Scroll or double-click to zoom' : 'Double-tap or pinch to zoom'}</span>
      </div>`;
    zdlg.showModal();
    history.pushState({ step, zoom: true }, '', location.href);   // so Back closes the photo
    zShow(i);
    if (!reduceMotion()) zdlg.animate([{ opacity: 0, transform: 'scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: EASE });
    zBind();
  }
  function closeZoom() {
    if (!zdlg.open || Z.closing) return;
    Z.closing = true;
    if (history.state && history.state.zoom) history.back();
    const i = Z.i;
    const done = () => { Z.closing = false; zdlg.close(); zdlg.innerHTML = ''; if (!Z.own) goTo(i); };
    if (reduceMotion()) return done();
    const a = zdlg.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], { duration: 180, easing: EASE, fill: 'forwards' });
    Promise.race([a.finished.catch(() => {}), new Promise(r => setTimeout(r, 260))]).then(() => { done(); a.cancel(); });
  }
  function zBind() {
    const st = $('#zStage');
    st.addEventListener('pointerdown', e => {
      try { st.setPointerCapture(e.pointerId); } catch (err) {}
      Z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      $('#zHint').classList.add('gone');
      if (Z.pts.size === 2) {
        const [a, b] = [...Z.pts.values()];
        Z.pinch = { d0: Math.hypot(b.x - a.x, b.y - a.y), s0: Z.s, x0: Z.x, y0: Z.y, m: zCentre((a.x + b.x) / 2, (a.y + b.y) / 2) };
        Z.pan = Z.swipe = null;
      } else if (Z.pts.size === 1) {
        if (Z.s > 1.01) Z.pan = { x: e.clientX, y: e.clientY, x0: Z.x, y0: Z.y };
        else Z.swipe = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      }
    });
    st.addEventListener('pointermove', e => {
      if (!Z.pts.has(e.pointerId)) return;
      Z.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (Z.pinch && Z.pts.size === 2) {
        const [a, b] = [...Z.pts.values()], p = Z.pinch;
        const s1 = Math.max(1, Math.min(5, p.s0 * Math.hypot(b.x - a.x, b.y - a.y) / p.d0));
        const m = zCentre((a.x + b.x) / 2, (a.y + b.y) / 2), k = s1 / p.s0;
        Z.s = s1; Z.x = p.m[0] - (p.m[0] - p.x0) * k + (m[0] - p.m[0]); Z.y = p.m[1] - (p.m[1] - p.y0) * k + (m[1] - p.m[1]);
        zClamp(); zApply(false);
      } else if (Z.pan) {
        Z.x = Z.pan.x0 + (e.clientX - Z.pan.x); Z.y = Z.pan.y0 + (e.clientY - Z.pan.y);
        zClamp(); zApply(false);
      } else if (Z.swipe) {
        Z.x = e.clientX - Z.swipe.x; zApply(false);
      }
    });
    const up = e => {
      if (!Z.pts.has(e.pointerId)) return;
      Z.pts.delete(e.pointerId);
      if (Z.pinch) { if (Z.pts.size < 2) { Z.pinch = null; zClamp(); zApply(true); } return; }
      if (Z.swipe) {
        const dx = e.clientX - Z.swipe.x, dy = e.clientY - Z.swipe.y, dt = e.timeStamp - Z.swipe.t;
        Z.swipe = null;
        const fast = Math.abs(dx) / Math.max(1, dt) > 0.5;
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          const dir = dx < 0 ? 1 : -1, j = Z.i + dir;
          if ((Math.abs(dx) > 80 || fast) && j >= 0 && j < Z.imgs.length) return zShow(j, dir);
          Z.x = 0; return zApply(true);
        }
        Z.x = 0; zApply(false);
      }
      Z.pan = null;
      if (e.type !== 'pointerup') return;

      const now = e.timeStamp;
      if (now - Z.lastTap < 300) {
        Z.lastTap = 0;
        const [px, py] = zCentre(e.clientX, e.clientY);
        if (Z.s > 1.01) { Z.s = 1; Z.x = 0; Z.y = 0; zApply(true); } else zZoomAt(2.5, px, py, true);
      } else Z.lastTap = now;
    };
    st.addEventListener('pointerup', up);
    st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', e => {
      e.preventDefault();
      const [px, py] = zCentre(e.clientX, e.clientY);
      zZoomAt(Z.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), px, py, false);
      $('#zHint').classList.add('gone');
    }, { passive: false });
  }
  zdlg.addEventListener('cancel', e => { e.preventDefault(); closeZoom(); });
  zdlg.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { zShow(Z.i + 1, 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { zShow(Z.i - 1, -1); e.preventDefault(); }
    if (e.key === '+' || e.key === '=') zZoomAt(Z.s * 1.5, 0, 0, true);
    if (e.key === '-') zZoomAt(Z.s / 1.5, 0, 0, true);
    if (e.key === '0') { Z.s = 1; Z.x = 0; Z.y = 0; zApply(true); }
  });

  // Back to the list, exactly as it was left
  const backs = document.querySelectorAll('[data-act="back"]');
  if (step && list) {
    const at = new URLSearchParams(list.at.slice(1)), view = at.get('view');
    const label = view === 'collection' ? 'My collection' : view === 'shared' ? 'Shared list' : [...at.keys()].some(k => !['view', 'sort', 'basis'].includes(k)) ? 'Back to results' : 'All releases';
    backs.forEach(b => { b.querySelector('span').textContent = label; });
  }

  // Previous and Next follow the list you came from (filtered, sorted, your collection). Otherwise all releases, newest first.
  const nav = $('.cstep');
  if (nav && list && list.ids.includes(id)) {
    const i = list.ids.indexOf(id);
    $('.cstep-n').textContent = `${i + 1} / ${list.ids.length}`;
    [['prev', list.ids[i - 1]], ['next', list.ids[i + 1]]].forEach(([k, to]) => {
      const a = nav.querySelector(`[data-go="${k}"]`);
      if (to) a.href = `${GM.base}r/${encodeURIComponent(to)}/`; else a.removeAttribute('href');
    });
  }

  // The collection, kept in this browser only
  function showOwn() {
    const c = readColl(), o = c[id];
    document.querySelectorAll('[data-act="own"]').forEach(b => {
      const k = b.dataset.id, on = o === k;
      b.setAttribute('aria-pressed', on);
      b.querySelector('span').innerHTML = (on ? (k === 'have' ? 'In ' : 'On ') : '<span class="verb">Add to </span>') + (k === 'have' ? 'collection' : 'wishlist');
    });
    document.querySelectorAll('.vcard').forEach(v => { const was = v.querySelector('.obadge'); if (was) was.remove(); v.querySelector('.vimg').insertAdjacentHTML('beforeend', badge(c[v.dataset.id])); });
  }
  function toggleOwn(k) {
    const c = readColl();
    if (c[id] === k) delete c[id]; else c[id] = k;
    saveColl(c); showOwn();
  }
  showOwn();
  addEventListener('pageshow', e => { if (e.persisted) showOwn(); });
  addEventListener('storage', e => { if (e.key === 'gm-collection' || e.key === null) showOwn(); });

  // An exclusive's status follows its event, by today's date
  const st = $('[data-event]');
  if (st) { const [a, b, held] = st.dataset.event.split('|'), s = eventStatus(a, b, !!held); st.className = `pill st ${s}`; st.lastChild.textContent = STATUS[s]; }

  initGallery();

  document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="/r/"]');
    if (a && !(e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
      // Previous and Next take this page's place, so Back still goes to the list. Other cars add a step.
      if (a.dataset.go) { e.preventDefault(); note('gm-step', step); location.replace(a.href); } else if (step) note('gm-step', step + 1);
      return;
    }
    const t = e.target.closest('[data-act]'); if (!t) return;
    const n = t.dataset.id;
    switch (t.dataset.act) {
      case 'back': if (step) { e.preventDefault(); history.go(-step); } break;
      case 'own': toggleOwn(n); break;
      case 'share': share(name, location.origin + location.pathname); break;
      case 'gPick': goTo(+n); break;
      case 'gStep': if (G) goTo(G.index + (+n)); break;
      case 'zoom': if (G) openZoom(G.index); break;
      case 'noteZoom': { const all = [...document.querySelectorAll('.nimg img')]; openZoom(+n, all.map(i => i.getAttribute('src')), `${name}, ${$('.notes-sec h2').textContent}`); break; }
      case 'zclose': closeZoom(); break;
      case 'zStep': zShow(Z.i + (+n), +n); break;
      case 'zZoom': if (+n) zZoomAt(+n > 0 ? Z.s * 1.5 : Z.s / 1.5, 0, 0, true); else { Z.s = 1; Z.x = 0; Z.y = 0; zApply(true); }
    }
  });
  document.addEventListener('keydown', e => {
    if (!G || zdlg.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,select,textarea')) return;
    if (e.key === 'ArrowRight') { goTo(G.index + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { goTo(G.index - 1); e.preventDefault(); }
  });
  addEventListener('popstate', () => {
    const zoomed = !!(history.state && history.state.zoom);
    if (zoomed && !zdlg.open) return history.back();   // a photo that was closed doesn't come back on its own
    if (zdlg.open && !zoomed) closeZoom();
  });
})();
