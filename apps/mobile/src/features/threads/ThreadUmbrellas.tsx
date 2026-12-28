import * as Haptics from "expo-haptics";
import { part, plural, useGT } from "gt-react-native";
import { useState, type ReactNode } from "react";
import { Animated as NativeAnimated, Platform, Pressable, ScrollView, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cubicBezier,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
import { Circle, G, Path, Svg } from "react-native-svg";

import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { useReduceMotionEnabled } from "../../lib/appState";
import { TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { mixRgb, rgb, type UmbrellaColor } from "../../lib/umbrellaColors";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useRainStep } from "./rain-step";
import { ThreadCardScopeMenu, type ThreadCardScope } from "./thread-list-cards";
import type { ThreadCardMark, ThreadUmbrella } from "./threadListCards";
import {
  panelRainPoints,
  UMBRELLA_HALF,
  UMBRELLA_OUTLINE,
  UMBRELLA_PANELS,
  UMBRELLA_RADIUS,
  umbrellaPanels,
} from "./umbrella";

// RainCode: Home as umbrellas from above, one per project. The front one's threads list below.

const SCENE_WIDTH = 402;
const SCENE_HEIGHT = 342;
const SIDE_SCALE = 0.4;
const RING_STEPS = 18;
const RING_RADIUS = 9;
const SPRING = { damping: 15, stiffness: 130, mass: 0.9 } as const;
const PUDDLES = [
  { x: 36, y: 30, phase: 0 },
  { x: 252, y: 18, phase: 0.3 },
  { x: 384, y: 152, phase: 0.55 },
  { x: 24, y: 312, phase: 0.8 },
  { x: 262, y: 312, phase: 0.15 },
] as const;

interface Slot {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

function slotFor(place: number, count: number): Slot {
  if (place === 0) return { x: count === 1 ? SCENE_WIDTH / 2 : 150, y: 172, scale: 1 };
  return { x: 336, y: place === 1 ? 76 : 240, scale: SIDE_SCALE };
}

/** The turn that shows the first panel off: up into the light, or pulled out into free space. */
function turnFor(place: number, marks: ReadonlyArray<ThreadCardMark>) {
  if (marks[0] === "needs-you") return place === 0 ? 195 : 240;
  return place === 0 ? 53 : -10;
}

/** What a project's threads are up to, most urgent first. */
export function useThreadMarksSummary() {
  const gt = useGT();
  return (marks: ReadonlyArray<ThreadCardMark>, limit: number): string => {
    const count = (mark: ThreadCardMark) => marks.filter((each) => each === mark).length;
    const needYou = count("needs-you");
    const working = count("working");
    const stopped = count("failed");
    const done = count("done");
    const quiet = count(null);
    return [
      needYou > 0
        ? gt`${plural(
            { count: needYou },
            {
              one: part`${{ count: needYou }} needs you`,
              other: part`${{ count: needYou }} need you`,
            },
          )}`
        : null,
      working > 0
        ? gt({
            context: "how many of a project's threads an agent is working on",
          })`${{ count: working }} working`
        : null,
      stopped > 0
        ? gt({
            context: "how many of a project's threads failed or hit a usage limit",
          })`${{ count: stopped }} stopped`
        : null,
      done > 0
        ? gt({
            context: "how many of a project's threads finished and are unread",
          })`${{ count: done }} done`
        : null,
      quiet > 0
        ? gt({
            context: "how many of a project's threads have nothing going on",
          })`${{ count: quiet }} quiet`
        : null,
    ]
      .filter((text) => text !== null)
      .slice(0, limit)
      .join(", ");
  };
}

/** A drop landing: a ring that opens and fades. */
function Ring({
  radius = RING_RADIUS,
  ...props
}: {
  readonly radius?: number;
  readonly step: NativeAnimated.Value;
  readonly phase: number;
  readonly x: number;
  readonly y: number;
  readonly color: string;
}) {
  const spread = NativeAnimated.modulo(
    NativeAnimated.add(NativeAnimated.divide(props.step, RING_STEPS), props.phase),
    1,
  );
  return (
    <NativeAnimated.View
      style={{
        position: "absolute",
        left: props.x - radius,
        top: props.y - radius,
        width: radius * 2,
        height: radius * 2,
        borderRadius: radius,
        borderWidth: radius < RING_RADIUS ? 1 : 1.5,
        borderColor: props.color,
        opacity: spread.interpolate({ inputRange: [0, 1], outputRange: [0.95, 0] }),
        transform: [
          { scale: spread.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1.25] }) },
        ],
      }}
    />
  );
}

/** Mounted only while something works, so a quiet Home runs no timer. */
function Rain(props: { readonly children: (step: NativeAnimated.Value) => ReactNode }) {
  return props.children(useRainStep({ stepMs: 82, steps: RING_STEPS, still: 5 }));
}

/** The open cloth and its hub. Drawn small, its ribs and hub are heavier so they still read. */
function UmbrellaCloth(props: {
  readonly marks: ReadonlyArray<ThreadCardMark>;
  readonly color: UmbrellaColor;
  readonly turn: number;
  readonly dark: boolean;
  readonly small?: boolean;
}) {
  const { color, small } = props;
  return (
    <>
      {umbrellaPanels(props).map((panel) => (
        <G key={panel.rib.path} x={panel.x} y={panel.y}>
          <Path d={panel.left.path} fill={panel.left.fill} />
          <Path d={panel.right.path} fill={panel.right.fill} />
          <Path d={panel.rib.path} stroke={panel.rib.stroke} strokeWidth={small ? 3 : 1.6} />
        </G>
      ))}
      <Circle r={small ? 13 : 8} fill={rgb(mixRgb(color.base, [255, 255, 255], 0.35))} />
      <Circle r={small ? 6 : 3.4} fill="#0f0e12" />
    </>
  );
}

function Umbrella(props: {
  readonly marks: ReadonlyArray<ThreadCardMark>;
  readonly color: UmbrellaColor;
  readonly slot: Slot;
  readonly turn: number;
  readonly dark: boolean;
}) {
  const { color, dark, slot, turn } = props;
  const marks = props.marks.slice(0, UMBRELLA_PANELS);
  const { x, y, scale } = slot;
  const place = useAnimatedStyle(() => ({
    transform: [
      { translateX: withSpring(x - UMBRELLA_HALF, SPRING) },
      { translateY: withSpring(y - UMBRELLA_HALF, SPRING) },
      { scale: withSpring(scale, SPRING) },
      { rotate: withSpring(`${turn}deg`, SPRING) },
    ],
  }));
  // The shadow turns with the umbrella but always falls the same way.
  const shadowPlace = useAnimatedStyle(() => ({
    transform: [
      { translateX: withSpring(x - UMBRELLA_HALF + 16 * scale, SPRING) },
      { translateY: withSpring(y - UMBRELLA_HALF + 26 * scale, SPRING) },
      { scale: withSpring(scale, SPRING) },
      { rotate: withSpring(`${turn}deg`, SPRING) },
    ],
  }));
  const side = UMBRELLA_HALF * 2;
  const box = { position: "absolute", left: 0, top: 0, width: side, height: side } as const;
  const viewBox = `${-UMBRELLA_HALF} ${-UMBRELLA_HALF} ${side} ${side}`;
  const working = marks.flatMap((mark, index) => (mark === "working" ? [index] : []));
  return (
    <>
      <Animated.View style={[box, shadowPlace]}>
        <Svg width={side} height={side} viewBox={viewBox}>
          <Path d={UMBRELLA_OUTLINE} fill="#000" fillOpacity={dark ? 0.5 : 0.16} />
        </Svg>
      </Animated.View>
      <Animated.View style={[box, place]}>
        <Svg width={side} height={side} viewBox={viewBox}>
          <UmbrellaCloth marks={marks} color={color} turn={turn} dark={dark} />
        </Svg>
        {working.length > 0 ? (
          <Rain>
            {(step) =>
              working.flatMap((panel) =>
                panelRainPoints(panel).map((point, index) => (
                  <Ring
                    key={`${panel}:${point[0]}`}
                    step={step}
                    phase={(index / 3 + panel * 0.37) % 1}
                    x={UMBRELLA_HALF + point[0]}
                    y={UMBRELLA_HALF + point[1]}
                    color="#ffffff"
                  />
                )),
              )
            }
          </Rain>
        ) : null}
      </Animated.View>
    </>
  );
}

const STAND_SIZE = 46;
const STAND_ROW = 58;
const STAND_GAP = 8;
const STAND_TOP = 4;
const STAND_MARK = 30;
/** Runs a touch past its mark and settles, like a wrist turning an umbrella. */
const STAND_EASING = cubicBezier(0.3, 1.45, 0.5, 1);

/** One small umbrella, drawn at its own size so its edges stay sharp. */
function StandUmbrella(props: {
  readonly marks: ReadonlyArray<ThreadCardMark>;
  readonly color: UmbrellaColor;
  readonly dark: boolean;
}) {
  const marks = props.marks.slice(0, UMBRELLA_PANELS);
  const turn = turnFor(0, marks);
  const side = UMBRELLA_HALF * 2;
  const scale = STAND_SIZE / side;
  const working = marks.flatMap((mark, index) => (mark === "working" ? [index] : []));
  return (
    <View style={{ width: STAND_SIZE, height: STAND_SIZE }}>
      <Svg
        width={STAND_SIZE}
        height={STAND_SIZE}
        viewBox={`${-UMBRELLA_HALF} ${-UMBRELLA_HALF} ${side} ${side}`}
      >
        <G rotation={turn}>
          <UmbrellaCloth marks={marks} color={props.color} turn={turn} dark={props.dark} small />
        </G>
      </Svg>
      {working.length > 0 ? (
        <View className="absolute inset-0" style={{ transform: [{ rotate: `${turn}deg` }] }}>
          <Rain>
            {(step) =>
              working.flatMap((panel) =>
                panelRainPoints(panel).map((point, index) => (
                  <Ring
                    key={`${panel}:${point[0]}`}
                    step={step}
                    phase={(index / 3 + panel * 0.37) % 1}
                    x={(UMBRELLA_HALF + point[0]) * scale}
                    y={(UMBRELLA_HALF + point[1]) * scale}
                    radius={4.5}
                    color="#ffffff"
                  />
                )),
              )
            }
          </Rain>
        </View>
      ) : null}
    </View>
  );
}

/** The iPad sidebar beside an open thread: every project's umbrella down the left edge. */
export function ThreadUmbrellaStand(props: {
  /** In an order that holds still, so an umbrella keeps its place. */
  readonly umbrellas: ReadonlyArray<ThreadUmbrella>;
  readonly frontKey: string;
  readonly colorOf: (projectKey: string) => UmbrellaColor;
  /** Whether the front project's threads are listed beside the stand. */
  readonly listOpen: boolean;
  /** Lists a project's threads, or folds the list when they already are. */
  readonly onPress: (projectKey: string) => void;
}) {
  const summarize = useThreadMarksSummary();
  const dark = useAppearancePreferences().themeAppearance === "dark";
  const reduceMotion = useReduceMotionEnabled();
  const frontPlace = props.umbrellas.findIndex((umbrella) => umbrella.key === props.frontKey);
  const motion = {
    transitionDuration: reduceMotion ? 0 : 380,
    transitionTimingFunction: STAND_EASING,
  } as const;
  return (
    <ScrollView
      accessibilityRole="tablist"
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="never"
      alwaysBounceVertical={false}
      contentContainerStyle={{ gap: STAND_GAP, paddingVertical: STAND_TOP }}
    >
      {frontPlace >= 0 ? (
        // One mark slides between the umbrellas.
        <Animated.View
          pointerEvents="none"
          className="absolute left-0 w-[3px] rounded-full"
          style={{
            top: STAND_TOP + (STAND_ROW - STAND_MARK) / 2,
            height: STAND_MARK,
            backgroundColor: rgb(props.colorOf(props.frontKey).base),
            transform: [{ translateY: frontPlace * (STAND_ROW + STAND_GAP) }],
            transitionProperty: ["transform", "backgroundColor"],
            ...motion,
          }}
        />
      ) : null}
      {props.umbrellas.map((umbrella) => {
        const selected = umbrella.key === props.frontKey;
        const color = props.colorOf(umbrella.key);
        return (
          <Pressable
            key={umbrella.key}
            accessibilityRole="tab"
            accessibilityLabel={`${umbrella.title}, ${summarize(umbrella.marks, 2)}`}
            accessibilityState={{ selected, expanded: selected && props.listOpen }}
            onPress={() => {
              if (Platform.OS === "ios") void Haptics.selectionAsync();
              props.onPress(umbrella.key);
            }}
            className="items-center justify-center"
            style={{ height: STAND_ROW }}
          >
            {({ pressed }) => (
              // The front umbrella turns half a panel into place and stands a little larger.
              <Animated.View
                style={{
                  transform: [
                    { scale: pressed ? 0.84 : selected ? 1.06 : 0.92 },
                    { rotate: selected ? "0deg" : "-22.5deg" },
                  ],
                  transitionProperty: "transform",
                  ...motion,
                }}
              >
                <StandUmbrella marks={umbrella.marks} color={color} dark={dark} />
              </Animated.View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function ThreadUmbrellas(props: {
  /** Most urgent first. */
  readonly umbrellas: ReadonlyArray<ThreadUmbrella>;
  readonly frontKey: string;
  readonly colorOf: (projectKey: string) => UmbrellaColor;
  readonly onFront: (projectKey: string) => void;
  readonly scope: ThreadCardScope | null;
}) {
  const { umbrellas, frontKey, colorOf } = props;
  const summarize = useThreadMarksSummary();
  const dark = useAppearancePreferences().themeAppearance === "dark";
  const [width, setWidth] = useState(0);
  const frontIndex = umbrellas.findIndex((umbrella) => umbrella.key === frontKey);
  const front = umbrellas[frontIndex];
  const shown = front
    ? [front, ...umbrellas.filter((umbrella) => umbrella !== front).slice(0, 2)]
    : [];
  const bringForward = (key: string) => {
    if (Platform.OS === "ios") void Haptics.selectionAsync();
    props.onFront(key);
  };
  const step = (by: number) => {
    const next = umbrellas[(frontIndex + by + umbrellas.length) % umbrellas.length];
    if (next && next !== front) bringForward(next.key);
  };
  const swipe = usePanGesture({
    enabled: umbrellas.length > 1,
    activeOffsetX: [-14, 14],
    failOffsetY: [-12, 12],
    onDeactivate: (event) => {
      if (event.canceled || Math.abs(event.translationX) < 40) return;
      runOnJS(step)(event.translationX < 0 ? 1 : -1);
    },
  });
  if (!front) return null;
  // Narrow phones shrink the scene; wide panes center it.
  const zoom = Math.min(1, width / SCENE_WIDTH);
  const places = shown.map((umbrella, place) => ({
    umbrella,
    slot: slotFor(place, shown.length),
    turn: turnFor(place, umbrella.marks),
  }));
  const raining = umbrellas.some((umbrella) => umbrella.marks.includes("working"));
  return (
    <GestureDetector gesture={swipe}>
      <View
        className="items-center overflow-visible"
        style={{ height: SCENE_HEIGHT * (zoom || 1) }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {width > 0 ? (
          <View
            style={{
              width: SCENE_WIDTH,
              height: SCENE_HEIGHT,
              transform: [{ scale: zoom }],
              transformOrigin: "top center",
            }}
          >
            {raining ? (
              <Rain>
                {(value) =>
                  PUDDLES.map((puddle) => (
                    <Ring
                      key={puddle.phase}
                      step={value}
                      {...puddle}
                      color={dark ? "#64759a" : "#9aa5bd"}
                    />
                  ))
                }
              </Rain>
            ) : null}
            {places.map(({ umbrella, slot, turn }) => (
              <Animated.View
                key={umbrella.key}
                entering={FadeIn.duration(220)}
                exiting={FadeOut.duration(160)}
                pointerEvents="none"
                style={{ position: "absolute", left: 0, top: 0 }}
              >
                <Umbrella
                  marks={umbrella.marks}
                  color={colorOf(umbrella.key)}
                  slot={slot}
                  turn={turn}
                  dark={dark}
                />
              </Animated.View>
            ))}
            {places.slice(1).map(({ umbrella, slot }) => {
              const urgent = summarize(umbrella.marks, 1);
              const lit = umbrella.marks[0] === "needs-you" || umbrella.marks[0] === "working";
              const radius = UMBRELLA_RADIUS * slot.scale;
              return (
                <Pressable
                  key={umbrella.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${umbrella.title}, ${urgent}`}
                  onPress={() => bringForward(umbrella.key)}
                  className="absolute items-center"
                  style={{
                    left: slot.x - 64,
                    top: slot.y - radius,
                    width: 128,
                    paddingTop: radius * 2 + 1,
                  }}
                >
                  <Text
                    className="text-foreground"
                    numberOfLines={1}
                    style={{ fontFamily: TE_FONT_FAMILIES.semibold, fontSize: 14, lineHeight: 18 }}
                  >
                    {umbrella.title}
                  </Text>
                  <Text
                    className={lit ? "text-primary-text" : "text-foreground-muted"}
                    numberOfLines={1}
                    style={{ fontFamily: TE_FONT_FAMILIES.medium, fontSize: 12.5, lineHeight: 16 }}
                  >
                    {urgent}
                  </Text>
                </Pressable>
              );
            })}
            <View
              accessible
              accessibilityRole={umbrellas.length > 1 ? "adjustable" : undefined}
              accessibilityLabel={`${front.title}, ${summarize(front.marks, 5)}`}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={({ nativeEvent }) =>
                step(nativeEvent.actionName === "increment" ? 1 : -1)
              }
              className="absolute"
              style={{ left: 8, top: 30, width: 255, height: 284 }}
            />
            {umbrellas.length > shown.length ? (
              <View className="absolute bottom-3.5 left-5 flex-row gap-1.5" pointerEvents="none">
                {umbrellas.map((umbrella) => (
                  <View
                    key={umbrella.key}
                    className={cn("h-1.5 rounded-full", umbrella === front ? "w-4" : "w-1.5")}
                    style={{ backgroundColor: rgb(colorOf(umbrella.key).base) }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
        {props.scope ? (
          <View className="absolute top-1 left-5">
            <ThreadCardScopeMenu scope={props.scope} onGround />
          </View>
        ) : null}
      </View>
    </GestureDetector>
  );
}
