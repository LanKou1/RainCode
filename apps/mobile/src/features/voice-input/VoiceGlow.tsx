// oxlint-disable react/style-prop-object -- Skia's `style` is a paint or blur style, not a view style.
import {
  BlurMask,
  Canvas,
  Group,
  LinearGradient,
  Path,
  Skia,
  vec,
  type SkSize,
} from "@shopify/react-native-skia";
import { useState } from "react";
import { StyleSheet } from "react-native";
import {
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { stepVoiceGlow, VOICE_GLOW_PEAK_FLOOR } from "./voiceGlowLevel";

/** How far above the screen's bottom edge the glow can climb, in points. */
export const VOICE_GLOW_HEIGHT = 380;
const REACH = VOICE_GLOW_HEIGHT * 0.72;
// While you're quiet a low ember stays, so the screen never reads as empty.
const EMBER = 0.12;
const FADE_IN_MS = 260;
const FADE_OUT_MS = 380;
const STEPS = 64;
// Below the bottom edge, so the blur never shows a floor.
const FLOOR_OVERHANG = 80;

// Monsoon blue at the centre (the phone's signal colour), violet and lavender towards the edges, fading
// out at both sides.
const PALETTE = {
  dark: {
    fill: ["#7c6eff00", "#a99cff", "#7c6eff", "#3b6ef0", "#7c6eff", "#a99cff", "#7c6eff00"],
    above: "#b9b0ff",
    below: "#5b8cff",
    halo: "#7c6eff",
    core: "#eceaff",
  },
  light: {
    fill: ["#8f84ff00", "#b9b0ff", "#8f84ff", "#2b5cd8", "#8f84ff", "#b9b0ff", "#8f84ff00"],
    above: "#a99cff",
    below: "#5b8cff",
    halo: "#7c6eff",
    core: "#ffffff",
  },
} as const;

// Soft layers under the crest, lower ones denser: together they fade upward without visible edges.
const LAYERS = [
  { scale: 1, opacity: 0.26, blur: 36 },
  { scale: 0.7, opacity: 0.3, blur: 30 },
  { scale: 0.42, opacity: 0.36, blur: 24 },
] as const;

interface GlowFrame {
  level: number;
  presence: number;
  seconds: number;
  still: boolean;
}

/** The crest's height above the bottom edge at x: one wide hump that breathes and sways with your voice. */
function crestRise(x: number, width: number, frame: GlowFrame): number {
  "worklet";
  const t = frame.still ? 0 : frame.seconds;
  const centre = width * (0.5 + 0.035 * Math.sin(t * 0.9));
  const u = (x - centre) / (width / 2);
  const bell = Math.exp(-Math.pow(Math.abs(u) / 0.86, 2.8));
  // Two slow waves travelling across the hump keep steady speech moving; they grow with the voice.
  const ripple = frame.still
    ? 0
    : frame.level *
      (0.12 * Math.sin(u * Math.PI * 1.1 + t * 2.6) + 0.08 * Math.sin(u * Math.PI * 1.9 - t * 3.4));
  const breath = frame.still ? 1 : 0.84 + 0.16 * Math.sin(t * Math.PI * 2 * 2.7);
  const height = frame.presence * REACH * (EMBER + (1 - EMBER) * frame.level * breath);
  return Math.max(0, height * bell * (1 + ripple));
}

function crestPath(
  width: number,
  height: number,
  frame: GlowFrame,
  scale: number,
  closed: boolean,
) {
  "worklet";
  const builder = Skia.PathBuilder.Make();
  if (closed) builder.moveTo(0, height + FLOOR_OVERHANG);
  for (let step = 0; step <= STEPS; step++) {
    const x = (width * step) / STEPS;
    const y = height - crestRise(x, width, frame) * scale;
    if (step === 0 && !closed) builder.moveTo(x, y);
    else builder.lineTo(x, y);
  }
  if (closed) {
    builder.lineTo(width, height + FLOOR_OVERHANG);
    builder.close();
  }
  return builder.detach();
}

/** A colour that fades out towards both sides, like the glow itself. */
function edgeFade(color: string) {
  return [`${color}00`, color, color, `${color}00`];
}
const EDGE_FADE_POSITIONS = [0, 0.22, 0.78, 1];

/**
 * Fills the space behind the composer with a glow that rises from the screen's bottom edge with your
 * voice while you dictate. Off, it sinks away and stops drawing.
 */
export function VoiceGlow(props: {
  readonly active: boolean;
  readonly audioLevels: SharedValue<ReadonlyArray<number>>;
  readonly dark: boolean;
}) {
  const [shown, setShown] = useState(props.active);
  if (props.active && !shown) setShown(true);
  if (!shown) return null;
  return <VoiceGlowCanvas {...props} onHidden={() => setShown(false)} />;
}

function VoiceGlowCanvas(props: {
  readonly active: boolean;
  readonly audioLevels: SharedValue<ReadonlyArray<number>>;
  readonly dark: boolean;
  readonly onHidden: () => void;
}) {
  const { active, audioLevels, onHidden } = props;
  const still = useReducedMotion();
  const size = useSharedValue<SkSize>({ width: 0, height: 0 });
  const gain = useSharedValue({ peak: VOICE_GLOW_PEAK_FLOOR, level: 0 });
  const frame = useSharedValue<GlowFrame>({ level: 0, presence: 0, seconds: 0, still });

  useFrameCallback((info) => {
    "worklet";
    const dt = Math.min(64, info.timeSincePreviousFrame ?? 16);
    const levels = audioLevels.value;
    const next = { ...frame.value, still };
    next.level = stepVoiceGlow(gain.value, levels[levels.length - 1] ?? 0, dt);
    const target = active ? 1 : 0;
    next.presence +=
      (target - next.presence) * (1 - Math.exp(-dt / (active ? FADE_IN_MS / 3 : FADE_OUT_MS / 3)));
    next.seconds += dt / 1000;
    frame.value = next;
    if (!active && next.presence < 0.01) scheduleOnRN(onHidden);
  });

  const crest = useDerivedValue(() =>
    crestPath(size.value.width, size.value.height, frame.value, 1, false),
  );
  const gradientEnd = useDerivedValue(() => vec(size.value.width, 0));

  const palette = props.dark ? PALETTE.dark : PALETTE.light;
  return (
    <Canvas
      onSize={size}
      pointerEvents="none"
      style={[styles.canvas, { opacity: props.dark ? 1 : 0.9 }]}
    >
      {LAYERS.map((layer) => (
        <VoiceGlowLayer
          key={layer.scale}
          colors={palette.fill}
          frame={frame}
          gradientEnd={gradientEnd}
          layer={layer}
          size={size}
        />
      ))}
      <Path path={crest} style="stroke" strokeWidth={20} opacity={0.32}>
        <LinearGradient
          start={vec(0, 0)}
          end={gradientEnd}
          colors={edgeFade(palette.halo)}
          positions={EDGE_FADE_POSITIONS}
        />
        <BlurMask blur={14} style="normal" />
      </Path>
      <Group transform={[{ translateY: -2 }]}>
        <Path path={crest} style="stroke" strokeWidth={2.5} opacity={0.85}>
          <LinearGradient
            start={vec(0, 0)}
            end={gradientEnd}
            colors={edgeFade(palette.above)}
            positions={EDGE_FADE_POSITIONS}
          />
          <BlurMask blur={2} style="normal" />
        </Path>
      </Group>
      <Group transform={[{ translateY: 2 }]}>
        <Path path={crest} style="stroke" strokeWidth={2.5} opacity={0.85}>
          <LinearGradient
            start={vec(0, 0)}
            end={gradientEnd}
            colors={edgeFade(palette.below)}
            positions={EDGE_FADE_POSITIONS}
          />
          <BlurMask blur={2} style="normal" />
        </Path>
      </Group>
      <Path path={crest} style="stroke" strokeWidth={1.2} opacity={0.6}>
        <LinearGradient
          start={vec(0, 0)}
          end={gradientEnd}
          colors={edgeFade(palette.core)}
          positions={EDGE_FADE_POSITIONS}
        />
        <BlurMask blur={0.6} style="normal" />
      </Path>
    </Canvas>
  );
}

function VoiceGlowLayer(props: {
  readonly colors: ReadonlyArray<string>;
  readonly frame: SharedValue<GlowFrame>;
  readonly gradientEnd: SharedValue<{ x: number; y: number }>;
  readonly layer: (typeof LAYERS)[number];
  readonly size: SharedValue<SkSize>;
}) {
  const { frame, layer, size } = props;
  const path = useDerivedValue(() =>
    crestPath(size.value.width, size.value.height, frame.value, layer.scale, true),
  );
  return (
    <Path path={path} opacity={layer.opacity}>
      <LinearGradient start={vec(0, 0)} end={props.gradientEnd} colors={[...props.colors]} />
      <BlurMask blur={layer.blur} style="normal" />
    </Path>
  );
}

const styles = StyleSheet.create({
  canvas: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: VOICE_GLOW_HEIGHT,
  },
});
