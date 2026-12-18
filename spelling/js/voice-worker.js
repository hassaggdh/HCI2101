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
// two queues: what the user just asked for (hi) always goes before background prefetch (lo)
const hi = [], lo = []; let busy = false;
async function pump() {
  if (busy) return; busy = true;
  while (hi.length || lo.length) {
    const job = hi.shift() || lo.shift();
    try {
      const tts = await load(); const t0 = performance.now();
      const a = await tts.generate(job.text, { voice: job.voice });
      postMessage({ type: 'log', msg: `[voice] ${Math.round(performance.now() - t0)}ms ${job.prio ? 'NOW' : 'pre'} hi=${hi.length} lo=${lo.length} "${job.text}"` });
      const d = a.audio instanceof Float32Array ? a.audio : new Float32Array(a.audio);
      postMessage({ type: 'audio', id: job.id, d, sr: a.sampling_rate }, [d.buffer]);
    } catch (e) { postMessage({ type: 'error', id: job.id, err: String(e) }); }
  }
  busy = false;
}
onmessage = ({ data }) => {
  if (data.type === 'load') { load().then(() => postMessage({ type: 'ready' }), e => postMessage({ type: 'failed', err: String(e) })); return; }
  if (data.type === 'gen') { (data.prio ? hi : lo).push(data); pump(); return; }
  if (data.type === 'bump') { const i = lo.findIndex(j => j.id === data.id); if (i >= 0) { const [j] = lo.splice(i, 1); j.prio = true; hi.unshift(j); } return; }
  if (data.type === 'clear') { lo.splice(0).forEach(j => postMessage({ type: 'error', id: j.id, err: 'cleared' })); }
};
