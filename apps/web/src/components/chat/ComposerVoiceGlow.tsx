import { type ComponentProps, useRef } from "react";
import { VoiceBeam } from "voice-glow";

// RainCode's palette, centre lobe first, then the pairs outward: violet in the middle, monsoon blues and
// lavender around it. All seven slots, or the library fills the rest from its rainbow (a stray teal).
const COLORS = ["#7c6eff", "#3b6ef0", "#a99cff", "#5b8cff", "#8f84ff", "#6fa8ff", "#b9b0ff"];
const BAND_COLORS = {
  dark: { above: "#a99cff", mid: "#7c6eff", below: "#5b8cff" },
  light: { core: "#8f84ff", above: "#b9b0ff", mid: "#7c6eff", below: "#6fa8ff" },
} as const;

// Microphones and voices differ a lot in loudness (a laptop mic at talking distance reads about 0.1-0.4), so the
// level is measured against the loudest of the last few seconds: your own peaks reach the top, whatever the mic.
// The floor keeps room noise and near-silence from being blown up to full height.
const PEAK_FLOOR = 0.15;
const PEAK_DECAY_MS = 3000;
// The glow eases every level through a steep curve (1 - e^-3x over 1 - e^-3), which pins anything loud near full
// height. Inverting that curve makes the height track the level; a soft sway at syllable rates, scaled by the
// level, keeps steady speech moving and silence still.
const CURVE = 1 - Math.exp(-3);
const TWO_PI = Math.PI * 2;
function glowLevel(level: number, seconds: number) {
  const sway =
    (Math.sin(seconds * TWO_PI * 3.1) +
      0.6 * Math.sin(seconds * TWO_PI * 4.9 + 1.3) +
      0.3 * Math.sin(seconds * TWO_PI * 7.7 + 2.1)) /
    1.9;
  const swayed = Math.min(1, Math.max(0, level * (0.68 + 0.32 * sway)));
  return -Math.log(1 - swayed * CURVE) / 3;
}

/**
 * The composer surface, with a glow that rises from its bottom edge with your voice while you dictate
 * (voice-glow's VoiceBeam, MIT). Off, it fades out and stops sampling.
 */
export function ComposerVoiceGlow({
  dictating,
  level,
  theme,
  ...props
}: Omit<
  ComponentProps<typeof VoiceBeam>,
  "active" | "level" | "theme" | "colors" | "bandColors"
> & {
  dictating: boolean;
  /** The microphone level, 0–1. */
  level: number;
  theme: "light" | "dark";
}) {
  const peak = useRef({ value: PEAK_FLOOR, at: 0 });
  // Sampled once per frame by the glow, outside render.
  const relativeLevel = (now: number) => {
    const held = peak.current;
    held.value = Math.max(
      level,
      PEAK_FLOOR,
      held.value * Math.exp(-(now - held.at) / PEAK_DECAY_MS),
    );
    held.at = now;
    return level / held.value;
  };
  return (
    <VoiceBeam
      {...props}
      active={dictating}
      // A getter is sampled every frame, so the sway runs smoothly between the 20 Hz level updates.
      level={() => {
        const now = performance.now();
        return glowLevel(relativeLevel(now), now / 1000);
      }}
      theme={theme}
      colors={COLORS}
      bandColors={BAND_COLORS[theme]}
      // Held on our palette: the default hue drift wanders the violet into pink.
      staticColors
      // Bolder than the library's defaults, which are tuned for a much smaller chat box: the glow can climb
      // most of the way up the composer and humps higher in the middle.
      reach={theme === "light" ? 3.2 : 2.4}
      bend={96}
      spread={theme === "light" ? 1 : 1.2}
      // Fuller colour: the light theme's default white wash at the centre left the glow reading as a hollow arch.
      coreLight={theme === "light" ? 0.5 : 0}
      innerOpacity={1.35}
      bloomOpacity={1.25}
      // Our level arrives already smoothed (pcmWorklet: 20 Hz, 75 ms rise), so the glow's own easing, tuned
      // for a raw stream (325 ms rise, 860 ms fall), only adds lag; this keeps just enough to bridge the steps.
      attack={0.08}
      release={0.35}
      // The composer frame's corner, just inside its 1px border; the surface's own radius is smaller.
      borderRadius={28}
    />
  );
}
