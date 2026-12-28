import { useIsFocused } from "@react-navigation/native";
import { use, useEffect } from "react";
import { useAnimatedValue, type Animated } from "react-native";

import { usePaneRole } from "../../components/ui/Pane";
import { useAppActive, useReduceMotionEnabled } from "../../lib/appState";
import { NativePrimaryColumnContext } from "../../native/v5-workspace-context";

/**
 * RainCode: a native value that counts 0 to `steps - 1` and wraps, for anything that rains. Timer
 * steps, not a running animation: a native loop would hold the display at its full refresh rate
 * (docs/internals/16_performance-regressions.md). It rests at `still` off screen or with reduced
 * motion.
 */
export function useRainStep(input: {
  readonly stepMs: number;
  readonly steps: number;
  readonly still?: number;
}): Animated.Value {
  const { stepMs, steps, still = 0 } = input;
  const appIsActive = useAppActive();
  const reducedMotion = useReduceMotionEnabled();
  const focused = useIsFocused();
  // An iPad sidebar stays in view while the thread beside it holds the focus.
  const column = use(NativePrimaryColumnContext);
  const onScreen = usePaneRole() === "sidebar" && column ? column.presented : focused;
  const value = useAnimatedValue(still, { useNativeDriver: true });
  const raining = appIsActive && onScreen && !reducedMotion;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- steps the native rain value on a timer while visible and active, and stops it on cleanup
  useEffect(() => {
    if (!raining) {
      value.setValue(still);
      return;
    }
    let step = still;
    const timer = setInterval(() => {
      step = (step + 1) % steps;
      value.setValue(step);
    }, stepMs);
    return () => clearInterval(timer);
  }, [raining, stepMs, steps, still, value]);

  return value;
}
