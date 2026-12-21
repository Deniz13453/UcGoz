/* UçGöz – Anonim çoklu kişi takibi (ByteTrack mantığıyla iki aşamalı eşleştirme)
 * Takip numarası (K-01, K-02 …) yalnızca oturum içinde geçerlidir; kimlikle ilişkilendirilmez. */
'use strict';

const Tracker = (() => {
  function iou(a, b) {
    const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
    const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    return inter / (a.w * a.h + b.w * b.h - inter + 1e-9);
  }

  class T {
    constructor(opts = {}) {
      this.high = opts.high ?? 0.5; this.low = opts.low ?? 0.25;
      this.maxLost = opts.maxLost ?? 20; this.minHits = opts.minHits ?? 2;
      this.tracks = []; this.nextId = 1; this.finished = [];
    }
    reset() { this.tracks = []; this.nextId = 1; this.finished = []; }
    _match(tracks, dets, thr) {
      const pairs = [];
      tracks.forEach((t, ti) => dets.forEach((d, di) => {
        // son algılama kutusu + hız tahmini (yumuşatılmış kutu hızlı harekette geride kalır)
        const k = 1 + Math.min(t.lost, 5), pb = t.det ? t.det.box : t.box;
        const pred = { x: pb.x + (t.vx || 0) * k, y: pb.y + (t.vy || 0) * k, w: pb.w, h: pb.h };
        let v = Math.max(iou(pred, d.box), iou(t.box, d.box));
        t = { ...t, box: pred };
        // hızlı yürüyüşte kutular örtüşmeyebilir: merkezler yakın ve boyutlar benzerse yine eşleştir
        if (v < thr) {
          const dx = (t.box.x + t.box.w / 2) - (d.box.x + d.box.w / 2), dy = (t.box.y + t.box.h / 2) - (d.box.y + d.box.h / 2);
          const sz = Math.max(t.box.w, d.box.w), ratio = Math.min(t.box.w, d.box.w) / sz;
          if (Math.hypot(dx, dy) < sz * (1.2 + Math.min(t.lost, 5) * 0.3) && ratio > 0.6) v = thr * 0.99 + 1e-3 / (1 + Math.hypot(dx, dy));
        }
        if (v >= thr * 0.99) pairs.push([v, ti, di]);
      }));
      pairs.sort((a, b) => b[0] - a[0]);
      const ut = new Set(), ud = new Set(), m = [];
      for (const [, ti, di] of pairs) { if (ut.has(ti) || ud.has(di)) continue; ut.add(ti); ud.add(di); m.push([ti, di]); }
      return { m, rt: tracks.filter((_, i) => !ut.has(i)), rd: dets.filter((_, i) => !ud.has(i)) };
    }
    update(dets) {
      const hi = dets.filter(d => d.score >= this.high), lo = dets.filter(d => d.score >= this.low && d.score < this.high);
      this.tracks.forEach(t => { t.seen = false; });
      const s1 = this._match(this.tracks, hi, 0.25);
      s1.m.forEach(([ti, di]) => this._assign(this.tracks[ti], hi[di]));
      const s2 = this._match(s1.rt, lo, 0.4);
      s2.m.forEach(([ti, di]) => this._assign(s1.rt[ti], lo[di]));
      for (const d of s1.rd) this.tracks.push({ id: this.nextId++, box: { ...d.box }, det: d, hits: 1, lost: 0, seen: true, born: performance.now(), u: [], e: [], data: {} });
      for (const t of this.tracks) if (!t.seen) t.lost++;
      const gone = this.tracks.filter(t => t.lost > this.maxLost);
      this.tracks = this.tracks.filter(t => t.lost <= this.maxLost);
      gone.filter(t => t.hits >= this.minHits).forEach(t => this.finished.push(t));
      return this.tracks.filter(t => t.hits >= this.minHits);
    }
    _assign(t, d) {
      const a = 0.6; // kutu yumuşatma
      t.box = { x: a * d.box.x + (1 - a) * t.box.x, y: a * d.box.y + (1 - a) * t.box.y, w: a * d.box.w + (1 - a) * t.box.w, h: a * d.box.h + (1 - a) * t.box.h };
      if (t.det) { t.vx = 0.5 * (t.vx || 0) + 0.5 * (d.box.x - t.det.box.x); t.vy = 0.5 * (t.vy || 0) + 0.5 * (d.box.y - t.det.box.y); }
      t.det = d; t.hits++; t.lost = 0; t.seen = true;
    }
    takeFinished() { const f = this.finished; this.finished = []; return f; }
  }
  return { Tracker: T, iou };
})();
