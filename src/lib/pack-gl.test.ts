import { describe, expect, it } from "vitest";
import { RIP_BEATS, RIP_END, ripBeatAt, ripCurves, tearCurve } from "./pack-gl.js";

describe("rip clock", () => {
  it("keeps the original driver's beat timing", () => {
    expect(RIP_BEATS).toEqual([
      ["enter", 0], ["wind", 700], ["hit", 1500], ["tear", 1720], ["bloom", 3200], ["hold", 4600], ["reveal", 6400],
    ]);
    expect(RIP_END).toBe(6400);
    expect(ripBeatAt(0)).toBe("enter");
    expect(ripBeatAt(1719)).toBe("hit");
    expect(ripBeatAt(1720)).toBe("tear");
    expect(ripBeatAt(99999)).toBe("reveal");
  });

  it("leaves the sealed pack untouched before the rip starts", () => {
    const c = ripCurves(0);
    expect(c.tension).toBe(0);
    expect(c.prog).toBe(0);
    expect(c.fly).toBe(0);
  });

  it("tears progressively and never closes back up", () => {
    let last = 0;
    for (let T = 0; T <= RIP_END; T += 5) {
      const { prog } = ripCurves(T);
      expect(prog).toBeGreaterThanOrEqual(last - 1e-9);
      last = prog;
    }
    expect(ripCurves(1500).prog).toBe(0);
    expect(ripCurves(3000).prog).toBeCloseTo(1, 6);
  });

  it("is deterministic, so seeking replays the exact frame", () => {
    expect(ripCurves(2222)).toEqual(ripCurves(2222));
  });
});

describe("tear line", () => {
  it("stays close to the seam and is irregular", () => {
    const tearV = 0.1;
    const amp = 0.0042;
    const ys = Array.from({ length: 200 }, (_, i) => tearCurve(i / 199, tearV, amp));
    for (const y of ys) expect(Math.abs(y - tearV)).toBeLessThan(amp * 1.2);
    expect(new Set(ys.map((y) => y.toFixed(5))).size).toBeGreaterThan(100);
  });
});
