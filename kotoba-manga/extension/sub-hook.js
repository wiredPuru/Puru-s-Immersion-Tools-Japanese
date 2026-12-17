// Kotoba Web · subtitles on other video sites (bettermelon.ru), page side (runs in the site's own page).
// Passes every subtitle file the site downloads on to yt.js: .vtt / .srt / .ass files, and JSON that
// holds timed Japanese lines. yt.js turns them into the same hoverable line as on YouTube.
(() => {
  'use strict';
  if (window.__kmgSubHook) return; window.__kmgSubHook = true;
  const MAX = 6e6;
  const SUB_URL = /\.(vtt|webvtt|srt|ass|ssa)(\?|#|$)/i, SUB_TYPE = /text\/vtt|subrip|x-ass|x-ssa|text\/plain|json/i, SKIP_TYPE = /^(video|audio|image|font)\/|mpegurl|octet-stream|mp2t|wasm|javascript|css|html/i;
  // looks like subtitles: a subtitle file, or JSON with Japanese and times in it
  function looks(url, type, text) {
    if (!text || text.length < 30 || text.length > MAX) return false;
    const s = text.slice(0, 400).replace(/^\uFEFF/, '').trimStart();
    if (/^WEBVTT/.test(s) || /^\[Script Info\]/i.test(s) || /^\d+\s*\r?\n\d\d?:\d\d:\d\d[,.]\d+\s*-->/.test(s)) return true;
    if (SUB_URL.test(url) && /-->|Dialogue:/.test(text.slice(0, 5000))) return true;
    // JSON with times and lines (Japanese, or the English translation of them)
    if ((s[0] === '{' || s[0] === '[') && /"(start|startTime|start_time|begin|from|s|t|time|timestamp|tStartMs|startMs|in)"\s*:/i.test(text) && /"(text|sentence|line|content|subtitle|caption|jp|ja|en|words|tokens|segs)"\s*:/i.test(text)) return true;
    return false;
  }
  // kept, so yt.js (which starts later, when the page is ready) can ask for the ones it missed
  const kept = [];
  // each file says which page it came with (the address when it arrived; the site changes pages without reloading)
  const page = () => location.pathname + location.search;
  const post = (url, text) => { const f = { url: String(url), text, t: Date.now(), page: page() }; kept.push(f); if (kept.length > 20) kept.shift(); try { window.postMessage({ kmgYt: 'subfile', ...f }, location.origin); } catch {} };
  window.addEventListener('message', e => { if (e.source === window && e.data && e.data.kmgYtCmd === 'subfiles') for (const f of kept) try { window.postMessage({ kmgYt: 'subfile', ...f }, location.origin); } catch {} });
  // Next.js server actions (bettermelon): the answer is rows like 1:[…json…], 2:T<hex>,<text> or 2:o<hex>,<bytes>
  // (bytes = a gzipped subtitle file). Each row that holds subtitles is passed on by itself.
  let rscN = 0;
  async function rsc(url, buf) {
    const b = new Uint8Array(buf), s = new TextDecoder('latin1').decode(b), utf = new TextDecoder();
    const send = t => { if (looks(url, '', t)) post(url + '#rsc' + (++rscN), t); };
    const re = /(?:^|\n)[0-9a-f]+:([oT])([0-9a-f]+),/g; let m, last = 0;
    while ((m = re.exec(s))) {
      const at = m.index + m[0].length, len = parseInt(m[2], 16), part = b.subarray(at, at + len);
      if (m[1] === 'o' && part[0] === 0x1f && part[1] === 0x8b) { try { send(await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('gzip'))).text()); } catch {} }
      else if (m[1] === 'o') send(utf.decode(part)); else send(utf.decode(part));
      re.lastIndex = at + len; last = at + len;
    }
    // the show's titles (bettermelon's anime info), for Jimaku
    const tm = /"title":\{"english":("[^"]*"|null),"romaji":("[^"]*"|null)(?:,"native":("[^"]*"|null))?/.exec(utf.decode(b.subarray(0, 200000)));
    if (tm) try { window.postMessage({ kmgYt: 'meta', page: page(), titles: [tm[1], tm[2], tm[3]].filter(x => x && x !== 'null').map(x => JSON.parse(x)) }, location.origin); } catch {}
    for (const line of utf.decode(b).split('\n')) { const j = /^[0-9a-f]+:([[{].*)$/.exec(line); if (j && j[1].length > 30) send(j[1]); }
  }
  const f0 = window.fetch;
  window.fetch = function (input, init) {
    const p = f0.apply(this, arguments);
    try {
      const u = new URL(typeof input === 'string' ? input : (input && input.url) || String(input), location.href).href;
      p.then(r => {
        const type = r.headers.get('content-type') || '', len = +r.headers.get('content-length') || 0;
        if (/x-component/.test(type)) return len > MAX ? undefined : r.clone().arrayBuffer().then(b => { if (b.byteLength < MAX) return rsc(u, b); });
        if (SKIP_TYPE.test(type) && !SUB_URL.test(u)) return;
        if (len > MAX || (!SUB_URL.test(u) && !SUB_TYPE.test(type))) return;
        return r.clone().text().then(t => { if (looks(u, type, t)) post(u, t); });
      }).catch(() => {});
    } catch {}
    return p;
  };
  const open0 = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this.__kmgUrl = u; return open0.apply(this, arguments); };
  const send0 = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    this.addEventListener('load', () => {
      try {
        const u = new URL(this.__kmgUrl, location.href).href, type = this.getResponseHeader('content-type') || '';
        if (SKIP_TYPE.test(type) && !SUB_URL.test(u)) return;
        let t = '';
        if (this.responseType === '' || this.responseType === 'text') t = this.responseText;
        else if (this.responseType === 'json' && this.response) t = JSON.stringify(this.response);
        else if (this.responseType === 'arraybuffer' && this.response && SUB_URL.test(u) && this.response.byteLength < MAX) t = new TextDecoder().decode(this.response);
        if (looks(u, type, t)) post(u, t);
      } catch {}
    });
    return send0.apply(this, arguments);
  };
})();
