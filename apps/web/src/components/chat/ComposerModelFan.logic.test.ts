import { describe, expect, it } from "vite-plus/test";

import { dialAngles } from "./ComposerModelFan.logic";

describe("dialAngles", () => {
  const radius = 180 / Math.PI; // one pixel of arc is one degree

  it("puts the highlighted name at the top and the rest in order either side", () => {
    expect(dialAngles([20, 20, 20], 1, radius)).toEqual([-38, 0, 38]);
  });

  it("spaces each name by its own width", () => {
    expect(dialAngles([10, 40], 0, radius)).toEqual([0, 43]);
  });

  it("keeps a lone name at the top", () => {
    expect(dialAngles([50], 0, radius)).toEqual([0]);
  });
});
