/* UçGöz – Değerlendirme ölçütleri: karmaşıklık matrisi, kesinlik, duyarlılık, F1, Cohen's Kappa */
'use strict';

const Metrics = (() => {
  function confusion(pairs, ids) { // pairs: [{t, p}]
    const ix = Object.fromEntries(ids.map((id, i) => [id, i]));
    const m = ids.map(() => ids.map(() => 0)); let n = 0;
    for (const { t, p } of pairs) { if (ix[t] == null || ix[p] == null) continue; m[ix[t]][ix[p]]++; n++; }
    return { m, n };
  }
  function kappa(m) {
    const k = m.length; let n = 0, po = 0; const row = Array(k).fill(0), col = Array(k).fill(0);
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) { n += m[i][j]; row[i] += m[i][j]; col[j] += m[i][j]; if (i === j) po += m[i][j]; }
    if (!n) return null;
    po /= n; let pe = 0; for (let i = 0; i < k; i++) pe += (row[i] / n) * (col[i] / n);
    return pe >= 1 ? (po === 1 ? 1 : null) : (po - pe) / (1 - pe);
  }
  function kappaLabel(k) {
    if (k == null) return '—';
    if (k < 0) return 'Uyum yok'; if (k <= 0.20) return 'Önemsiz'; if (k <= 0.40) return 'Zayıf';
    if (k <= 0.60) return 'Orta'; if (k <= 0.80) return 'Önemli (iyi)'; return 'Neredeyse mükemmel';
  }
  function perClass(m, ids) {
    const out = ids.map((id, i) => {
      const tp = m[i][i]; let row = 0, col = 0;
      for (let j = 0; j < ids.length; j++) { row += m[i][j]; col += m[j][i]; }
      const prec = col ? tp / col : null, rec = row ? tp / row : null;
      const f1 = prec != null && rec != null && prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : (row ? 0 : null);
      return { id, tp, support: row, predicted: col, prec, rec, f1 };
    });
    const valid = out.filter(o => o.support > 0);
    const avg = k => { const v = valid.map(o => o[k] ?? 0); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    let tp = 0, n = 0; m.forEach((r, i) => r.forEach((v, j) => { n += v; if (i === j) tp += v; }));
    return { rows: out, macro: { prec: avg('prec'), rec: avg('rec'), f1: avg('f1') }, acc: n ? tp / n : null, n };
  }
  function groupBy(recs, key, order) {
    const map = new Map(); (order || []).forEach(o => map.set(o, []));
    for (const r of recs) { const k = r[key] ?? '—'; if (!map.has(k)) map.set(k, []); map.get(k).push(r); }
    return [...map.entries()].filter(([, v]) => v.length);
  }
  const pct = (v, d = 1) => (v == null || isNaN(v) ? '—' : (v * 100).toFixed(d).replace('.', ',') + '%');
  const num = (v, d = 2) => (v == null || isNaN(v) ? '—' : v.toFixed(d).replace('.', ','));
  return { confusion, kappa, kappaLabel, perClass, groupBy, pct, num };
})();
