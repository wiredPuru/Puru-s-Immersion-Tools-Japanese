// Bridge between the Kotoba Mine player and the "Kotoba Mine companion" Claude
// artifact. It does nothing on any page that is not the companion: the companion
// marks itself with <meta name="kotoba-mine-companion">.
(() => {
  // 0.53.1: Kotoba Mine can put this script back into an open page (after it was reloaded or updated, the old copy
  // is cut off). Only one live copy works; a cut-off copy (no chrome.runtime.id) is replaced.
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };
  try { const prev = window.__kmBridge; if (prev && prev.alive && prev.alive()) return; } catch {}
  const me = { alive }; window.__kmBridge = me;
  const mine = () => window.__kmBridge === me && alive();
  const isCompanion = () => !!document.querySelector('meta[name="kotoba-mine-companion"]');
  // live feedback on the companion page: "Kotoba Mine is linked" / "lost its link" (beat every 5 s)
  const beat = () => { if (isCompanion() && window.__kmBridge === me) window.postMessage({ km: 'beat', ok: alive() }, '*'); };
  beat(); setInterval(beat, 5000);
  const pending = new Map();
  let listening = false;

  function listen() {
    if (listening) return;
    listening = true;
    window.addEventListener('message', e => {
      if (e.source !== window || !e.data || typeof e.data !== 'object') return;
      const d = e.data;
      if ((d.km === 'res' || d.km === 'pong' || d.km === 'tracked') && pending.has(d.id)) {
        const cb = pending.get(d.id); pending.delete(d.id); cb(d);
      }
    });
  }
  function askPage(msg, timeout) {
    listen();
    return new Promise(resolve => {
      const id = msg.id || Math.random().toString(36).slice(2);
      const t = setTimeout(() => { pending.delete(id); resolve({ ok: false, error: 'The companion page did not answer.' }); }, timeout);
      pending.set(id, d => { clearTimeout(t); resolve(d); });
      window.postMessage({ ...msg, id }, '*');
    });
  }

  // The companion's "Get from Anki" button: the page asks, Kotoba Mine fetches from Anki and sends the day back.
  // 'pulling' answers at once so the page knows Kotoba Mine is here; 'pulled' comes when it is done.
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.km !== 'pull' || !isCompanion() || !mine()) return;
    const id = e.data.id;
    window.postMessage({ km: 'pulling', id }, '*');
    try {
      chrome.runtime.sendMessage({ type: 'km-track-push', force: true }, r => {
        const err = chrome.runtime.lastError;
        window.postMessage({ km: 'pulled', id, ok: !err && !!(r && r.ok), why: err ? err.message : r && r.why, anki: r && r.anki }, '*');
      });
    } catch (err) { window.postMessage({ km: 'pulled', id, ok: false, why: 'Reload this page: Kotoba Mine was updated.' }, '*'); }
  });

  // 0.65.0: the Verb form drill page (kotoba-drill/, marked <meta name="kotoba-drill">) asks for your known words, to build
  // its sentences from them. background.js answers only on claude.ai.
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.km !== 'words' || !mine() || !document.querySelector('meta[name="kotoba-drill"]')) return;
    try { chrome.runtime.sendMessage({ type: 'km-drill-words' }, r => { if (!chrome.runtime.lastError && r && r.ok) window.postMessage({ km: 'words-res', id: e.data.id, known: r.known }, '*'); }); } catch {}
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || (msg.type !== 'km-ping' && msg.type !== 'km-ai' && msg.type !== 'km-track')) return false;
    if (!isCompanion() || !mine()) return false; // let the frame that is the companion answer
    if (msg.type === 'km-ping') {
      askPage({ km: 'ping', kmState: msg.kmState }, 2000).then(d => { const { km, id, ...rest } = d; sendResponse({ ...rest, ok: km === 'pong', connected: !!d.connected, lastOkAt: d.lastOkAt || 0, lastActAt: d.lastActAt || 0 }); }); // 0.53.0: everything the page says (refused, loadedAt, waitingSince, lastErr…)
      return true;
    }
    // 0.55.1: 45 s, not 7: the page saves each changed day in turn ("companion did not answer" on a slow connection)
    if (msg.type === 'km-track') { askPage({ km: 'track', days: msg.days, logs: msg.logs }, 45000).then(d => sendResponse({ ok: !!d.ok, error: d.error, today: d.today })); return true; }
    askPage({ km: 'req', id: msg.id, prompt: msg.prompt, json: msg.json, tier: msg.tier }, 175000)
      .then(d => sendResponse({ ok: !!d.ok, text: d.text, value: d.value, error: d.error, code: d.code }));
    return true;
  });
})();
