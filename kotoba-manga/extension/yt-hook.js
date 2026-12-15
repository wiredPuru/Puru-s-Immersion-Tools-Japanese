// Kotoba Manga · YouTube subtitles, page side (runs in YouTube's own page, not the extension).
// 1. Tells yt.js which caption tracks the video has (from the player's data).
// 2. Passes on every caption file the YouTube player downloads: YouTube signs those requests itself
//    (a "pot" token), and plain requests for the same file often come back empty.
// 3. When asked, makes the player load a caption track, so it downloads it (then hidden by yt.js).
(() => {
  'use strict';
  if (window.__kmgYtHook) return; window.__kmgYtHook = true;
  const post = (url, text) => { try { window.postMessage({ kmgYt: 'timedtext', url: String(url), text }, location.origin); } catch {} };
  const isTT = u => /\/api\/timedtext/.test(String(u || ''));
  const f0 = window.fetch;
  window.fetch = function (input, init) {
    const p = f0.apply(this, arguments);
    try {
      const u = typeof input === 'string' ? input : input && input.url;
      if (isTT(u)) p.then(r => r.clone().text()).then(t => post(new URL(u, location.href).href, t)).catch(() => {});
    } catch {}
    return p;
  };
  const open0 = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) { this.__kmgUrl = u; return open0.apply(this, arguments); };
  const send0 = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () {
    if (isTT(this.__kmgUrl)) this.addEventListener('load', () => { try { post(new URL(this.__kmgUrl, location.href).href, this.responseText); } catch {} });
    return send0.apply(this, arguments);
  };
  const player = () => document.getElementById('movie_player');
  function tracks() {
    let pr = null;
    try { const p = player(); pr = p && p.getPlayerResponse ? p.getPlayerResponse() : null; } catch {}
    pr = pr || window.ytInitialPlayerResponse || null;
    const r = pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer;
    return {
      videoId: pr && pr.videoDetails ? pr.videoDetails.videoId : '',
      title: pr && pr.videoDetails ? pr.videoDetails.title : document.title,
      channel: pr && pr.videoDetails ? pr.videoDetails.author || '' : '',
      tracks: ((r && r.captionTracks) || []).map(t => ({ baseUrl: t.baseUrl, lang: t.languageCode, kind: t.kind || '', name: (t.name && (t.name.simpleText || (t.name.runs || []).map(x => x.text).join(''))) || t.languageCode, vssId: t.vssId || '', translatable: !!t.isTranslatable })),
      canTranslate: !!(r && (r.translationLanguages || []).some(l => l.languageCode === 'ja')),
      canTranslateEn: !!(r && (r.translationLanguages || []).some(l => /^en\b/.test(l.languageCode))),
    };
  }
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || !e.data.kmgYtCmd) return;
    const d = e.data;
    if (d.kmgYtCmd === 'tracks') window.postMessage({ kmgYt: 'tracks', id: d.id, ...tracks() }, location.origin);
    else if (d.kmgYtCmd === 'load') {
      try {
        const p = player(); if (!p) return;
        if (p.loadModule) p.loadModule('captions');
        const t = { languageCode: d.lang }; if (d.kind) t.kind = d.kind;
        if (d.translate || d.tlang) t.translationLanguage = { languageCode: d.tlang || 'ja' };
        p.setOption('captions', 'track', t);
      } catch {}
    }
  });
})();
