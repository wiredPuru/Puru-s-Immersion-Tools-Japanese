/* Kotoba Mine: find subtitles online.
   Jimaku (jimaku.cc): Japanese anime subtitles. Free API key from your jimaku.cc account page.
   OpenSubtitles (opensubtitles.com REST API): any language. Needs an API key ("consumer") from
   opensubtitles.com; downloads without signing in are limited per day by OpenSubtitles. */
const SubSearch = (() => {
  const JIMAKU = 'https://jimaku.cc/api';
  const OS = 'https://api.opensubtitles.com/api/v1';
  const SUB_RE = /\.(srt|ass|ssa|vtt)$/i;

  async function http(url, opts = {}) {
    let r;
    try { r = await fetch(url, opts); } catch (e) { throw new Error('Could not reach ' + new URL(url).host + ' (' + e.message + ')'); }
    if (r.status === 401 || r.status === 403) throw new Error(`${new URL(url).host} refused the API key (${r.status}). Check the key.`);
    if (r.status === 429) throw new Error(`${new URL(url).host}: too many requests or daily download limit reached. Try later.`);
    if (!r.ok) { let t = ''; try { t = (await r.text()).slice(0, 160); } catch {} throw new Error(`${new URL(url).host} answered ${r.status}${t ? ': ' + t : ''}`); }
    return r;
  }

  // ---- Jimaku ----
  async function jimakuSearch(query, key) {
    if (!key) throw new Error('Add your Jimaku API key first.');
    const u = `${JIMAKU}/entries/search?anime=true&query=${encodeURIComponent(query)}`;
    const list = await (await http(u, { headers: { Authorization: key } })).json();
    return (list || []).map(e => ({ id: e.id, title: e.english_name || e.name, ja: e.japanese_name || '', romaji: e.name, anilist: e.anilist_id || null }));
  }
  async function jimakuFiles(id, ep, key) {
    const u = `${JIMAKU}/entries/${id}/files${ep ? `?episode=${ep}` : ''}`;
    const list = await (await http(u, { headers: { Authorization: key } })).json();
    return (list || []).map(f => ({ name: f.name, url: f.url, size: f.size, when: f.last_modified }));
  }

  // ---- OpenSubtitles ----
  function osHeaders(key) { return { 'Api-Key': key, 'Content-Type': 'application/json', Accept: 'application/json', 'X-User-Agent': 'KotobaMine v1.0' }; }
  async function osSearch({ query, lang, season, ep }, key) {
    if (!key) throw new Error('Add your OpenSubtitles API key first.');
    const p = new URLSearchParams();
    if (ep) p.set('episode_number', ep);
    if (lang) p.set('languages', lang);
    p.set('query', query.toLowerCase());
    if (season) p.set('season_number', season);
    const j = await (await http(`${OS}/subtitles?${p}`, { headers: osHeaders(key) })).json();
    return (j.data || []).flatMap(d => (d.attributes.files || []).map(f => ({
      fileId: f.file_id, name: f.file_name || d.attributes.release || 'subtitle',
      release: d.attributes.release || '', lang: d.attributes.language, downloads: d.attributes.download_count || 0,
      title: (d.attributes.feature_details || {}).title || '', ep: (d.attributes.feature_details || {}).episode_number || null
    })));
  }
  async function osDownload(fileId, key) {
    const j = await (await http(`${OS}/download`, { method: 'POST', headers: osHeaders(key), body: JSON.stringify({ file_id: fileId }) })).json();
    if (!j.link) throw new Error(j.message || 'OpenSubtitles gave no download link.');
    return { link: j.link, name: j.file_name, remaining: j.remaining };
  }

  // Download a subtitle (or a .zip of them) → [File]
  async function fetchFiles(url, name) {
    const blob = await (await http(url)).blob();
    if (/\.zip$/i.test(name) || /\.zip(\?|$)/i.test(url)) {
      const zip = await JSZip.loadAsync(blob);
      const out = [];
      for (const f of Object.values(zip.files)) if (!f.dir && SUB_RE.test(f.name)) out.push(new File([await f.async('arraybuffer')], f.name.split('/').pop()));
      if (!out.length) throw new Error('No subtitle files inside ' + name);
      return out;
    }
    if (/\.(rar|7z)$/i.test(name)) throw new Error(`${name} is a ${name.split('.').pop()} archive, which the browser can't open. Download it from the site and drop the subtitle in.`);
    return [new File([blob], name)];
  }

  // Best guess at a show name from a video file name: drop [groups], (tags), episode numbers and quality tags
  function guessTitle(fname) {
    let n = (fname || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, ' ').replace(/[._]/g, ' ');
    n = n.replace(/\bS\d{1,2}\s*E\d{1,4}\b.*$/i, '').replace(/\s-\s*\d{1,4}\b.*$/, '').replace(/\b(?:EP?|Episode)\s*\d+.*$/i, '').replace(/第\s*\d+\s*[話回].*$/, '');
    n = n.replace(/\b\d{3,4}p\b|\b(?:BD|WEB|WEB-?DL|HEVC|x26[45]|10bit|AAC|FLAC)\b/gi, ' ');
    // "N H K" (from N.H.K) → "NHK"; no dangling " -" at the end
    return n.replace(/\s+/g, ' ').replace(/\b([A-Za-z]) (?=[A-Za-z]\b)/g, '$1').replace(/[\s\-–:~]+$/, '').trim();
  }
  // ---- Jimaku without spamming it ----
  // The whole show list is downloaded once a day and searched locally (typing costs nothing).
  // If Jimaku won't hand out the whole list, a typed search goes to Jimaku only when you press
  // Enter, and each query's answer is kept for a day. File counts are saved when you open a show.
  const DAY = 864e5;
  const norm = s => String(s || '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  async function catalog(key, force) {
    const st = (await chrome.storage.local.get('jimakuCatalog')).jimakuCatalog;
    if (!force && st && Date.now() - st.at < DAY) return st;
    if (!key) return st || { at: 0, full: false, list: [] };
    let list = [];
    try { list = await (await http(`${JIMAKU}/entries/search?anime=true`, { headers: { Authorization: key } })).json(); } catch { return st || { at: 0, full: false, list: [] }; }
    const full = Array.isArray(list) && list.length >= 200;
    const out = { at: Date.now(), full, list: full ? list.map(e => ({ id: e.id, title: e.english_name || e.name, ja: e.japanese_name || '', romaji: e.name, anilist: e.anilist_id || null })) : [] };
    await chrome.storage.local.set({ jimakuCatalog: out });
    return out;
  }
  function localFind(list, query) {
    const q = norm(query); if (!q) return [];
    const words = q.split(' ');
    const scored = [];
    for (const e of list) {
      const hay = norm(e.title + ' ' + e.ja + ' ' + e.romaji);
      if (!words.every(w => hay.includes(w))) continue;
      const t = norm(e.title), r = norm(e.romaji), j = norm(e.ja);
      scored.push([e, t === q || r === q || j === q ? 0 : t.startsWith(q) || r.startsWith(q) || j.startsWith(q) ? 1 : 2, hay.length]);
    }
    return scored.sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, 30).map(x => x[0]);
  }
  const qMem = new Map();
  // live = true while typing: never goes to Jimaku
  async function findShows(query, key, live) {
    const cat = await catalog(key);
    if (cat.full) return { list: localFind(cat.list, query), local: true };
    if (live) return null;
    const k = norm(query);
    const saved = (await chrome.storage.local.get('jimakuQueries')).jimakuQueries || {};
    const hit = qMem.get(k) || (saved[k] && Date.now() - saved[k].at < DAY ? saved[k].list : null);
    if (hit) return { list: hit, local: true };
    const list = await jimakuSearch(query, key);
    qMem.set(k, list);
    for (const [kk, v] of Object.entries(saved)) if (Date.now() - v.at > DAY) delete saved[kk];
    saved[k] = { at: Date.now(), list };
    await chrome.storage.local.set({ jimakuQueries: saved });
    return { list, local: false };
  }
  async function counts() { return (await chrome.storage.local.get('jimakuCounts')).jimakuCounts || {}; }
  async function saveCount(id, files, epOf) {
    const c = await counts();
    const eps = [...new Set(files.map(f => epOf(f.name)).filter(Boolean))].sort((a, b) => a - b);
    c[id] = { at: Date.now(), n: files.length, a: eps[0] || null, b: eps[eps.length - 1] || null };
    await chrome.storage.local.set({ jimakuCounts: c });
    return c[id];
  }

  return { jimakuSearch, jimakuFiles, osSearch, osDownload, fetchFiles, guessTitle, SUB_RE, catalog, findShows, counts, saveCount };
})();
