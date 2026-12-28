import { useLayoutEffect, useRef } from "react";
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { useReduceMotionEnabled } from "../../lib/appState";

const SLIDE = { duration: 300, easing: Easing.out(Easing.cubic) };
const FOLD_DISTANCE = 36;
const SWITCH_DISTANCE = 18;

/**
 * RainCode: how the list beside the iPad's umbrellas moves. It tucks in behind them as it folds,
 * and a new project's threads come from the side of the stand its umbrella is on.
 */
export function useThreadListMotion(input: {
  readonly folded: boolean;
  /** The listed project and its place down the stand; null away from the stand. */
  readonly front: { readonly key: string; readonly place: number } | null;
}) {
  const reduceMotion = useReduceMotionEnabled();
  const fold = useSharedValue(input.folded ? 1 : 0);
  const shown = useSharedValue(1);
  const direction = useSharedValue(1);
  const previous = useRef(input.front);
  const key = input.front?.key ?? null;
  const place = input.front?.place ?? 0;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- animates the Reanimated fold toward the committed state
  useLayoutEffect(() => {
    const target = input.folded ? 1 : 0;
    fold.set(reduceMotion ? target : withTiming(target, SLIDE));
  }, [fold, input.folded, reduceMotion]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the entrance in the commit that swaps the list's project
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = key === null ? null : { key, place };
    if (key === null || last === null || last.key === key || reduceMotion) return;
    direction.set(place > last.place ? 1 : -1);
    shown.set(0);
    shown.set(withTiming(1, SLIDE));
  }, [direction, key, place, reduceMotion, shown]);

  return useAnimatedStyle(() => ({
    opacity: shown.get() * (1 - fold.get()),
    transform: [
      { translateX: -FOLD_DISTANCE * fold.get() },
      { translateY: SWITCH_DISTANCE * direction.get() * (1 - shown.get()) },
    ],
  }));
}
