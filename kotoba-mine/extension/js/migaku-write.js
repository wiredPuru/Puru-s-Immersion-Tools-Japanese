// Send word status changes to Migaku.
// How: Migaku keeps its word list as an SQLite file in this browser (IndexedDB "srs").
// When you change a status in Migaku, its app edits that file (status, mod = now, serverMod = 0,
// isPendingApply = 1, plus a wordHistory line) and its sync then sends the change to Migaku's
// server. Kotoba Mine makes the same edit while Migaku's app is closed, after saving a backup;
// the next time Migaku opens, its own sync sends the changes.
'use strict';
const MigakuWrite = (() => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const STRENGTH = { '': 0, UNKNOWN: 1, LEARNING: 2, KNOWN: 3, IGNORED: 3 };

  // ---------- the "to send" list ----------
  async function queue(word, status) {
    const p = (await chrome.storage.local.get('migakuPending')).migakuPending || {};
    if (status) p[word] = status; else delete p[word];
    await chrome.storage.local.set({ migakuPending: p });
  }
  async function pending() { return (await chrome.storage.local.get('migakuPending')).migakuPending || {}; }

  // Everything that would change Migaku, grouped by where it came from.
  // Only moves words forward (new → learning → known), except your own K / I marks.
  async function plan({ useMarks = true, useAnkiKnown = true, useAnkiLearning = true, useMined = false } = {}) {
    const st = await chrome.storage.local.get(['wordMarks', 'ankiWords', 'minedWords']);
    const out = new Map();
    const cur = f => Migaku.migakuStatus(f) || '';
    const add = (form, status, why) => {
      if (!form || /[^々぀-ヿ一-鿿ー]/.test(form)) return;
      const have = cur(form);
      if (have === status) return;
      const prev = out.get(form);
      if (prev && STRENGTH[prev.status] >= STRENGTH[status]) return;
      out.set(form, { form, status, why, from: have });
    };
    if (useMined) for (const w of st.minedWords || []) if (STRENGTH[cur(w)] < 2) add(w, 'LEARNING', 'mined');
    if (useAnkiLearning || useAnkiKnown) for (const [w, s] of st.ankiWords || []) {
      if (s === 'KNOWN' && useAnkiKnown && STRENGTH[cur(w)] < 3) add(w, 'KNOWN', 'anki');
      else if (s === 'LEARNING' && useAnkiLearning && STRENGTH[cur(w)] < 2) add(w, 'LEARNING', 'anki');
    }
    if (useMarks) for (const [w, s] of Object.entries(st.wordMarks || {})) add(w, s, 'mark');
    return [...out.values()];
  }

  // ---------- tabs ----------
  async function migakuAppTabs() {
    return (await chrome.tabs.query({ url: 'https://study.migaku.com/*' })).filter(t => !/\/robots\.txt/.test(t.url || t.pendingUrl || ''));
  }
  async function quietTab() {
    // robots.txt is on Migaku's site (same storage) but doesn't start Migaku's app
    const [have] = await chrome.tabs.query({ url: 'https://study.migaku.com/robots.txt' });
    const tab = have ? { ...have, reused: true } : await chrome.tabs.create({ url: 'https://study.migaku.com/robots.txt', active: false });
    for (let i = 0; i < 40; i++) { await sleep(250); const t = await chrome.tabs.get(tab.id); if (t.status === 'complete') break; }
    for (let i = 0; i < 8; i++) {
      try { await chrome.tabs.sendMessage(tab.id, { type: 'km-ping' }); break; } catch {
        try { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['migaku-sync.js'] }); } catch {}
        await sleep(400);
      }
    }
    return tab;
  }
  const b64ToBytes = b64 => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  const bytesToB64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const gunzip = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const gzip = async u => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());

  // ---------- backups (kept in this extension, newest 3) ----------
  function bdb() { return new Promise((res, rej) => { const q = indexedDB.open('kotoba-migaku-backup', 1); q.onupgradeneeded = () => q.result.createObjectStore('b', { keyPath: 'at' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
  async function saveBackup(path, stored) {
    const db = await bdb();
    const all = await new Promise(r => { const q = db.transaction('b').objectStore('b').getAllKeys(); q.onsuccess = () => r(q.result); });
    const tx = db.transaction('b', 'readwrite'); const s = tx.objectStore('b');
    for (const k of all.sort((a, b) => a - b).slice(0, Math.max(0, all.length - 2))) s.delete(k);
    s.put({ at: Date.now(), path, data: stored });
    await new Promise(r => tx.oncomplete = r); db.close();
  }
  async function backups() { const db = await bdb(); const r = await new Promise(res => { const q = db.transaction('b').objectStore('b').getAll(); q.onsuccess = () => res(q.result); }); db.close(); return r.sort((a, b) => b.at - a.at); }

  // ---------- edit the SQLite file ----------
  function cols(db, table) { return db.exec(`PRAGMA table_info(${table})`)[0].values.map(r => ({ name: r[1], type: String(r[2]).toUpperCase(), notnull: !!r[3], dflt: r[4] })); }
  function insertRow(db, table, values) {
    const cs = cols(db, table);
    const names = [], vals = [];
    for (const c of cs) {
      if (c.name in values) { names.push(c.name); vals.push(values[c.name]); }
      else if (c.notnull && c.dflt == null) { names.push(c.name); vals.push(/INT|REAL/.test(c.type) ? 0 : ''); }
    }
    db.run(`INSERT OR REPLACE INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`, vals);
  }
  function today(db, now) {
    // Migaku counts days; work today's number out from its own latest history line
    try {
      const r = db.exec('SELECT day, mod FROM wordHistory WHERE mod > 0 ORDER BY mod DESC LIMIT 1')[0];
      if (r) { const [day, mod] = r.values[0]; const d0 = new Date(mod); d0.setHours(0, 0, 0, 0); const d1 = new Date(now); d1.setHours(0, 0, 0, 0); return day + Math.round((d1 - d0) / 86400000); }
    } catch {}
    return null;
  }
  async function editDb(bytes, changes, readingOf) {
    const SQL = await initSqlJs({ locateFile: f => chrome.runtime.getURL('lib/' + f) });
    const db = new SQL.Database(bytes);
    const now = Date.now(), day = today(db, now);
    let hid = 0; try { hid = db.exec('SELECT IFNULL(MAX(id), 0) FROM wordHistory')[0].values[0][0]; } catch {}
    const done = [], skipped = [];
    // Migaku may store forms with furigana in brackets (食[た]べる): match on the plain form
    const byForm = new Map();
    const all = db.exec("SELECT dictForm, secondary, partOfSpeech, knownStatus, del FROM WordList WHERE language = 'ja'")[0];
    for (const row of all ? all.values : []) { const k = String(row[0]).replace(/\[[^\]]*\]/g, '').replace(/[\s\u3000]/g, ''); if (!byForm.has(k)) byForm.set(k, []); byForm.get(k).push(row); }
    try {
      db.run('BEGIN');
      for (const c of changes) {
        let rows = byForm.get(c.form) || [];
        if (!rows.length) {
          const reading = await readingOf(c.form);
          if (!reading) { skipped.push({ ...c, reason: 'no reading found' }); continue; }
          insertRow(db, 'WordList', { dictForm: c.form, secondary: reading, partOfSpeech: '', language: 'ja', mod: now, serverMod: 0, del: 0, knownStatus: c.status, hasCard: 0, tracked: 0, created: now, isModern: 1, serverVersion: 0, isPendingEnqueue: 0, isPendingApply: 1 });
          rows = [[c.form, reading, '', null, 0]];
        } else {
          for (const [f, sec, pos, old, del] of rows) {
            if (old === c.status && !del) continue;
            db.run("UPDATE WordList SET knownStatus = ?, mod = ?, serverMod = 0, del = 0, isPendingApply = 1 WHERE dictForm = ? AND secondary = ? AND partOfSpeech = ? AND language = 'ja'", [c.status, now, f, sec, pos]);
          }
        }
        if (day != null) for (const [f, sec, pos, old] of rows) {
          if (old === c.status) continue;
          insertRow(db, 'wordHistory', { id: ++hid, dictForm: f, secondary: sec, partOfSpeech: pos, language: 'ja', mod: now, serverMod: 0, del: 0, day, knownStatus: c.status, prevKnownStatus: old, origin: 'MANUAL', serverVersion: 0, isPendingEnqueue: 0, isPendingApply: 1 });
        }
        done.push(c);
      }
      db.run('COMMIT');
      return { bytes: done.length ? db.export() : null, done, skipped };
    } catch (e) { try { db.run('ROLLBACK'); } catch {} throw e; } finally { db.close(); }
  }

  // ---------- the whole write ----------
  async function apply(changes, { readingOf, onStatus = () => {} } = {}) {
    if (!changes.length) return { done: [], skipped: [] };
    const open = await migakuAppTabs();
    if (open.length) { const e = new Error('Close your Migaku tabs first, so Migaku doesn\'t overwrite the change.'); e.code = 'tabs'; e.tabs = open; throw e; }
    onStatus('Reading Migaku\'s word list…');
    const tab = await quietTab();
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-read' });
      if (!res || !res.ok) throw new Error((res && res.error) || 'Could not read Migaku\'s data.');
      const stored = b64ToBytes(res.b64);
      const zipped = stored[0] === 0x1f && stored[1] === 0x8b;
      onStatus('Saving a backup…');
      await saveBackup(res.path, stored);
      onStatus('Writing the changes…');
      const out = await editDb(zipped ? await gunzip(stored) : stored, changes, readingOf);
      if (!out.bytes) return out;
      const toStore = zipped ? await gzip(out.bytes) : out.bytes;
      const w = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-write', path: res.path, b64: bytesToB64(toStore), expectSize: stored.length });
      if (!w || !w.ok) throw new Error((w && w.error) || 'Writing failed.');
      const sent = (await chrome.storage.local.get('migakuSent')).migakuSent || {};
      for (const c of out.done) sent[c.form] = { status: c.status, at: Date.now() };
      const p = await pending(); for (const c of out.done) delete p[c.form];
      await chrome.storage.local.set({ migakuSent: sent, migakuPending: p });
      return out;
    } finally { if (!tab.reused) chrome.tabs.remove(tab.id).catch(() => {}); }
  }

  // After Migaku has been open for a bit: did its sync send our rows? (serverMod set, nothing pending)
  async function verify(forms) {
    const tab = (await migakuAppTabs())[0]; if (!tab) return null;
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-read' }).catch(() => null);
    if (!res || !res.ok) return null;
    let bytes = b64ToBytes(res.b64); if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = await gunzip(bytes);
    const SQL = await initSqlJs({ locateFile: f => chrome.runtime.getURL('lib/' + f) });
    const db = new SQL.Database(bytes);
    try {
      const out = {};
      for (const f of forms) {
        const r = db.exec("SELECT knownStatus, serverMod, isPendingApply FROM WordList WHERE dictForm = ? AND language = 'ja'", [f])[0];
        out[f] = r ? r.values.map(([s, sm, p]) => ({ status: s, synced: sm > 0 && !p })) : [];
      }
      return out;
    } finally { db.close(); }
  }

  // Put a backup back (Migaku's app must be closed)
  async function restore(at) {
    const b = (await backups()).find(x => x.at === at); if (!b) throw new Error('Backup not found.');
    if ((await migakuAppTabs()).length) { const e = new Error('Close your Migaku tabs first.'); e.code = 'tabs'; throw e; }
    const tab = await quietTab();
    try {
      const w = await chrome.tabs.sendMessage(tab.id, { type: 'km-migaku-write', path: b.path, b64: bytesToB64(b.data) });
      if (!w || !w.ok) throw new Error((w && w.error) || 'Restore failed.');
    } finally { if (!tab.reused) chrome.tabs.remove(tab.id).catch(() => {}); }
  }

  return { queue, pending, plan, apply, verify, restore, backups, migakuAppTabs, _editDb: editDb };
})();
