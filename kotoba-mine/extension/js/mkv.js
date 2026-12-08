// Minimal Matroska (MKV) reader: lists tracks and extracts embedded text
// subtitle tracks (ASS/SSA and SRT) without loading the whole file at once.
'use strict';

const MKV = (() => {
  const ID = {
    EBML: 0x1A45DFA3, Segment: 0x18538067, Info: 0x1549A966, TimestampScale: 0x2AD7B1,
    Tracks: 0x1654AE6B, TrackEntry: 0xAE, TrackNumber: 0xD7, TrackType: 0x83, CodecID: 0x86,
    CodecPrivate: 0x63A2, Language: 0x22B59C, LanguageBCP47: 0x22B59D, Name: 0x536E, FlagDefault: 0x88,
    Cluster: 0x1F43B675, Timestamp: 0xE7, SimpleBlock: 0xA3, BlockGroup: 0xA0, Block: 0xA1, BlockDuration: 0x9B
  };
  const UNKNOWN = -1;

  function readId(b, p) {
    const first = b[p];
    let len = 1, mask = 0x80;
    while (len <= 4 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 4 || p + len > b.length) return null;
    let v = 0;
    for (let i = 0; i < len; i++) v = v * 256 + b[p + i];
    return { v, len };
  }
  function readSize(b, p) {
    const first = b[p];
    let len = 1, mask = 0x80;
    while (len <= 8 && !(first & mask)) { len++; mask >>= 1; }
    if (len > 8 || p + len > b.length) return null;
    let v = first & (mask - 1), allOnes = v === mask - 1;
    for (let i = 1; i < len; i++) { v = v * 256 + b[p + i]; if (b[p + i] !== 0xff) allOnes = false; }
    return { v: allOnes ? UNKNOWN : v, len };
  }
  function uint(b, p, n) { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[p + i]; return v; }
  function sint16(b, p) { const v = (b[p] << 8) | b[p + 1]; return v & 0x8000 ? v - 0x10000 : v; }
  const td = new TextDecoder('utf-8');
  function str(b, p, n) { return td.decode(b.subarray(p, p + n)).replace(/\0+$/, ''); }

  // Iterate children of an in-memory element body.
  function* children(b, start, end) {
    let p = start;
    while (p < end) {
      const id = readId(b, p); if (!id) return;
      const sz = readSize(b, p + id.len); if (!sz) return;
      const data = p + id.len + sz.len;
      const size = sz.v === UNKNOWN ? end - data : sz.v;
      yield { id: id.v, data, size };
      p = data + size;
    }
  }

  async function slice(file, a, n) { return new Uint8Array(await file.slice(a, a + n).arrayBuffer()); }

  // Read top-level elements of the Segment lazily from the file.
  async function* segmentChildren(file) {
    let head = await slice(file, 0, 64 * 1024);
    let p = 0;
    // skip EBML header
    let id = readId(head, p), sz = readSize(head, p + id.len);
    if (!id || id.v !== ID.EBML) throw new Error('Not a Matroska/MKV file.');
    p += id.len + sz.len + sz.v;
    id = readId(head, p); sz = readSize(head, p + id.len);
    if (!id || id.v !== ID.Segment) throw new Error('MKV has no Segment.');
    let pos = p + id.len + sz.len;
    const segEnd = sz.v === UNKNOWN ? file.size : Math.min(file.size, pos + sz.v);
    while (pos < segEnd) {
      const h = await slice(file, pos, 16);
      const cid = readId(h, 0); if (!cid) return;
      const cs = readSize(h, cid.len); if (!cs) return;
      const data = pos + cid.len + cs.len;
      const size = cs.v === UNKNOWN ? null : cs.v;
      yield { id: cid.v, pos, data, size };
      if (size == null) return; // unknown-size cluster: stop (rare in files)
      pos = data + size;
    }
  }

  function parseTracks(b) {
    const tracks = [];
    for (const te of children(b, 0, b.length)) {
      if (te.id !== ID.TrackEntry) continue;
      const t = { number: 0, type: 0, codec: '', language: 'eng', name: '', isDefault: true, codecPrivate: null };
      for (const c of children(b, te.data, te.data + te.size)) {
        if (c.id === ID.TrackNumber) t.number = uint(b, c.data, c.size);
        else if (c.id === ID.TrackType) t.type = uint(b, c.data, c.size);
        else if (c.id === ID.CodecID) t.codec = str(b, c.data, c.size);
        else if (c.id === ID.Language) t.language = str(b, c.data, c.size);
        else if (c.id === ID.LanguageBCP47) t.language = str(b, c.data, c.size);
        else if (c.id === ID.Name) t.name = str(b, c.data, c.size);
        else if (c.id === ID.FlagDefault) t.isDefault = !!uint(b, c.data, c.size);
        else if (c.id === ID.CodecPrivate) t.codecPrivate = str(b, c.data, c.size);
      }
      t.kind = { 1: 'video', 2: 'audio', 17: 'subtitle' }[t.type] || 'other';
      tracks.push(t);
    }
    return tracks;
  }

  // Quick scan: tracks only (reads just the start of the file).
  async function probe(file) {
    let scale = 1e6;
    for await (const el of segmentChildren(file)) {
      if (el.id === ID.Info && el.size < 1e6) {
        const b = await slice(file, el.data, el.size);
        for (const c of children(b, 0, b.length)) if (c.id === ID.TimestampScale) scale = uint(b, c.data, c.size);
      }
      if (el.id === ID.Tracks) {
        const tracks = parseTracks(await slice(file, el.data, el.size));
        return { tracks, scale };
      }
      if (el.id === ID.Cluster) break;
    }
    return { tracks: [], scale };
  }

  // Make a copy of the file where only one audio track is left as audio: the other audio
  // tracks get an unsupported track type, so the browser skips them. Only a few bytes in the
  // Tracks header change; the rest of the file is reused as is (no copying, instant).
  async function onlyAudio(file, keepNumber) {
    for await (const el of segmentChildren(file)) {
      if (el.id === ID.Tracks) {
        const b = await slice(file, el.data, el.size);
        let changed = 0;
        for (const te of children(b, 0, b.length)) {
          if (te.id !== ID.TrackEntry) continue;
          let num = 0, typePos = -1, typeSize = 0, type = 0;
          for (const c of children(b, te.data, te.data + te.size)) {
            if (c.id === ID.TrackNumber) num = uint(b, c.data, c.size);
            else if (c.id === ID.TrackType) { typePos = c.data; typeSize = c.size; type = uint(b, c.data, c.size); }
          }
          if (type === 2 && num !== keepNumber && typePos >= 0) {
            for (let i = 0; i < typeSize - 1; i++) b[typePos + i] = 0;
            b[typePos + typeSize - 1] = 0x20; changed++; // 0x20 = "buttons" track: ignored by players
          }
        }
        if (!changed) return file;
        return new Blob([file.slice(0, el.data), b, file.slice(el.data + el.size)], { type: file.type || 'video/x-matroska' });
      }
      if (el.id === ID.Cluster) break;
    }
    return file;
  }

  const TEXT_CODECS = ['S_TEXT/ASS', 'S_TEXT/SSA', 'S_ASS', 'S_SSA', 'S_TEXT/UTF8', 'S_TEXT/ASCII', 'S_TEXT/WEBVTT'];
  const isTextSub = t => t.kind === 'subtitle' && TEXT_CODECS.includes(t.codec);

  // Extract one subtitle track as cues [{start,end,text}] (seconds).
  async function extractSubs(file, trackNumber, onProgress) {
    const { tracks, scale } = await probe(file);
    const track = tracks.find(t => t.number === trackNumber);
    if (!track) throw new Error('Subtitle track not found.');
    const isAss = /ASS|SSA/.test(track.codec);
    const toSec = v => v * scale / 1e9;
    const cues = [];
    let lastReport = 0;
    for await (const el of segmentChildren(file)) {
      if (el.id !== ID.Cluster) continue;
      const b = await slice(file, el.data, el.size);
      let clusterTs = 0;
      for (const c of children(b, 0, b.length)) {
        if (c.id === ID.Timestamp) { clusterTs = uint(b, c.data, c.size); continue; }
        let blockPos = -1, blockLen = 0, dur = null;
        if (c.id === ID.SimpleBlock) { blockPos = c.data; blockLen = c.size; }
        else if (c.id === ID.BlockGroup) {
          for (const g of children(b, c.data, c.data + c.size)) {
            if (g.id === ID.Block) { blockPos = g.data; blockLen = g.size; }
            else if (g.id === ID.BlockDuration) dur = uint(b, g.data, g.size);
          }
        }
        if (blockPos < 0) continue;
        const tn = readSize(b, blockPos);
        if (!tn || tn.v !== trackNumber) continue;
        const rel = sint16(b, blockPos + tn.len);
        const payload = blockPos + tn.len + 3;
        let text = str(b, payload, blockLen - tn.len - 3);
        const start = toSec(clusterTs + rel);
        const end = dur != null ? toSec(clusterTs + rel + dur) : start + 3;
        if (isAss) {
          // ReadOrder,Layer,Style,Name,MarginL,MarginR,MarginV,Effect,Text
          let k = 0, idx = 0;
          while (k < 8 && idx >= 0) { idx = text.indexOf(',', idx) + 1; if (idx === 0) break; k++; }
          if (/\\p[1-9]/.test(text)) continue;
          text = text.slice(idx);
        }
        cues.push({ start, end, raw: text });
      }
      if (onProgress && el.pos - lastReport > 50e6) { lastReport = el.pos; onProgress(el.pos / file.size); }
    }
    return { track, cues };
  }

  // Turn extracted cues into text the normal subtitle parser understands.
  function toSRT(cues) {
    const t = s => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
    return cues.map((c, i) => `${i + 1}\n${t(c.start)} --> ${t(c.end)}\n${c.raw.replace(/\\N/gi, '\n').replace(/\{[^}]*\}/g, '')}\n`).join('\n');
  }

  const isJapanese = t => /^(jpn|ja|ja-.*|jp)$/i.test(t.language) || /日本|japanese|jpn/i.test(t.name);

  return { probe, extractSubs, toSRT, isTextSub, isJapanese, onlyAudio };
})();
