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
    return n.replace(/\s+/g, ' ').trim();
  }
  return { jimakuSearch, jimakuFiles, osSearch, osDownload, fetchFiles, guessTitle, SUB_RE };
})();
