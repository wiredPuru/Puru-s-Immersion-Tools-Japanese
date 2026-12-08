// Collects mono PCM from the hidden clip player while recording is on.
class KmRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.port.onmessage = e => { this.on = e.data === 'start'; if (e.data === 'stop') this.port.postMessage({ done: true }); };
  }
  process(inputs) {
    const inp = inputs[0];
    if (this.on && inp && inp.length) {
      const n = inp[0].length;
      const mono = new Float32Array(n);
      for (let c = 0; c < inp.length; c++) { const ch = inp[c]; for (let i = 0; i < n; i++) mono[i] += ch[i] / inp.length; }
      this.port.postMessage(mono, [mono.buffer]);
    }
    return true;
  }
}
registerProcessor('km-recorder', KmRecorder);
