/* UçGöz – Üniforma görüntü analizi (renk, arma, kıyafet bütünlüğü)
 * Tüm işlemler tarayıcı belleğinde yapılır; görüntü diske veya ağa yazılmaz. */
'use strict';

const Vision = (() => {
  const TW = 60, TH = 72;           // gövde küçük görüntüsü (analiz çözünürlüğü)
  const RW = 64;                    // arma arama bölgesi genişliği

  // ---------- Renk dönüşümleri ----------
  const LIN = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function linOf(v) { // v: 0..1
    const c = v < 0 ? 0 : v > 1 ? 1 : v;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function fLab(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  function rgb2lab(r, g, b) { // 0..1 sRGB
    const R = linOf(r), G = linOf(g), B = linOf(b);
    const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
    const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
    const fx = fLab(x), fy = fLab(y), fz = fLab(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  function hex2rgb(hex) { const h = hex.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); }
  function hex2lab(hex) { const [r, g, b] = hex2rgb(hex); return rgb2lab(r, g, b); }
  function lab2hex(L, a, b) {
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const inv = t => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    const x = inv(fx) * 0.95047, y = inv(fy), z = inv(fz) * 1.08883;
    let r = 3.2406 * x - 1.5372 * y - 0.4986 * z, g = -0.9689 * x + 1.8758 * y + 0.0415 * z, bb = 0.0557 * x - 0.2040 * y + 1.0570 * z;
    const gam = c => { c = Math.max(0, Math.min(1, c)); return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };
    return '#' + [r, g, bb].map(c => Math.round(gam(c) * 255).toString(16).padStart(2, '0')).join('');
  }
  // Aydınlatmaya dirençli renk farkı: parlaklık farkı yarı ağırlıklı (CMC l:c = 2:1 yaklaşımı)
  function dE(l1, l2) { const dl = (l1[0] - l2[0]) / 2, da = l1[1] - l2[1], db = l1[2] - l2[2]; return Math.sqrt(dl * dl + da * da + db * db); }

  function hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
    if (d > 1e-6) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return [h, mx <= 1e-6 ? 0 : d / mx, mx];
  }
  // 28 kutulu HSV histogram kutusu: 4 akromatik + 12 renk tonu × 2 parlaklık
  function hsvBin(r, g, b) {
    const [h, s, v] = hsv(r, g, b);
    if (v < 0.14 || s < 0.22) return Math.min(3, Math.floor(v * 4));
    return 4 + Math.floor(((h + 15) % 360) / 30) * 2 + (v < 0.5 ? 0 : 1);
  }

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function ctx2d(c) { return c.getContext('2d', { willReadFrequently: true }); }

  // Görüntüden bir kutuyu belirli boyuta kırp (kutu çerçeve dışına taşarsa kırpılır)
  function crop(src, sw, sh, box, w, h) {
    const c = canvas(w, h), g = ctx2d(c);
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y);
    const x1 = Math.min(sw, box.x + box.w), y1 = Math.min(sh, box.y + box.h);
    if (x1 - x0 < 2 || y1 - y0 < 2) return null;
    const sx = w / box.w, sy = h / box.h;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, x0, y0, x1 - x0, y1 - y0, (x0 - box.x) * sx, (y0 - box.y) * sy, (x1 - x0) * sx, (y1 - y0) * sy);
    return { c, valid: { x0: Math.round((x0 - box.x) * sx), y0: Math.round((y0 - box.y) * sy), x1: Math.round((x1 - box.x) * sx), y1: Math.round((y1 - box.y) * sy) } };
  }

  // Parlaklık kazancı normalizasyonu: en parlak %2'lik dilimi 0,95'e taşır (renk tonu oranlarını korur)
  function lightGain(px, n) {
    const hist = new Uint32Array(256); let sumY = 0;
    for (let i = 0; i < n; i++) { const y = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) | 0; hist[y]++; sumY += y; }
    let cum = 0, p98 = 255; for (let v = 255; v >= 0; v--) { cum += hist[v]; if (cum >= n * 0.02) { p98 = v; break; } }
    const gain = Math.max(0.7, Math.min(4, (0.95 * 255) / Math.max(8, p98)));
    return { gain, brightness: sumY / n / 255 };
  }

  // Gövde bölgesini kişinin yüz kutusundan türet (kademeli tetikleme: yüz → üst kıyafet bölgesi)
  function torsoFromFace(fb, fw, fh) {
    const cx = fb.x + fb.w / 2;
    const w = fb.w * 3.4, h = fb.h * 3.2;
    return { x: cx - w / 2, y: fb.y + fb.h * 1.25, w, h, cut: (fb.y + fb.h * 1.25 + h > fh) };
  }
  function badgeRegion(t) { return { x: t.x + t.w * 0.50, y: t.y + t.h * 0.03, w: t.w * 0.47, h: t.h * 0.42 }; }

  // ---------- Arma şablonu ----------
  const tplCache = new Map();
  function gradMag(gray, w, h) {
    const m = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = gray[i - w + 1] + 2 * gray[i + 1] + gray[i + w + 1] - gray[i - w - 1] - 2 * gray[i - 1] - gray[i + w - 1];
      const gy = gray[i + w - 1] + 2 * gray[i + w] + gray[i + w + 1] - gray[i - w - 1] - 2 * gray[i - w] - gray[i - w + 1];
      m[i] = Math.sqrt(gx * gx + gy * gy);
    }
    return m;
  }
  function grayOf(px, n, gain) { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = Math.min(1, gain * (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255); return g; }
  function chromaHist(px, w, x0, y0, x1, y1, gain) {
    const h = new Float32Array(28); let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4; h[hsvBin(Math.min(1, gain * px[i] / 255), Math.min(1, gain * px[i + 1] / 255), Math.min(1, gain * px[i + 2] / 255))]++; n++;
    }
    if (n) for (let i = 0; i < 28; i++) h[i] /= n;
    return h;
  }
  function templateAt(img, tw, th) { // img: HTMLImageElement/canvas, önbellekli
    const key = (img._uid || (img._uid = Math.random().toString(36).slice(2))) + ':' + tw + 'x' + th;
    if (tplCache.has(key)) return tplCache.get(key);
    const c = canvas(tw, th), g = ctx2d(c); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, tw, th);
    const px = g.getImageData(0, 0, tw, th).data; const n = tw * th;
    const lg = lightGain(px, n);
    const mag = gradMag(grayOf(px, n, lg.gain), tw, th);
    let mean = 0; for (let i = 0; i < n; i++) mean += mag[i]; mean /= n;
    let sd = 0; for (let i = 0; i < n; i++) { mag[i] -= mean; sd += mag[i] * mag[i]; } sd = Math.sqrt(sd) || 1;
    const hist = chromaHist(px, tw, 0, 0, tw, th, lg.gain);
    const t = { mag, sd, hist, tw, th };
    tplCache.set(key, t); if (tplCache.size > 40) tplCache.delete(tplCache.keys().next().value);
    return t;
  }

  // Arma arama: çok ölçekli normalize çapraz korelasyon (kenar büyüklüğü üzerinde) + renk histogramı kesişimi
  function badgeScore(src, sw, sh, region, torsoW, tplImg) {
    if (!tplImg) return { score: 0, box: null };
    const RH = Math.max(8, Math.round(RW * region.h / region.w));
    const cr = crop(src, sw, sh, region, RW, RH); if (!cr) return { score: 0, box: null };
    const g = ctx2d(cr.c); const px = g.getImageData(0, 0, RW, RH).data; const n = RW * RH;
    const lg = lightGain(px, n);
    const mag = gradMag(grayOf(px, n, lg.gain), RW, RH);
    const expectedW = 0.17 * torsoW * (RW / region.w);
    const aspect = (tplImg.height || tplImg.naturalHeight || 38) / (tplImg.width || tplImg.naturalWidth || 32);
    let best = { ncc: -1, x: 0, y: 0, tw: 0, th: 0 };
    for (const s of [0.75, 0.9, 1.05, 1.25]) {
      const tw = Math.max(8, Math.round(expectedW * s)), th = Math.max(8, Math.round(tw * aspect));
      if (tw >= RW - 2 || th >= RH - 2) continue;
      const t = templateAt(tplImg, tw, th);
      for (let y = 0; y + th <= RH; y += 1) for (let x = 0; x + tw <= RW; x += 1) {
        let sm = 0; for (let j = 0; j < th; j++) { const r = (y + j) * RW + x; for (let i = 0; i < tw; i++) sm += mag[r + i]; }
        const mean = sm / (tw * th);
        let num = 0, den = 0;
        for (let j = 0; j < th; j++) { const r = (y + j) * RW + x, tr = j * tw; for (let i = 0; i < tw; i++) { const v = mag[r + i] - mean; num += v * t.mag[tr + i]; den += v * v; } }
        const ncc = num / ((Math.sqrt(den) || 1) * t.sd);
        if (ncc > best.ncc) best = { ncc, x, y, tw, th, t };
      }
    }
    if (best.ncc < 0 || !best.t) return { score: 0, box: null };
    const hw = chromaHist(px, RW, best.x, best.y, best.x + best.tw, best.y + best.th, lg.gain);
    let inter = 0; for (let i = 0; i < 28; i++) inter += Math.min(hw[i], best.t.hist[i]);
    const score = Math.max(0, Math.min(1, 0.65 * Math.max(0, best.ncc) + 0.35 * inter));
    const fx = region.w / RW, fy = region.h / RH;
    return { score, ncc: best.ncc, inter, box: { x: region.x + best.x * fx, y: region.y + best.y * fy, w: best.tw * fx, h: best.th * fy } };
  }

  // ---------- Gövde analizi ----------
  function analyze(src, sw, sh, torso, cfg, tplImg) {
    const cr = crop(src, sw, sh, torso, TW, TH);
    if (!cr) return null;
    const g = ctx2d(cr.c); const px = g.getImageData(0, 0, TW, TH).data;
    const { x0, y0, x1, y1 } = cr.valid;
    // yalnızca çerçeve içindeki pikseller
    const idx = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) idx.push(y * TW + x);
    const n = idx.length; if (n < 50) return null;
    const sub = new Uint8ClampedArray(n * 4); idx.forEach((p, k) => { sub[k * 4] = px[p * 4]; sub[k * 4 + 1] = px[p * 4 + 1]; sub[k * 4 + 2] = px[p * 4 + 2]; });
    const lg = lightGain(sub, n);
    const refs = cfg.refs.map(r => r.lab);
    let match = 0; const dists = new Float32Array(n); let mL = 0, mA = 0, mB = 0, mN = 0;
    const binCount = new Float32Array(28), binRGB = new Float32Array(28 * 3);
    for (let k = 0; k < n; k++) {
      const r = Math.min(1, lg.gain * sub[k * 4] / 255), gg = Math.min(1, lg.gain * sub[k * 4 + 1] / 255), b = Math.min(1, lg.gain * sub[k * 4 + 2] / 255);
      const lab = rgb2lab(r, gg, b);
      let d = 1e9; for (const ref of refs) d = Math.min(d, dE(lab, ref));
      dists[k] = d;
      if (d <= cfg.tol) { match++; mL += lab[0]; mA += lab[1]; mB += lab[2]; mN++; }
      const bi = hsvBin(r, gg, b); binCount[bi]++; binRGB[bi * 3] += r; binRGB[bi * 3 + 1] += gg; binRGB[bi * 3 + 2] += b;
    }
    const coverage = match / n;
    const sorted = Array.from(dists).sort((a, b) => a - b);
    const dEmed = sorted[Math.floor(n * 0.25)]; // gövdenin en uyumlu çeyreğinin renk farkı
    const dom = [];
    for (let i = 0; i < 28; i++) if (binCount[i] > 0) dom.push({ frac: binCount[i] / n, rgb: [binRGB[i * 3] / binCount[i], binRGB[i * 3 + 1] / binCount[i], binRGB[i * 3 + 2] / binCount[i]] });
    dom.sort((a, b) => b.frac - a.frac);
    const badge = badgeScore(src, sw, sh, badgeRegion(torso), torso.w, tplImg);
    return { coverage, dEmed, brightness: lg.brightness, gain: lg.gain, badge, dom: dom.slice(0, 4), thumb: cr.c, matchLab: mN ? [mL / mN, mA / mN, mB / mN] : null };
  }

  // ---------- Üniforma kararı ----------
  const CLASSES = [
    { id: 'uygun', ad: 'Uygun', renk: '#0f9d76' },
    { id: 'renk', ad: 'Renk uygunsuz', renk: '#d9480f' },
    { id: 'arma', ad: 'Arma eksik', renk: '#c2255c' },
    { id: 'butunluk', ad: 'Bütünlük eksik', renk: '#7048e8' },
  ];
  function decide(a, cfg) {
    const reasons = [];
    const checks = {
      renk: a.coverage >= cfg.covLow,
      butunluk: a.coverage >= cfg.covThr,
      arma: a.badge.score >= cfg.badgeThr,
    };
    let cls;
    if (!checks.renk) cls = 'renk';
    else if (!checks.butunluk) cls = 'butunluk';
    else if (!checks.arma) cls = 'arma';
    else cls = 'uygun';
    const m = cfg.margin;
    if (Math.abs(a.coverage - cfg.covThr) < m) reasons.push('Kıyafet kapsama oranı eşiğe çok yakın');
    if (Math.abs(a.coverage - cfg.covLow) < m * 0.6) reasons.push('Renk uyumu eşiğe çok yakın');
    if (checks.butunluk && Math.abs(a.badge.score - cfg.badgeThr) < m) reasons.push('Arma skoru eşiğe çok yakın');
    if (a.brightness < cfg.minLight) reasons.push('Yetersiz ışık');
    return { cls, checks, reasons };
  }

  return { TW, TH, lightGain, rgb2lab, hex2lab, lab2hex, dE, crop, analyze, decide, torsoFromFace, badgeRegion, CLASSES, canvas, ctx2d };
})();
