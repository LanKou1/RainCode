import { describe, expect, it } from "vite-plus/test";

import {
  CLOSE_MS,
  RIDE_MS,
  badgeModelName,
  contextHeat,
  rideFrame,
  ringSpan,
} from "./ComposerModelBadge.logic";

describe("badgeModelName", () => {
  it("keeps the family when shortening left only a number", () => {
    expect(badgeModelName("Opus 5.5", "Claude Opus 5.5")).toBe("Opus 5.5");
    expect(badgeModelName("6 Astra", "GPT-6 Astra")).toBe("GPT-6 Astra");
  });
});

describe("contextHeat", () => {
  it("stays gray until 20 points before the warning, then reaches full colour at it", () => {
    expect(contextHeat(25, 50)).toBe(0);
    expect(contextHeat(40, 50)).toBeCloseTo(0.5);
    expect(contextHeat(50, 50)).toBe(1);
    expect(contextHeat(90, 50)).toBe(1);
  });
});

describe("rideFrame", () => {
  const length = 30;
  it("starts with the whole name on the straight drop and no ring", () => {
    const frame = rideFrame(0, length);
    expect(frame.startOffset).toBeLessThan(length + 3);
    expect(frame.ring.to).toBeLessThan(frame.ring.from);
  });
  it("ends with the full ring around the resting name", () => {
    const frame = rideFrame(RIDE_MS + CLOSE_MS, length);
    expect(frame.done).toBe(true);
    expect(frame.ring).toEqual({ from: ringSpan(length).start, to: ringSpan(length).end });
  });
});
