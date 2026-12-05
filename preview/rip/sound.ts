/**
 * The rip's sound cues, ported from the original rip driver (RipScene on checkpoint/pack-rip-3d): a filtered paper-noise
 * rip on `tear` and a slide with a soft thud on `bloom`. Synthesised with Web Audio; no audio files.
 */
type AC = typeof AudioContext;
let ctx: AudioContext | null = null;

export function unlockAudio() {
  const Ctor: AC | undefined = window.AudioContext || (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
  if (!Ctor) return;
  if (!ctx) ctx = new Ctor({ latencyHint: "interactive" });
  if (ctx.state === "suspended") void ctx.resume();
}

function noise(seconds: number) {
  const a = ctx!;
  const len = Math.floor(a.sampleRate * seconds);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function env(t0: number, peak: number, attack: number, hold: number, release: number) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.setValueAtTime(peak, t0 + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + release);
  return g;
}

/** Rip noise, 0.75 s: the tear runs across the seam inside it. `rate` follows the preview's speed control. */
export function playRip(rate = 1) {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise(0.85);
  src.playbackRate.value = rate;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(2000, t0);
  bp.frequency.exponentialRampToValueAtTime(700, t0 + 0.55 / rate);
  bp.Q.value = 0.7;
  const g = env(t0, 0.2, 0.02, 0.12 / rate, 0.7 / rate);
  src.connect(bp).connect(g).connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + 0.75 / rate);
}

export function playSlide(rate = 1) {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noise(0.55);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(820, t0);
  bp.frequency.exponentialRampToValueAtTime(380, t0 + 0.35 / rate);
  const g = env(t0, 0.12, 0.03, 0.1 / rate, 0.48 / rate);
  src.connect(bp).connect(g).connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + 0.5 / rate);
  const thud = ctx.createOscillator();
  thud.type = "sine";
  const at = t0 + 0.18 / rate;
  thud.frequency.setValueAtTime(64, at);
  thud.frequency.exponentialRampToValueAtTime(30, at + 0.24 / rate);
  const tg = env(at, 0.16, 0.01, 0.04 / rate, 0.28 / rate);
  thud.connect(tg).connect(ctx.destination);
  thud.start(at);
  thud.stop(at + 0.28 / rate);
}
