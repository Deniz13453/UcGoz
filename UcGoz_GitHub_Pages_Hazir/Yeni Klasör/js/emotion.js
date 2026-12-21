/* UçGöz – Yüz algılama ve yüz ifadesi ön taraması
 * Hafif yüz algılayıcı (Tiny Face Detector) ve yüz ifadesi ağı (FaceExpressionNet) yerel olarak çalışır.
 * Yüz şablonu/biyometrik iz çıkarılmaz, kimlik eşleştirmesi yapılmaz, görüntü saklanmaz.
 *
 * ⚠ ETİK UYARI: Bu modülün çıktıları yalnızca PDR uzmanına ön bilgi sunmak amacıyla tasarlanmıştır.
 * Duygu analizi; otomatik karar vermek, disiplin işlemi başlatmak, psikolojik tanı koymak amacıyla kullanılmamalıdır. */
'use strict';

const Emotion = (() => {
  const BILGILENDIRME_UYARISI = '⚠️ Bu gösterge yalnızca PDR ön bilgilendirmesi içindir. Otomatik karar, disiplin işlemi veya psikolojik tanı amacıyla kullanılamaz.';
  const LABELS = [
    { id: 'notr', ad: 'Nötr', renk: '#94a3b8' },
    { id: 'mutlu', ad: 'Mutlu', renk: '#22c55e' },
    { id: 'uzgun', ad: 'Üzgün', renk: '#3b82f6' },
    { id: 'ofkeli', ad: 'Öfkeli', renk: '#ef4444' },
    { id: 'korkmus', ad: 'Korkmuş', renk: '#a855f7' },
    { id: 'saskin', ad: 'Şaşkın', renk: '#f59e0b' },
  ];
  let ready = false, loading = null, error = null, inputSize = 320;

  function load(size) {
    if (size) inputSize = size;
    if (ready) return Promise.resolve(true);
    if (loading) return loading;
    if (typeof faceapi === 'undefined') { error = 'Yüz modeli kütüphanesi yüklenemedi.'; return Promise.resolve(false); }
    loading = (async () => {
      try {
        let okGl = false; try { okGl = await faceapi.tf.setBackend('webgl'); } catch (e) { okGl = false; }
        if (!okGl) await faceapi.tf.setBackend('cpu'); // WebGL yoksa işlemciyle çalışır (daha yavaş)
        await faceapi.tf.ready();
        if (window.UCGOZ_MODELS) { // tek dosya sürümü: ağırlıklar sayfanın içine gömülü
          for (const [key, net] of [['tiny', faceapi.nets.tinyFaceDetector], ['expr', faceapi.nets.faceExpressionNet]]) {
            const m = window.UCGOZ_MODELS[key];
            const bin = Uint8Array.from(atob(m.b64), c => c.charCodeAt(0));
            const specs = m.manifest.flatMap(g => g.weights);
            await net.loadFromWeightMap(faceapi.tf.io.decodeWeights(bin.buffer, specs));
          }
        } else {
          await faceapi.nets.tinyFaceDetector.loadFromUri('models');
          await faceapi.nets.faceExpressionNet.loadFromUri('models');
        }
        ready = true; return true;
      } catch (e) {
        error = location.protocol === 'file:' ? 'Modeller dosya olarak açılan sayfada yüklenemez. Uygulamayı baslat komutuyla (http://localhost:8000) açın.' : 'Model yüklenemedi: ' + e.message;
        return false;
      } finally { loading = null; }
    })();
    return loading;
  }

  // faceapi ifade çıktısını rapordaki sınıflara dönüştür
  function mapExpr(x) {
    return { notr: x.neutral, mutlu: x.happy, uzgun: x.sad, ofkeli: x.angry + x.disgusted, korkmus: x.fearful, saskin: x.surprised };
  }
  // Bu skor PDR için ön bilgi sağlar; otomatik karar üretmez.
  function tension(p) { return (p.ofkeli || 0) + (p.korkmus || 0) * 0.8 + (p.uzgun || 0) * 0.3; }

  async function detect(input, withExpr) {
    if (!ready) return [];
    const opt = new faceapi.TinyFaceDetectorOptions({ inputSize, scoreThreshold: 0.25 });
    let res;
    if (withExpr) res = await faceapi.detectAllFaces(input, opt).withFaceExpressions();
    else res = (await faceapi.detectAllFaces(input, opt)).map(d => ({ detection: d }));
    return res.map(r => {
      const b = r.detection.box;
      return { box: { x: b.x, y: b.y, w: b.width, h: b.height }, score: r.detection.score, expr: r.expressions ? mapExpr(r.expressions) : null };
    });
  }

  // Zamansal oylama: son N karenin ortalaması ve eşik üstü kare oranı
  function summarize(list, cfg) {
    if (!list.length) return null;
    const avg = {}; LABELS.forEach(l => { avg[l.id] = 0; });
    let above = 0;
    for (const p of list) { LABELS.forEach(l => { avg[l.id] += p[l.id] || 0; }); if (tension(p) >= cfg.thr) above++; }
    LABELS.forEach(l => { avg[l.id] /= list.length; });
    const ten = tension(avg), ratio = above / list.length;
    const enough = list.length >= Math.min(cfg.window, 8);
    const top = LABELS.reduce((a, l) => (avg[l.id] > avg[a.id] ? l : a), LABELS[0]);
    // informational: true → çıktı yalnızca bilgilendirme amaçlıdır; hiçbir katmanda otomatik karar/puan olarak kullanılmamalıdır.
    return { avg, tension: ten, ratio, n: list.length, signal: enough && ten >= cfg.thr && ratio >= cfg.sustain, top, informational: true };
  }

  return {
    LABELS, load, detect, summarize, tension, BILGILENDIRME_UYARISI,
    get ready() { return ready; }, get error() { return error; }, get loading() { return !!loading; },
    setInputSize(s) { inputSize = s; },
  };
})();
