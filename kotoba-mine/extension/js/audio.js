// Clips a time range of the loaded video's audio to MP3 without disturbing playback.
// A hidden second <video> plays the range silently into an AudioWorklet that
// captures PCM, which is then encoded with lamejs.
'use strict';

const Clipper = (() => {
  let ctx = null, node = null, hidden = null, srcNode = null, currentUrl = null;

  async function init(url) {
    if (!ctx) {
      ctx = new AudioContext();
      await ctx.audioWorklet.addModule(chrome.runtime.getURL('js/recorder-worklet.js'));
    }
    if (ctx.state === 'suspended') await ctx.resume();
    if (!hidden) {
      hidden = document.createElement('video');
      hidden.preload = 'auto';
      hidden.style.display = 'none';
      document.body.appendChild(hidden);
      srcNode = ctx.createMediaElementSource(hidden);
      node = new AudioWorkletNode(ctx, 'km-recorder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const mute = ctx.createGain();
      mute.gain.value = 0;
      srcNode.connect(node); node.connect(mute); mute.connect(ctx.destination);
    }
    if (currentUrl !== url) {
      currentUrl = url;
      hidden.src = url;
      await new Promise((res, rej) => { hidden.onloadedmetadata = res; hidden.onerror = () => rej(new Error('Could not load video for audio clip')); });
    }
  }

  function seek(t) {
    return new Promise((res, rej) => {
      if (Math.abs(hidden.currentTime - t) < 0.01) return res();
      const to = setTimeout(() => { hidden.onseeked = null; rej(new Error('the video did not seek (timed out)')); }, 15000);
      hidden.onseeked = () => { clearTimeout(to); hidden.onseeked = null; res(); };
      hidden.currentTime = t;
    });
  }

  async function record(url, start, end) {
    if (end - start > 30) end = start + 30;
    const r = await recordPCM(url, start, end, 1);
    return encodeMp3(r.pcm, r.rate);
  }
  // Raw mono PCM of [start, end]. speed 2 plays the hidden copy at double speed with the pitch
  // shifted up, then reads the samples at half the rate: same sound, half the waiting.
  async function recordPCM(url, start, end, speed = 1) {
    await init(url);
    start = Math.max(0, start);
    end = Math.min(hidden.duration || end, end);
    await seek(start);
    const chunks = [];
    const onMsg = e => { if (e.data instanceof Float32Array) chunks.push(e.data); };
    node.port.onmessage = onMsg;
    hidden.preservesPitch = false;
    hidden.playbackRate = speed;
    hidden.muted = false;
    await hidden.play();
    node.port.postMessage('start');
    // never wait forever: stop if playback stalls for 8 s, or takes much longer than it should
    const t0 = Date.now(), limit = ((end - start) / speed) * 1000 + 20000;
    let last = hidden.currentTime, lastMove = Date.now(), stalled = false;
    await new Promise(res => {
      const tick = () => {
        if (hidden.currentTime >= end || hidden.ended) return res();
        if (hidden.currentTime !== last) { last = hidden.currentTime; lastMove = Date.now(); }
        else if (hidden.paused) hidden.play().catch(() => {});
        if (Date.now() - lastMove > 8000 || Date.now() - t0 > limit) { stalled = true; return res(); }
        setTimeout(tick, 15);
      };
      tick();
    });
    if (stalled && !chunks.length) { node.port.postMessage('stop'); hidden.pause(); hidden.playbackRate = 1; node.port.onmessage = null; throw new Error('the audio did not play (timed out)'); }
    node.port.postMessage('stop');
    hidden.pause(); hidden.playbackRate = 1;
    await new Promise(r => setTimeout(r, 60));
    node.port.onmessage = null;
    let len = chunks.reduce((a, c) => a + c.length, 0);
    const pcm = new Float32Array(len);
    let o = 0; for (const c of chunks) { pcm.set(c, o); o += c.length; }
    // trim to the exact requested length
    const rate = ctx.sampleRate / speed;
    const want = Math.round((end - start) * rate);
    return { pcm: pcm.length > want ? pcm.subarray(0, want) : pcm, rate };
  }

  function encodeMp3(f32, sampleRate) {
    const rate = [48000, 44100, 32000, 24000, 22050, 16000].includes(sampleRate) ? sampleRate : 44100;
    const enc = new lamejs.Mp3Encoder(1, rate, 128);
    const i16 = new Int16Array(f32.length);
    for (let i = 0; i < f32.length; i++) { const s = Math.max(-1, Math.min(1, f32[i])); i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff; }
    const out = [];
    for (let i = 0; i < i16.length; i += 1152) {
      const b = enc.encodeBuffer(i16.subarray(i, i + 1152));
      if (b.length) out.push(b);
    }
    const end = enc.flush(); if (end.length) out.push(end);
    return new Blob(out, { type: 'audio/mpeg' });
  }

  return { record, recordPCM, encodeMp3 };
})();

// Grab a JPEG frame at time t using the hidden clip video (for cards made from
// transcript lines that are not on screen).
Clipper.frameFromVideo = function (video, maxW = 960) {
  const w = video.videoWidth, h = video.videoHeight;
  if (!w || !h) return null;
  const scale = Math.min(1, maxW / w);
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
};
