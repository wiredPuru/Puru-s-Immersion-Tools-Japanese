// Shared helpers for the Kotoba Everywhere link (js/external.js).
try { importScripts('lib/lame.js', 'js/audio.js', 'lib/jszip.min.js', 'js/subsearch.js', 'js/folders.js', 'js/jp.js', 'js/dictdb.js', 'js/migaku.js', 'js/wordaudio.js', 'js/curedolly.js', 'js/ai.js', 'js/anki.js', 'js/forms.js', 'js/grammar.js', 'js/tracker.js', 'js/external.js'); } catch (e) { console.warn('Kotoba Everywhere link off:', e); }

// immersion tracker: send the day's numbers to the companion artifact (js/tracker.js)
try { Tracker.startBackground(); } catch (e) { console.warn('tracker off', e); }
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'km-track-push' || sender.id !== chrome.runtime.id) return false;
  // force (the companion's "Get from Anki" button): ask Anki again now, not the 5-minute cache
  // open (0.55.0, the player's Update tracker): no tracker tab open → open it for a moment to send
  Tracker.refreshOthers(!!msg.force).then(o => Tracker.push(true, msg.open ? 'now' : false, sender.tab && sender.tab.id).then(r => ({ ...r, anki: o && o.anki }))).then(reply, e => reply({ ok: false, why: e.message }));
  return true;
});

// 0.65.0: known words for the Verb form drill page (bridge.js), only when it is open on claude.ai
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'km-drill-words' || sender.id !== chrome.runtime.id) return false;
  let host = ''; try { host = new URL(sender.tab.url).hostname; } catch {}
  if (!/(^|\.)claude\.ai$|^127\.0\.0\.1$/.test(host)) return false;
  KMExt.builderWords().then(w => reply({ ok: true, known: w.known }), e => reply({ ok: false, error: e.message }));
  return true;
});

// Opens (or focuses) the player when the toolbar icon is clicked.
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('player.html');
  const [tab] = await chrome.tabs.query({ url });
  if (tab) { await chrome.tabs.update(tab.id, { active: true }); await chrome.windows.update(tab.windowId, { focused: true }); }
  else await chrome.tabs.create({ url });
});
chrome.runtime.onInstalled.addListener(d => { if (d.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('player.html') }); });

// ---------- "Teach Kotoba Mine to update Migaku": record what Migaku sends ----------
// Uses webRequest, which also sees requests made from Migaku's web workers (a page hook can't).
// Only request bodies, URLs, header NAMES and status codes are kept; header values, cookies and
// anything that looks like a token are dropped. Nothing is blocked or changed.
const CAP = { on: false, tabId: -1, log: [] };
const SKIP = new Set(['image', 'font', 'stylesheet', 'script', 'media', 'main_frame', 'sub_frame', 'csp_report', 'ping']);
const SECRET = /token|auth|password|passwd|secret|session|cookie|jwt|bearer|apikey|api_key|signature/i;
function mine(d) { return CAP.on && !SKIP.has(d.type) && (d.tabId === CAP.tabId || (d.tabId === -1 && /migaku/.test(d.initiator || ''))); }
function cleanUrl(u) { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (SECRET.test(k)) x.searchParams.set(k, '•••'); return x.toString(); } catch { return u; } }
function redactJson(v) {
  if (Array.isArray(v)) return v.map(redactJson);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = SECRET.test(k) ? '•••' : redactJson(x); return o; }
  if (typeof v === 'string' && /^(ey[A-Za-z0-9_-]{10,}\.|Bearer )/.test(v)) return '•••';
  return v;
}
function bodyInfo(rb) {
  if (!rb) return null;
  if (rb.formData) return { form: redactJson(rb.formData) };
  if (!rb.raw) return null;
  const parts = rb.raw.filter(p => p.bytes).map(p => new Uint8Array(p.bytes));
  const len = parts.reduce((a, p) => a + p.length, 0);
  const all = new Uint8Array(len); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const head = all.subarray(0, 24000);
  let text = null;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(head); } catch {}
  if (text != null) { try { return { bytes: len, json: redactJson(JSON.parse(text)) }; } catch { return { bytes: len, text: text.slice(0, 12000) }; } }
  let s = ''; for (let i = 0; i < Math.min(head.length, 6000); i++) s += String.fromCharCode(head[i]);
  return { bytes: len, b64: btoa(s), gzip: all[0] === 0x1f && all[1] === 0x8b };
}
const byId = new Map();
chrome.webRequest.onBeforeRequest.addListener(d => {
  if (!mine(d)) return;
  const e = { t: Math.round(d.timeStamp), method: d.method, url: cleanUrl(d.url), type: d.type, fromWorker: d.tabId === -1 || d.frameId < 0, body: d.method === 'GET' ? null : bodyInfo(d.requestBody) };
  byId.set(d.requestId, e); CAP.log.push(e); if (CAP.log.length > 300) CAP.log.shift();
}, { urls: ['<all_urls>'] }, ['requestBody']);
chrome.webRequest.onSendHeaders.addListener(d => {
  const e = byId.get(d.requestId); if (!e) return;
  e.headers = (d.requestHeaders || []).map(h => SECRET.test(h.name) || /^cookie$/i.test(h.name) ? h.name + ': •••' : /^(content-type|accept|x-[\w-]*version[\w-]*)$/i.test(h.name) ? h.name + ': ' + h.value : h.name);
}, { urls: ['<all_urls>'] }, ['requestHeaders', 'extraHeaders']);
chrome.webRequest.onCompleted.addListener(d => { const e = byId.get(d.requestId); if (e) e.status = d.statusCode; }, { urls: ['<all_urls>'] });
chrome.webRequest.onErrorOccurred.addListener(d => { const e = byId.get(d.requestId); if (e) e.error = d.error; }, { urls: ['<all_urls>'] });
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'km-cap-start') { CAP.on = true; CAP.tabId = msg.tabId; CAP.log = []; byId.clear(); reply({ ok: true }); }
  else if (msg && msg.type === 'km-cap-stop') { const log = CAP.log.slice(); CAP.on = false; CAP.log = []; byId.clear(); reply({ ok: true, log }); }
  else return false;
});
// keep the worker alive while recording
setInterval(() => { if (CAP.on) chrome.storage.session.set({ capAlive: Date.now() }); }, 20000);

// ---------- address bar: type "jimaku <show>" to check if Jimaku has Japanese subs ----------
const JM = { t: null, last: [] };
const xmlEsc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
chrome.omnibox.setDefaultSuggestion({ description: 'Search Jimaku for <match>%s</match> in Kotoba Mine' });
chrome.omnibox.onInputChanged.addListener((text, suggest) => {
  clearTimeout(JM.t);
  const q = text.trim(); if (q.length < 2) return;
  JM.t = setTimeout(async () => {
    const { jimakuKey } = await chrome.storage.local.get('jimakuKey');
    if (!jimakuKey) { chrome.omnibox.setDefaultSuggestion({ description: 'Add your Jimaku API key first: press Enter to open the search in Kotoba Mine' }); return; }
    try {
      const r = await SubSearch.findShows(q, jimakuKey, true); // local show list only: no request per keystroke
      if (!r) { chrome.omnibox.setDefaultSuggestion({ description: `Press Enter to search Jimaku for <match>${xmlEsc(q)}</match> in Kotoba Mine` }); return; }
      const list = r.list;
      chrome.omnibox.setDefaultSuggestion({ description: list.length ? `Jimaku has <match>${list.length}</match> show${list.length > 1 ? 's' : ''} for "${xmlEsc(q)}" · Enter = see them in Kotoba Mine` : `<dim>Not on Jimaku:</dim> "${xmlEsc(q)}" (try the Japanese or romaji title)` });
      suggest(list.slice(0, 8).map(e => ({ content: 'jimaku-entry:' + e.id, description: `<match>${xmlEsc(e.title)}</match>${e.ja ? ' <dim>' + xmlEsc(e.ja) + '</dim>' : ''} <url>jimaku.cc/entry/${e.id}</url>` })));
    } catch {}
  }, 150);
});
chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  const m = text.match(/^jimaku-entry:(\d+)$/);
  const url = m ? `https://jimaku.cc/entry/${m[1]}` : chrome.runtime.getURL('player.html') + '#jimaku=' + encodeURIComponent(text.trim());
  if (!m) { // reuse an open player
    const [tab] = await chrome.tabs.query({ url: chrome.runtime.getURL('player.html') + '*' });
    if (tab) { await chrome.tabs.update(tab.id, { active: true }); chrome.tabs.sendMessage(tab.id, { type: 'km-jimaku', q: text.trim() }).catch(() => {}); return; }
  }
  if (disposition === 'currentTab') chrome.tabs.update({ url }); else chrome.tabs.create({ url, active: disposition !== 'newBackgroundTab' });
});
