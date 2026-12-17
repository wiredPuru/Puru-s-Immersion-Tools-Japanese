const DEFAULTS = { enabled: true, disabledSites: [], types: { n: true, v: true, a: true, d: true }, statuses: { KNOWN: true, LEARNING: false, COMMON: false }, commonTop: 2000,
  furigana: 'on', pitchColors: false, katakana: false, wideSpaces: false, guessAmbiguous: false, excludedEn: [], excludedJa: [], kmId: '', keys: {} };
const $ = id => document.getElementById(id);
let host = null, S = null;

function ago(t) { if (!t) return 'never'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
async function showStatus() {
  const st = await chrome.runtime.sendMessage({ type: 'ke-status' });
  const box = $('status'), t = $('statusText');
  if (st.error && !(st.index && st.index.count)) { box.className = 'status bad'; t.innerHTML = '<b>Not connected.</b> ' + esc(st.error); return; }
  box.className = 'status ' + (st.error ? 'bad' : 'ok');
  const i = st.index;
  t.innerHTML = i ? `<b>${st.error ? 'Using saved words' : 'Connected'}</b> · ${i.count.toLocaleString()} words, ${i.mapped.toLocaleString()} have English<br>Updated ${ago(i.built)}${st.error ? ' · ' + esc(st.error) : ''}` : '<b>Connected</b> · reading your words…';
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
$('refresh').onclick = async () => {
  $('statusText').textContent = 'Reading your words from Kotoba Mine…';
  const r = await chrome.runtime.sendMessage({ type: 'ke-build', force: true });
  if (r && r.error) { $('status').className = 'status bad'; $('statusText').innerHTML = '<b>Not connected.</b> ' + esc(r.error); }
  else showStatus();
};

function chips(id, attr, isOn, onClick) {
  for (const b of document.querySelectorAll(`#${id} .chip`)) { b.classList.toggle('on', isOn(b.dataset[attr])); b.onclick = () => onClick(b.dataset[attr]); }
}
function list(id, items, remove) {
  const el = $(id); el.textContent = '';
  if (!items.length) { el.innerHTML = '<span class="empty" style="border:0;background:none;padding:0">None</span>'; return; }
  for (const x of items) { const s = document.createElement('span'); s.textContent = x; const b = document.createElement('button'); b.textContent = '×'; b.title = 'Remove'; b.onclick = () => remove(x); s.appendChild(b); el.appendChild(s); }
}
const save = o => chrome.storage.sync.set(o);
function render() {
  $('global').checked = S.enabled;
  $('site').checked = !!host && !S.disabledSites.includes(host);
  $('site').disabled = !host || !S.enabled;
  $('host').textContent = host || 'not available on this page';
  $('pitch').checked = S.pitchColors; $('guess').checked = S.guessAmbiguous; $('kata').checked = S.katakana; $('spaces').checked = S.wideSpaces;
  chips('types', 't', t => S.types[t], t => save({ types: { ...S.types, [t]: !S.types[t] } }));
  chips('statuses', 's', s => S.statuses[s], s => save({ statuses: { ...S.statuses, [s]: !S.statuses[s] } }));
  $('commonRow').hidden = !S.statuses.COMMON;
  chips('commonTop', 'n', n => +n === S.commonTop, n => save({ commonTop: +n }));
  if (S.statuses.COMMON) chrome.runtime.sendMessage({ type: 'ke-common', top: S.commonTop }, r => { if (r && r.count) $('commonCount').textContent = `${r.count.toLocaleString()} plain nouns${S.types.n ? '' : ' · turn Nouns on'}`; });
  chips('furi', 'f', f => S.furigana === f, f => save({ furigana: f }));
  list('sites', S.disabledSites, x => save({ disabledSites: S.disabledSites.filter(y => y !== x) }));
  list('exEn', S.excludedEn, x => save({ excludedEn: S.excludedEn.filter(y => y !== x) }));
  list('exJa', S.excludedJa, x => save({ excludedJa: S.excludedJa.filter(y => y !== x) }));
  if (!recording) drawKeys();
  if (document.activeElement !== $('kmId')) $('kmId').value = S.kmId || '';
}
async function load() { S = await chrome.storage.sync.get(DEFAULTS); S.types = { ...DEFAULTS.types, ...S.types }; S.statuses = { ...DEFAULTS.statuses, ...S.statuses }; render(); }
$('global').onchange = e => save({ enabled: e.target.checked });
$('site').onchange = e => { const set = new Set(S.disabledSites); e.target.checked ? set.delete(host) : set.add(host); save({ disabledSites: [...set] }); };
$('pitch').onchange = e => save({ pitchColors: e.target.checked });
$('guess').onchange = e => save({ guessAmbiguous: e.target.checked });
$('kata').onchange = e => save({ katakana: e.target.checked });
$('spaces').onchange = e => save({ wideSpaces: e.target.checked });
$('kmId').onchange = e => save({ kmId: e.target.value.trim() });
// two keys per action (lib/hotkeys.js), same editor as Kotoba Web's
let recording = false;
function drawKeys(err) {
  const box = $('keys'); box.textContent = '';
  let grp = '';
  for (const d of KEKeys.DEFS) {
    if (d.group !== grp) { grp = d.group; const g = document.createElement('div'); g.className = 'grp'; g.textContent = KEKeys.GROUPS[grp]; box.appendChild(g); }
    const l = document.createElement('span'); l.textContent = d.name; box.appendChild(l);
    const cur = S.keys[d.id] ? KEKeys.norm(S.keys[d.id]) : d.def;
    for (let slot = 0; slot < 2; slot++) {
      const b = document.createElement('button'), c = cur[slot];
      b.textContent = c ? KEKeys.label1(c) : '＋ key'; if (!c) b.classList.add('empty');
      b.title = c ? 'Click, then press a new key (Delete clears it)' : 'Add a second key for this';
      b.onclick = () => record(b, d, slot);
      box.appendChild(b);
    }
    if (err && err.id === d.id) { const e = document.createElement('div'); e.className = 'kerr'; e.textContent = err.text; box.appendChild(e); }
  }
}
function record(b, d, slot) {
  recording = true; b.classList.add('rec'); b.textContent = 'press a key…';
  const on = async e => {
    e.preventDefault(); e.stopPropagation();
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
    window.removeEventListener('keydown', on, true); recording = false;
    if (e.key === 'Escape') { drawKeys(); return; }
    const list = S.keys[d.id] ? KEKeys.norm(S.keys[d.id]) : d.def.slice(); while (list.length < 2) list.push(null);
    if (e.key === 'Delete' || e.key === 'Backspace') list[slot] = null;
    else {
      const key = { key: e.key.length === 1 ? e.key.toLowerCase() : e.key };
      if (/^Key[A-Z]$/.test(e.code) && !/^[a-z]$/.test(key.key)) key.key = e.code.slice(3).toLowerCase(); // Option / Alt letters on a Mac
      if (e.shiftKey) key.shift = true; if (e.altKey) key.alt = true; if (e.ctrlKey) key.ctrl = true; if (e.metaKey) key.meta = true;
      const other = KEKeys.clash(S.keys, d.id, key);
      if (other) { drawKeys({ id: d.id, text: KEKeys.label1(key) + ' is already “' + other.name + '”. Change that one first.' }); return; }
      list[slot] = key;
    }
    await save({ keys: { ...S.keys, [d.id]: list } });
  };
  window.addEventListener('keydown', on, true);
}
$('resetKeys').onclick = () => save({ keys: {} });
chrome.storage.onChanged.addListener((c, a) => { if (a === 'sync') load(); });
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch {}
  load(); showStatus();
});
