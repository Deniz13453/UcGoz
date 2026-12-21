/* UçGöz – Uygulama denetleyicisi: kaynak yönetimi, işlem hattı, ekranlar */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = Charts.esc;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pct = Metrics.pct, num = Metrics.num;
const UCLS = Object.fromEntries(Vision.CLASSES.map(c => [c.id, c]));
const DEMO_LIGHT_IX = { sabah: 0, ogle: 1, yapay: 2 };

// ================= Ayarlar =================
const DEF = () => ({
  refs: [{ hex: '#1f2a44' }], tol: 16, covThr: 0.40, covLow: 0.12, badgeThr: 0.50, margin: 0.05, minLight: 0.10, uWin: 12,
  badgeImg: null,
  emo: { enabled: true, thr: 0.45, window: 15, sustain: 0.6 },
  blur: true, overlay: true, inputSize: 320, maxFps: 10,
  lights: ['Sabah (gün ışığı)', 'Öğle (gün ışığı)', 'Yapay ışık'], dists: ['1 m', '2 m', '3 m'],
  recCounter: 0, perfCounter: 0,
});
function loadSettings() {
  let s; try { s = JSON.parse(localStorage.getItem('ucgoz.ayar') || 'null'); } catch (e) { s = null; }
  const d = DEF(); s = Object.assign(d, s || {}); s.emo = Object.assign(DEF().emo, s.emo || {});
  s.refs.forEach(r => { r.lab = Vision.hex2lab(r.hex); });
  return s;
}
function saveSettings() { const c = JSON.parse(JSON.stringify(S.set)); c.refs = c.refs.map(r => ({ hex: r.hex })); localStorage.setItem('ucgoz.ayar', JSON.stringify(c)); }
function vcfg() { const s = S.set; return { refs: s.refs, tol: s.tol, covThr: s.covThr, covLow: s.covLow, badgeThr: s.badgeThr, margin: s.margin, minLight: s.minLight }; }

const S = {
  set: null, page: 'canli', running: true, tracker: new Tracker.Tracker(), tracks: [], frameW: 640, frameH: 480,
  badgeImg: null, records: [], perfLog: [], signals: [],
  session: { total: 0, uygun: 0, uygunsuz: 0, kontrol: 0 },
  perf: [], perfSec: [], sys: null, logOn: false,
};

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), 2600); }
function fmtTime(t) { const d = new Date(t); return d.toLocaleDateString('tr-TR') + ' ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
function hexOfRgb(r, g, b) { return '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''); }

function setBadgeFromDataUrl(url) {
  return new Promise(res => {
    if (!url) { S.badgeImg = Demo.badgeImage(); drawBadgePreview(); return res(); }
    const im = new Image(); im.onload = () => { const c = Vision.canvas(64, 76); c.getContext('2d').drawImage(im, 0, 0, 64, 76); S.badgeImg = c; drawBadgePreview(); res(); }; im.onerror = () => { S.badgeImg = Demo.badgeImage(); res(); }; im.src = url;
  });
}
function drawBadgePreview() { const c = $('#badgePreview'); if (!c || !S.badgeImg) return; const g = c.getContext('2d'); g.clearRect(0, 0, 64, 76); g.drawImage(S.badgeImg, 0, 0, 64, 76); }

// ================= Görüntü kaynağı =================
const Source = {
  mode: 'demo', video: null, stream: null, files: [], idx: 0, img: null, fvideo: null,
  init() {
    this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true;
    this.fvideo = document.createElement('video'); this.fvideo.muted = true; this.fvideo.playsInline = true; this.fvideo.loop = true;
    [this.video, this.fvideo].forEach(v => { v.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0'; document.body.appendChild(v); });
  },
  setMode(m) {
    this.mode = m;
    $$('#srcSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    $$('.src-ctl').forEach(c => c.classList.toggle('hidden', c.dataset.mode !== m));
    if (m !== 'camera') this.stopCamera();
    if (m !== 'file') this.fvideo.pause(); else if (this.fvideo.src && this.files[this.idx]?.type.startsWith('video')) this.fvideo.play();
    S.tracker.reset(); S.tracks = [];
    $('#chipSource').textContent = 'Kaynak: ' + { camera: 'Kamera', file: 'Dosya', demo: 'Demo' }[m];
    if (m !== 'demo') ensureModel();
    updateMsg();
  },
  async startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Kamera erişimi yok. Uygulamayı http://localhost:8000 adresinden açın.'); return; }
    try {
      const id = $('#camSelect').value;
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: id ? { exact: id } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      this.video.srcObject = this.stream; await this.video.play();
      $('#btnCam').textContent = 'Kamerayı durdur';
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const sel = $('#camSelect'), cur = sel.value;
      sel.innerHTML = '<option value="">Varsayılan kamera</option>' + devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Kamera ' + (i + 1))}</option>`).join('');
      sel.value = cur;
    } catch (e) { toast('Kamera açılamadı: ' + e.message); }
    updateMsg();
  },
  stopCamera() { if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; } this.video.srcObject = null; $('#btnCam').textContent = 'Kamerayı başlat'; },
  showFile(i) {
    if (!this.files.length) return; this.idx = (i + this.files.length) % this.files.length;
    const f = this.files[this.idx]; $('#fileName').textContent = `${this.idx + 1}/${this.files.length} · ${f.name}`;
    S.tracker.reset(); S.tracks = [];
    const url = URL.createObjectURL(f);
    if (f.type.startsWith('video')) { this.img = null; this.fvideo.src = url; this.fvideo.play(); }
    else { this.fvideo.pause(); const im = new Image(); im.onload = () => { this.img = im; updateMsg(); }; im.src = url; }
    updateMsg();
  },
  frame() {
    if (this.mode === 'camera') { const v = this.video; return v.readyState >= 2 && v.videoWidth ? { src: v, w: v.videoWidth, h: v.videoHeight } : null; }
    if (this.mode === 'file') {
      const f = this.files[this.idx]; if (!f) return null;
      if (f.type.startsWith('video')) { const v = this.fvideo; return v.readyState >= 2 && v.videoWidth ? { src: v, w: v.videoWidth, h: v.videoHeight } : null; }
      return this.img ? { src: this.img, w: this.img.naturalWidth, h: this.img.naturalHeight } : null;
    }
    return { src: Demo.scene.canvas, w: Demo.W, h: Demo.H };
  },
};

function updateMsg() {
  const m = $('#previewMsg'); let txt = '';
  if (Source.mode === 'camera' && !Source.stream) txt = 'Kamera kapalı. <b>Kamerayı başlat</b> düğmesine basın.<br><small>Raspberry Pi kamera modülü veya USB kamera kullanılabilir. Görüntü hiçbir yere kaydedilmez.</small>';
  if (Source.mode === 'file' && !Source.files.length) txt = 'Test için görsel veya video dosyası seçin.<br><small>Dosyalar yalnızca bu tarayıcıda açılır, yüklenmez.</small>';
  if (Source.mode !== 'demo' && !Emotion.ready && !txt) txt = Emotion.error ? esc(Emotion.error) : '';
  m.innerHTML = txt; m.classList.toggle('hidden', !txt);
}
async function ensureModel() {
  if (Emotion.ready) return;
  $('#chipModel').textContent = 'Yüz modeli: yükleniyor…'; $('#chipModel').className = 'chip warn';
  const ok = await Emotion.load(S.set.inputSize);
  $('#chipModel').textContent = ok ? 'Yüz modeli: hazır (yerel)' : 'Yüz modeli: yüklenemedi';
  $('#chipModel').className = 'chip ' + (ok ? 'ok' : 'warn');
  updateMsg();
}

// ================= İşlem hattı =================
function summarizeU(t) {
  const win = t.u.slice(-S.set.uWin); if (!win.length) return null;
  const cnt = {}; win.forEach(x => { cnt[x.cls] = (cnt[x.cls] || 0) + 1; });
  const cls = Object.keys(cnt).reduce((a, b) => (cnt[a] >= cnt[b] ? a : b));
  const share = cnt[cls] / win.length;
  const rc = {}; win.forEach(x => x.reasons.forEach(r => { rc[r] = (rc[r] || 0) + 1; }));
  const reasons = Object.keys(rc).filter(r => rc[r] / win.length >= 0.4);
  if (win.length >= 4 && share < 0.6) reasons.push('Ardışık kararlar tutarsız');
  const avg = k => win.reduce((a, x) => a + x[k], 0) / win.length;
  const last = win[win.length - 1];
  return { cls, share, reasons, review: reasons.length > 0, n: win.length, cov: avg('cov'), badge: avg('badge'), dE: avg('dE'), bright: avg('bright'), dom: last.dom };
}

function analyzeTrack(t, fr, cfg) {
  const torso = Vision.torsoFromFace(t.box, fr.w, fr.h);
  const a = Vision.analyze(fr.src, fr.w, fr.h, torso, cfg, S.badgeImg);
  if (a) {
    const d = Vision.decide(a, cfg);
    t.u.push({ cls: d.cls, reasons: d.reasons, cov: a.coverage, badge: a.badge.score, dE: a.dEmed, bright: a.brightness, dom: a.dom });
    if (t.u.length > 60) t.u.shift();
    t.data = { torso, badgeBox: a.badge.box, badgeRegion: Vision.badgeRegion(torso) };
  }
  if (S.set.emo.enabled && t.det.expr) { t.e.push(t.det.expr); if (t.e.length > S.set.emo.window) t.e.splice(0, t.e.length - S.set.emo.window); }
  if (t.det.truth) t.truth = t.det.truth;
  t.U = summarizeU(t);
  t.E = S.set.emo.enabled ? Emotion.summarize(t.e, S.set.emo) : null;
}

async function processFrame() {
  const fr = Source.frame(); if (!fr) { S.tracks = []; return; }
  S.frameW = fr.w; S.frameH = fr.h;
  const t0 = performance.now();
  let dets = [];
  if (Source.mode === 'demo') dets = Demo.scene.faces();
  else if (Emotion.ready) dets = await Emotion.detect(fr.src, S.set.emo.enabled);
  const t1 = performance.now();
  const tracks = S.tracker.update(dets), cfg = vcfg();
  for (const t of tracks) {
    if (t.lost > 0) continue;
    analyzeTrack(t, fr, cfg);
    if (t.E && t.E.signal && !t.signaled) {
      t.signaled = true;
      S.signals.unshift({ id: 'K-' + String(t.id).padStart(2, '0'), t: Date.now(), tension: t.E.tension, ratio: t.E.ratio, n: t.E.n });
      renderSignals();
    }
  }
  const t2 = performance.now();
  for (const f of S.tracker.takeFinished()) countFinished(f);
  S.tracks = tracks;
  S.perf.push({ t: performance.now(), ms: t2 - t0, det: t1 - t0, uni: t2 - t1 });
  if (S.perf.length > 400) S.perf.splice(0, 100);
}
function countFinished(t) {
  if (!t.U || t.U.n < 3) return;
  const s = S.session; s.total++;
  if (t.U.review) s.kontrol++; else if (t.U.cls === 'uygun') s.uygun++; else s.uygunsuz++;
  renderSession();
}

async function processLoop() {
  for (;;) {
    const t0 = performance.now();
    if (S.running && (S.page === 'canli' || S.page === 'kalibrasyon' || S.page === 'performans')) {
      try { await processFrame(); } catch (e) { console.error(e); }
    }
    const el = performance.now() - t0;
    await sleep(Math.max(4, 1000 / S.set.maxFps - el));
  }
}

// ================= Çizim =================
let lastTs = 0;
const pixC = Vision.canvas(12, 12);
function verdictOf(U) { if (!U) return { ad: 'Analiz ediliyor', renk: '#64748b' }; if (U.review) return { ad: 'İnsan kontrolü gerekli', renk: '#d97706' }; return UCLS[U.cls]; }
function draw(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000 || 0); lastTs = ts;
  const scanning = S.page === 'canli' || S.page === 'kalibrasyon';
  if (Source.mode === 'demo' && scanning && S.running) Demo.scene.step(dt);
  const fr = Source.frame(), cv = $('#preview');
  if (fr && scanning) {
    if (cv.width !== fr.w || cv.height !== fr.h) { cv.width = fr.w; cv.height = fr.h; }
    const g = cv.getContext('2d'); g.drawImage(fr.src, 0, 0, fr.w, fr.h);
    const lw = Math.max(1.5, fr.w / 300);
    for (const t of S.tracks) {
      if (t.lost > 3) continue;
      const b = t.box;
      if (S.set.blur) { // yüz bölgesini pikselleştir (önizleme)
        const ex = { x: b.x - b.w * 0.12, y: b.y - b.h * 0.2, w: b.w * 1.24, h: b.h * 1.35 };
        const pg = pixC.getContext('2d'); pg.clearRect(0, 0, 12, 12); pg.drawImage(fr.src, ex.x, ex.y, ex.w, ex.h, 0, 0, 12, 12);
        g.save(); g.imageSmoothingEnabled = false; g.drawImage(pixC, 0, 0, 12, 12, ex.x, ex.y, ex.w, ex.h); g.restore();
      }
      const v = verdictOf(t.U);
      g.lineWidth = lw; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeRect(b.x, b.y, b.w, b.h);
      const label = 'K-' + String(t.id).padStart(2, '0');
      g.font = `600 ${Math.round(lw * 7)}px system-ui`; const tw = g.measureText(label).width;
      g.fillStyle = 'rgba(15,23,42,.8)'; g.fillRect(b.x, b.y - lw * 10, tw + lw * 6, lw * 10); g.fillStyle = '#fff'; g.fillText(label, b.x + lw * 3, b.y - lw * 2.8);
      if (S.set.overlay && t.data && t.data.torso) {
        const r = t.data.torso;
        g.strokeStyle = v.renk; g.lineWidth = lw * 1.4; g.strokeRect(r.x, r.y, r.w, r.h);
        g.fillStyle = v.renk; const vt = v.ad; const vw = g.measureText(vt).width;
        g.fillRect(r.x, r.y, vw + lw * 8, lw * 11); g.fillStyle = '#fff'; g.fillText(vt, r.x + lw * 4, r.y + lw * 8);
        const br = t.data.badgeRegion; g.setLineDash([lw * 3, lw * 3]); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = lw; g.strokeRect(br.x, br.y, br.w, br.h); g.setLineDash([]);
        if (t.data.badgeBox && t.U && t.U.badge >= S.set.badgeThr) { const bb = t.data.badgeBox; g.strokeStyle = '#facc15'; g.lineWidth = lw * 1.3; g.strokeRect(bb.x, bb.y, bb.w, bb.h); }
      }
    }
  }
  requestAnimationFrame(draw);
}

// ================= Canlı ekran kartları =================
function emoRows(E) {
  return Emotion.LABELS.map(l => `<span>${l.ad}</span><i><em style="width:${Math.round((E ? E.avg[l.id] : 0) * 100)}%;background:${l.renk}"></em></i><span>${E ? Math.round(E.avg[l.id] * 100) + '%' : '—'}</span>`).join('');
}
function renderTracks() {
  const box = $('#trackCards'); const vis = S.tracks.filter(t => t.lost <= 3);
  if (!vis.length) { if (!box.querySelector('.empty')) box.innerHTML = '<p class="empty">Görüntüde kişi algılanmadı.</p>'; return; }
  box.querySelector('.empty')?.remove();
  const ids = new Set(vis.map(t => String(t.id)));
  $$('.tcard', box).forEach(c => { if (!ids.has(c.dataset.id)) c.remove(); });
  for (const t of vis) {
    let c = box.querySelector(`.tcard[data-id="${t.id}"]`);
    if (!c) {
      c = document.createElement('div'); c.className = 'tcard'; c.dataset.id = t.id;
      c.innerHTML = `<div class="top"><div class="tid">K-${String(t.id).padStart(2, '0')}<small class="tsub"></small></div><span class="verdict"></span></div>
        <div class="checks"><div class="ck-renk"><span>Renk (ΔE)</span><b></b></div><div class="ck-arma"><span>Arma skoru</span><b></b></div><div class="ck-but"><span>Bütünlük</span><b></b></div></div>
        <div class="reason hidden"></div>
        <div class="emo-wrap"><div class="emo"></div><div class="tension"><span class="tval"></span><span class="sigtag off">Sinyal yok</span></div></div>
        <div class="tfoot"><span class="swatches"></span><button class="btn small" data-obs="${t.id}">Gözlem kaydet</button></div>`;
      box.appendChild(c);
    }
    const U = t.U, v = verdictOf(U);
    c.style.borderLeftColor = v.renk;
    const vEl = c.querySelector('.verdict'); vEl.textContent = v.ad; vEl.style.background = v.renk;
    c.querySelector('.tsub').textContent = U ? `oylama ${U.n} kare · uyum %${Math.round(U.share * 100)}` : '';
    const set = (sel, pass, txt) => { const d = c.querySelector(sel); d.className = sel.slice(1) + ' ' + (pass ? 'pass' : 'fail'); d.querySelector('b').textContent = txt; };
    if (U) {
      set('.ck-renk', U.cov >= S.set.covLow, num(U.dE, 1));
      set('.ck-arma', U.badge >= S.set.badgeThr, num(U.badge, 2));
      set('.ck-but', U.cov >= S.set.covThr, '%' + Math.round(U.cov * 100));
      c.querySelector('.swatches').innerHTML = (U.dom || []).map(d => `<i style="background:${hexOfRgb(...d.rgb)}" title="%${Math.round(d.frac * 100)}"></i>`).join('');
    }
    const rs = c.querySelector('.reason'); rs.classList.toggle('hidden', !(U && U.review)); if (U && U.review) rs.textContent = 'Neden: ' + U.reasons.join(' · ');
    const ew = c.querySelector('.emo-wrap'); ew.classList.toggle('hidden', !S.set.emo.enabled);
    if (S.set.emo.enabled) {
      c.querySelector('.emo').innerHTML = emoRows(t.E);
      c.querySelector('.tval').innerHTML = t.E
        ? `Gerginlik göstergesi <b>%${Math.round(t.E.tension * 100)}</b> · eşik üstü ${Math.round(t.E.ratio * t.E.n)}/${t.E.n} kare${Source.mode === 'demo' ? ' <small class="muted">(simüle)</small>' : ''}<br><small class="muted" style="font-size:10px;line-height:1.3">${Emotion.BILGILENDIRME_UYARISI}</small>`
        : 'Yüz ifadesi bekleniyor';
      const sg = c.querySelector('.sigtag'); const on = t.E && t.E.signal; sg.className = 'sigtag' + (on ? '' : ' off'); sg.textContent = on ? 'PDR ön bilgi sinyali' : 'Sinyal yok';
    }
  }
}
function renderSignals() {
  const el = $('#signalList');
  if (!S.signals.length) return;
  el.innerHTML = S.signals.slice(0, 12).map(s => `<div class="sig"><span><b>${s.id}</b> · ${new Date(s.t).toLocaleTimeString('tr-TR')}</span><span>Gerginlik %${Math.round(s.tension * 100)} · ${Math.round(s.ratio * s.n)}/${s.n} kare</span></div>`).join('');
}
function renderSession() {
  const s = S.session;
  $('#sessionKpis').innerHTML = [['Geçen kişi', s.total], ['Uygun', s.uygun], ['Uygun değil', s.uygunsuz], ['İnsan kontrolü', s.kontrol]].map(([k, v]) => `<div class="kpi"><span>${k}</span><b>${v}</b></div>`).join('');
}

// ================= Performans =================
function perfStats(windowMs) {
  const now = performance.now(); const p = S.perf.filter(x => now - x.t <= windowMs);
  if (!p.length) return null;
  const avg = k => p.reduce((a, x) => a + x[k], 0) / p.length;
  const span = p.length > 1 ? (p[p.length - 1].t - p[0].t) / 1000 : 1;
  return { fps: p.length > 1 ? (p.length - 1) / span : 0, ms: avg('ms'), det: avg('det'), uni: avg('uni'), n: p.length };
}
function ramText() {
  if (S.sys && S.sys.ram_used_mb != null) return Math.round(S.sys.ram_used_mb) + ' MB';
  if (performance.memory) return Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB*';
  return '—';
}
function ramVal() { if (S.sys && S.sys.ram_used_mb != null) return S.sys.ram_used_mb; if (performance.memory) return performance.memory.usedJSHeapSize / 1048576; return null; }
function updatePerfStrip() {
  const st = perfStats(2000);
  $('#pFps').textContent = st ? num(st.fps, 1) : '—';
  $('#pMs').textContent = st ? Math.round(st.ms) + ' ms' : '—';
  $('#pRam').textContent = ramText();
  $('#pTemp').textContent = S.sys && S.sys.cpu_temp != null ? num(S.sys.cpu_temp, 1) + ' °C' : '—';
}
function perSecondSample() {
  const st = perfStats(1500);
  S.perfSec.push({ fps: st ? st.fps : 0, ms: st ? st.ms : null });
  if (S.perfSec.length > 60) S.perfSec.shift();
}
async function pollSystem() {
  if (location.protocol === 'file:') return;
  try { const r = await fetch('api/sistem', { cache: 'no-store' }); if (r.ok) { S.sys = await r.json(); $('#sysModel').textContent = S.sys.model || 'yerel cihaz'; } } catch (e) { S.sys = null; }
}
async function perfLogTick() {
  if (!S.logOn) return;
  const st = perfStats(5000); if (!st) return;
  S.set.perfCounter++; saveSettings();
  const e = { id: 'P-' + String(S.set.perfCounter).padStart(5, '0'), t: Date.now(), fps: st.fps, ms: st.ms, det: st.det, uni: st.uni, ram: ramVal(), temp: S.sys ? S.sys.cpu_temp : null, light: $('#logLight').value, dist: $('#logDist').value, input: Source.mode === 'demo' ? 'demo' : String(S.set.inputSize), mode: Source.mode };
  S.perfLog.push(e); await DB.put('performans', e);
  if (S.page === 'performans') renderPerf();
}
function renderPerf() {
  const st = perfStats(10000);
  const k = [['Ortalama FPS', st ? num(st.fps, 1) : '—', 'son 10 sn'], ['Toplam gecikme', st ? Math.round(st.ms) + ' ms' : '—', 'kare başına'], ['Yüz algılama + ifade', st ? Math.round(st.det) + ' ms' : '—', Source.mode === 'demo' ? 'demo: simüle' : 'model'], ['Üniforma analizi', st ? Math.round(st.uni) + ' ms' : '—', 'renk + arma'], ['RAM', ramText(), S.sys ? 'sistem' : 'JS yığını*'], ['CPU sıcaklığı', S.sys && S.sys.cpu_temp != null ? num(S.sys.cpu_temp, 1) + ' °C' : '—', S.sys ? 'sunucu.py' : 'yalnızca Pi sunucusuyla']];
  $('#perfKpis').innerHTML = k.map(([a, b, c]) => `<div class="kpi"><span>${a}</span><b>${b}</b><small>${c}</small></div>`).join('');
  Charts.lines($('#perfChart'), S.perfSec.map((_, i) => i - S.perfSec.length + 1), [{ name: 'FPS', color: '#0d9488', ys: S.perfSec.map(x => x.fps) }, { name: 'Gecikme (ms/10)', color: '#7048e8', ys: S.perfSec.map(x => (x.ms == null ? null : x.ms / 10)) }], { xLabel: 'saniye', fmt: v => Math.round(v) });
  if (st) { const mx = Math.max(st.ms, 1); $('#stageBars').innerHTML = [['Yüz algılama + ifade', st.det], ['Üniforma analizi', st.uni], ['Toplam', st.ms]].map(([a, v]) => `<div><span>${a}</span><i style="width:${Math.max(2, (v / mx) * 100)}%"></i><b>${Math.round(v)} ms</b></div>`).join(''); }
  $('#logCount').textContent = S.perfLog.length + ' günlük kaydı';
  const groups = Metrics.groupBy(S.perfLog, 'input', ['160', '224', '320', '416', 'demo']);
  const av = (a, k) => { const v = a.map(x => x[k]).filter(x => x != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
  $('#perfTable').innerHTML = groups.length ? `<table class="data"><thead><tr><th>Giriş boyutu</th><th>Kayıt</th><th>Ort. FPS</th><th>Ort. gecikme</th><th>Algılama</th><th>Üniforma</th><th>RAM (MB)</th><th>CPU °C</th></tr></thead><tbody>${groups.map(([g, a]) => `<tr><td>${g === 'demo' ? 'Demo' : g + '×' + g}</td><td>${a.length}</td><td>${num(av(a, 'fps'), 1)}</td><td>${num(av(a, 'ms'), 0)} ms</td><td>${num(av(a, 'det'), 0)} ms</td><td>${num(av(a, 'uni'), 0)} ms</td><td>${num(av(a, 'ram'), 0)}</td><td>${num(av(a, 'temp'), 1)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Henüz günlük kaydı yok. “Günlüğü kaydet” anahtarını açın; farklı model giriş boyutlarında ölçüm alarak FPS – doğruluk dengesini karşılaştırın.</p>';
}

// ================= Gözlem kaydı =================
let obsTrack = null;
function openObs(id) {
  const t = S.tracks.find(x => String(x.id) === String(id)); if (!t || !t.U) { toast('Bu kişi için henüz yeterli analiz yok.'); return; }
  obsTrack = { id: 'K-' + String(t.id).padStart(2, '0'), U: { ...t.U }, E: t.E ? { ...t.E } : null, truth: t.truth };
  $('#obsTrack').textContent = obsTrack.id;
  const v = verdictOf(t.U);
  $('#obsSys').innerHTML = `<b>Sistem kararı:</b> ${esc(v.ad)}${t.U.review ? ' (sınıf önerisi: ' + UCLS[t.U.cls].ad + ')' : ''} · kapsama %${Math.round(t.U.cov * 100)} · arma ${num(t.U.badge, 2)}<br><b>Duygu ön tarama:</b> ${t.E ? (t.E.signal ? 'Destek sinyali var' : 'Sinyal yok') + ' · gerginlik %' + Math.round(t.E.tension * 100) : 'modül kapalı / yüz yok'}<br><small class="muted">⚠️ Duygu verisi yalnızca uzman ön bilgisi amacıyla kaydedilmektedir.</small>`;
  $('#obsU').innerHTML = Vision.CLASSES.map(c => `<option value="${c.id}">${c.ad}</option>`).join('');
  $('#obsL').innerHTML = S.set.lights.map(l => `<option>${esc(l)}</option>`).join('');
  $('#obsD').innerHTML = S.set.dists.map(l => `<option>${esc(l)}</option>`).join('');
  if (Source.mode === 'demo') {
    if (t.truth) { $('#obsU').value = t.truth.uniform; $('#obsE').value = t.truth.mood; }
    $('#obsL').selectedIndex = DEMO_LIGHT_IX[Demo.scene.cfg.light] ?? 0; $('#obsD').selectedIndex = Demo.scene.cfg.dist;
  }
  $('#obsNote').value = '';
  $('#obsModal').classList.remove('hidden');
}
function makeRecord(o) {
  /* Benzersiz kayıt ID'si: sayaç (çakışma güvencesi için) + zaman damgası + rastgele son ek.
   * Böylece sayaç sıfırlansa veya eş zamanlı kayıt olsa bile ID çakışması yaşanmaz. */
  S.set.recCounter++; saveSettings();
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  const id = 'G-' + String(S.set.recCounter).padStart(6, '0') + '-' + ts + rnd;
  return Object.assign({ id, t: Date.now() }, o);
}
async function saveObs() {
  const o = obsTrack; if (!o) return;
  const r = makeRecord({
    src: 'canli', mode: Source.mode, track: o.id, sysU: o.U.cls, sysReview: o.U.review, reasons: o.U.reasons, share: o.U.share, cov: o.U.cov, badge: o.U.badge, dE: o.U.dE, bright: o.U.bright,
    sysSig: o.E ? !!o.E.signal : null, tension: o.E ? o.E.tension : null, ratio: o.E ? o.E.ratio : null,
    obsU: $('#obsU').value, obsE: $('#obsE').value, light: $('#obsL').value, dist: $('#obsD').value, note: $('#obsNote').value.trim(),
  });
  S.records.push(r); await DB.put('gozlem', r);
  $('#obsModal').classList.add('hidden'); toast(r.id + ' kaydedildi.');
}

// ================= Demo deneyi =================
async function runDemoExperiment() {
  const btn = $('#btnDemoExp'); btn.disabled = true; const pr = $('#expProgress'); pr.classList.remove('hidden');
  const cv = Vision.canvas(Demo.W, Demo.H), cfg = vcfg(), R = Demo.rng(2027);
  const trials = []; Demo.OUTFITS.forEach(o => Demo.LIGHTS.forEach((l, li) => [0, 1, 2].forEach(d => [0, 1, 2].forEach(rep => trials.push({ o, l, li, d, rep })))));
  const recs = []; const frames = 8;
  for (let i = 0; i < trials.length; i++) {
    const tr = trials[i];
    const person = { outfit: tr.o, mood: R() < 0.35 ? 'gergin' : 'sakin', variant: Math.floor(R() * 5), seed: Math.floor(R() * 1e6), x: 320, dist: tr.d, turn: tr.rep === 2, tilt: 0 };
    const tk = new Tracker.Tracker({ minHits: 1 });
    let t = null;
    for (let f = 0; f < frames; f++) {
      person.x = 320 + Math.sin(f) * 6; person.tilt = Math.sin(f * 1.3) * 0.015;
      Demo.render(cv, [person], tr.l, person.seed + f * 31);
      const fc = person._face;
      const dets = [{ box: { ...fc }, score: 0.9, expr: Demo.simExpr(person.mood, R), truth: { uniform: person.outfit, mood: person.mood } }];
      const ts = tk.update(dets); t = ts[0];
      if (t) analyzeTrack(t, { src: cv, w: Demo.W, h: Demo.H }, cfg);
    }
    if (t && t.U) recs.push(makeRecord({
      src: 'deney', mode: 'demo', track: 'D-' + String(i + 1).padStart(3, '0'), sysU: t.U.cls, sysReview: t.U.review, reasons: t.U.reasons, share: t.U.share, cov: t.U.cov, badge: t.U.badge, dE: t.U.dE, bright: t.U.bright,
      sysSig: t.E ? !!t.E.signal : null, tension: t.E ? t.E.tension : null, ratio: t.E ? t.E.ratio : null,
      obsU: person.outfit, obsE: person.mood, light: S.set.lights[tr.li] || tr.l, dist: S.set.dists[tr.d] || String(tr.d + 1) + ' m', note: 'Sentetik manken (demo)',
    }));
    pr.firstElementChild.style.width = Math.round(((i + 1) / trials.length) * 100) + '%';
    if (i % 3 === 2) await sleep(0);
  }
  const old = S.records.filter(r => r.src === 'deney').map(r => r.id);
  await DB.delMany('gozlem', old); S.records = S.records.filter(r => r.src !== 'deney').concat(recs); await DB.putMany('gozlem', recs);
  btn.disabled = false; setTimeout(() => pr.classList.add('hidden'), 600);
  toast(`${recs.length} deney kaydı oluşturuldu.`);
  $('#fSource').value = 'deney'; renderAnalysis();
}

// ================= Analiz =================
function filteredRecords(prefix) {
  const src = $('#' + prefix + 'Source').value;
  return S.records.filter(r => (!src || r.src === src));
}
function fillCondFilters() {
  const lights = [...new Set([...S.set.lights, ...S.records.map(r => r.light)])], dists = [...new Set([...S.set.dists, ...S.records.map(r => r.dist)])];
  const fl = $('#fLight'), fd = $('#fDist'), a = fl.value, b = fd.value;
  fl.innerHTML = '<option value="">Tümü</option>' + lights.map(l => `<option>${esc(l)}</option>`).join(''); fl.value = a;
  fd.innerHTML = '<option value="">Tümü</option>' + dists.map(l => `<option>${esc(l)}</option>`).join(''); fd.value = b;
}
function kpi(label, val, sub) { return `<div class="kpi"><span>${label}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`; }
function renderAnalysis() {
  fillCondFilters();
  const L = $('#fLight').value, D = $('#fDist').value;
  const recs = filteredRecords('f').filter(r => (!L || r.light === L) && (!D || r.dist === D));
  $('#analysisEmpty').classList.toggle('hidden', recs.length > 0); $('#analysisBody').classList.toggle('hidden', !recs.length);
  if (!recs.length) return;
  const ids = Vision.CLASSES.map(c => c.id), names = Vision.CLASSES.map(c => c.ad);
  const cm = Metrics.confusion(recs.map(r => ({ t: r.obsU, p: r.sysU })), ids);
  const pc = Metrics.perClass(cm.m, ids), kap = Metrics.kappa(cm.m);
  const auto = recs.filter(r => !r.sysReview), autoOk = auto.filter(r => r.sysU === r.obsU).length;
  const wrong = recs.filter(r => r.sysU !== r.obsU), caught = wrong.filter(r => r.sysReview).length;
  const okR = recs.filter(r => r.sysU === r.obsU), needless = okR.filter(r => r.sysReview).length;
  const obsOk = recs.filter(r => r.obsU === 'uygun'), falseAlarm = obsOk.filter(r => r.sysU !== 'uygun' && !r.sysReview).length;
  $('#uKpis').innerHTML = kpi('Kayıt', recs.length, 'gözlem–sistem eşleşmesi') + kpi('Doğruluk', pct(pc.acc), 'tüm kararlar') + kpi('Makro F1', num(pc.macro.f1), 'K: ' + num(pc.macro.prec) + ' · D: ' + num(pc.macro.rec))
    + kpi("Cohen's Kappa", num(kap), Metrics.kappaLabel(kap)) + kpi('İnsan kontrolü oranı', pct(recs.length ? (recs.length - auto.length) / recs.length : null), 'belirsiz kararlar') + kpi('Hatalı uyarı', pct(obsOk.length ? falseAlarm / obsOk.length : null), 'uygun iken “uygun değil”');
  Charts.matrix($('#uCm'), cm.m, names, { rowTitle: 'Öğretmen', colTitle: 'Sistem' });
  $('#uClass').innerHTML = `<table class="data"><thead><tr><th>Sınıf</th><th>Destek</th><th>Kesinlik</th><th>Duyarlılık</th><th>F1</th></tr></thead><tbody>${pc.rows.map((r, i) => `<tr><td><span class="tag" style="background:${Vision.CLASSES[i].renk}">${names[i]}</span></td><td>${r.support}</td><td>${num(r.prec)}</td><td>${num(r.rec)}</td><td><b>${num(r.f1)}</b></td></tr>`).join('')}<tr><td><b>Makro ortalama</b></td><td>${pc.n}</td><td>${num(pc.macro.prec)}</td><td>${num(pc.macro.rec)}</td><td><b>${num(pc.macro.f1)}</b></td></tr></tbody></table>`;
  const condItems = key => Metrics.groupBy(recs, key, key === 'light' ? S.set.lights : S.set.dists).map(([k, a]) => ({ label: k, n: a.length, values: [a.filter(r => r.sysU === r.obsU).length / a.length, a.filter(r => r.sysReview).length / a.length] }));
  const ser = [{ name: 'Doğruluk', color: '#0d9488' }, { name: 'İnsan kontrolü oranı', color: '#f59e0b' }];
  Charts.bars($('#uLight'), condItems('light'), ser); Charts.bars($('#uDist'), condItems('dist'), ser);
  $('#uReview').innerHTML = `<div class="kpis four">${kpi('Otomatik karar doğruluğu', pct(auto.length ? autoOk / auto.length : null), auto.length + ' kayıt')}${kpi('Hataların yakalanma oranı', pct(wrong.length ? caught / wrong.length : null), caught + '/' + wrong.length + ' hata yönlendirildi')}${kpi('Gereksiz yönlendirme', pct(okR.length ? needless / okR.length : null), 'doğru iken kontrol')}${kpi('İnsan kontrolü sonrası', pct(recs.length ? (autoOk + (recs.length - auto.length)) / recs.length : null), 'kontrolde düzeltildiği varsayımıyla')}</div><p class="muted small">Sistem belirsiz kaldığında karar vermeyip insana yönlendirir. Hataların yakalanma oranı, yanlış sınıflandırmaların ne kadarının otomatik karar olarak uygulanmadan durdurulduğunu gösterir.</p>`;
  const conf = {}; wrong.forEach(r => { const k = r.obsU + '→' + r.sysU; conf[k] = (conf[k] || 0) + 1; });
  const top = Object.entries(conf).sort((a, b) => b[1] - a[1]).slice(0, 6);
  $('#uErrors').innerHTML = `<h4 style="font-size:13px;margin-bottom:6px">En sık karışıklıklar</h4>` + (top.length ? `<table class="data"><thead><tr><th>Gözlem</th><th>Sistem</th><th>Sayı</th><th>Yönlendirilen</th></tr></thead><tbody>${top.map(([k, v]) => { const [a, b] = k.split('→'); const rv = wrong.filter(r => r.obsU === a && r.sysU === b && r.sysReview).length; return `<tr><td>${UCLS[a].ad}</td><td>${UCLS[b].ad}</td><td>${v}</td><td>${rv}</td></tr>`; }).join('')}</tbody></table>` : '<p class="empty">Uyuşmazlık yok.</p>');
  // Duygu
  const er = recs.filter(r => r.sysSig != null && (r.obsE === 'sakin' || r.obsE === 'gergin'));
  const ecm = Metrics.confusion(er.map(r => ({ t: r.obsE, p: r.sysSig ? 'gergin' : 'sakin' })), ['sakin', 'gergin']);
  const tp = ecm.m[1][1], fp = ecm.m[0][1], fn = ecm.m[1][0], tn = ecm.m[0][0];
  const ek = Metrics.kappa(ecm.m);
  $('#eKpis').innerHTML = kpi('Değerlendirilen', er.length, (recs.filter(r => r.obsE === 'belirsiz').length) + ' “emin değilim” hariç') + kpi('Uyum (doğruluk)', pct(er.length ? (tp + tn) / er.length : null)) + kpi('Kesinlik', num(tp + fp ? tp / (tp + fp) : null), 'sinyallerin isabeti') + kpi('Duyarlılık', num(tp + fn ? tp / (tp + fn) : null), 'gözlenen gerginliği yakalama') + kpi("Cohen's Kappa", num(ek), Metrics.kappaLabel(ek)) + kpi('Hatalı uyarı oranı', pct(fp + tn ? fp / (fp + tn) : null), 'sakin iken sinyal');
  Charts.matrix($('#eCm'), ecm.m, ['Sakin', 'Gergin'], { rowTitle: 'PDR', colTitle: 'Sinyal' });
  const eItems = Metrics.groupBy(er, 'light', S.set.lights).map(([k, a]) => { const calm = a.filter(r => r.obsE === 'sakin'); const g = a.filter(r => r.obsE === 'gergin'); return { label: k, n: a.length, values: [a.filter(r => (r.obsE === 'gergin') === !!r.sysSig).length / a.length, calm.length ? calm.filter(r => r.sysSig).length / calm.length : null] }; });
  Charts.bars($('#eCond'), eItems, [{ name: 'Uyum', color: '#0d9488' }, { name: 'Hatalı uyarı', color: '#ef4444' }]);
}

// ================= Kayıtlar =================
function renderRecords() {
  let recs = filteredRecords('r');
  if ($('#rOnlyErr').checked) recs = recs.filter(r => r.sysU !== r.obsU || (r.sysSig != null && (r.obsE === 'gergin') !== r.sysSig && r.obsE !== 'belirsiz'));
  if ($('#rOnlyRev').checked) recs = recs.filter(r => r.sysReview);
  recs = recs.slice().sort((a, b) => b.t - a.t);
  $('#rCount').textContent = recs.length + ' kayıt';
  const eAd = { sakin: 'Gerginlik yok', gergin: 'Gergin', belirsiz: 'Emin değil' };
  $('#recTable').innerHTML = `<thead><tr><th>Kayıt</th><th>Zaman</th><th>Kaynak</th><th>Takip</th><th>Sistem (üniforma)</th><th>Karar</th><th>Öğretmen</th><th>Uyum</th><th>Sinyal</th><th>PDR</th><th>Işık</th><th>Mesafe</th><th>Kapsama</th><th>Arma</th><th>Gerginlik</th><th>Not</th><th></th></tr></thead><tbody>` +
    recs.slice(0, 500).map(r => `<tr><td>${r.id}</td><td>${fmtTime(r.t)}</td><td>${r.src === 'deney' ? 'Demo deney' : 'Canlı (' + r.mode + ')'}</td><td>${esc(r.track)}</td><td><span class="tag" style="background:${UCLS[r.sysU].renk}">${UCLS[r.sysU].ad}</span></td><td>${r.sysReview ? '<span class="tag" style="background:#d97706">İnsan kontrolü</span>' : '<span class="tag light">Otomatik</span>'}</td><td>${UCLS[r.obsU].ad}</td><td class="${r.sysU === r.obsU ? 'yes' : 'no'}">${r.sysU === r.obsU ? '✓' : '✕'}</td><td>${r.sysSig == null ? '—' : r.sysSig ? 'Var' : 'Yok'}</td><td>${eAd[r.obsE] || '—'}</td><td>${esc(r.light)}</td><td>${esc(r.dist)}</td><td>%${Math.round(r.cov * 100)}</td><td>${num(r.badge)}</td><td>${r.tension == null ? '—' : '%' + Math.round(r.tension * 100)}</td><td>${esc(r.note || '')}</td><td><button class="btn ghost small" data-del="${r.id}">Sil</button></td></tr>`).join('') + '</tbody>';
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function csvOf(rows) { return '﻿' + rows.map(r => r.map(v => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n'); }
function exportCsv() {
  const head = ['Kayıt', 'Zaman', 'Kaynak', 'Takip no', 'Sistem üniforma sınıfı', 'İnsan kontrolü', 'Gerekçe', 'Oylama uyumu', 'Kapsama', 'Arma skoru', 'Renk farkı (ΔE)', 'Parlaklık', 'Öğretmen gözlemi', 'Üniforma uyumu', 'Destek sinyali', 'Gerginlik', 'PDR gözlemi', 'Işık', 'Mesafe', 'Not'];
  const rows = S.records.slice().sort((a, b) => a.t - b.t).map(r => [r.id, fmtTime(r.t), r.src === 'deney' ? 'Demo deney' : 'Canlı ' + r.mode, r.track, UCLS[r.sysU].ad, r.sysReview ? 'Evet' : 'Hayır', (r.reasons || []).join(', '), num(r.share), num(r.cov, 3), num(r.badge, 3), num(r.dE, 1), num(r.bright, 3), UCLS[r.obsU].ad, r.sysU === r.obsU ? 'Uyumlu' : 'Uyumsuz', r.sysSig == null ? '' : r.sysSig ? 'Var' : 'Yok', r.tension == null ? '' : num(r.tension, 3), r.obsE, r.light, r.dist, r.note]);
  download('ucgoz_gozlem_kayitlari.csv', csvOf([head, ...rows]), 'text/csv;charset=utf-8');
}

// ================= Kalibrasyon =================
function biggestTrack() { return S.tracks.filter(t => t.lost === 0).sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0]; }
function captureRefColor() {
  const fr = Source.frame(); if (!fr) { toast('Görüntü yok.'); return; }
  const t = biggestTrack();
  const torso = t ? Vision.torsoFromFace(t.box, fr.w, fr.h) : { x: fr.w * 0.35, y: fr.h * 0.45, w: fr.w * 0.3, h: fr.h * 0.4 };
  // ceketin görüntüde sol paneli (gömlek ve arma dışı bölge)
  const box = t ? { x: torso.x + torso.w * 0.08, y: torso.y + torso.h * 0.2, w: torso.w * 0.26, h: torso.h * 0.6 } : torso;
  const cr = Vision.crop(fr.src, fr.w, fr.h, box, 24, 40); if (!cr) { toast('Bölge alınamadı.'); return; }
  const px = cr.c.getContext('2d').getImageData(0, 0, 24, 40).data; const n = 24 * 40;
  const lg = Vision.lightGain(px, n); const labs = [];
  for (let i = 0; i < n; i++) labs.push(Vision.rgb2lab(Math.min(1, lg.gain * px[i * 4] / 255), Math.min(1, lg.gain * px[i * 4 + 1] / 255), Math.min(1, lg.gain * px[i * 4 + 2] / 255)));
  const med = k => labs.map(l => l[k]).sort((a, b) => a - b)[Math.floor(n / 2)];
  const hex = Vision.lab2hex(med(0), med(1), med(2));
  S.set.refs.push({ hex, lab: Vision.hex2lab(hex) }); saveSettings(); renderCal(); toast('Referans renk eklendi: ' + hex);
}
function captureBadge() {
  const fr = Source.frame(), t = biggestTrack(); if (!fr || !t) { toast('Önce görüntüde bir kişi algılanmalı.'); return; }
  const torso = Vision.torsoFromFace(t.box, fr.w, fr.h);
  const box = { x: torso.x + torso.w * 0.69, y: torso.y + torso.h * 0.16, w: torso.w * 0.2, h: torso.h * 0.19 };
  const cr = Vision.crop(fr.src, fr.w, fr.h, box, 64, 76); if (!cr) return;
  S.set.badgeImg = cr.c.toDataURL('image/png'); saveSettings(); setBadgeFromDataUrl(S.set.badgeImg); toast('Arma referansı güncellendi. Önizlemeyi kontrol edin.');
}
function renderCal() {
  $('#refList').innerHTML = S.set.refs.map((r, i) => `<div class="ref"><i style="background:${r.hex}"></i><span>${r.hex}<br><small class="muted">L ${num(r.lab[0], 0)} · a ${num(r.lab[1], 0)} · b ${num(r.lab[2], 0)}</small></span><button data-delref="${i}" title="Sil">✕</button></div>`).join('') || '<p class="empty">Referans renk yok – en az bir renk ekleyin.</p>';
  const map = [['sTol', 'tol', v => v], ['sCov', 'covThr', v => '%' + Math.round(v * 100)], ['sCovLow', 'covLow', v => '%' + Math.round(v * 100)], ['sBadge', 'badgeThr', v => num(+v)], ['sMargin', 'margin', v => num(+v)], ['sMinLight', 'minLight', v => num(+v)], ['sUWin', 'uWin', v => v]];
  map.forEach(([id, k, f]) => { $('#' + id).value = S.set[k]; $('#v' + id.slice(1)).textContent = f(S.set[k]); });
  drawBadgePreview();
}
function renderCalLive() {
  const t = biggestTrack(), U = t && t.U;
  $('#calLive').innerHTML = kpi('Kapsama', U ? '%' + Math.round(U.cov * 100) : '—', 'eşik %' + Math.round(S.set.covThr * 100)) + kpi('Arma skoru', U ? num(U.badge) : '—', 'eşik ' + num(S.set.badgeThr)) + kpi('Parlaklık', U ? num(U.bright) : '—', 'en az ' + num(S.set.minLight)) + kpi('Karar', U ? verdictOf(U).ad : '—', U ? 'ΔE ' + num(U.dE, 1) : '');
}

// ================= Ayarlar =================
function renderSettings() {
  $('#setEmo').checked = S.set.emo.enabled; $('#setBlur').checked = S.set.blur; $('#setOverlay').checked = S.set.overlay;
  $('#setInput').value = String(S.set.inputSize); $('#setMaxFps').value = String(S.set.maxFps);
  [['sEThr', 'thr', v => num(+v)], ['sEWin', 'window', v => v], ['sESus', 'sustain', v => '%' + Math.round(v * 100)]].forEach(([id, k, f]) => { $('#' + id).value = S.set.emo[k]; $('#v' + id.slice(1)).textContent = f(S.set.emo[k]); });
  $('#setLights').value = S.set.lights.join('\n'); $('#setDists').value = S.set.dists.join('\n');
}
function fillLogSelects() {
  $('#logLight').innerHTML = S.set.lights.map(l => `<option>${esc(l)}</option>`).join('');
  $('#logDist').innerHTML = S.set.dists.map(l => `<option>${esc(l)}</option>`).join('');
  $('#logInput').value = String(S.set.inputSize);
}

// ================= Sayfa geçişi =================
const PAGES = {
  canli: ['Canlı Tarama', 'Kamera görüntüsü uç cihazda işlenir; ham görüntü saklanmaz.'],
  kalibrasyon: ['Kalibrasyon', 'Okulun üniforma rengi ve arması referans olarak tanımlanır, eşikler ayarlanır.'],
  analiz: ['Uyum Analizi', 'Sistem kararları ile nöbetçi öğretmen ve PDR uzmanı gözlemlerinin karşılaştırılması.'],
  performans: ['Performans', 'Uç cihazda kare hızı, gecikme, bellek ve işlemci sıcaklığı ölçümleri.'],
  kayitlar: ['Anonim Kayıtlar', 'Görüntü veya kişisel bilgi içermeyen gözlem–sistem eşleşme kayıtları.'],
  ayarlar: ['Ayarlar ve Gizlilik', 'Modül, kamera, deney koşulu ve veri yönetimi ayarları.'],
};
function setPage(p) {
  if (!PAGES[p]) p = 'canli';
  S.page = p;
  $$('#nav button').forEach(b => b.classList.toggle('active', b.dataset.page === p));
  $$('.page').forEach(s => s.classList.toggle('active', s.id === 'page-' + p));
  $('#pageTitle').textContent = PAGES[p][0]; $('#pageSub').textContent = PAGES[p][1];
  const slot = $(`.source-slot[data-for="${p}"]`); (slot || $('#panelPark')).appendChild($('#sourcePanel'));
  if (p === 'analiz') renderAnalysis();
  if (p === 'kayitlar') renderRecords();
  if (p === 'kalibrasyon') renderCal();
  if (p === 'ayarlar') renderSettings();
  if (p === 'performans') { fillLogSelects(); renderPerf(); }
  if (location.hash !== '#' + p) history.replaceState(null, '', '#' + p);
}

// ================= Olaylar =================
function bind() {
  $('#nav').addEventListener('click', e => { const b = e.target.closest('button[data-page]'); if (b) setPage(b.dataset.page); });
  $('#srcSeg').addEventListener('click', e => { const b = e.target.closest('button[data-mode]'); if (b) Source.setMode(b.dataset.mode); });
  $('#btnCam').onclick = () => (Source.stream ? (Source.stopCamera(), updateMsg()) : Source.startCamera());
  $('#camSelect').onchange = () => { if (Source.stream) { Source.stopCamera(); Source.startCamera(); } };
  $('#fileInput').onchange = e => { Source.files = [...e.target.files]; Source.showFile(0); };
  $('#filePrev').onclick = () => Source.showFile(Source.idx - 1); $('#fileNext').onclick = () => Source.showFile(Source.idx + 1);
  const dc = Demo.scene.cfg;
  $('#dOutfit').onchange = e => { dc.outfit = e.target.value; Demo.scene.leaveNow(); };
  $('#dMood').onchange = e => { dc.mood = e.target.value; Demo.scene.leaveNow(); };
  $('#dLight').onchange = e => { dc.light = e.target.value; };
  $('#dDist').onchange = e => { dc.dist = +e.target.value; };
  $('#dNext').onclick = () => Demo.scene.leaveNow();
  $('#runToggle').onchange = e => { S.running = e.target.checked; };
  $('#btnResetSession').onclick = () => { S.session = { total: 0, uygun: 0, uygunsuz: 0, kontrol: 0 }; S.signals = []; $('#signalList').innerHTML = '<p class="empty">Henüz destek sinyali yok.</p>'; renderSession(); };
  $('#trackCards').addEventListener('click', e => { const b = e.target.closest('[data-obs]'); if (b) openObs(b.dataset.obs); });
  $('#obsClose').onclick = $('#obsCancel').onclick = () => $('#obsModal').classList.add('hidden');
  $('#obsSave').onclick = saveObs;
  // kalibrasyon
  $('#btnRefCapture').onclick = captureRefColor;
  $('#refPicker').onchange = e => { S.set.refs.push({ hex: e.target.value, lab: Vision.hex2lab(e.target.value) }); saveSettings(); renderCal(); };
  $('#refList').addEventListener('click', e => { const b = e.target.closest('[data-delref]'); if (b) { S.set.refs.splice(+b.dataset.delref, 1); saveSettings(); renderCal(); } });
  [['sTol', 'tol'], ['sCov', 'covThr'], ['sCovLow', 'covLow'], ['sBadge', 'badgeThr'], ['sMargin', 'margin'], ['sMinLight', 'minLight'], ['sUWin', 'uWin']].forEach(([id, k]) => { $('#' + id).oninput = e => { S.set[k] = +e.target.value; saveSettings(); renderCal(); }; });
  $('#btnBadgeCapture').onclick = captureBadge;
  $('#badgeFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const c = Vision.canvas(64, 76); c.getContext('2d').drawImage(im, 0, 0, 64, 76); S.set.badgeImg = c.toDataURL('image/png'); saveSettings(); setBadgeFromDataUrl(S.set.badgeImg); toast('Arma görseli yüklendi.'); }; im.src = rd.result; }; rd.readAsDataURL(f); };
  $('#btnBadgeDefault').onclick = () => { S.set.badgeImg = null; saveSettings(); setBadgeFromDataUrl(null); };
  // analiz
  ['fSource', 'fLight', 'fDist'].forEach(id => { $('#' + id).onchange = renderAnalysis; });
  $('#btnDemoExp').onclick = runDemoExperiment;
  // kayıtlar
  ['rSource', 'rOnlyErr', 'rOnlyRev'].forEach(id => { $('#' + id).onchange = renderRecords; });
  $('#recTable').addEventListener('click', async e => { const b = e.target.closest('[data-del]'); if (!b) return; await DB.del('gozlem', b.dataset.del); S.records = S.records.filter(r => r.id !== b.dataset.del); renderRecords(); });
  $('#btnCsv').onclick = exportCsv;
  $('#btnJson').onclick = () => download('ucgoz_yedek.json', JSON.stringify({ surum: 1, ayarlar: JSON.parse(localStorage.getItem('ucgoz.ayar') || '{}'), gozlem: S.records, performans: S.perfLog }, null, 1), 'application/json');
  $('#jsonFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = async () => { try { const d = JSON.parse(rd.result); if (d.ayarlar) localStorage.setItem('ucgoz.ayar', JSON.stringify(d.ayarlar)); if (Array.isArray(d.gozlem)) { await DB.putMany('gozlem', d.gozlem); } if (Array.isArray(d.performans)) await DB.putMany('performans', d.performans); toast('Yedek yüklendi, sayfa yenileniyor…'); setTimeout(() => location.reload(), 800); } catch (er) { toast('Yedek dosyası okunamadı.'); } }; rd.readAsText(f); };
  // performans
  $('#logToggle').onchange = e => { S.logOn = e.target.checked; };
  $('#logInput').onchange = e => { S.set.inputSize = +e.target.value; Emotion.setInputSize(S.set.inputSize); saveSettings(); };
  $('#btnPerfCsv').onclick = () => download('ucgoz_performans.csv', csvOf([['Kayıt', 'Zaman', 'Kaynak', 'Giriş boyutu', 'Işık', 'Mesafe', 'FPS', 'Gecikme (ms)', 'Algılama (ms)', 'Üniforma (ms)', 'RAM (MB)', 'CPU (°C)'], ...S.perfLog.map(p => [p.id, fmtTime(p.t), p.mode, p.input, p.light, p.dist, num(p.fps, 2), num(p.ms, 1), num(p.det, 1), num(p.uni, 1), num(p.ram, 0), num(p.temp, 1)])]), 'text/csv;charset=utf-8');
  $('#btnPerfClear').onclick = async () => { if (!confirm('Performans günlüğü silinsin mi?')) return; await DB.clear('performans'); S.perfLog = []; renderPerf(); };
  // ayarlar
  $('#setEmo').onchange = e => { S.set.emo.enabled = e.target.checked; saveSettings(); };
  $('#setBlur').onchange = e => { S.set.blur = e.target.checked; saveSettings(); };
  $('#setOverlay').onchange = e => { S.set.overlay = e.target.checked; saveSettings(); };
  $('#setInput').onchange = e => { S.set.inputSize = +e.target.value; Emotion.setInputSize(S.set.inputSize); saveSettings(); };
  $('#setMaxFps').onchange = e => { S.set.maxFps = +e.target.value; saveSettings(); };
  [['sEThr', 'thr'], ['sEWin', 'window'], ['sESus', 'sustain']].forEach(([id, k]) => { $('#' + id).oninput = e => { S.set.emo[k] = +e.target.value; saveSettings(); renderSettings(); }; });
  $('#btnSaveConds').onclick = () => { const p = id => $(id).value.split('\n').map(s => s.trim()).filter(Boolean); const l = p('#setLights'), d = p('#setDists'); if (!l.length || !d.length) { toast('Her alanda en az bir koşul olmalı.'); return; } S.set.lights = l; S.set.dists = d; saveSettings(); toast('Koşullar kaydedildi.'); };
  $('#btnClearRecs').onclick = async () => { if (!confirm('Tüm gözlem kayıtları kalıcı olarak silinsin mi?')) return; await DB.clear('gozlem'); S.records = []; toast('Gözlem kayıtları silindi.'); };
  $('#btnResetAll').onclick = () => { if (!confirm('Kalibrasyon dahil tüm ayarlar varsayılana dönsün mü?')) return; localStorage.removeItem('ucgoz.ayar'); location.reload(); };
  window.addEventListener('hashchange', () => setPage(location.hash.slice(1)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#obsModal').classList.add('hidden'); });
}

// ================= Başlat =================
async function init() {
  S.set = loadSettings();
  Source.init(); Demo.scene.init(); bind();
  await setBadgeFromDataUrl(S.set.badgeImg);
  try { S.records = await DB.all('gozlem'); S.perfLog = await DB.all('performans'); } catch (e) { console.warn(e); }
  renderSession(); Source.setMode('demo');
  setPage(location.hash.slice(1) || 'canli');
  requestAnimationFrame(draw); processLoop();
  setInterval(() => { if (S.page === 'canli') renderTracks(); if (S.page === 'kalibrasyon') renderCalLive(); updatePerfStrip(); }, 250);
  setInterval(() => { perSecondSample(); if (S.page === 'performans') renderPerf(); }, 1000);
  setInterval(pollSystem, 3000); pollSystem();
  setInterval(perfLogTick, 5000);
}
init();
