// AI access. Two routes:
//  1. "companion": a Claude artifact page (open in a background tab) that asks Claude on
//     your subscription. The bridge content script relays requests into it.
//  2. "apikey": direct call to the Anthropic Messages API with your own key.
'use strict';

const AI = (() => {
  let settings = null;
  function configure(s) { settings = s; }

  function companionPattern() {
    const u = (settings.companionUrl || '').trim();
    if (!u) return null;
    try { const x = new URL(u); return `${x.origin}${x.pathname}*`; } catch { return null; }
  }

  // 0.53.1: with several companion tabs open, use the one that last answered (then an awake one), not just the first
  let goodTab = 0, tabCount = 0;
  async function findCompanionTab() {
    const pat = companionPattern();
    if (!pat) return null;
    const tabs = await chrome.tabs.query({ url: pat });
    if (tabs.length !== tabCount) { if (tabs.length > 1) note(tabs.length + ' companion tabs are open', 'using the one that answers'); tabCount = tabs.length; }
    return tabs.find(t => t.id === goodTab) || tabs.find(t => !t.discarded && t.status !== 'unloaded') || tabs[0] || null;
  }

  function sendToTab(tabId, msg, timeoutMs) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
      chrome.tabs.sendMessage(tabId, msg, resp => {
        clearTimeout(timer);
        if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
        if (!resp) return reject(new Error('no companion in tab'));
        resolve(resp);
      });
    });
  }

  // How the companion has really been doing (0.37.2): a ping only says the page is there, so failed or
  // stuck requests count too. lastOk / lastErr are times; the status is "not answering" while lastErr > lastOk.
  const health = { lastOk: 0, lastErr: 0, err: '', reloads: 0, lastProbe: 0, probeFails: 0 };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
    // 0.50.1 (his report: "my AI companion keeps disconnecting"): Kotoba Mine itself was reloading a WORKING companion
  // tab. Its test question had 5 s, but it waits behind the real questions (and a slow first answer after a quiet
  // spell), so it missed, the tab was reloaded and every question in flight died. Now the companion says how busy it
  // is and when Claude last showed a sign of life (busy, lastActAt), test questions only go to an idle companion and
  // get 25 s, one miss is not a dead link, and automatic reloads are capped for every Kotoba Mine page together.
  const WATCH_MS = 10000, PROBE_MS = 25000, QUICK_MS = 10000, MAX_MS = 90000, STUCK_MS = 45000;
  const RELOAD_GAP = 3 * 60000, RELOAD_MAX = 2;
  const stuckMs = () => (settings && settings.aiStuckMs) || STUCK_MS;
  const knowsBusy = p => !!p && typeof p.busy === 'number'; // companion pages before 0.50.1 don't say
  const activeAt = p => Math.max(p.lastActAt || 0, p.lastOkAt || 0);
  // the companion is answering questions right now and Claude showed a sign of life recently
  const isWorking = p => knowsBusy(p) && p.busy > 0 && Date.now() - activeAt(p) < stuckMs();
  // 0.53.0 (his report: still disconnecting): a log of every drop and why (storage aiLog, last 300; Status panel ›
  // Copy AI log), from the player and the background, so the next drop can be traced instead of guessed.
  const CTX = typeof document !== 'undefined' && /player\.html$/.test(location.pathname) ? 'player' : 'bg';
  let logQ = Promise.resolve();
  function note(ev, d) {
    logQ = logQ.then(async () => {
      const l = (await chrome.storage.local.get('aiLog')).aiLog || [];
      l.push({ t: Date.now(), c: CTX, ev, d: d == null ? '' : String(d).slice(0, 240) });
      await chrome.storage.local.set({ aiLog: l.slice(-300) });
    }).catch(() => {});
    return logQ;
  }
  async function logText() {
    const l = (await chrome.storage.local.get('aiLog')).aiLog || [];
    const ts = t => new Date(t).toLocaleString();
    return `Kotoba Mine ${chrome.runtime.getManifest().version} AI log (${l.length} entries)\n` + l.map(e => `${ts(e.t)} [${e.c}] ${e.ev}${e.d ? ': ' + e.d : ''}`).join('\n');
  }
  // the page reloaded without Kotoba Mine doing it (a new version of the artifact, the browser, you): logged once
  let seenLoad = 0, ourReload = 0;
  let pingErr = '';
  async function ping(tab) {
    // kmState: what Kotoba Mine's own status says, shown on the companion page too (0.53.1, his ask)
    const kmState = health.lastErr > health.lastOk ? 'failing' : lastState || 'ok';
    let r = null; try { r = await sendToTab(tab.id, { type: 'km-ping', kmState }, 2500); } catch (e) { pingErr = e.message; }
    if (!r || !r.ok) { if (await reattach(tab)) { try { r = await sendToTab(tab.id, { type: 'km-ping' }, 2500); } catch (e) { pingErr = e.message; } } }
    if (!r || !r.ok) return null;
    goodTab = tab.id;
    if (r.loadedAt && r.loadedAt !== seenLoad) {
      if (seenLoad && Math.abs(r.loadedAt - ourReload) > 15000) note('companion page reloaded (not by Kotoba Mine: a new artifact version, the browser or you)');
      seenLoad = r.loadedAt;
    }
    return r;
  }
  // 0.53.1 (his log after 0.53.0: "status: silent" while the companion page itself said Connected): Kotoba Mine's
  // link INTO the page (bridge.js, a content script) was gone, e.g. after Kotoba Mine was reloaded or updated, so
  // nothing reached the page until a refresh. Now Kotoba Mine puts the bridge back into the open page by itself
  // (no reload, nothing lost), at most every 20 s, and logs what it found (frames, errors) the first times.
  let lastAttach = 0, attachNotes = 0;
  async function reattach(tab) {
    if (Date.now() - lastAttach < 20000 || !chrome.scripting || reloading || Date.now() - ourReload < 15000) return false;
    lastAttach = Date.now();
    let frames = '', res = '', ok = false;
    try { const t = await chrome.tabs.get(tab.id); frames = `tab ${t.status}${t.discarded ? ' discarded' : ''}${t.frozen ? ' frozen' : ''}`; } catch (e) { frames = 'tab gone'; }
    try { if (chrome.webNavigation) { const fs = await chrome.webNavigation.getAllFrames({ tabId: tab.id }); frames += ' · frames: ' + (fs || []).map(f => { try { const u = new URL(f.url); return u.protocol === 'https:' || u.protocol === 'http:' ? u.host : u.protocol; } catch { return '?'; } }).join(', '); } } catch {}
    try {
      const out = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['bridge.js'] });
      ok = (out || []).length > 0; res = 'bridge put back in ' + (out || []).length + ' frame(s)';
    } catch (e) { res = 'could not put the bridge back: ' + e.message; }
    if (attachNotes++ < 6) note('companion not answering (' + (pingErr || 'no reply') + '): ' + res, frames);
    return ok;
  }
  // 0.53.0: the companion page needs you once (Claude said "not allowed", or its first question has waited 10 s with no
  // answer: a permission prompt nobody can see in a background tab). Brings it to the front, waits up to
  // 90 s for Claude to answer there (Connect), then goes back to the tab you were on.
  const waiting = p => !!(p && p.waitingSince && Date.now() - p.waitingSince > 10000);
  const needsYou = p => !!p && (p.refused || waiting(p) || (!p.connected && p.available !== false));
  async function askForClick(tab, p) {
    const why = p.refused ? 'Claude said not allowed (' + (p.lastErr || 'not_granted') + ')' : waiting(p) ? 'first question waiting ' + Math.round((Date.now() - p.waitingSince) / 1000) + ' s' : 'not connected';
    note('companion needs a click', why);
    let back = null; try { [back] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); } catch {}
    try { await chrome.tabs.update(tab.id, { active: true }); if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true }); } catch {}
    const t0 = Date.now();
    while (Date.now() - t0 < ((settings && settings.aiClickWaitMs) || 90000)) {
      await sleep(1000);
      const q = await ping(tab);
      if (q && q.connected && !q.refused && !q.waitingSince && (q.lastOkAt || 0) > 0) {
        note('companion connected again', Math.round((Date.now() - t0) / 1000) + ' s after it was shown');
        if (back && back.id !== tab.id) { try { await chrome.tabs.update(back.id, { active: true }); if (back.windowId != null) await chrome.windows.update(back.windowId, { focused: true }); } catch {} }
        return true;
      }
    }
    note('companion still needs a click', 'gave up after 90 s');
    return false;
  }
  // every Kotoba Mine page and the background (Kotoba Web's AI) share this: at most RELOAD_MAX automatic reloads in
  // RELOAD_GAP, so they can't keep reloading the tab under each other's questions
  async function mayReload() {
    try {
      const k = 'kmCompanionReloads', now = Date.now();
      const list = ((await chrome.storage.session.get(k))[k] || []).filter(t => now - t < RELOAD_GAP);
      if (list.length >= RELOAD_MAX) return false;
      list.push(now); await chrome.storage.session.set({ [k]: list }); return true;
    } catch { return true; }
  }
  async function clearReloads() { try { await chrome.storage.session.remove('kmCompanionReloads'); } catch {} }
  // a tiny real question (quick model): the only sure way to know the companion can still reach Claude
  async function probe(tab, ms) {
    try {
      const r = await sendToTab(tab.id, { type: 'km-ai', id: 'probe' + Math.random().toString(36).slice(2), prompt: 'Reply with the single word OK.', json: false, tier: 'quick' }, ms);
      if (r && r.ok) { health.lastOk = Date.now(); health.lastProbe = Date.now(); return true; }
    } catch {}
    health.lastProbe = Date.now(); return false;
  }
  // checked by the player every few seconds: is the tab there, and (at most every 10 min while idle, or after a
  // failure) can it reach Claude? 0.50.1: no test question while the companion is busy answering (that IS the answer);
  // one missed test question is tested again a minute later; only two misses in a row reload the tab.
  async function liveCheck() {
    if (settings.useHelper !== false) {
      const h = await helperHealth();
      if (h.ok) return h.code === 'not_signed_in' ? { state: 'helperSignin' } : { state: 'ok', via: 'helper', lastOk: helper.lastOk };
    }
    const tab = await findCompanionTab();
    if (!tab) return { state: 'closed' };
    if (tab.discarded || tab.status === 'unloaded') return { state: 'asleep' };
    const pong = await ping(tab);
    const state0 = !pong ? 'silent' : pong.available === false ? 'noSample' : pong.refused || !pong.connected ? 'needsConnect' : waiting(pong) ? 'waiting' : '';
    if (state0 !== lastState) { if (state0) note('status: ' + state0, pong && pong.lastErr); lastState = state0; }
    if (state0 === 'noSample' && !checking) { checking = true; try { note('companion cannot reach Claude (claude.use gave nothing): reloading'); await reloadCompanion(tab); } finally { checking = false; } }
    if (state0) return { state: state0 };
    if ((pong.lastOkAt || 0) > health.lastOk) health.lastOk = pong.lastOkAt; // Claude answered someone through it: it works
    const last = Math.max(health.lastOk, pong.lastOkAt || 0) - testShift; testShift = 0;
    const working = isWorking(pong);
    const due = Date.now() - last > 10 * 60000 && Date.now() - (health.lastProbe || 0) > 10 * 60000;
    const failing = health.lastErr > health.lastOk;
    if ((due || (failing && Date.now() - (health.lastProbe || 0) > 2 * 60000)) && !working && !checking) {
      checking = true;
      try {
        let ok = await probe(tab, PROBE_MS);
        if (!ok && ++health.probeFails < 2 && !failing) health.lastProbe = Date.now() - 9 * 60000; // one slow answer: ask again in a minute
        else if (!ok) {
          if (await reloadCompanion(tab)) { const st = await ensureCompanion(false, 10000).catch(() => null); ok = !!(st && st.connected) && await probe(st.tab, PROBE_MS); }
          if (!ok) { health.lastErr = Date.now(); health.err = 'Claude did not answer two test questions, a minute apart.'; }
        }
        if (ok) { health.lastErr = 0; health.err = ''; health.probeFails = 0; }
      } finally { checking = false; }
    }
    return { state: health.lastErr > health.lastOk ? 'failing' : 'ok', lastOk: Math.max(health.lastOk, pong.lastOkAt || 0) };
  }
  let checking = false, testShift = 0, lastState = '';
  // force: a tab Chrome put to sleep, or his Reconnect. Otherwise capped (mayReload); false = not reloaded.
  // 0.53.1: one reload at a time (his log had 3 at the same second), none within 30 s of the last one, and the
  // page gets time to load (claude.ai is slow) before anyone counts it as not answering again
  let reloading = null;
  async function reloadCompanion(tab, force, why) {
    if (reloading) { await reloading; return true; }
    if (!force && /did not answer 3 pings/.test(why || '') && Date.now() - ourReload < 30000) return false; // still loading from the last reload
    if (!force && !(await mayReload())) { note('reload skipped (already reloaded twice in 3 min)', why); return false; }
    note('reloading the companion tab', why || (force ? 'tab asleep or Reconnect' : ''));
    health.reloads++; ourReload = Date.now();
    reloading = (async () => {
      await chrome.tabs.reload(tab.id).catch(() => {});
      await sleep(1500);
      for (let i = 0; i < 40; i++) { const t = await chrome.tabs.get(tab.id).catch(() => null); if (!t || t.status === 'complete') break; await sleep(500); }
      await sleep(1500);
    })();
    try { await reloading; } finally { reloading = null; }
    return true;
  }
  // Returns {tab, connected} or throws with a friendly message.
  // A tab Chrome put to sleep (memory saver) or a page that stopped answering is reloaded once by itself.
  async function ensureCompanion(openIfMissing = true, wait = 25000) {
    let tab = await findCompanionTab();
    if (!tab) {
      if (!openIfMissing) throw new Error('Companion tab is not open.');
      if (!companionPattern()) throw new Error('Set the companion artifact link in Settings first.');
      tab = await chrome.tabs.create({ url: settings.companionUrl.trim(), active: false }); // 0.63.1, his ask: never pinned
    }
    chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {}); // keep Chrome from putting it to sleep
    let reloaded = false;
    if (tab.discarded || tab.status === 'unloaded') { await reloadCompanion(tab, true); reloaded = true; }
    const t0 = Date.now();
    let misses = 0;
    while (Date.now() - t0 < wait) {
      const r = await ping(tab);
      if (r) {
        // 0.53.0: no more reloading a quiet page before asking (every reload can need you again); a stale link is
        // found by the ask's own watch instead. A page that can't reach Claude at all (claude.use gave nothing) is reloaded.
        if (r.available === false && openIfMissing && !reloaded) { reloaded = true; if (await reloadCompanion(tab, false, 'page cannot reach Claude (claude.use gave nothing)')) continue; }
        // a fresh page connects by itself: give its first question a moment (answered, refused, or plainly waiting)
        if (knowsBusy(r) && 'refused' in r && !r.lastOkAt && !r.refused && r.busy && !waiting(r) && Date.now() - t0 < wait - 1000) { await sleep(800); continue; }
        return { tab, connected: !!r.connected && !r.refused, available: r.available !== false, reloaded, pong: r };
      }
      if (++misses === 3 && !reloaded && openIfMissing) { reloaded = true; if (await reloadCompanion(tab, false, 'tab did not answer 3 pings (' + (pingErr || 'no reply') + ')')) misses = 0; }
      await sleep(800);
    }
    note('companion tab did not answer', Math.round(wait / 1000) + ' s');
    throw new Error('The companion tab did not answer. Open it, make sure you are signed in to Claude, and reload the tab.');
  }
  // Reload the companion tab and wait until it answers again.
  // His button: also resets the cap on automatic reloads. If Claude still doesn't answer, the companion tab is
  // brought to the front: a Claude sign-in or permission prompt there can't be seen in a background tab.
  async function reconnect() {
    if (settings.useHelper !== false && (await helperHealth(true)).ok) { // the helper: one tiny question
      let ok = false; try { ok = (await askHelper('Reply with the single word OK.', false, 'quick', true)) != null; } catch (e) { health.err = e.message; }
      if (ok) { health.lastErr = 0; health.err = ''; }
      return { connected: ok, viaHelper: true, noAnswer: !ok };
    }
    await clearReloads();
    const tab = await findCompanionTab();
    if (tab) await reloadCompanion(tab, true);
    const st = await ensureCompanion(true);
    if (st.connected) { const ok = await probe(st.tab, PROBE_MS); if (ok) { health.lastErr = 0; health.err = ''; health.probeFails = 0; } else { health.lastErr = Date.now(); health.err = 'Reloaded, but Claude did not answer a test question.'; st.connected = false; st.noAnswer = true; } }
    if (!st.connected) { try { await chrome.tabs.update(st.tab.id, { active: true }); if (st.tab.windowId != null) await chrome.windows.update(st.tab.windowId, { focused: true }); st.shown = true; } catch {} }
    return st;
  }
  function status() { return { ...health, failing: health.lastErr > health.lastOk }; }

  async function focusCompanion() {
    const { tab } = await ensureCompanion(true);
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
  }

  // Speed (0.42, his ask): which Claude model each step uses. [quick translation, full breakdown]
  // The quick translation shows in a second or two; the word-by-word breakdown fills in after it.
  const TIERS = { fastest: ['quick', 'quick'], balanced: ['quick', 'default'], best: ['default', 'complex'] };
  function tiers(speed) { return TIERS[speed || (settings && settings.aiSpeed)] || TIERS.balanced; }

  async function askCompanion(prompt, json, tier, light) {
    // light = the quick translation step: never opens or reloads the tab (the breakdown asked at the same time does
    // that), one try, a short wait, and a failure doesn't mark the companion as failing
    const st = await ensureCompanion(!light, light ? 4000 : 25000);
    // 0.53.0: the page needs you (permission): shown to you and waited for, then the question goes on by itself
    const needConnect = () => { const e = new Error('Open the Claude companion tab once and press "Connect" so it may ask Claude for you.'); e.needsConnect = true; return e; };
    if (!st.connected || waiting(st.pong)) {
      if (light || !(await askForClick(st.tab, st.pong || { connected: st.connected }))) throw needConnect();
    }
    const once = async tab => {
      const id = Math.random().toString(36).slice(2);
      const main = sendToTab(tab.id, { type: 'km-ai', id, prompt, json: !!json, tier: tier || 'default' }, light ? QUICK_MS : settings.aiTimeoutMs || MAX_MS);
      // 0.45.3 (his ask: "connected" while it isn't, 2 min waits): no answer after WATCH_MS → is the link stale?
      // 0.50.1: asked without a test question (it waited behind this very question and got the tab reloaded):
      // the companion says it is still working and Claude showed a sign of life lately = keep waiting. The page is
      // gone, lost the question (reloaded) or Claude went silent for STUCK_MS = give up now (the caller asks again).
      let done = false;
      const watch = light ? null : (async () => {
        await sleep(settings.aiWatchMs || WATCH_MS);
        let misses = 0, probed = false;
        while (!done) {
          const p = await ping(tab);
          if (done) break;
          if (!p) { if (++misses >= 3) throw new Error('timeout (the companion tab stopped answering)'); }
          else if (knowsBusy(p)) {
            misses = 0;
            if (p.busy === 0) { await sleep(1500); if (done) break; const e = new Error('timeout (the companion tab lost the question)'); e.lost = true; throw e; }
            if (Date.now() - activeAt(p) > stuckMs()) throw new Error('timeout (Claude stopped answering)');
          } else if (!probed) { // a companion page from before 0.50.1: one test question, with time to wait its turn
            probed = true;
            if (!(await probe(tab, PROBE_MS)) && !done) throw new Error('timeout (the companion stopped answering)');
          }
          await sleep(3000);
        }
        return new Promise(() => {}); // the real answer won
      })();
      let r;
      try { r = await (watch ? Promise.race([main, watch]) : main); }
      catch (e) { // 0.53.0: the page reloaded under the question (a new artifact version): ask again, no reload of our own
        if (/message channel closed|Receiving end does not exist|back\/forward cache|message port closed/i.test(e.message || '')) e.lost = true;
        throw e;
      } finally { done = true; }
      if (!r.ok) { const e = new Error(r.error || 'The companion could not get an answer.'); e.code = r.code || ''; e.fromClaude = /rate limit|declined|not_granted|Press Connect/i.test(r.error || '') || !!r.code; throw e; }
      return json ? r.value : r.text;
    };
    try {
      const out = await once(st.tab);
      health.lastOk = Date.now(); return out;
    } catch (e) {
      if (light) throw e;
      note('question failed', (e.code ? e.code + ': ' : '') + e.message);
      if (e.code === 'not_granted') { // Claude wants your OK on the companion page: show it, then ask again
        if (await askForClick(st.tab, { refused: true, lastErr: e.message })) { const out = await once(st.tab); health.lastOk = Date.now(); return out; }
        throw needConnect();
      }
      if (e.fromClaude) { health.lastErr = Date.now(); health.err = e.message; throw e; }
      // the page went quiet (sleep, lost its connection to Claude, stuck): reload it and try once more.
      // 0.50.1: not if someone else just reloaded it (it lost the question: just ask again), and not past the cap
      try {
        if (!e.lost && !(await reloadCompanion(st.tab))) {
          const n = new Error('The companion tab is not answering and was already reloaded twice in the last few minutes. Press Reconnect, or open the companion tab and check it.');
          n.needsReconnect = true; throw n;
        }
        const again = await ensureCompanion(true);
        if ((!again.connected || waiting(again.pong)) && !(await askForClick(again.tab, again.pong || { connected: again.connected }))) throw needConnect();
        const out = await once(again.tab);
        health.lastOk = Date.now(); return out;
      } catch (e2) {
        health.lastErr = Date.now(); health.err = e2.message || e.message;
        if (!e2.needsConnect) e2.needsReconnect = true;
        throw e2;
      }
    }
  }

  async function askApi(prompt, json, tier) {
    const key = (settings.apiKey || '').trim();
    if (!key) throw new Error('No API key set in Settings.');
    // quick step: the small fast model; complex: your model with more effort
    const model = tier === 'quick' ? 'claude-haiku-5-5' : (settings.apiModel || 'claude-opus-5-5');
    const withFallback = !/haiku/.test(model);
    const effort = tier === 'complex' && (settings.apiEffort || 'low') === 'low' ? 'medium' : (settings.apiEffort || 'low');
    const body = {
      model,
      max_tokens: tier === 'quick' ? 1000 : 16000,
      ...(/haiku/.test(model) ? {} : { output_config: { effort } }),
      ...(withFallback ? { fallbacks: 'default' } : {}),
      messages: [{ role: 'user', content: prompt + (json ? '\n\nReply with only the JSON object, no code fence.' : '') }]
    };
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        ...(withFallback ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}),
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify(body)
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((j.error && j.error.message) || `API error ${res.status}`);
    if (j.stop_reason === 'refusal') throw new Error('Claude declined this request.');
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return json ? parseJSON(text) : text;
  }

  function parseJSON(text) {
    if (typeof text !== 'string') return text;
    const m = text.match(/\{[\s\S]*\}/);
    return JSON.parse(m ? m[0] : text);
  }

  // ---------- Claude Code on this Mac (0.54.0, his ask: no browser tab, no API key) ----------
  // The Kotoba helper (kotoba-mine/helper/server.js, started at login by helper/install.sh) runs Claude Code, signed
  // in with his Claude subscription, on 127.0.0.1:8767. Route "Your Claude subscription" uses it whenever it is
  // running and falls back to the companion tab when it isn't.
  const helperUrl = () => ((settings && settings.helperUrl) || 'http://127.0.0.1:8767').replace(/\/$/, '');
  const helper = { ok: false, at: 0, err: '', code: '', info: null, lastOk: 0 };
  let helperSeen = null; // last state written to the AI log (null: never checked)
  function setHelper(ok, err, info) {
    helper.ok = ok; helper.err = err || ''; if (info !== undefined) helper.info = info; helper.at = Date.now();
    if (helperSeen !== ok && (helperSeen !== null || ok)) note(ok ? 'Claude Code helper is running: questions go through it' : 'Claude Code helper not reachable: questions go through the companion tab', ok ? helper.info && helper.info.claudeVersion : helper.err);
    helperSeen = ok;
  }
  let healthQ = null;
  async function helperHealth(force) {
    if (!force && Date.now() - helper.at < (helper.ok ? 30000 : 10000)) return helper;
    if (healthQ) return healthQ;
    healthQ = (async () => {
      try {
        const r = await fetch(helperUrl() + '/health', { signal: AbortSignal.timeout(1500), cache: 'no-store' });
        const j = await r.json(); setHelper(!!j.ok, j.ok ? '' : j.error || 'Claude Code was not found on this Mac.', j);
      } catch { setHelper(false, 'The Kotoba helper is not running on this Mac.', null); }
      return helper;
    })();
    try { return await healthQ; } finally { healthQ = null; }
  }
  async function askHelper(prompt, json, tier, light) {
    let r;
    try {
      const res = await fetch(helperUrl() + '/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ prompt: prompt + (json ? '\n\nReply with only the JSON object, no code fence.' : ''), tier: tier || 'default' }),
        signal: AbortSignal.timeout(light ? 30000 : (settings.aiTimeoutMs || 150000)) });
      r = await res.json();
    } catch (e) {
      if (e.name !== 'TimeoutError') setHelper(false, 'The Kotoba helper stopped answering.');
      const err = new Error(e.name === 'TimeoutError' ? 'Claude Code did not answer in time.' : 'The Kotoba helper is not running on this Mac.'); err.helperDown = e.name !== 'TimeoutError'; throw err;
    }
    if (!r.ok) {
      helper.code = r.code || ''; note('Claude Code question failed', (r.code || '') + ': ' + (r.error || ''));
      const e = new Error(r.error || 'Claude Code gave no answer.'); e.code = r.code; e.fromClaude = true; throw e;
    }
    helper.code = ''; helper.lastOk = health.lastOk = Date.now(); return r.text;
  }
  function helperStatus() { return { ...helper }; }

  async function ask(prompt, { json = false, tier = 'default', light = false } = {}) {
    const mode = settings.aiMode || 'companion';
    if (mode === 'off') throw new Error('AI is turned off in Settings.');
    if (mode === 'apikey') return askApi(prompt, json, tier);
    let out;
    if (settings.useHelper !== false && (await helperHealth()).ok) {
      try { out = await askHelper(prompt, json, tier, light); }
      catch (e) { if (!e.helperDown || !settings.companionUrl) throw e; note('Claude Code helper stopped answering: this question goes through the companion tab'); }
    }
    if (out === undefined) out = await askCompanion(prompt, json, tier, light);
    return json ? (typeof out === 'string' ? parseJSON(out) : out) : out;
  }

  // ---------- prompts ----------
  // The owner's breakdown rules (INTERFACE_LANG = English, TARGET_LANG = Japanese), trimmed
  // to translation, literal, word by word and a short nuance.
  const BREAKDOWN_RULES = `You are a language API that does sentence breakdown-explanations.

Output EXACTLY these parts, in this order, and nothing else:

T: a natural English translation of the sentence.
L: a literal, close-to-the-Japanese English translation.
Then the word-by-word breakdown as numbered groups:
#1 chunk
#2 meaning
#3 note
N: the nuance, tone or implied meaning, in ONE short sentence (under 20 words).
R: readings check. List every NAME in the sentence (people, pets, places; in kanji OR kana, without ちゃん/さん/くん after it), and any kanji word whose reading here is unusual or easy to misread, as kanji=reading in hiragana, with (name) after names, separated by commas. Example: R: 唯=ゆい(name), しずか=しずか(name), 一昨日=おととい. Write R: none if there are none.

Rules for the word-by-word part:
Break the sentence into small, contiguous chunks, in order, covering the whole sentence.
Usually one chunk is one word with its particle. When several words work together as one phrase or set expression, keep them together as one chunk.
'Chunk' MUST be in its original language, copied exactly from the sentence.
'Meaning' MUST be in English and markedly different from the chunk (reworded, definition, synonyms).
'Note' is optional: at most 12 English words, only if it helps (for example a conjugation or what a particle is doing). Leave #3 empty otherwise. When the note names a verb or adjective form, use its common English name (non-past, past, te-form, negative, receptive (passive), causative, potential, volitional, imperative, ba-conditional, tara-conditional, polite masu form, contraction).
MAIN WORD (his rule): when a chunk is a verb, adjective or noun WITH grammar attached (endings, helper verbs, patterns such as 〜ことになった, 〜てしまった, 〜たい), #3 MUST start with that main word in dictionary form = its own English meaning, then what the rest adds. If it forms a set phrase with a nearby chunk, give that too. This note may be up to 20 words. Example: #1 切ることになった #2 it was decided they would make (the start) #3 切る = to cut; スタートを切る = to make a start; past of 〜ことになる
Do NOT give parts of speech, grammar lessons, or grammar labels.
ALWAYS count like so: #1 ... #2 ... #3 ..., then #4 ... only for grammar chunks. DO NOT count higher than #4.

#4 only for a chunk whose meaning depends on grammar (a conjugation, or a pattern such as 〜てもらえますか, 〜わけじゃない, 〜ばかり): the pattern's name, a few characters, right after its #3. Example: #4 〜てもらえますか
ALWAYS give #4 when a chunk holds a common JLPT N5 to N2 grammar point, even inside a longer chunk: for example 〜ように, 〜ほうがいい, 〜より, 〜ために, 〜はず, 〜そうだ, 〜らしい, 〜ばかり, 〜ながら, 〜ても, 〜なければならない, 〜ことにする, 〜わけ. Name the grammar point itself (#4 〜ように), not the whole chunk.
Leave #4 out for plain words, names and simple particles.
DO NOT OUTPUT dot-points, dashes, or titles like 'Chunk:'.
DO NOT OUTPUT readings or romaji/furigana/pronunciations anywhere except the R: line.
DO NOT OUTPUT the original sentence.
DO NOT OUTPUT quotation marks in the chunk or meaning.
Apart from the chunks themselves, the main words in #3 and the pattern names in #4, ONLY output English.`;

  function breakdownPrompt(sentence, before, after) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `${BREAKDOWN_RULES}${styleNote()}\n\n${ctx ? 'Context, for meaning only, do not break these down:\n' + ctx + '\n\n' : ''}TARGET: ${sentence}`;
  }

  // The fast first step: only the translation, so it can show while the breakdown is still coming.
  function quickPrompt(sentence, before = [], after = []) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `Translate the Japanese TARGET line into natural English.${ctx ? ' The context is only there to get the meaning right; do not translate it.\n\n' + ctx : ''}\n\nReply with exactly one line and nothing else:\nT: the English translation\n\nTARGET: ${sentence}`;
  }
  // 0.44: Parts + Pattern of one grammar chunk, asked only when you open its toggle (keeps the breakdown itself short)
  // Cure Dolly is his grammar reference (GRAMMAR-STYLE.md): every explanation follows its way of explaining.
  function styleNote() { return typeof CureDolly !== 'undefined' ? '\n\nHow meanings, notes and patterns explain grammar:\n' + CureDolly.STYLE : ''; }
  function deepPrompt(chunk, sentence, name) {
    return `A Japanese learner is looking at the chunk 「${chunk}」 in this sentence: ${sentence}${name ? `\nIts grammar pattern: ${name}` : ''}

Reply with exactly these three lines and nothing else:
#4 the parts, separated by " ; ", each as: piece = dictionary form (English meaning), what it is (te-form, helper verb, helper adjective…)
#5 a word-for-word literal English of the chunk
#6 pattern | what it does, in one short sentence | other forms and how they differ, separated by " ; " | one SUPER short, basic example with easy N5 words = its English

Example for 話してもらえますか:
#4 話して = 話す (to speak), te-form ; もらえ = もらう (to receive a favor) + potential helper る (is possible) ; ます (polite) ; か (question)
#5 can I receive the favor of you speaking?
#6 〜てもらえますか | asks someone to do something for you, politely | politer: 〜てもらえませんか？ ; casual: 〜てもらえる？ ; softer than 〜てください, which sounds more like an instruction | 来てもらえますか？ = Could you come?

No readings, romaji or furigana.${styleNote()}`;
  }
  function parseDeep(chunk, text) {
    const c = parseBreakdown('#1 ' + chunk + '\n' + String(text || '').replace(/^\s*#4/m, '#4 PARTS')).chunks[0] || {};
    return { parts: c.parts || [], lit: c.lit || '', pattern: c.pattern || null };
  }
  async function deep(chunk, sentence, name) {
    const d = parseDeep(chunk, await ask(deepPrompt(chunk, sentence, name), { tier: tiers()[1] }));
    if (!d.parts.length && !d.pattern) throw new Error('No details in the answer.');
    return d;
  }

  // 0.45.5 (his ask: "Anki cards should always have that breakdown"): Parts + Pattern of every grammar chunk (#4) that
  // isn't loaded yet, asked at once, each with its own time limit. A chunk that fails just keeps its pattern name.
  async function fillGrammar(bd, sentence, ms = 45000) {
    const todo = ((bd && bd.chunks) || []).filter(c => c.gram && !(c.pattern && c.pattern.name)).slice(0, 5);
    await Promise.all(todo.map(c => Promise.race([deep(c.chunk, sentence, c.gram).then(d => Object.assign(c, d)), new Promise(r => setTimeout(r, ms))]).catch(() => {})));
    return bd;
  }

  // Quick translation of one line: {translation}. Errors are thrown; callers just keep waiting for the breakdown.
  // solo (0.66.0) = asked on its own (V), no breakdown beside it: it may open or reconnect the companion itself
  async function quick(sentence, before, after, speed, solo) {
    const txt = await ask(quickPrompt(sentence, before, after), { tier: tiers(speed)[0], light: !solo });
    const translation = parseQuick(txt);
    if (!translation) throw new Error('No translation in the answer.');
    return { translation };
  }
  function parseQuick(text) {
    const src = String(text || '').trim(), m = src.match(/^\s*T\s*[:：]\s*(.+)$/m);
    return (m ? m[1] : src.split('\n')[0] || '').trim();
  }

  // Parse T:/L:/N: lines and "#1 chunk / #2 meaning / #3 note" groups.
  function parseBreakdown(text) {
    const src = String(text || '').replace(/\r/g, '');
    const grab = k => { const m = src.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.+)$', 'm')); return m ? m[1].trim() : ''; };
    const res = { translation: grab('T'), literal: grab('L'), nuance: grab('N'), chunks: [], readings: [] };
    for (const part of grab('R').split(/[,、，]/)) {
      const m = part.trim().match(/^([^=＝\s]+)\s*[=＝]\s*([\u3040-\u30ffー]+)\s*(\(name\)|（name）|\(名前\))?\s*$/i);
      if (m && (/[\u4e00-\u9fff]/.test(m[1]) || (m[3] && /^[\u3040-\u30ffー]+$/.test(m[1])))) res.readings.push({ surface: m[1], reading: m[2], name: !!m[3] });
    }
    const body = src.replace(/^\s*[TLNR]\s*[:：].*$/gm, '');
    let cur = null;
    for (const part of body.split(/(?=#[1-6][\s.:)])/)) {
      const m = part.match(/^#([1-6])[\s.:)]*([\s\S]*)$/);
      if (!m) continue;
      const val = m[2].trim().replace(/[,，]\s*$/, '');
      if (m[1] === '1') { cur = { chunk: val.replace(/["“”「」]/g, ''), meaning: '', explanation: '' }; res.chunks.push(cur); }
      else if (cur && m[1] === '2') cur.meaning = val.replace(/["“”]/g, '');
      else if (cur && m[1] === '3') cur.explanation = val;
      // 0.43: grammar chunks: #4 parts, #5 literal, #6 pattern | use | variants | example
      else if (cur && m[1] === '4' && val) { if (/^PARTS/.test(val)) cur.parts = val.replace(/^PARTS\s*/, '').split(/\s*[;；]\s*/).map(x => x.trim()).filter(Boolean).slice(0, 8); else cur.gram = val.slice(0, 40); } // 0.44: #4 = pattern name; its parts come from deepPrompt (#4PARTS)
      else if (cur && m[1] === '5' && val) cur.lit = val;
      else if (cur && m[1] === '6' && val) { const f = val.split(/\s*[|｜]\s*/); if (f[0]) cur.pattern = { name: f[0], use: f[1] || '', variants: (f[2] || '').split(/\s*[;；]\s*/).filter(Boolean).slice(0, 5), example: f.slice(3).join(' | ') }; }
    }
    res.chunks = res.chunks.filter(c => c.chunk);
    return res;
  }

  // hidden = the exact text the blank covers (並べたくて for 並べる): the hint is written for that form (0.59.0, his ask)
  // fromJa (0.61.0, meanings from the Japanese dictionary): the general meaning also comes from the Japanese definition
  function cardPrompt(word, sentence, jaDef, hidden, fromJa) {
    const hid = String(hidden || '').trim() || word;
    return `A Japanese learner is making a flashcard for the word 「${word}」 as used in this sentence:
${sentence}
${jaDef ? `\nMonolingual (Japanese) dictionary definition:\n${jaDef.slice(0, 1500)}\n` : ''}
Return a JSON object:
{
  "definition_en": "${jaDef ? 'a faithful English translation of the Japanese definition above, keeping its sense numbering' : 'an English definition of the word'}",
  "meaning_core": "what 「${word}」 means in general, on its own, NOT tied to this sentence: 2 to 6 English words, ${jaDef && fromJa ? 'the main sense of the Japanese definition above, in English' : 'its main dictionary sense'} (並べる = to line up; to place side by side)",
  "meaning_here": "what the word means in this sentence, in a few English words",
  "set_phrase": "if the meaning here comes from a set phrase or idiom that 「${word}」 is part of in this sentence (机を並べる = sit side by side at desks; 気が付く), that phrase in its dictionary form, else an empty string",
  "set_phrase_meaning": "the set phrase's meaning in a few English words, plus what it implies when that differs (sit side by side at desks → study or work together), else an empty string",
  "hint": "shown in the blank that replaces 「${hid}」 in the sentence. The learner reads the sentence aloud and must work out 「${hid}」 WITH its endings from this hint, so put the meaning of EVERY ending into the English, not only the verb: 並べたくて = wanting to line up (and so…); 食べられなかった = couldn't eat; 待ってください = please wait; 行きました = went (polite); 来てしまった = ended up coming; 見ている = is watching; 走れば = if (someone) runs. Never give the plain 'to …' meaning when the hidden text is conjugated; a plain dictionary form or a noun gets its plain meaning. 1 to 8 English words for 「${hid}」 itself, in the sense it has here. When English can't show an ending, add it in round brackets at the end, 1 to 3 plain words: (polite), (and then…), (and so…), (casual), (command). Never name the Japanese form (no 'te-form'). Leave out what the words around the blank already say (in お互い ありがたい, the hint is 'welcome; appreciated', not 'good for both'). A complete phrase, no Japanese",
  "sentence_en": "natural English translation of the sentence",
  "note": "one sentence on how the word is used here (stem + helper verbs, which particle marks what)",
  "word_check": {
    "surface": "the exact text of the word as written in the sentence where 「${word}」 was picked, with its endings (放っておけ, 立て, 向いてん, おっと)",
    "dictionary_form": "the dictionary form of THAT word as it is really used here. A word splitter picked 「${word}」 and can be wrong: 放っておけ is 放っておく (not 放つ), そこに立て is 立つ (not 立てる), 向いてる is 向く (not 向かう), 足りてない is 足りる (not 足る), おっと is おっと (not 織る). If 「${word}」 is right, repeat it exactly",
    "reading": "the dictionary form in hiragana"
  }
}
If the dictionary form differs from 「${word}」, write definition_en, meaning_here and note for the real word, and the hint for word_check's surface, with its endings.${styleNote()}`;
  }
  // 0.50.0 (his ask: cards taught 放つ for 放っておけ, 立てる for そこに立て): the card's word as Claude reads it in the
  // sentence, or null when it agrees with the splitter's pick. {word, reading, surface}
  function wordCheck(ai, picked) {
    const c = ai && typeof ai === 'object' && ai.word_check;
    if (!c || typeof c !== 'object') return null;
    const word = String(c.dictionary_form || '').trim(), reading = String(c.reading || '').trim(), surface = String(c.surface || '').trim();
    if (!word || word.length > 20 || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(word) || word === String(picked || '').trim()) return null;
    if (reading && !/^[\u3040-\u309fー]+$/.test(reading)) return null;
    return { word, reading, surface };
  }

  // 0.56.0 (his ask: "a simple sentence with words I already know … other example uses and context … one or two at the
  // bottom of the card"): Claude writes a few short everyday sentences that use the card's word in OTHER situations,
  // built from words he knows (a sample of his known words goes in the prompt). The caller parses each one, counts the
  // words he doesn't know yet and keeps the simplest (pickExamples). kana = the whole sentence in hiragana, so the
  // furigana on the card come from Claude's reading of it, same as the card's own lines (his card-readings rule).
  function examplesPrompt(word, reading, meaning, sentence, known, n = 4) {
    const list = (known || []).slice(0, 300).join('、');
    return `A Japanese learner is making a flashcard for 「${word}」${reading && reading !== word ? `（${reading}）` : ''}${meaning ? ` = ${meaning}` : ''}. They met it in this sentence:
${sentence}

Write ${n} NEW, very simple everyday Japanese sentences that use 「${word}」 in other situations, so the learner sees how else it is used and its nuance.
- Each sentence is short (under 20 characters) and natural; plain or polite style is fine.
- Build them from very common words, ideally only words from the learner's known words below (any form of them). Apart from 「${word}」, avoid words that are not in that list.
- Show different uses or contexts: not the same situation as the sentence above, and not the same use twice.
- Use 「${word}」 itself (any form: 食べた, 食べない…) in the same meaning or a closely related common one.
${list ? `\nThe learner's known words (a sample):\n${list}\n` : ''}
For each sentence give:
"ja": the sentence; "kana": the whole sentence in hiragana, read the way it is said (keep the kana it already has, katakana words stay katakana, no spaces or punctuation); "part": the exact text of 「${word}」 as written in the sentence, with its endings; "en": natural English; "use": what this sentence shows about the word, in 3 to 8 English words.

Answer with JSON only: {"examples":[{"ja":"…","kana":"…","part":"…","en":"…","use":"…"}]}`;
  }
  // 0.56.0: the card's top lines from the cardPrompt answer: core = the word in general, phrase + phraseMeaning = the
  // set phrase that makes its meaning here (机を並べる), here = its meaning in this sentence
  function meanings(ai) {
    const t = v => String(v || '').replace(/\s+/g, ' ').trim();
    if (!ai || typeof ai !== 'object') return { core: '', here: '', phrase: '', phraseMeaning: '' };
    const phrase = t(ai.set_phrase), pm = t(ai.set_phrase_meaning);
    return { core: /[\u3040-\u30ff\u4e00-\u9fff]/.test(t(ai.meaning_core)) ? '' : t(ai.meaning_core).slice(0, 80), here: t(ai.meaning_here),
      phrase: phrase && pm && phrase.length <= 20 && /[\u3040-\u30ff\u4e00-\u9fff]/.test(phrase) ? phrase : '', phraseMeaning: phrase && pm ? pm : '' };
  }
  // [{ja, kana, part, en, use}] with "part" really in "ja"; [] when the answer doesn't fit
  function parseExamples(a) {
    const list = a && typeof a === 'object' && Array.isArray(a.examples) ? a.examples : [];
    const seen = new Set();
    return list.map(x => x && typeof x === 'object' ? {
      ja: String(x.ja || '').trim(), kana: String(x.kana || '').trim(), part: String(x.part || '').trim(),
      en: String(x.en || '').trim(), use: String(x.use || '').trim() } : null)
      .filter(x => x && x.ja && x.ja.length <= 40 && /[\u3040-\u30ff\u4e00-\u9fff]/.test(x.ja) && x.en && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(x.en)
        && x.part && x.ja.includes(x.part) && !seen.has(x.ja) && seen.add(x.ja));
  }
  // the n simplest: fewest words he doesn't know yet (unknown[i]), then the shortest; Claude's order breaks ties
  function pickExamples(list, unknown, n) {
    return list.map((x, i) => ({ x, i, u: unknown[i] || 0 }))
      .sort((a, b) => a.u - b.u || (a.u ? a.x.ja.length - b.x.ja.length : 0) || a.i - b.i)
      .slice(0, Math.max(0, n)).sort((a, b) => a.i - b.i).map(o => ({ ...o.x, unknown: o.u }));
  }

  // 0.49.6 (his ask: a card's furigana must never disagree with its explanation): every line on a card, in kana, read
  // the way it is said here. JP.kanaFix lines this up with the tokenizer's words and fixes the ones it read wrong.
  function kanaPrompt(lines) {
    return `Write each Japanese line below in hiragana, exactly as it is read aloud in this context (think about which word each kanji is part of: 誤解生んでない → ごかいうんでない).
Keep every kana that is already in the line unchanged (write the particles は, へ, を as は, へ, を), keep katakana words in katakana, and leave out punctuation and spaces. Numbers in words: write how they are read (3人 → さんにん).

${lines.map((t, k) => (k + 1) + '. ' + t).join('\n')}

Answer with JSON only: {"kana": ["line 1 in kana", "line 2 in kana"]}`;
  }
  // [kana per line] or null (no AI, error, wrong answer)
  async function kana(lines, ms = 45000) {
    lines = (lines || []).map(t => String(t || '').trim());
    if (!lines.some(t => /[\u4e00-\u9fff\u3400-\u4dbf々〆ヶ0-9０-９]/.test(t))) return lines.map(() => null);
    const r = await Promise.race([ask(kanaPrompt(lines), { json: true, tier: tiers()[1] }).catch(() => null), new Promise(res => setTimeout(() => res(null), ms))]);
    const out = r && Array.isArray(r.kana) ? r.kana : null;
    return out && out.length === lines.length ? out.map(x => typeof x === 'string' ? x : null) : null;
  }

  // The English shown in a cloze blank. The first source that works, as whole phrases: alternatives ("a / b; c") that
  // don't fit in 5 words are dropped, but a phrase is never cut in the middle. Skips sources with Japanese in them
  // (they would give the answer away).
  const JA_RE = /[\u3040-\u30ff\u3400-\u9fff々〆ヶ]/;
  const shortHint = (...sources) => shortHintMax(5, ...sources);
  function shortHintMax(MAX, ...sources) {
    const count = t => t.split(/\s+/).filter(Boolean).length;
    for (const src of sources) {
      const raw = String(src || '').replace(/\s+/g, ' ').trim();
      if (!raw || JA_RE.test(raw)) continue;
      const bare = raw.replace(/\s*[(（\[][^()（）\[\]]*[)）\]]/g, '').trim();
      const text = /[a-z0-9]/i.test(bare) ? bare : raw.replace(/[()（）\[\]]/g, '');
      const tidy = list => list.map(x => x.trim().replace(/^[,;\s]+|[,;.\s]+$/g, '')).filter(Boolean);
      let parts = tidy(text.split(/[;；]|\s\/\s/));
      if (parts.length && count(parts[0]) > MAX) parts = tidy(text.split(/[,;；]|\s\/\s/));
      if (!parts.length) continue;
      const out = [parts[0]];
      for (const p of parts.slice(1)) { if (count([...out, p].join(' ')) > MAX) break; out.push(p); }
      return out.join('; ');
    }
    return '';
  }

  // 0.59.0 (his ask: "guess the right word with the conjugation"): Claude's hint for the hidden form, kept with the
  // short bracket that carries an ending English can't show: "wanting to line up (and so…)", "went (polite)"
  function formHint(src) {
    const raw = String(src || '').replace(/\s+/g, ' ').trim(), m = raw.match(/^(.*\S)\s*[(（]([^()（）]+)[)）][.\s]*$/);
    const main = shortHintMax(8, m ? m[1] : raw), tag = m ? m[2].trim() : '';
    return main && tag && tag.split(' ').length <= 4 && !JA_RE.test(tag) ? `${main} (${tag})` : main;
  }
  // the breakdown's meaning of exactly the hidden text (並べたくて = wanting to line up side by side), or ''
  function chunkHint(bd, hidden) {
    const clean = t => String(t || '').replace(/[\s、。！？!?,.…「」『』]/g, ''), h = clean(hidden);
    const c = h && ((bd && bd.chunks) || []).find(c => clean(c.chunk) === h);
    return c ? c.meaning || '' : '';
  }

  // 0.61.0 (his ask: the Japanese dictionary as the source of meanings, shown in English): one entry → {core, text}.
  // core = the main sense in a few words (top of the pop-up, word lists), text = every sense in English
  function defPrompt(word, jaDef) {
    return `Below is the Japanese monolingual dictionary entry for 「${word}」. Put it into clear English for a learner. Stay with what the entry says: keep the distinctions and nuance it makes, and do not swap in a stock Japanese-English gloss.
Reply in exactly this format, nothing else:
M: the main sense in 2 to 6 English words (no Japanese)
1. first sense, translated in full but concise
2. next sense (one line per sense, in the entry's order; leave out example sentences, etymology and inflection tables)
If the entry only points to another spelling or word, say which one and give its meaning.

${jaDef.slice(0, 3000)}`;
  }
  function parseDef(text) {
    const src = String(text || '').replace(/\r/g, '').trim(), m = src.match(/^\s*M\s*[:：]\s*(.+)$/m);
    const core = m && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(m[1]) ? m[1].trim().slice(0, 80) : '';
    return { core, text: (m ? src.replace(m[0], '') : src).trim() || core };
  }
  async function translateDef(word, jaDef, light = false) { // light: one try, 10 s (hovering)
    const d = parseDef(await ask(defPrompt(word, jaDef), { tier: tiers()[0], light }));
    if (!d.text) throw new Error('No translation in the answer.');
    return d;
  }

  return { defPrompt, parseDef, translateDef, note, logText, helperHealth, helperStatus, __test: { quiet() { testShift = 11 * 60000; health.lastProbe = 0; } }, configure, ask, tiers, ensureCompanion, focusCompanion, reconnect, status, liveCheck, breakdownPrompt, parseBreakdown, quickPrompt, parseQuick, quick, deepPrompt, parseDeep, deep, fillGrammar, cardPrompt, wordCheck, shortHint, formHint, chunkHint, kanaPrompt, kana, examplesPrompt, parseExamples, pickExamples, meanings };
})();
