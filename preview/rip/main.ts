/**
 * Isolated rip preview. Mounts the app's pack engine (src/lib/pack-gl.js) exactly as LivePack does for the floating
 * pack, then drives its rip with fixture pulls, so the animation can be replayed, slowed and scrubbed without buying a
 * pack or needing pull history. Not part of the app build: served by vite.rip.config.ts.
 */
import { createPackEngine, RIP_BEATS, RIP_END, type RipBeat } from "../../src/lib/pack-gl.js";
import { glow, packArtSrc, tierColor } from "../../src/lib/packs";
import { PACKS } from "./fixtures";
import { playRip, playSlide, unlockAudio } from "./sound";

type Engine = ReturnType<typeof createPackEngine>;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  stage: $("stage"),
  flash: $("flash"),
  box: $<HTMLDivElement>("box"),
  pack: $<HTMLSelectElement>("pack"),
  pull: $<HTMLSelectElement>("pull"),
  rip: $<HTMLButtonElement>("rip"),
  reset: $<HTMLButtonElement>("reset"),
  pause: $<HTMLButtonElement>("pause"),
  speed: $<HTMLSelectElement>("speed"),
  dir: $<HTMLSelectElement>("dir"),
  sound: $<HTMLInputElement>("sound"),
  reduce: $<HTMLInputElement>("reduce"),
  loop: $<HTMLInputElement>("loop"),
  scrub: $<HTMLInputElement>("scrub"),
  clock: $("clock"),
  beats: $("beats"),
  perf: $("perf"),
  caption: $("caption"),
  capK: $("capK"),
  capT: $("capT"),
  capV: $("capV"),
};

PACKS.forEach((p, i) => ui.pack.add(new Option(`${p.name} (${p.tier} · ${p.category})`, String(i))));
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

let engine: Engine | null = null;
let canvas: HTMLCanvasElement = $("cv");
const ptr = { x: 0, y: 0, z: 0 };
let paused = false;
let loopTimer = 0;

const pack = () => PACKS[Number(ui.pack.value)];
const pull = () => pack().pulls[Number(ui.pull.value)];

function fillPulls() {
  ui.pull.replaceChildren(...pack().pulls.map((p, i) => new Option(`${p.title} · ${p.tier} · ${usd.format(p.valueUsd)}`, String(i))));
}

/** One engine per pack, created the way LivePack creates it: idle mode, full float, pointer-follow. */
function mount() {
  engine?.dispose();
  const fresh = document.createElement("canvas");
  fresh.id = "cv";
  canvas.replaceWith(fresh);
  canvas = fresh;
  const p = pack();
  const src = packArtSrc(p.tier, p.category);
  if (!src) throw new Error(`No artwork for ${p.name}`);
  ui.stage.style.setProperty("--glow", glow(p.tier, p.category));
  engine = createPackEngine(canvas, { src, tier: p.tier, mode: "idle", phase: 0, amp: 1, tearDir: Number(ui.dir.value) as 1 | -1 });
  engine.setReduce(ui.reduce.checked);
  showSealed();
}

function showSealed() {
  paused = false;
  ui.pause.textContent = "Pause";
  ui.flash.classList.remove("on");
  ui.caption.style.opacity = "0";
  ui.scrub.value = "0";
  ui.clock.textContent = "sealed · floating";
}

function onBeat(beat: RipBeat) {
  const rate = Number(ui.speed.value);
  if (ui.sound.checked && beat === "tear") playRip(rate);
  if (ui.sound.checked && beat === "bloom") playSlide(rate);
  if (beat === "bloom") ui.flash.classList.add("on");
  if (beat === "hold" || beat === "reveal") showCaption();
  if (beat === "reveal" && ui.loop.checked) loopTimer = window.setTimeout(() => { reset(); window.setTimeout(rip, 1400); }, 1800);
}

function showCaption() {
  const p = pull();
  ui.capK.textContent = `${p.tier} pull · fixture`;
  ui.capK.style.color = tierColor(p.tier);
  ui.capT.textContent = p.title;
  ui.capV.textContent = usd.format(p.valueUsd);
  ui.caption.style.opacity = "1";
}

function rip() {
  if (!engine) return;
  clearTimeout(loopTimer);
  if (ui.sound.checked) unlockAudio();
  showSealed();
  const p = pull();
  ui.stage.style.setProperty("--tier", `${tierColor(p.tier)}`);
  engine.rip({ slabSrc: p.image, speed: Number(ui.speed.value), onBeat });
  if (ui.reduce.checked) showCaption();
}

function reset() {
  clearTimeout(loopTimer);
  engine?.reset();
  showSealed();
}

function togglePause(force?: boolean) {
  if (!engine || engine.ripTime() === null) return;
  paused = force ?? !paused;
  engine.setPaused(paused);
  ui.pause.textContent = paused ? "Play" : "Pause";
}

function seek(T: number) {
  if (!engine) return;
  const p = pull();
  if (engine.ripTime() === null) engine.rip({ slabSrc: p.image, speed: Number(ui.speed.value), onBeat });
  ui.stage.style.setProperty("--tier", tierColor(p.tier));
  togglePause(true);
  engine.seek(T);
  ui.flash.classList.toggle("on", T >= 3200);
  if (T >= 4600) showCaption();
  else ui.caption.style.opacity = "0";
}

// Beat markers: jump straight to any beat.
for (const [beat, at] of RIP_BEATS) {
  const b = document.createElement("button");
  b.textContent = `${beat} ${at}`;
  b.onclick = () => { ui.scrub.value = String(at); seek(at); };
  ui.beats.append(b);
}

ui.pack.onchange = () => { fillPulls(); mount(); };
ui.dir.onchange = mount;
ui.rip.onclick = rip;
ui.reset.onclick = reset;
ui.pause.onclick = () => togglePause();
ui.speed.onchange = () => engine?.setSpeed(Number(ui.speed.value));
ui.reduce.onchange = () => engine?.setReduce(ui.reduce.checked);
ui.scrub.oninput = () => seek(Number(ui.scrub.value));
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
  if (e.code === "Space") { e.preventDefault(); rip(); }
  if (e.key === "r" || e.key === "R") reset();
  if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && paused && engine) {
    const T = Math.max(0, (engine.ripTime() ?? 0) + (e.key === "ArrowRight" ? 1000 / 60 : -1000 / 60));
    ui.scrub.value = String(T);
    seek(T);
  }
});

// Pointer-follow while floating, as LivePack does.
ui.box.addEventListener("pointermove", (e) => {
  const r = ui.box.getBoundingClientRect();
  ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  ptr.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  ptr.z = 1;
});
ui.box.addEventListener("pointerleave", () => { ptr.x = 0; ptr.y = 0; ptr.z = 0; });

// Render loop with a rolling frame-time readout.
const frames: number[] = [];
let lastPerf = 0;
function loop(t: number) {
  if (engine) {
    engine.setPointer(ptr);
    engine.frame(t);
    const T = engine.ripTime();
    if (T !== null) {
      if (!paused) ui.scrub.value = String(Math.min(7000, T));
      const beat = RIP_BEATS.filter(([, at]) => T >= at).pop()?.[0] ?? "enter";
      ui.clock.textContent = `${Math.round(T)} ms · ${beat}${T >= RIP_END ? " · done" : ""}`;
    }
  }
  frames.push(t);
  while (frames.length && t - frames[0] > 1000) frames.shift();
  if (t - lastPerf > 500 && frames.length > 1) {
    lastPerf = t;
    const fps = ((frames.length - 1) * 1000) / (frames[frames.length - 1] - frames[0]);
    ui.perf.textContent = `${fps.toFixed(0)} fps · ${(1000 / fps).toFixed(1)} ms/frame · dpr ${Math.min(2, devicePixelRatio).toFixed(2)} · ${canvas.width}×${canvas.height}px`;
  }
  requestAnimationFrame(loop);
}

fillPulls();
mount();
requestAnimationFrame(loop);
// For automated checks.
Object.assign(window, { __rip: { get engine() { return engine; }, rip, reset, seek } });
