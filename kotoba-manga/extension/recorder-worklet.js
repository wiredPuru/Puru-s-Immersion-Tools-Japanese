// Game window: passes the shared tab's sound (mono) to watch.js in blocks, stamped with their frame number,
// so a line's audio can be cut out afterwards by time.
class KmRec extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; }
  process(inputs) {
    const ch = inputs[0];
    if (ch && ch.length) {
      const a = ch[0], b = ch[1];
      for (let i = 0; i < a.length; i++) {
        this.buf[this.n++] = b ? (a[i] + b[i]) / 2 : a[i];
        if (this.n === this.buf.length) {
          this.port.postMessage({ frame: currentFrame + i + 1 - this.n, data: this.buf }, [this.buf.buffer]);
          this.buf = new Float32Array(2048); this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('km-rec', KmRec);
