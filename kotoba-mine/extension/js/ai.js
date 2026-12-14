// AI access. Two routes:
//  1. "companion": a Claude artifact page (open in a pinned tab) that asks Claude on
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

  async function findCompanionTab() {
    const pat = companionPattern();
    if (!pat) return null;
    const tabs = await chrome.tabs.query({ url: pat });
    return tabs[0] || null;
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
  const health = { lastOk: 0, lastErr: 0, err: '', reloads: 0 };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const STALE_MS = 30 * 60000;
  async function reloadCompanion(tab) {
    health.reloads++;
    await chrome.tabs.reload(tab.id).catch(() => {});
    await sleep(1500);
  }
  // Returns {tab, connected} or throws with a friendly message.
  // A tab Chrome put to sleep (memory saver) or a page that stopped answering is reloaded once by itself.
  async function ensureCompanion(openIfMissing = true, wait = 25000) {
    let tab = await findCompanionTab();
    if (!tab) {
      if (!openIfMissing) throw new Error('Companion tab is not open.');
      if (!companionPattern()) throw new Error('Set the companion artifact link in Settings first.');
      tab = await chrome.tabs.create({ url: settings.companionUrl.trim(), pinned: true, active: false });
    }
    chrome.tabs.update(tab.id, { autoDiscardable: false }).catch(() => {}); // keep Chrome from putting it to sleep
    let reloaded = false;
    if (tab.discarded || tab.status === 'unloaded') { await reloadCompanion(tab); reloaded = true; }
    const t0 = Date.now();
    let lastErr = null, misses = 0;
    while (Date.now() - t0 < wait) {
      try {
        const r = await sendToTab(tab.id, { type: 'km-ping' }, 2500);
        if (r && r.ok) {
          // the companion says when it last got an answer from Claude: after a long quiet spell its link to Claude
          // often goes stale, so a fresh page is loaded before asking (a few seconds instead of a hang)
          if (openIfMissing && !reloaded && r.lastOkAt && Date.now() - r.lastOkAt > STALE_MS) { await reloadCompanion(tab); reloaded = true; continue; }
          return { tab, connected: !!r.connected, available: r.available !== false, reloaded };
        }
      } catch (e) { lastErr = e; }
      if (++misses === 3 && !reloaded && openIfMissing) { await reloadCompanion(tab); reloaded = true; }
      await sleep(800);
    }
    throw new Error('The companion tab did not answer. Open it, make sure you are signed in to Claude, and reload the tab. (' + (lastErr && lastErr.message) + ')');
  }
  // Reload the companion tab and wait until it answers again.
  async function reconnect() {
    const tab = await findCompanionTab();
    if (tab) await reloadCompanion(tab);
    const st = await ensureCompanion(true);
    if (st.connected) { health.lastErr = 0; health.err = ''; }
    return st;
  }
  function status() { return { ...health, failing: health.lastErr > health.lastOk }; }

  async function focusCompanion() {
    const { tab } = await ensureCompanion(true);
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
  }

  async function askCompanion(prompt, json) {
    const st = await ensureCompanion(true);
    if (!st.connected) {
      const e = new Error('Open the Claude companion tab once and press "Connect" so it may ask Claude for you.');
      e.needsConnect = true;
      throw e;
    }
    const once = async tab => {
      const id = Math.random().toString(36).slice(2);
      const r = await sendToTab(tab.id, { type: 'km-ai', id, prompt, json: !!json }, settings.aiTimeoutMs || 120000);
      if (!r.ok) { const e = new Error(r.error || 'The companion could not get an answer.'); e.fromClaude = /rate limit|declined|not_granted|Press Connect/i.test(r.error || ''); throw e; }
      return json ? r.value : r.text;
    };
    try {
      const out = await once(st.tab);
      health.lastOk = Date.now(); return out;
    } catch (e) {
      if (e.fromClaude) { health.lastErr = Date.now(); health.err = e.message; throw e; }
      // the page went quiet (sleep, lost its connection to Claude, stuck): reload it and try once more
      try {
        await reloadCompanion(st.tab);
        const again = await ensureCompanion(true);
        if (!again.connected) { const n = new Error('Open the Claude companion tab once and press "Connect" so it may ask Claude for you.'); n.needsConnect = true; throw n; }
        const out = await once(again.tab);
        health.lastOk = Date.now(); return out;
      } catch (e2) {
        health.lastErr = Date.now(); health.err = e2.message || e.message;
        if (!e2.needsConnect) e2.needsReconnect = true;
        throw e2;
      }
    }
  }

  async function askApi(prompt, json) {
    const key = (settings.apiKey || '').trim();
    if (!key) throw new Error('No API key set in Settings.');
    const model = settings.apiModel || 'claude-opus-5-5';
    const withFallback = !/haiku/.test(model);
    const body = {
      model,
      max_tokens: 16000,
      output_config: { effort: settings.apiEffort || 'low' },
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

  async function ask(prompt, { json = false } = {}) {
    const mode = settings.aiMode || 'companion';
    if (mode === 'off') throw new Error('AI is turned off in Settings.');
    if (mode === 'apikey') return askApi(prompt, json);
    const out = await askCompanion(prompt, json);
    return json ? (typeof out === 'string' ? parseJSON(out) : out) : out;
  }

  // ---------- prompts ----------
  // Anthony's breakdown rules (INTERFACE_LANG = English, TARGET_LANG = Japanese), trimmed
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
R: readings check. List every NAME written in kanji in the sentence, and any kanji word whose reading here is unusual or easy to misread, as kanji=reading in hiragana, with (name) after names, separated by commas. Example: R: 唯=ゆい(name), 一昨日=おととい. Write R: none if there are none.

Rules for the word-by-word part:
Break the sentence into small, contiguous chunks, in order, covering the whole sentence.
Usually one chunk is one word with its particle. When several words work together as one phrase or set expression, keep them together as one chunk.
'Chunk' MUST be in its original language, copied exactly from the sentence.
'Meaning' MUST be in English and markedly different from the chunk (reworded, definition, synonyms).
'Note' is optional: at most 12 English words, only if it helps (for example a conjugation or what a particle is doing). Leave #3 empty otherwise. When the note names a verb or adjective form, use its common English name (non-past, past, te-form, negative, passive, causative, potential, volitional, imperative, ba-conditional, tara-conditional, polite masu form, contraction).
Do NOT give parts of speech, grammar lessons, or grammar labels.
ALWAYS count like so: #1 ... #2 ... #3 ... DO NOT count higher.
DO NOT OUTPUT dot-points, dashes, or titles like 'Chunk:'.
DO NOT OUTPUT readings, brackets, or romaji/furigana/pronunciations anywhere except the R: line.
DO NOT OUTPUT the original sentence.
DO NOT OUTPUT quotation marks in the chunk or meaning.
Apart from the chunks themselves, ONLY output English.`;

  function breakdownPrompt(sentence, before, after) {
    const ctx = [before.length ? 'Previous lines: ' + before.join(' / ') : '', after.length ? 'Following lines: ' + after.join(' / ') : ''].filter(Boolean).join('\n');
    return `${BREAKDOWN_RULES}\n\n${ctx ? 'Context, for meaning only, do not break these down:\n' + ctx + '\n\n' : ''}TARGET: ${sentence}`;
  }

  // Parse T:/L:/N: lines and "#1 chunk / #2 meaning / #3 note" groups.
  function parseBreakdown(text) {
    const src = String(text || '').replace(/\r/g, '');
    const grab = k => { const m = src.match(new RegExp('^\\s*' + k + '\\s*[:：]\\s*(.+)$', 'm')); return m ? m[1].trim() : ''; };
    const res = { translation: grab('T'), literal: grab('L'), nuance: grab('N'), chunks: [], readings: [] };
    for (const part of grab('R').split(/[,、，]/)) {
      const m = part.trim().match(/^([^=＝\s]+)\s*[=＝]\s*([\u3040-\u30ffー]+)\s*(\(name\)|（name）|\(名前\))?\s*$/i);
      if (m && /[\u4e00-\u9fff]/.test(m[1])) res.readings.push({ surface: m[1], reading: m[2], name: !!m[3] });
    }
    const body = src.replace(/^\s*[TLNR]\s*[:：].*$/gm, '');
    let cur = null;
    for (const part of body.split(/(?=#[123][\s.:)])/)) {
      const m = part.match(/^#([123])[\s.:)]*([\s\S]*)$/);
      if (!m) continue;
      const val = m[2].trim().replace(/[,，]\s*$/, '');
      if (m[1] === '1') { cur = { chunk: val.replace(/["“”「」]/g, ''), meaning: '', explanation: '' }; res.chunks.push(cur); }
      else if (cur && m[1] === '2') cur.meaning = val.replace(/["“”]/g, '');
      else if (cur && m[1] === '3') cur.explanation = val;
    }
    res.chunks = res.chunks.filter(c => c.chunk);
    return res;
  }

  function cardPrompt(word, sentence, jaDef) {
    return `A Japanese learner is making a flashcard for the word 「${word}」 as used in this sentence:
${sentence}
${jaDef ? `\nMonolingual (Japanese) dictionary definition:\n${jaDef.slice(0, 1500)}\n` : ''}
Return a JSON object:
{
  "definition_en": "${jaDef ? 'a faithful English translation of the Japanese definition above, keeping its sense numbering' : 'an English definition of the word'}",
  "meaning_here": "what the word means in this sentence, in a few English words",
  "sentence_en": "natural English translation of the sentence",
  "note": "one sentence on how the word is used or conjugated here"
}`;
  }

  function translateDefPrompt(word, jaDef) {
    return `Translate this Japanese monolingual dictionary entry for 「${word}」 into clear English. Keep the sense numbering, translate example sentences too, and keep it concise. Reply with only the translation.\n\n${jaDef.slice(0, 3000)}`;
  }

  return { configure, ask, ensureCompanion, focusCompanion, reconnect, status, breakdownPrompt, parseBreakdown, cardPrompt, translateDefPrompt };
})();
