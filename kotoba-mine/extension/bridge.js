// Bridge between the Kotoba Mine player and the "Kotoba Mine companion" Claude
// artifact. It does nothing on any page that is not the companion: the companion
// marks itself with <meta name="kotoba-mine-companion">.
(() => {
  const isCompanion = () => !!document.querySelector('meta[name="kotoba-mine-companion"]');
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
    if (e.source !== window || !e.data || e.data.km !== 'pull' || !isCompanion()) return;
    const id = e.data.id;
    window.postMessage({ km: 'pulling', id }, '*');
    try {
      chrome.runtime.sendMessage({ type: 'km-track-push', force: true }, r => {
        const err = chrome.runtime.lastError;
        window.postMessage({ km: 'pulled', id, ok: !err && !!(r && r.ok), why: err ? err.message : r && r.why, anki: r && r.anki }, '*');
      });
    } catch (err) { window.postMessage({ km: 'pulled', id, ok: false, why: 'Reload this page: Kotoba Mine was updated.' }, '*'); }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || (msg.type !== 'km-ping' && msg.type !== 'km-ai' && msg.type !== 'km-track')) return false;
    if (!isCompanion()) return false; // let the frame that is the companion answer
    if (msg.type === 'km-ping') {
      askPage({ km: 'ping' }, 2000).then(d => { const { km, id, ...rest } = d; sendResponse({ ...rest, ok: km === 'pong', connected: !!d.connected, lastOkAt: d.lastOkAt || 0, lastActAt: d.lastActAt || 0 }); }); // 0.53.0: everything the page says (refused, loadedAt, waitingSince, lastErr…)
      return true;
    }
    if (msg.type === 'km-track') { askPage({ km: 'track', days: msg.days, logs: msg.logs }, 7000).then(d => sendResponse({ ok: !!d.ok, error: d.error, today: d.today })); return true; }
    askPage({ km: 'req', id: msg.id, prompt: msg.prompt, json: msg.json, tier: msg.tier }, 175000)
      .then(d => sendResponse({ ok: !!d.ok, text: d.text, value: d.value, error: d.error, code: d.code }));
    return true;
  });
})();
