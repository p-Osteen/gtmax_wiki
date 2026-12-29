// The search of the wiki. text: everything searchable about an item,
// names: the words a typo can be corrected to, codes: its product codes.
window.carSearch = (items, { text, names, codes }) => {
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[×✕]/g, 'x').replace(/[–—]/g, '-').replace(/[‘’`´]/g, "'").toLowerCase();
  const plain = s => s.replace(/[^a-z0-9]/g, ''), code = s => String(s || '').toUpperCase().replace(/[\s()_\-]/g, '');
  const read = new WeakMap(); let known = null;
  function hay(x) {
    let h = read.get(x);
    if (!h) { const t = fold(text(x)); read.set(x, h = { text: t, words: t.split(/[^a-z0-9]+/).filter(Boolean), codes: codes(x).map(code) }); }
    return h;
  }
  // Spaces don't matter: "gt3r" finds "GT3 R" and "landcruiser" finds "Land Cruiser". Race numbers ("#911") stay exact.
  const hasWord = (h, w) => h.text.includes(w) || /^[a-z0-9]/.test(w) && /[a-z]/.test(w) && (w = plain(w)).length > 2 && h.words.some((_, i) => h.words.slice(i, i + 4).join('').startsWith(w));
  // Small typos: a word found nowhere becomes the closest brand, model or name, so "porche" finds "Porsche".
  // Never for words with digits, where one character off is another car.
  function closest(w) {
    if (!/^[a-z]{5,}$/.test(w) || items.some(x => hasWord(hay(x), w))) return w;
    if (!known) { known = new Map(); for (const x of items) for (const k of fold(names(x)).split(/[^a-z]+/)) if (k.length > 3) known.set(k, (known.get(k) || 0) + 1); }
    let best = w, off = w.length > 7 ? 2 : 1, uses = 0;
    for (const [k, n] of known) { if (k[0] !== w[0]) continue; const d = typos(w, k); if (d < off || (d === off && n > uses)) { best = k; off = d; uses = n; } }
    return best;
  }
  function typos(a, b) {                            // letters missing, extra, wrong or swapped; b may still be longer, as people are typing
    let old = [], row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], old[j - 2] + 1);
      }
      old = row; row = next;
    }
    return Math.min(...row);
  }
  // Returns { q, has(item), fixed: the corrected words, or '' if nothing was corrected }
  return q => {
    const typed = fold(q).split(/\s+/).filter(Boolean), words = typed.map(closest), qc = code(q);
    return { q, fixed: words.join(' ') === typed.join(' ') ? '' : words.join(' '), has: x => { const h = hay(x); return (qc.length > 2 && h.codes.some(c => c.includes(qc))) || words.every(w => hasWord(h, w)); } };
  };
};
