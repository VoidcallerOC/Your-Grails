export type RipBeat = "enter" | "wind" | "hit" | "tear" | "bloom" | "hold" | "reveal";

/** The rip's beats and their start times (ms), from the original rip driver. */
export const RIP_BEATS: [RipBeat, number][];
export const RIP_END: number;
export function ripBeatAt(T: number): RipBeat;
/** Foil tension (0–1), tear progress across the seam (0–1) and strip throw (0–1) at time T (ms). */
export function ripCurves(T: number): { tension: number; prog: number; fly: number };
/** The tear line's v (UV) at u, for a wrapper whose tear sits at tearV. */
export function tearCurve(u: number, tearV: number, amp?: number): number;

export function createPackEngine(
  canvas: HTMLCanvasElement,
  opts: {
    src: string;
    tier: string;
    mode?: "idle" | "rip";
    pose?: unknown;
    phase?: number;
    amp?: number;
    ripBeat?: string | null;
    slabSrc?: string | null;
    /** 1: the tear runs left to right (default); -1: right to left. */
    tearDir?: 1 | -1;
  },
): {
  frame(now: number): void;
  setPointer(p: unknown): void;
  setBeat(beat: string | null): void;
  setPose(pose: unknown): void;
  setSlab(url: string | null): void;
  setReduce(v: boolean): void;
  /** Rip the pack open from wherever it is floating. */
  rip(o?: { slabSrc?: string; speed?: number; onBeat?: (beat: RipBeat, T: number) => void }): void;
  /** Jump the running rip to T ms, deterministically. */
  seek(T: number): void;
  setSpeed(v: number): void;
  setPaused(v: boolean): void;
  ripTime(): number | null;
  /** Back to the sealed, floating pack. */
  reset(): void;
  /** Resolves once the pouch is built and drawable; rejects if its artwork fails to load. */
  ready(): Promise<void>;
  resize(): void;
  dispose(): void;
};
