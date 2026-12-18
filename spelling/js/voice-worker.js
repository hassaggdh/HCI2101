// Runs the Kokoro 82M voice model off the main thread so the page never freezes.
import { KokoroTTS } from 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
let ttsP = null, last = -1;
const load = () => ttsP || (ttsP = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
  dtype: 'q8', device: 'wasm',
  progress_callback: e => {
    if (e.status !== 'progress' || !/onnx/.test(e.file || '')) return;
    const pc = Math.floor(e.progress / 10) * 10;
    if (pc !== last) { last = pc; postMessage({ type: 'progress', pc }); }
  }
}));
let q = Promise.resolve();
onmessage = ({ data }) => {
  if (data.type === 'load') { load().then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'failed', err: String(e) })); return; }
  if (data.type === 'gen') {
    q = q.then(async () => {
      try {
        const tts = await load();
        const a = await tts.generate(data.text, { voice: data.voice });
        const d = a.audio instanceof Float32Array ? a.audio : new Float32Array(a.audio);
        postMessage({ type: 'audio', id: data.id, d, sr: a.sampling_rate }, [d.buffer]);
      } catch (e) { postMessage({ type: 'error', id: data.id, err: String(e) }); }
    });
  }
};
