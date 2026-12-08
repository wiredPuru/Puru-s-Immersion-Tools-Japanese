// Runs background.js in node with a fake chrome, a fake Kotoba Mine and a given known-word list.
const fs = require('fs'), path = require('path'), vm = require('vm');
const EXT = path.join(__dirname, '../extension');
module.exports = function load(knownWords) {
  const store = { local: {}, sync: {} };
  const area = n => ({ get: async d => { if (typeof d === 'string') return { [d]: store[n][d] }; const o = {}; for (const k of Object.keys(d || {})) o[k] = k in store[n] ? store[n][k] : d[k]; return o; }, set: async o => Object.assign(store[n], o) });
  const listeners = {};
  const ev = n => ({ addListener: f => (listeners[n] = listeners[n] || []).push(f) });
  const chrome = {
    runtime: { getURL: p => 'file://' + path.join(EXT, p), onMessage: ev('msg'), onMessageExternal: ev('ext'), onInstalled: ev('i'), onStartup: ev('s'),
      sendMessage: async (id, m) => m.type === 'km-known' ? { words: knownWords, stamp: 'x' + knownWords.length, synced: {} } : m.type === 'km-pitch' ? { patterns: m.words.map(() => ['heiban', 0]) } : { ok: true } },
    storage: { local: area('local'), sync: area('sync'), onChanged: ev('st') },
    management: { getAll: async () => [{ name: 'Kotoba Mine', id: 'kmid', enabled: true, type: 'extension' }], onEnabled: ev('e'), onInstalled: ev('mi') },
    tabs: { query: async () => [] }, alarms: { create() {}, onAlarm: ev('a') },
  };
  const ctx = { chrome, console, setTimeout, clearTimeout, Response, DecompressionStream, TextDecoder,
    fetch: async u => new Response(fs.readFileSync(u.replace('file://', ''))),
    importScripts: (...f) => f.forEach(x => vm.runInContext(fs.readFileSync(path.join(EXT, x), 'utf8'), ctx)) };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(EXT, 'background.js'), 'utf8'), ctx);
  const send = m => new Promise(res => listeners.msg[0](m, {}, res));
  return { send, store, ctx };
};
