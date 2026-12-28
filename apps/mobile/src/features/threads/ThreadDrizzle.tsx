import { Animated, View } from "react-native";

import { useRainStep } from "./rain-step";

// RainCode: the web sidebar's drizzle (rc-fall in apps/web/src/raincode.css) for a working thread.

const FALL_STEPS = 14;
const DROPS = [0, 1 / 3, 2 / 3] as const;

/** `color` replaces the primary ink, for a row under its project's umbrella. */
export function ThreadDrizzle(props: { readonly color?: string }) {
  const step = useRainStep({ stepMs: 82, steps: FALL_STEPS, still: 3 });
  return (
    <View className="h-[15px] w-[13px] overflow-hidden">
      {DROPS.map((offset, index) => (
        <Drop key={offset} step={step} offset={offset} left={2 + index * 4} color={props.color} />
      ))}
    </View>
  );
}

function Drop(props: {
  readonly step: Animated.Value;
  readonly offset: number;
  readonly left: number;
  readonly color?: string;
}) {
  const fall = Animated.modulo(
    Animated.add(Animated.divide(props.step, FALL_STEPS), props.offset),
    1,
  );
  return (
    <Animated.View
      style={{
        position: "absolute",
        top: 0,
        left: props.left,
        opacity: fall.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [2, -3] }) },
          { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-6, 15] }) },
          { rotate: "20deg" },
        ],
      }}
    >
      <View
        className="h-[7px] w-[2px] rounded-full bg-primary-text"
        style={props.color ? { backgroundColor: props.color } : undefined}
      />
    </Animated.View>
  );
}
