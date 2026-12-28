// The link to Kotoba Mine: words, Claude, furigana and Anki cards all come from there (kotoba-mine/extension/js/external.js).
'use strict';
const KM = (() => {
  let id = null;
  async function find() {
    if (id) return id;
    const all = await chrome.management.getAll();
    const km = all.find(e => e.enabled && e.type === 'extension' && e.name === 'Kotoba Mine');
    return (id = km ? km.id : null);
  }
  async function send(msg, ms = 100000) {
    const to = await find();
    if (!to) throw new Error('Kotoba Mine is not installed, or it is turned off.');
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('No answer from Kotoba Mine. Try again.')), ms); });
    let res;
    try { res = await Promise.race([chrome.runtime.sendMessage(to, msg), late]); }
    catch (e) { id = null; throw /Receiving end|Could not establish|port closed/.test(e.message) ? new Error('Update Kotoba Mine to 0.64 or newer, then reload it.') : e; }
    finally { clearTimeout(timer); }
    if (!res) throw new Error('Update Kotoba Mine to 0.64 or newer, then reload it.');
    if (res.error) throw new Error(res.error);
    return res;
  }
  async function ask(prompt, { grammar = false } = {}) {
    const { text } = await send({ type: 'km-ai', prompt: prompt + '\n\nReply with only the JSON object, no code fence.', grammar, tier: 'default' });
    const m = String(text || '').match(/\{[\s\S]*\}/);
    try { return JSON.parse(m[0]); } catch { throw new Error('Claude answered in a form I could not read. Try again.'); }
  }
  return { send, ask };
})();
