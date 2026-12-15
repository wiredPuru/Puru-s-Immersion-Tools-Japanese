// Hotkeys off on a site (his ask: they can conflict with the site's own keys). settings.offSites = ['www.youtube.com', ...]
// Every content script asks KMSiteKeys.off() before it takes a key; buttons, menus and the popup still work.
'use strict';
globalThis.KMSiteKeys = globalThis.KMSiteKeys || (() => {
  const host = location.hostname;
  let off = false;
  const read = s => { off = !!(s && Array.isArray(s.offSites) && s.offSites.includes(host)); };
  try {
    chrome.storage.sync.get('settings').then(r => read(r.settings)).catch(() => {});
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'sync' && ch.settings) read(ch.settings.newValue); });
  } catch {}
  return { off: () => off, host };
})();
