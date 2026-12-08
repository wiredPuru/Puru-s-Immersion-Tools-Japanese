// Runs inside study.migaku.com's own page (main world). Keeps a short, local
// log of the requests Migaku makes, so Kotoba Mine can learn which call
// changes a word's status. Login headers and tokens are never logged.
(() => {
  if (window.__kmHook) return; window.__kmHook = true;
  const log = [];
  const SECRET = /^(authorization|cookie|x-.*(token|auth|key).*|.*session.*)$/i;
  const redact = s => String(s).replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<token>').replace(/(token|auth|key|session|secret|password|jwt)=([^&\s"]+)/gi, '$1=<redacted>')
    .replace(/("[^"]*(?:token|auth|password|passwd|secret|session|jwt|apikey|api_key|cookie|signature)[^"]*"\s*:\s*)"(?:[^"\\]|\\.)*"/gi, '$1"<redacted>"').replace(/Bearer\s+[\w.~+\/=-]+/g, 'Bearer <redacted>');
  async function bodyInfo(b) {
    if (b == null) return null;
    try {
      if (typeof b === 'string') return { kind: 'text', text: redact(b.slice(0, 20000)), size: b.length };
      if (b instanceof URLSearchParams) return { kind: 'form', text: redact(b.toString().slice(0, 20000)) };
      if (b instanceof FormData) return { kind: 'formdata', text: redact([...b.entries()].map(([k, v]) => k + '=' + (typeof v === 'string' ? v : '[file ' + v.size + ']')).join('&').slice(0, 20000)) };
      let buf = b instanceof Blob ? await b.arrayBuffer() : b instanceof ArrayBuffer ? b : b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : null;
      if (!buf) return { kind: typeof b };
      const u8 = new Uint8Array(buf);
      let s = ''; for (let i = 0; i < Math.min(u8.length, 3000); i++) s += String.fromCharCode(u8[i]);
      return { kind: 'binary', size: u8.length, headB64: btoa(s) };
    } catch (e) { return { kind: 'unreadable' }; }
  }
  const headerNames = h => { const o = {}; try { new Headers(h || {}).forEach((v, k) => { o[k] = SECRET.test(k) ? '<redacted>' : (k === 'content-type' || k === 'accept' ? v : '…'); }); } catch {} return o; };
  function push(e) { log.push(e); if (log.length > 80) log.shift(); }
  const _fetch = window.fetch;
  window.fetch = async function (input, init = {}) {
    const url = typeof input === 'string' ? input : input.url;
    const method = (init.method || (input && input.method) || 'GET').toUpperCase();
    const entry = { t: Date.now(), via: 'fetch', method, url: redact(url), headers: headerNames(init.headers || (input && input.headers)) };
    if (!/\.(js|css|png|svg|woff2?|jpg|webp|mp3|json)(\?|$)/i.test(url) || method !== 'GET') { push(entry); bodyInfo(init.body).then(b => entry.body = b); }
    const res = await _fetch.apply(this, arguments);
    try { entry.status = res.status; const c = res.clone(); const ct = c.headers.get('content-type') || ''; entry.resType = ct; if (/json|text/.test(ct)) c.text().then(t => entry.res = redact(t.slice(0, 4000))); } catch {}
    return res;
  };
  const _open = XMLHttpRequest.prototype.open, _send = XMLHttpRequest.prototype.send, _set = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (m, u) { this.__km = { t: Date.now(), via: 'xhr', method: String(m).toUpperCase(), url: redact(u), headers: {} }; return _open.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__km) this.__km.headers[k.toLowerCase()] = SECRET.test(k) ? '<redacted>' : (/content-type|accept/i.test(k) ? v : '…'); return _set.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) {
    const e = this.__km;
    if (e) { push(e); bodyInfo(b).then(x => e.body = x); this.addEventListener('loadend', () => { e.status = this.status; try { if (typeof this.response === 'string') e.res = redact(this.response.slice(0, 4000)); } catch {} }); }
    return _send.apply(this, arguments);
  };
  // also note IndexedDB writes to Migaku's word database (where local changes land first)
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.kmHook !== 'cmd') return;
    if (e.data.cmd === 'clear') log.length = 0;
    if (e.data.cmd === 'dump') window.postMessage({ kmHook: 'log', id: e.data.id, log: JSON.parse(JSON.stringify(log)) }, '*');
  });
})();
