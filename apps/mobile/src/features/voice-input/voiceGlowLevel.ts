// Phones and voices differ a lot in loudness, so the glow measures each level against the loudest of
// the last few seconds: your own peaks reach the top. The floor keeps room noise from being blown up.
export const VOICE_GLOW_PEAK_FLOOR = 0.25;
const PEAK_DECAY_MS = 3000;
const ATTACK_MS = 70;
const RELEASE_MS = 320;

export interface VoiceGlowGain {
  peak: number;
  level: number;
}

/** Advances the glow's gain by one frame and returns the smoothed height, 0–1. */
export function stepVoiceGlow(gain: VoiceGlowGain, raw: number, dtMs: number): number {
  "worklet";
  gain.peak = Math.max(raw, VOICE_GLOW_PEAK_FLOOR, gain.peak * Math.exp(-dtMs / PEAK_DECAY_MS));
  const target = Math.min(1, raw / gain.peak);
  const tau = target > gain.level ? ATTACK_MS : RELEASE_MS;
  gain.level += (target - gain.level) * (1 - Math.exp(-dtMs / tau));
  return gain.level;
}
