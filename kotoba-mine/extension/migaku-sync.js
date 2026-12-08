// Runs on study.migaku.com. When the Kotoba Mine player asks, it reads Migaku's
// local word database (IndexedDB "srs" → "data", gzipped SQLite) from this tab
// and hands the compressed bytes back. Nothing is changed in Migaku.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'km-migaku-read') return false;
  readDb().then(sendResponse, e => sendResponse({ ok: false, error: String(e && e.message || e) }));
  return true;
});

function readDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('srs');
    req.onerror = () => reject(new Error('Could not open Migaku\'s local database.'));
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('data')) { db.close(); return resolve({ ok: false, error: 'Migaku has not saved any data in this browser yet. Open Migaku Memory once, let it load, then sync again.' }); }
      const all = db.transaction('data', 'readonly').objectStore('data').getAll();
      all.onerror = () => reject(new Error('Could not read Migaku\'s data.'));
      all.onsuccess = async () => {
        db.close();
        const rows = all.result || [];
        // take the largest stored blob (the SQLite database)
        let best = null;
        for (const r of rows) {
          const d = r && r.data;
          const size = d ? (d.byteLength ?? d.size ?? d.length ?? 0) : 0;
          if (d && (!best || size > best.size)) best = { d, size, path: r.path };
        }
        if (!best) return resolve({ ok: false, error: 'No Migaku word data found in this browser.' });
        const buf = best.d instanceof Blob ? await best.d.arrayBuffer() : best.d.buffer ? best.d.buffer.slice(best.d.byteOffset || 0, (best.d.byteOffset || 0) + best.d.byteLength) : best.d;
        const bytes = new Uint8Array(buf);
        let s = '';
        for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        resolve({ ok: true, b64: btoa(s), size: bytes.length, path: best.path });
      };
    };
  });
}

// Capture helper: ask the page hook (main world) for its request log
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || (msg.type !== 'km-capture-clear' && msg.type !== 'km-capture-dump')) return false;
  const id = Math.random().toString(36).slice(2);
  if (msg.type === 'km-capture-clear') { window.postMessage({ kmHook: 'cmd', cmd: 'clear' }, '*'); sendResponse({ ok: true }); return false; }
  const on = e => { if (e.source === window && e.data && e.data.kmHook === 'log' && e.data.id === id) { window.removeEventListener('message', on); sendResponse({ ok: true, log: e.data.log }); } };
  window.addEventListener('message', on);
  window.postMessage({ kmHook: 'cmd', cmd: 'dump', id }, '*');
  setTimeout(() => { window.removeEventListener('message', on); sendResponse({ ok: false, error: 'The page hook did not answer. Reload study.migaku.com and try again.' }); }, 3000);
  return true;
});

chrome.runtime.onMessage.addListener((msg, _s, reply) => { if (msg && msg.type === 'km-ping') { reply({ ok: true }); } return false; });

// Write-back: replace Migaku's stored word database with an edited copy.
// Only used from a study.migaku.com page where Migaku's app is NOT running (robots.txt),
// after Kotoba Mine made a backup; Migaku's own app then sends the changes on its next sync.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'km-migaku-write') return false;
  (async () => {
    const bin = atob(msg.b64); const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    const db = await new Promise((res, rej) => { const q = indexedDB.open('srs'); q.onsuccess = () => res(q.result); q.onerror = () => rej(new Error('Could not open Migaku\'s local database.')); });
    try {
      const st = db.transaction('data', 'readonly').objectStore('data');
      const cur = await new Promise(r => { const q = st.get(msg.path); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
      if (!cur) throw new Error('Migaku\'s database moved. Sync again first.');
      const size = cur.data.byteLength ?? cur.data.size ?? cur.data.length;
      if (msg.expectSize && size !== msg.expectSize) throw new Error('Migaku changed its database since Kotoba Mine read it. Nothing was written; try again.');
      await new Promise((res, rej) => { const tx = db.transaction('data', 'readwrite'); tx.objectStore('data').put({ ...cur, data }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      sendResponse({ ok: true });
    } finally { db.close(); }
  })().catch(e => sendResponse({ ok: false, error: String(e && e.message || e) }));
  return true;
});
