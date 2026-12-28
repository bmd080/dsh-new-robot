// AudioWorklet: mic input (input 0) + TTS playback reference (input 1) -> AEC3-cleaned mic.
// The wasm module is compiled on the main thread and passed in processorOptions.
import { instantiate } from './webrtc-aec.js'

const BLOCK = 1024
class VoiceAecCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const wasmModule = options.processorOptions?.module
    this.rate = sampleRate === 16000 ? 16000 : 48000
    this.aec = instantiate(wasmModule).create({ sampleRate: this.rate, noiseSuppression: 'moderate', vad: true })
    this.mic = new Float32Array(128)
    this.ref = new Float32Array(128)
    this.out = new Float32Array(128)
    this.buf = new Float32Array(BLOCK)
    this.fill = 0
    this.frames = 0
    this.port.onmessage = (event) => {
      if (event.data?.type === 'destroy') {
        try { this.aec.destroy() } catch {}
      }
    }
  }

  process(inputs) {
    const mic = inputs[0] && inputs[0][0]
    const ref = inputs[1] && inputs[1][0]
    if (mic && mic.length === 128) this.mic.set(mic)
    else this.mic.fill(0)
    if (ref && ref.length === 128) this.ref.set(ref)
    else this.ref.fill(0)
    let cleaned = this.mic
    try { cleaned = this.aec.cancel(this.mic, this.ref, this.out) } catch {}
    const take = Math.min(cleaned.length, BLOCK - this.fill)
    this.buf.set(cleaned.subarray(0, take), this.fill)
    this.fill += take
    if (this.fill >= BLOCK) {
      const samples = this.buf
      this.port.postMessage({ type: 'samples', samples }, [samples.buffer])
      this.buf = new Float32Array(BLOCK)
      this.fill = 0
    }
    this.frames += 1
    if (this.frames % 80 === 0) {
      try {
        const st = this.aec.stats()
        this.port.postMessage({
          type: 'stats',
          stats: {
            delayMs: st.delayMs, erleDb: st.erleDb, erlDb: st.erlDb, voice: st.voice,
            referenceShort: st.referenceShort, referenceDropped: st.referenceDropped, errors: st.errors,
          },
        })
      } catch {}
    }
    return true
  }
}
registerProcessor('dsh-vl-aec-capture', VoiceAecCaptureProcessor)
