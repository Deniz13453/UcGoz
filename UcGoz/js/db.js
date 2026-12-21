/* UçGöz – Yerel kayıt deposu (tarayıcı IndexedDB). Görüntü saklanmaz; yalnızca anonim sayısal kayıtlar. */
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
  return {
    all: s => run(s, 'readonly', st => st.getAll()),
    put: (s, o) => run(s, 'readwrite', st => st.put(o)),
    putMany: (s, arr) => run(s, 'readwrite', st => { arr.forEach(o => st.put(o)); }),
    del: (s, id) => run(s, 'readwrite', st => st.delete(id)),
    delMany: (s, ids) => run(s, 'readwrite', st => { ids.forEach(id => st.delete(id)); }),
    clear: s => run(s, 'readwrite', st => st.clear()),
  };
})();
