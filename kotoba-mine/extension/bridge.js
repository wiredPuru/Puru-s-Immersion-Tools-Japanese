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

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || (msg.type !== 'km-ping' && msg.type !== 'km-ai' && msg.type !== 'km-track')) return false;
    if (!isCompanion()) return false; // let the frame that is the companion answer
    if (msg.type === 'km-ping') {
      askPage({ km: 'ping' }, 2000).then(d => sendResponse({ ok: d.km === 'pong', connected: !!d.connected, available: d.available, lastOkAt: d.lastOkAt || 0 }));
      return true;
    }
    if (msg.type === 'km-track') { askPage({ km: 'track', days: msg.days, logs: msg.logs }, 7000).then(d => sendResponse({ ok: !!d.ok, error: d.error, today: d.today })); return true; }
    askPage({ km: 'req', id: msg.id, prompt: msg.prompt, json: msg.json, tier: msg.tier }, 175000)
      .then(d => sendResponse({ ok: !!d.ok, text: d.text, value: d.value, error: d.error }));
    return true;
  });
})();
