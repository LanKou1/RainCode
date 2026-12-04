import { describe, expect, it } from "vite-plus/test";

import { knobDetentAngles, nearestDetent } from "./ComposerModelKnob.logic";

describe("knobDetentAngles", () => {
  it("spreads detents evenly along the sweep up and right of the badge", () => {
    expect(knobDetentAngles(5)).toEqual([-10, 15, 40, 65, 90]);
    expect(knobDetentAngles(1)).toEqual([40]);
    expect(knobDetentAngles(0)).toEqual([]);
  });
});

describe("nearestDetent", () => {
  const angles = knobDetentAngles(5);
  it("snaps to the closest detent", () => {
    expect(nearestDetent(50, angles)).toBe(2);
    expect(nearestDetent(20, angles)).toBe(1);
  });

  it("pointing outside the sweep picks the nearer end", () => {
    expect(nearestDetent(150, angles)).toBe(4);
    expect(nearestDetent(-60, angles)).toBe(0);
  });
});
