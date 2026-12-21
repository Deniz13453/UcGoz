/* UçGöz – Yerel kayıt deposu (tarayıcı IndexedDB). Görüntü saklanmaz; yalnızca anonim sayısal kayıtlar.
 * safeAdd: ID çakışmasını önler; genId: benzersiz zaman damgalı kimlik üretir. */
'use strict';

const DB = (() => {
  let p;
  function open() {
    if (p) return p;
    p = new Promise((res, rej) => {
      const r = indexedDB.open('ucgoz', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('gozlem', { keyPath: 'id' }); d.createObjectStore('performans', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return p;
  }
  async function run(store, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode), s = t.objectStore(store); let out;
      const r = fn(s); if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  function genId(prefix) {
    return (prefix || '') + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  // Aynı ID'li kayıt varsa üzerine yazmak yerine benzersiz son ek ekler; kaydedilen ID'yi döndürür.
  async function safeAdd(store, obj) {
    if (obj.id != null) {
      const existing = await run(store, 'readonly', st => st.get(obj.id));
      if (existing !== undefined) obj.id = obj.id + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    } else obj.id = genId('');
    await run(store, 'readwrite', st => st.put(obj));
    return obj.id;
  }
  return {
    safeAdd, genId,
    all: s => run(s, 'readonly', st => st.getAll()),
    put: (s, o) => run(s, 'readwrite', st => st.put(o)),
    putMany: (s, arr) => run(s, 'readwrite', st => { arr.forEach(o => st.put(o)); }),
    del: (s, id) => run(s, 'readwrite', st => st.delete(id)),
    delMany: (s, ids) => run(s, 'readwrite', st => { ids.forEach(id => st.delete(id)); }),
    clear: s => run(s, 'readwrite', st => st.clear()),
  };
})();
