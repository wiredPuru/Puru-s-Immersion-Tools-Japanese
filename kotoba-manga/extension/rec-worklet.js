// Kotoba Web · line-audio recorder that runs on the audio thread (1.20.5), not the page's main thread.
// Sends blocks of 4096 mono samples with the audio-clock time their last sample was played.
class KmgRec extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(4096); this.n = 0; }
  process(inputs) {
    const inp = inputs[0];
    if (inp && inp.length) {
      const a = inp[0], b = inp[1] || a;
      for (let i = 0; i < a.length; i++) {
        this.buf[this.n++] = (a[i] + b[i]) / 2;
        if (this.n === 4096) { this.port.postMessage({ pcm: this.buf, end: currentTime + (i + 1) / sampleRate }, [this.buf.buffer]); this.buf = new Float32Array(4096); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('kmg-rec', KmgRec);
