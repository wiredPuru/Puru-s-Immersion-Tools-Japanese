// 0.45.0 Shadowing waveforms: the line's audio (native) and your try, drawn on one time scale
// so you can see where the loud parts, pauses and length differ. Also plays either one.
'use strict';

const Wave = (() => {
  const STEP = 0.01; // one envelope column = 10 ms
  let ctx = null;
  const ac = () => { if (!ctx) ctx = new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };

  // a recorded Blob (your voice) → mono PCM
  async function decode(blob) {
    const buf = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    return { pcm: buf.getChannelData(0), rate: buf.sampleRate };
  }

  // PCM → { pcm, rate, peak[], rms[], a, b } where a..b (column indexes) is the voiced part
  function analyse(pcm, rate) {
    const n = Math.max(1, Math.round(rate * STEP)), cols = Math.ceil(pcm.length / n);
    const peak = new Float32Array(cols), rms = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      let p = 0, s = 0, m = 0;
      for (let k = c * n, e = Math.min(pcm.length, k + n); k < e; k++) { const v = pcm[k], av = v < 0 ? -v : v; if (av > p) p = av; s += v * v; m++; }
      peak[c] = p; rms[c] = m ? Math.sqrt(s / m) : 0;
    }
    // the voiced part: above 3 × the quiet floor (at most 40 % of the loudest) and 12 % of the loudest, with a little margin
    const sorted = Array.from(rms).sort((x, y) => x - y);
    const floor = sorted[Math.floor(sorted.length * 0.1)] || 0, top = sorted[Math.floor(sorted.length * 0.98)] || 0;
    const thr = Math.max(Math.min(floor * 3, top * 0.4), top * 0.12, 0.002); // steady sound (music, a held note): still finds the loud part
    let a = rms.findIndex(v => v > thr), b = cols - 1;
    while (b > 0 && rms[b] <= thr) b--;
    const voiced = a >= 0 && top > 0.004;
    if (!voiced) { a = 0; b = cols - 1; } else { a = Math.max(0, a - 12); b = Math.min(cols - 1, b + 18); }
    return { pcm, rate, peak, rms, a, b, voiced, top: Math.max(top, 1e-4), sec: (b - a + 1) * STEP };
  }

  // two lanes, native on top, you below, same seconds per pixel. head = { who: 'nat'|'you', t } (seconds into the voiced part)
  function draw(cv, nat, you, head, opt = {}) {
    const g = cv.getContext('2d'), W = cv.width, H = cv.height, padL = 104, padR = 12, axis = 30;
    const laneH = (H - axis - 8) / 2;
    g.clearRect(0, 0, W, H);
    const span = Math.max(1, nat ? nat.sec : 0, you ? you.sec : 0);
    const X = t => padL + (t / span) * (W - padL - padR);
    // time grid
    g.font = '22px system-ui'; g.fillStyle = '#999'; g.strokeStyle = '#ffffff14'; g.lineWidth = 1; g.textAlign = 'center';
    const tick = span > 6 ? 1 : 0.5;
    for (let t = 0; t <= span + 1e-6; t += tick) {
      const x = X(t); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, H - axis); g.stroke();
      g.fillText((Number.isInteger(t) ? t : t.toFixed(1)) + 's', Math.min(W - 26, Math.max(padL + 16, x)), H - 6);
    }
    const lane = (w, y0, col, label, empty) => {
      const mid = y0 + laneH / 2, half = laneH / 2 - 4;
      g.textAlign = 'left'; g.font = '600 26px system-ui'; g.fillStyle = col; g.fillText(label, 6, mid + 9);
      g.strokeStyle = '#ffffff22'; g.beginPath(); g.moveTo(padL, mid); g.lineTo(W - padR, mid); g.stroke();
      if (!w) { if (empty) { g.font = '24px system-ui'; g.fillStyle = '#aaa'; g.fillText(empty, padL + 10, mid + 8); } return; }
      const scale = 1 / w.top * 0.55; // the loud parts of each voice fill its lane: loudness is compared by shape, not volume
      const cols = w.b - w.a + 1;
      const shape = (arr, alpha) => {
        g.beginPath(); g.moveTo(X(0), mid);
        for (let c = 0; c < cols; c++) g.lineTo(X(c * STEP), mid - Math.min(1, arr[w.a + c] * scale) * half);
        for (let c = cols - 1; c >= 0; c--) g.lineTo(X(c * STEP), mid + Math.min(1, arr[w.a + c] * scale) * half);
        g.closePath(); g.globalAlpha = alpha; g.fillStyle = col; g.fill(); g.globalAlpha = 1;
      };
      shape(w.peak.map(v => v * 0.5), 0.35); // the raw wave (thin, lighter)
      shape(w.rms, 0.95);                    // loudness (solid)
      if (head && head.who === (label === 'Native' ? 'nat' : 'you')) {
        const x = X(Math.min(head.t, w.sec)); g.strokeStyle = '#fff'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, y0 + 2); g.lineTo(x, y0 + laneH - 2); g.stroke(); g.lineWidth = 1;
      }
    };
    lane(nat, 4, '#e8b04a', 'Native', opt.natEmpty || 'Reading the line…');
    lane(you, 4 + laneH + 4, '#ff6fa3', 'You', opt.youEmpty || '');
  }

  // play the voiced part of w; returns { stop(), done: Promise, t() → seconds played }
  function play(w) {
    const c = ac(), len = (w.b - w.a + 1) * Math.round(w.rate * STEP);
    const from = w.a * Math.round(w.rate * STEP), part = w.pcm.subarray(from, Math.min(w.pcm.length, from + len));
    const buf = c.createBuffer(1, Math.max(1, part.length), w.rate); buf.copyToChannel(part, 0);
    const src = c.createBufferSource(); src.buffer = buf; src.connect(c.destination);
    const t0 = c.currentTime; let stopped = false;
    const done = new Promise(r => { src.onended = r; setTimeout(r, (buf.duration + 1) * 1000); });
    src.start();
    return { stop() { if (!stopped) { stopped = true; try { src.stop(); } catch (e) {} } }, done, t: () => c.currentTime - t0 };
  }

  return { decode, analyse, draw, play, STEP };
})();
