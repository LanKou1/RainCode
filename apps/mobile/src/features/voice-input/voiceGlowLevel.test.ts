import { describe, expect, it } from "vite-plus/test";

import { stepVoiceGlow, VOICE_GLOW_PEAK_FLOOR } from "./voiceGlowLevel";

function settle(raw: number, ms: number, gain = { peak: VOICE_GLOW_PEAK_FLOOR, level: 0 }) {
  let level = 0;
  for (let t = 0; t < ms; t += 16) level = stepVoiceGlow(gain, raw, 16);
  return level;
}

describe("stepVoiceGlow", () => {
  it("lifts a quiet voice to full height", () => {
    expect(settle(0.3, 1000)).toBeGreaterThan(0.95);
  });

  it("keeps room noise under the floor low", () => {
    expect(settle(0.05, 1000)).toBeLessThan(0.25);
  });

  it("falls back when you stop talking", () => {
    const gain = { peak: VOICE_GLOW_PEAK_FLOOR, level: 0 };
    settle(0.5, 1000, gain);
    expect(settle(0, 1000, gain)).toBeLessThan(0.1);
  });
});
