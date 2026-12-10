// Pitch tracking for pitch accent practice: the pitch (F0) curve of a voice, in semitones, and how close
// two curves are (the native line vs your shadowing). YIN on 16 kHz mono, 10 ms steps.
'use strict';

const Pitch = (() => {
  const RATE = 16000, HOP = 160, WIN = 480, FMIN = 70, FMAX = 500;

  function toRate(pcm, rate) {
    if (Math.abs(rate - RATE) < 1) return pcm;
    const step = rate / RATE, n = Math.floor(pcm.length / step), out = new Float32Array(n);
    const w = Math.max(1, Math.round(step)); // a short average as a low-pass before dropping samples
    for (let i = 0; i < n; i++) {
      const c = Math.floor(i * step); let s = 0, k = 0;
      for (let j = c; j < c + w && j < pcm.length; j++) { s += pcm[j]; k++; }
      out[i] = k ? s / k : 0;
    }
    return out;
  }

  // [{t, f}] every 10 ms; f = 0 where there's no voice
  function track(pcm, rate) {
    const x = toRate(pcm, rate);
    const tMin = Math.floor(RATE / FMAX), tMax = Math.ceil(RATE / FMIN);
    const frames = [], d = new Float32Array(tMax + 1);
    let peak = 0;
    const rms = [];
    for (let s = 0; s + WIN + tMax < x.length; s += HOP) {
      let e = 0; for (let j = 0; j < WIN; j++) e += x[s + j] * x[s + j];
      const r = Math.sqrt(e / WIN); rms.push(r); if (r > peak) peak = r;
    }
    let k = 0;
    for (let s = 0; s + WIN + tMax < x.length; s += HOP, k++) {
      if (rms[k] < Math.max(0.004, peak * 0.08)) { frames.push({ t: (s + WIN / 2) / RATE, f: 0 }); continue; }
      for (let tau = 1; tau <= tMax; tau++) {
        let sum = 0;
        for (let j = 0; j < WIN; j++) { const v = x[s + j] - x[s + j + tau]; sum += v * v; }
        d[tau] = sum;
      }
      // cumulative mean normalised difference, first dip under the threshold
      let run = 0, best = -1, bestV = 1;
      d[0] = 1;
      for (let tau = 1; tau <= tMax; tau++) { run += d[tau]; d[tau] = run ? d[tau] * tau / run : 1; }
      for (let tau = tMin; tau <= tMax; tau++) {
        if (d[tau] < 0.15) { while (tau + 1 <= tMax && d[tau + 1] < d[tau]) tau++; best = tau; bestV = d[tau]; break; }
        if (d[tau] < bestV) { bestV = d[tau]; best = tau; }
      }
      if (best < 0 || bestV > 0.35) { frames.push({ t: (s + WIN / 2) / RATE, f: 0 }); continue; }
      // parabolic interpolation around the dip
      let tau = best;
      if (tau > 1 && tau < tMax) { const a = d[tau - 1], b = d[tau], c = d[tau + 1], den = a + c - 2 * b; if (den > 0) tau += (a - c) / (2 * den); }
      frames.push({ t: (s + WIN / 2) / RATE, f: RATE / tau });
    }
    return clean(frames);
  }

  // remove single-frame blips and octave jumps; drop voiced runs shorter than 40 ms
  function clean(fr) {
    const f = fr.map(x => x.f);
    for (let i = 0; i < f.length; i++) {
      if (!f[i]) continue;
      const nb = [];
      for (let j = Math.max(0, i - 3); j <= Math.min(f.length - 1, i + 3); j++) if (j !== i && f[j]) nb.push(f[j]);
      if (nb.length < 2) continue;
      nb.sort((a, b) => a - b);
      const m = nb[nb.length >> 1], st = 12 * Math.log2(f[i] / m);
      if (Math.abs(st) > 9) f[i] = Math.abs(Math.abs(st) - 12) < 3 ? f[i] * (st > 0 ? 0.5 : 2) : 0;
    }
    for (let i = 0; i < f.length;) {
      if (!f[i]) { i++; continue; }
      let j = i; while (j < f.length && f[j]) j++;
      if (j - i < 4) for (let k = i; k < j; k++) f[k] = 0;
      i = j;
    }
    // light smoothing (median of 3)
    const g = f.slice();
    for (let i = 1; i < f.length - 1; i++) if (f[i - 1] && f[i] && f[i + 1]) g[i] = [f[i - 1], f[i], f[i + 1]].sort((a, b) => a - b)[1];
    return fr.map((x, i) => ({ t: x.t, f: g[i] }));
  }

  // The voiced stretch as semitones around the speaker's own middle (so a high and a low voice compare),
  // resampled to n points; gaps between voiced parts are bridged, marked in .v
  // longest = your recording: if you said it more than once (a pause of 0.6 s or more between), use the longest try
  function contour(frames, n = 120, longest = false) {
    let a = frames.findIndex(x => x.f > 0), b = frames.length - 1;
    while (b >= 0 && !(frames[b].f > 0)) b--;
    if (longest && a >= 0) {
      const tries = []; let s = a, last = a;
      for (let k = a + 1; k <= b; k++) if (frames[k].f > 0) { if (k - last > 60) { tries.push([s, last]); s = k; } last = k; }
      tries.push([s, last]);
      [a, b] = tries.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
    }
    if (a < 0 || b - a < 5) return null;
    const seg = frames.slice(a, b + 1);
    const voiced = seg.filter(x => x.f > 0).map(x => x.f).sort((p, q) => p - q);
    const mid = voiced[voiced.length >> 1];
    const st = seg.map(x => x.f > 0 ? 12 * Math.log2(x.f / mid) : null);
    // bridge gaps
    const filled = st.slice();
    for (let i = 0; i < filled.length; i++) {
      if (filled[i] != null) continue;
      let j = i; while (j < filled.length && filled[j] == null) j++;
      const l = i > 0 ? filled[i - 1] : filled[j], r = j < filled.length ? filled[j] : l;
      for (let k = i; k < j; k++) filled[k] = l + (r - l) * (k - i + 1) / (j - i + 1);
      i = j;
    }
    const y = new Float32Array(n), v = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      const p = k * (filled.length - 1) / (n - 1), i = Math.floor(p), fr = p - i;
      y[k] = filled[i] + ((filled[i + 1] ?? filled[i]) - filled[i]) * fr;
      v[k] = st[Math.round(p)] != null ? 1 : 0;
    }
    return { y, v, dur: seg[seg.length - 1].t - seg[0].t, mid };
  }

  // DTW within a band; returns the mean semitone gap along the best path, a 0–100 score,
  // and `you` laid onto the native time line for drawing
  function compare(nat, you) {
    if (!nat || !you) return null;
    const n = nat.y.length, m = you.y.length, band = Math.ceil(Math.max(n, m) * 0.2);
    const INF = 1e9, D = new Float32Array((n + 1) * (m + 1)).fill(INF), at = (i, j) => i * (m + 1) + j;
    D[0] = 0;
    for (let i = 1; i <= n; i++) {
      const jc = Math.round(i * m / n);
      for (let j = Math.max(1, jc - band); j <= Math.min(m, jc + band); j++) {
        const c = Math.abs(nat.y[i - 1] - you.y[j - 1]);
        D[at(i, j)] = c + Math.min(D[at(i - 1, j)], D[at(i, j - 1)], D[at(i - 1, j - 1)]);
      }
    }
    // walk back
    let i = n, j = m, steps = 0, sum = 0;
    const lay = Array.from({ length: n }, () => []);
    while (i > 0 && j > 0) {
      lay[i - 1].push(you.y[j - 1]); sum += Math.abs(nat.y[i - 1] - you.y[j - 1]); steps++;
      const a = D[at(i - 1, j - 1)], b = D[at(i - 1, j)], c = D[at(i, j - 1)];
      if (a <= b && a <= c) { i--; j--; } else if (b <= c) i--; else j--;
    }
    const gap = steps ? sum / steps : 99;
    const onNat = lay.map(l => l.length ? l.reduce((p, q) => p + q, 0) / l.length : null);
    return { gap, score: Math.round(100 * Math.max(0, Math.min(1, 1 - (gap - 0.5) / 3.5))), you: onNat };
  }

  // draw both curves on a canvas
  function draw(canvas, nat, cmp, colors = { nat: '#e8b04a', you: '#ff6fa3', grid: '#ffffff22' }) {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, pad = 8;
    g.clearRect(0, 0, W, H);
    const all = [...nat.y, ...(cmp ? cmp.you.filter(v => v != null) : [])];
    const lo = Math.min(-4, ...all) - 1, hi = Math.max(4, ...all) + 1;
    const X = k => pad + k * (W - 2 * pad) / (nat.y.length - 1), Y = v => H - pad - (v - lo) * (H - 2 * pad) / (hi - lo);
    g.strokeStyle = colors.grid; g.lineWidth = 1;
    for (let s = Math.ceil(lo / 3) * 3; s <= hi; s += 3) { g.beginPath(); g.moveTo(pad, Y(s)); g.lineTo(W - pad, Y(s)); g.stroke(); }
    const line = (ys, ok, col, w) => {
      g.strokeStyle = col; g.lineWidth = w; g.lineJoin = g.lineCap = 'round';
      g.beginPath(); let on = false;
      ys.forEach((v, k) => { if (v == null || (ok && !ok[k])) { on = false; return; } on ? g.lineTo(X(k), Y(v)) : g.moveTo(X(k), Y(v)); on = true; });
      g.stroke();
    };
    line(Array.from(nat.y), nat.v, colors.nat, 4);
    if (cmp) line(cmp.you, null, colors.you, 2.5);
  }

  // decode a recorded Blob (your voice) to mono PCM
  async function decode(blob) {
    const ac = new OfflineAudioContext(1, 1, 44100);
    const buf = await ac.decodeAudioData(await blob.arrayBuffer());
    const ch = buf.getChannelData(0);
    return { pcm: ch, rate: buf.sampleRate };
  }

  return { track, contour, compare, draw, decode };
})();
