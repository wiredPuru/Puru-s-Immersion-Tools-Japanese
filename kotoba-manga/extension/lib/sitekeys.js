// Per-site switches, read by every content script.
// - settings.offSites = ['www.youtube.com', ...]: Kotoba Web HOTKEYS off there (they can clash with the site's own keys);
//   buttons, menus and the popup still work. Content scripts ask KMSiteKeys.off() before they take a key.
// - settings.siteOff = [...]: Kotoba Web itself off there (1.21.0, his ask: "a toggle on or off for that particular website"):
//   no subtitles / transcript / read page / hotkeys, the site's own captions come back. KMSiteKeys.siteOff().
//   Its own key (siteToggle, Shift+H) is handled HERE so it still works while everything else is off.
'use strict';
globalThis.KMSiteKeys = globalThis.KMSiteKeys || (() => {
  const host = location.hostname;
  let off = false, siteOff = false, keys = null, loaded = false;
  const read = s => {
    off = !!(s && Array.isArray(s.offSites) && s.offSites.includes(host));
    siteOff = !!(s && Array.isArray(s.siteOff) && s.siteOff.includes(host));
    keys = s && s.keys || null; loaded = true;
  };
  // a small note at the bottom of the page (the 字 menu sits at the top right of videos) (its own closed shadow root, so no page style reaches it)
  let tipHost = null, tipEl = null, tipT = 0;
  function tip(text) {
    if (!tipHost || !tipHost.isConnected) {
      tipHost = document.createElement('kotoba-web-site'); tipHost.style.cssText = 'all:initial;position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0';
      const r = tipHost.attachShadow({ mode: 'closed' }), st = document.createElement('style');
      st.textContent = '.t{position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:rgba(20,22,28,.94);color:#fff;font:600 14px/1.4 system-ui,-apple-system,sans-serif;padding:9px 16px;border-radius:9px;box-shadow:0 4px 18px rgba(0,0,0,.35);max-width:80vw;text-align:center;pointer-events:none}.t[hidden]{display:none}.t b{color:#9fd3ff}';
      tipEl = document.createElement('div'); tipEl.className = 't'; tipEl.hidden = true; r.append(st, tipEl);
      (document.body || document.documentElement).appendChild(tipHost);
    }
    tipEl.textContent = text; tipEl.hidden = false; clearTimeout(tipT); tipT = setTimeout(() => { tipEl.hidden = true; }, 2600);
  }
  const keyName = () => (globalThis.KMKeys ? KMKeys.short(keys, 'siteToggle') : 'Shift+H');
  // on = Kotoba Web on for this site (true) or off (false); read-modify-write so other settings are kept
  async function setSite(on) {
    const { settings = {} } = await chrome.storage.sync.get('settings');
    const l = (settings.siteOff || []).filter(x => x !== host); if (!on) l.push(host);
    await chrome.storage.sync.set({ settings: { ...settings, siteOff: l } });
    siteOff = !on;
    tip(on ? 'Kotoba Web on for ' + host : 'Kotoba Web off for ' + host + ' (' + keyName() + ' turns it back on)');
  }
  try {
    chrome.storage.sync.get('settings').then(r => read(r.settings)).catch(() => {});
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings) read(ch.settings.newValue); });
    addEventListener('keydown', e => {
      if (!loaded || e.repeat || !globalThis.KMKeys || !KMKeys.match(e, keys, 'siteToggle')) return;
      const t = e.composedPath()[0] || e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (off && !siteOff) return; // hotkeys off here: the site keeps the key (the popup / 字 menu still switch)
      e.preventDefault(); e.stopImmediatePropagation();
      setSite(siteOff).catch(() => {});
    }, true);
  } catch {}
  return { off: () => off, siteOff: () => siteOff, setSite, host, tip };
})();
