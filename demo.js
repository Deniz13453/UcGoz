/* UçGöz – Sentetik demo sahnesi (yüzsüz manken)
 * Kamera yokken sistemi denemek ve deney düzeneğini sınamak içindir. Gerçek kişi görüntüsü içermez.
 * Demo kipinde yüz ifadesi olasılıkları SİMÜLE edilir; gerçek ölçüm değildir. */
'use strict';

const Demo = (() => {
  const W = 640, H = 480;
  const LIGHTS = ['sabah', 'ogle', 'yapay'];
  const DIST_SCALE = [1.12, 0.8, 0.56];       // 1 m, 2 m, 3 m
  const DIST_ANCHOR = [0.40, 0.42, 0.47];

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function badgePath(g, x, y, w, h) {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y + h * 0.55);
    g.quadraticCurveTo(x + w, y + h * 0.85, x + w / 2, y + h); g.quadraticCurveTo(x, y + h * 0.85, x, y + h * 0.55); g.closePath();
  }
  function drawBadge(g, x, y, w, h) {
    badgePath(g, x, y, w, h); g.fillStyle = '#d4a017'; g.fill();
    badgePath(g, x + w * 0.12, y + h * 0.1, w * 0.76, h * 0.78); g.fillStyle = '#b91c1c'; g.fill();
    // meşale/yıldız sembolü
    g.fillStyle = '#fff7d6'; g.beginPath();
    const cx = x + w / 2, cy = y + h * 0.42, r = w * 0.2;
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); }
    g.closePath(); g.fill();
    g.fillStyle = '#fff7d6'; g.fillRect(x + w * 0.3, y + h * 0.68, w * 0.4, h * 0.06);
  }
  // Varsayılan arma referans görseli (demo arması)
  function badgeImage() { const c = Vision.canvas(64, 76); const g = c.getContext('2d'); g.fillStyle = '#1f2a44'; g.fillRect(0, 0, 64, 76); drawBadge(g, 2, 2, 60, 72); return c; }

  function jacketShape(g, wTop, wBot, hgt) {
    g.beginPath(); g.moveTo(-wTop * 0.55, -6); g.quadraticCurveTo(-wTop, -2, -wTop, 30);
    g.lineTo(-wBot, hgt); g.lineTo(wBot, hgt); g.lineTo(wTop, 30); g.quadraticCurveTo(wTop, -2, wTop * 0.55, -6); g.closePath();
  }

  // Yerel koordinat: omuz çizgisi y=0, gövde ortası x=0 (orta mesafede piksel ölçeği)
  function drawPerson(g, p) {
    const R = rng(p.seed);
    // kollar
    const navy = `hsl(${220 + p.variant * 2}, ${42 + p.variant * 3}%, ${16 + p.variant}%)`;
    const outfitColors = { renk: ['#6b1f2e', '#a7abb3', '#2f5d3a', '#c9b38f', '#141416'] };
    let body = navy;
    if (p.outfit === 'renk') body = outfitColors.renk[p.variant % 5];
    // boyun ve baş (yüzsüz manken)
    g.fillStyle = '#cfc6bb'; g.fillRect(-16, -52, 32, 52);
    g.beginPath(); g.ellipse(0, -95, 38, 48, 0, 0, Math.PI * 2); g.fillStyle = '#d8d0c5'; g.fill();
    g.fillStyle = 'rgba(0,0,0,0.06)'; g.beginPath(); g.ellipse(10, -92, 24, 40, 0, 0, Math.PI * 2); g.fill();
    // gövde
    g.fillStyle = body; jacketShape(g, 128, 118, 340); g.fill();
    if (p.outfit === 'renk' && p.variant % 5 === 1) { // kapüşonlu üst – ön cep
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-60, 220, 120, 60);
    }
    const isUniform = p.outfit !== 'renk';
    if (isUniform || p.variant % 5 === 3) {
      // gömlek yakası ve kravat
      g.fillStyle = '#f4f4f2'; g.beginPath(); g.moveTo(-34, -6); g.lineTo(0, 120); g.lineTo(34, -6); g.closePath(); g.fill();
      if (isUniform) { g.fillStyle = '#7f1d1d'; g.beginPath(); g.moveTo(-7, 4); g.lineTo(7, 4); g.lineTo(10, 100); g.lineTo(0, 114); g.lineTo(-10, 100); g.closePath(); g.fill(); }
      // yaka (klapa) çizgileri
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(-34, -6); g.lineTo(-48, 60); g.lineTo(0, 130); g.moveTo(34, -6); g.lineTo(48, 60); g.lineTo(0, 130); g.stroke();
    }
    if (isUniform) {
      g.fillStyle = '#c9a227'; [170, 225, 280].forEach(y => { g.beginPath(); g.arc(0, y, 5, 0, Math.PI * 2); g.fill(); });
      // cep çizgisi
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2; g.beginPath(); g.moveTo(40, 110); g.lineTo(100, 110); g.stroke();
      if (p.outfit === 'uygun' || p.outfit === 'butunluk') {
        const bw = 34 * (0.92 + R() * 0.16);
        drawBadge(g, 58 + R() * 6, 34 + R() * 6, bw, bw * 1.18);
      }
    }
    if (p.outfit === 'butunluk') { // açık mont üniformanın büyük kısmını örter
      const coat = ['#3f4a2a', '#1b1b1b', '#8b1e1e', '#4a3b2a', '#2b4a6b'][p.variant % 5];
      g.fillStyle = coat;
      g.beginPath(); g.moveTo(-60, -12); g.quadraticCurveTo(-150, -6, -146, 40); g.lineTo(-136, 346); g.lineTo(-30, 346); g.lineTo(-38, 120); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(60, -12); g.quadraticCurveTo(150, -6, 146, 40); g.lineTo(136, 346); g.lineTo(34, 346); g.lineTo(40, 120); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 2;
      for (let y = 40; y < 340; y += 34) { g.beginPath(); g.moveTo(-140, y); g.lineTo(-40, y + 4); g.moveTo(140, y); g.lineTo(42, y + 4); g.stroke(); }
    }
    if (p.outfit === 'renk' && p.variant % 5 === 0) { // örgü desen
      g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 2;
      for (let x = -110; x < 110; x += 12) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 330); g.stroke(); }
    }
  }

  function background(g, R) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#e9e4da'); gr.addColorStop(0.78, '#ddd6c9'); gr.addColorStop(0.78, '#b9b2a6'); gr.addColorStop(1, '#a59e92');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#c8d3dc'; g.fillRect(36, 70, 120, 90); g.fillStyle = '#9fb1bf'; g.fillRect(44, 78, 104, 74); // pano
    g.fillStyle = '#a9886a'; g.fillRect(520, 60, 84, 300); g.fillStyle = '#8d6e53'; g.fillRect(528, 68, 68, 284); // kapı
    g.fillStyle = '#d8c7a3'; g.beginPath(); g.arc(585, 210, 4, 0, 7); g.fill();
  }

  function lighting(c, light, R) {
    const g = c.getContext('2d', { willReadFrequently: true });
    const img = g.getImageData(0, 0, W, H), d = img.data;
    let mul, noise, side = 0;
    if (light === 'sabah') { mul = [0.92, 0.84, 0.70]; noise = 7; side = 0.35; }
    else if (light === 'ogle') { mul = [1.08, 1.08, 1.06]; noise = 4; side = 0.08; }
    else { mul = [0.50, 0.55, 0.62]; noise = 12; side = 0; }
    const dir = R() < 0.5 ? 1 : -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const s = 1 - side * (dir > 0 ? x / W : 1 - x / W);
      const n = (R() + R() + R() - 1.5) * noise;
      d[i] = d[i] * mul[0] * s + n; d[i + 1] = d[i + 1] * mul[1] * s + n; d[i + 2] = d[i + 2] * mul[2] * s + n;
    }
    g.putImageData(img, 0, 0);
  }

  // Kişi yerleşimi: yüz kutusu dahil çerçeve koordinatları
  function place(p) {
    const s = DIST_SCALE[p.dist] * (0.97 + (p.seed % 7) * 0.01);
    const sq = p.turn ? 0.9 : 1;
    const ay = H * DIST_ANCHOR[p.dist];
    return { s, sq, ax: p.x, ay, face: { x: p.x - 38 * s * sq, y: ay - 143 * s, w: 76 * s * sq, h: 96 * s } };
  }

  function render(c, persons, light, seed) {
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); const R = rng(seed);
    background(g, R);
    for (const p of persons) {
      const pl = place(p);
      g.save(); g.translate(pl.ax, pl.ay); g.scale(pl.s * pl.sq, pl.s); g.rotate(p.tilt || 0); drawPerson(g, p); g.restore();
      p._face = pl.face;
    }
    lighting(c, light, R);
  }

  // Simüle yüz ifadesi olasılıkları (yalnızca demo)
  function simExpr(mood, R) {
    const v = mood === 'gergin'
      ? { notr: 0.22, mutlu: 0.03, uzgun: 0.08, ofkeli: 0.45, korkmus: 0.15, saskin: 0.07 }
      : { notr: 0.62, mutlu: 0.22, uzgun: 0.06, ofkeli: 0.04, korkmus: 0.02, saskin: 0.04 };
    if (R() < 0.2) { const t = v.ofkeli; v.ofkeli = v.notr; v.notr = t; } // anlık sapma (göz kısma vb.)
    let s = 0; for (const k in v) { v[k] = Math.max(0.001, v[k] * (0.6 + R() * 0.8)); s += v[k]; }
    for (const k in v) v[k] /= s;
    return v;
  }

  // ---------- Canlı demo sahnesi ----------
  const OUTFITS = ['uygun', 'renk', 'arma', 'butunluk'];
  const scene = {
    cfg: { light: 'sabah', dist: 1, outfit: 'rastgele', mood: 'rastgele', auto: true },
    canvas: null, t: 0, person: null, count: 0, R: rng(7),
    init() { this.canvas = Vision.canvas(W, H); this.next(); },
    next() {
      const R = this.R; this.count++;
      const outfit = this.cfg.outfit === 'rastgele' ? OUTFITS[Math.floor(R() * 4)] : this.cfg.outfit;
      const mood = this.cfg.mood === 'rastgele' ? (R() < 0.3 ? 'gergin' : 'sakin') : this.cfg.mood;
      this.person = { outfit, mood, variant: Math.floor(R() * 5), seed: Math.floor(R() * 1e6), x: -160, dist: this.cfg.dist, phase: 'gir', t: 0, tilt: 0 };
    },
    step(dt) {
      const p = this.person; if (!p) return; p.t += dt; p.dist = this.cfg.dist;
      const cx = W / 2;
      if (p.phase === 'gir') { p.x = -160 + (cx + 160) * Math.min(1, p.t / 1.3); if (p.t > 1.3) { p.phase = 'dur'; p.t = 0; } }
      else if (p.phase === 'dur') { p.x = cx + Math.sin(p.t * 1.7) * 6; p.tilt = Math.sin(p.t * 1.3) * 0.015; if (this.cfg.auto && p.t > 5.5) { p.phase = 'cik'; p.t = 0; } }
      else { p.x = cx + (W + 200 - cx) * Math.min(1, p.t / 1.3); if (p.t > 1.6) this.next(); }
      this.frameSeed = (this.frameSeed || 1) + 1;
      render(this.canvas, [p], this.cfg.light, this.frameSeed);
    },
    faces() {
      const p = this.person; if (!p || !p._face) return [];
      const f = p._face; if (f.x + f.w < 0 || f.x > W) return [];
      return [{ box: { ...f }, score: 0.9, expr: simExpr(p.mood, this.R), truth: { uniform: p.outfit, mood: p.mood } }];
    },
    leaveNow() { if (this.person) { this.person.phase = 'cik'; this.person.t = 0; } },
  };

  return { W, H, LIGHTS, OUTFITS, render, scene, badgeImage, simExpr, rng, drawBadge };
})();
