// Subtitle parsing: SRT, WebVTT and ASS/SSA -> [{start, end, text}] (seconds)
'use strict';

const Subs = (() => {
  function ts(s) {
    // 00:01:02,345 | 00:01:02.345 | 1:02.34 (ASS centiseconds)
    const m = String(s).trim().match(/(?:(\d+):)?(\d+):(\d+)[.,](\d+)/);
    if (!m) return NaN;
    const frac = m[4];
    return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+frac) / Math.pow(10, frac.length);
  }

  function cleanText(t) {
    return t.replace(/<[^>]+>/g, '').replace(/\{[^}]*\}/g, '')
      .replace(/\\N/gi, '\n').replace(/\\h/g, ' ')
      .replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
  }

  function parseSRT(txt) {
    const cues = [];
    const blocks = txt.replace(/\r/g, '').split(/\n\s*\n/);
    for (const b of blocks) {
      const lines = b.split('\n').filter(l => l.trim() !== '');
      const i = lines.findIndex(l => l.includes('-->'));
      if (i < 0) continue;
      const [a, z] = lines[i].split('-->');
      const text = cleanText(lines.slice(i + 1).join('\n'));
      const start = ts(a), end = ts(z.trim().split(/\s+/)[0]);
      if (!text || isNaN(start) || isNaN(end)) continue;
      cues.push({ start, end, text });
    }
    return cues;
  }

  function parseASS(txt) {
    const cues = [];
    let inEvents = false, fmt = null;
    for (const raw of txt.replace(/\r/g, '').split('\n')) {
      const line = raw.trim();
      if (/^\[.*\]$/.test(line)) { inEvents = /^\[events\]$/i.test(line); continue; }
      if (!inEvents) continue;
      if (/^format:/i.test(line)) { fmt = line.slice(7).split(',').map(s => s.trim().toLowerCase()); continue; }
      if (!/^dialogue:/i.test(line) || !fmt) continue;
      const body = line.slice(line.indexOf(':') + 1);
      const parts = [];
      let rest = body;
      for (let k = 0; k < fmt.length - 1; k++) {
        const c = rest.indexOf(',');
        parts.push(rest.slice(0, c).trim());
        rest = rest.slice(c + 1);
      }
      parts.push(rest);
      const get = n => parts[fmt.indexOf(n)];
      const rawText = get('text') || '';
      // skip drawings / vector signs
      if (/\\p[1-9]/.test(rawText)) continue;
      const text = cleanText(rawText);
      if (!text) continue;
      cues.push({ start: ts(get('start')), end: ts(get('end')), text, style: get('style') || '' });
    }
    return cues;
  }

  function parse(txt, name) {
    txt = txt.replace(/^﻿/, '');
    let cues;
    if (/\.(ass|ssa)$/i.test(name || '') || /^\s*\[Script Info\]/i.test(txt)) cues = parseASS(txt);
    else cues = parseSRT(txt.replace(/^WEBVTT[^\n]*\n/, ''));
    cues = cues.filter(c => !isNaN(c.start) && !isNaN(c.end)).sort((a, b) => a.start - b.start || a.end - b.end);
    // merge exact duplicates (same text overlapping, common in ASS with multiple layers)
    const out = [];
    for (const c of cues) {
      const p = out[out.length - 1];
      if (p && p.text === c.text && c.start <= p.end + 0.05) { p.end = Math.max(p.end, c.end); continue; }
      const joined = c.text.replace(/\s*\n\s*/g, m => '\n').split('\n').reduce((acc, line) => {
        if (!acc) return line;
        const jp = /[　-ヿ一-鿿々！？。、」』）]$/.test(acc) && /^[　-ヿ一-鿿々「『（]/.test(line);
        return acc + (jp ? '' : ' ') + line;
      }, '');
      out.push({ ...c, text: joined.replace(/[ \t]+/g, ' ').trim() });
    }
    out.forEach((c, i) => c.i = i);
    return out;
  }

  // index of cue active at time t (last one that started), or -1
  function activeIndex(cues, t) {
    let lo = 0, hi = cues.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid].start <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  }

  return { parse, activeIndex, ts };
})();
