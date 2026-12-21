/* UçGöz – Bağımlılıksız SVG grafikleri */
'use strict';

const Charts = (() => {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtPct = v => (v == null ? '—' : Math.round(v * 100) + '%');

  // Gruplu çubuk grafik. items: [{label, values:[..], n}], series: [{name, color}]
  function bars(el, items, series, o = {}) {
    const W = o.width || 560, H = o.height || 240, pl = 40, pr = 10, pt = 28, pb = 46;
    const iw = W - pl - pr, ih = H - pt - pb, max = o.max ?? 1;
    const fmt = o.fmt || fmtPct;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">`;
    for (let i = 0; i <= 4; i++) {
      const y = pt + ih - (ih * i) / 4;
      s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 6}" y="${y + 4}" class="axis" text-anchor="end">${esc(fmt((max * i) / 4))}</text>`;
    }
    const gw = iw / Math.max(1, items.length), bw = Math.min(30, (gw * 0.72) / series.length);
    items.forEach((it, gi) => {
      const gx = pl + gi * gw + (gw - bw * series.length) / 2;
      it.values.forEach((v, si) => {
        if (v == null) return;
        const h = Math.max(0, (ih * Math.min(v, max)) / max), x = gx + si * bw, y = pt + ih - h;
        s += `<rect x="${x + 1}" y="${y}" width="${bw - 2}" height="${h}" rx="3" fill="${series[si].color}"/>`;
        s += `<text x="${x + bw / 2}" y="${y - 4}" class="val" text-anchor="middle">${esc(fmt(v))}</text>`;
      });
      s += `<text x="${pl + gi * gw + gw / 2}" y="${H - pb + 16}" class="lbl" text-anchor="middle">${esc(it.label)}</text>`;
      if (it.n != null) s += `<text x="${pl + gi * gw + gw / 2}" y="${H - pb + 30}" class="axis" text-anchor="middle">n=${it.n}</text>`;
    });
    let lx = pl; series.forEach(se => { s += `<rect x="${lx}" y="6" width="10" height="10" rx="2" fill="${se.color}"/><text x="${lx + 14}" y="15" class="axis">${esc(se.name)}</text>`; lx += 24 + se.name.length * 6.4; });
    el.innerHTML = s + '</svg>';
  }

  // Çizgi grafik. series: [{name, color, ys}], xs: sayılar
  function lines(el, xs, series, o = {}) {
    const W = o.width || 560, H = o.height || 200, pl = 44, pr = 12, pt = 26, pb = 26;
    const iw = W - pl - pr, ih = H - pt - pb;
    const allY = series.flatMap(s => s.ys.filter(v => v != null));
    const max = o.max ?? Math.max(1, ...allY) * 1.15, min = o.min ?? 0;
    const xMin = Math.min(...xs, 0), xMax = Math.max(...xs, 1);
    const X = x => pl + ((x - xMin) / (xMax - xMin || 1)) * iw, Y = y => pt + ih - ((y - min) / (max - min || 1)) * ih;
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img">`;
    for (let i = 0; i <= 4; i++) { const v = min + ((max - min) * i) / 4, y = Y(v); s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 6}" y="${y + 4}" class="axis" text-anchor="end">${esc(o.fmt ? o.fmt(v) : Math.round(v))}</text>`; }
    series.forEach(se => {
      const pts = xs.map((x, i) => (se.ys[i] == null ? null : `${X(x).toFixed(1)},${Y(se.ys[i]).toFixed(1)}`)).filter(Boolean);
      if (pts.length) s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${se.color}" stroke-width="2.2" stroke-linejoin="round"/>`;
    });
    if (o.xLabel) s += `<text x="${W - pr}" y="${H - 6}" class="axis" text-anchor="end">${esc(o.xLabel)}</text>`;
    let lx = pl; series.forEach(se => { s += `<rect x="${lx}" y="6" width="10" height="10" rx="2" fill="${se.color}"/><text x="${lx + 14}" y="15" class="axis">${esc(se.name)}</text>`; lx += 24 + se.name.length * 6.4; });
    el.innerHTML = s + '</svg>';
  }

  // Karmaşıklık matrisi (HTML tablo, satır yüzdesine göre renk yoğunluğu)
  function matrix(el, m, labels, o = {}) {
    let h = `<table class="cm"><thead><tr><th class="corner">${esc(o.rowTitle || 'Gözlem')} ↓ / ${esc(o.colTitle || 'Sistem')} →</th>${labels.map(l => `<th>${esc(l)}</th>`).join('')}<th>Toplam</th></tr></thead><tbody>`;
    m.forEach((row, i) => {
      const tot = row.reduce((a, b) => a + b, 0);
      h += `<tr><th>${esc(labels[i])}</th>`;
      row.forEach((v, j) => {
        const r = tot ? v / tot : 0;
        const bg = i === j ? `rgba(15,157,118,${0.12 + r * 0.75})` : (v ? `rgba(220,38,38,${0.08 + r * 0.7})` : 'transparent');
        h += `<td style="background:${bg}" class="${r > 0.55 ? 'strong' : ''}">${v}<small>${tot ? Math.round(r * 100) + '%' : ''}</small></td>`;
      });
      h += `<td class="tot">${tot}</td></tr>`;
    });
    el.innerHTML = h + '</tbody></table>';
  }

  return { bars, lines, matrix, esc };
})();
