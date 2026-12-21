import { part, plural, useGT, useMessages } from "gt-react-native";
import { useId, type ReactNode } from "react";
import { View, type ColorValue } from "react-native";
import { Defs, LinearGradient, Rect, Stop, Svg } from "react-native-svg";

import { AppText as Text } from "../../components/ui/AppText";
import { useNowMinuteMs } from "../../lib/clock";
import { cn } from "../../lib/cn";
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { formatCompactRelativeTime } from "@t3tools/client-runtime/relative-time";
import { RainField } from "./RainField";

// RainCode: the live layout's raised key, the running session large with rain down its side, or the
// last one at rest.

const RAIN_WIDTH = 210;
const RAIN_HEIGHT = 124;
// The rain leans, so its drawing overhangs the box that clips it.
const RAIN_COLS = 48;
const RAIN_ROWS = 34;
export const LIVE_KEY_TIMER_STYLE = {
  fontFamily: DOT_FONT_FAMILY,
  fontSize: 46,
  lineHeight: 52,
} as const;

export type ThreadLiveKeyDetail =
  | { readonly kind: "goal"; readonly text: string }
  | { readonly kind: "error"; readonly text: string; readonly limited: boolean }
  | {
      readonly kind: "facts";
      readonly model: string;
      readonly branch: string | null;
      readonly subagents: number;
    };

function LiveRain(props: { readonly surface: ColorValue; readonly color: ColorValue }) {
  const { surface } = props;
  const fadeId = `live-rain-${useId().replaceAll(":", "")}`;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="absolute top-0 right-0 overflow-hidden"
      style={{ width: RAIN_WIDTH, height: RAIN_HEIGHT }}
    >
      <View
        style={{
          position: "absolute",
          left: (RAIN_WIDTH - RAIN_COLS * 6) / 2,
          top: (RAIN_HEIGHT - RAIN_ROWS * 6) / 2,
          width: RAIN_COLS * 6,
          height: RAIN_ROWS * 6,
          transform: [{ rotate: "20deg" }],
        }}
      >
        <RainField drops={7} cols={RAIN_COLS} rows={RAIN_ROWS} color={props.color} look="streaks" />
      </View>
      <Svg width={RAIN_WIDTH} height={RAIN_HEIGHT} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id={fadeId} x1="0" x2="1" y1="0" y2="0">
            <Stop offset="0" stopColor={surface} stopOpacity={1} />
            <Stop offset="0.5" stopColor={surface} stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id={`${fadeId}-foot`} x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0.6" stopColor={surface} stopOpacity={0} />
            <Stop offset="1" stopColor={surface} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={RAIN_WIDTH} height={RAIN_HEIGHT} fill={`url(#${fadeId})`} />
        <Rect width={RAIN_WIDTH} height={RAIN_HEIGHT} fill={`url(#${fadeId}-foot)`} />
      </Svg>
    </View>
  );
}

/** Ticks by the minute on its own: a finished row's time label is blank until it is seen. */
export function TimeSince(props: { readonly at: string }) {
  const messages = useMessages();
  return formatCompactRelativeTime(props.at, messages, useNowMinuteMs());
}

export function ThreadLiveKey(props: {
  readonly projectTitle: string;
  readonly title: string;
  readonly detail: ThreadLiveKeyDetail;
  readonly logo: ReactNode;
  /** Time at work, or null while the session rests. */
  readonly timer: ReactNode;
  readonly running: boolean;
  /** When a resting session last ran. */
  readonly ranAt: string;
  /** Names a resting key's state beside its time. */
  readonly caption: string | null;
  /** The key's own surface, which the rain fades into. */
  readonly surfaceColor: ColorValue;
  readonly rainColor: ColorValue;
}) {
  const gt = useGT();
  const { detail } = props;
  const facts =
    detail.kind === "facts"
      ? [
          detail.model,
          detail.branch,
          detail.subagents > 0
            ? gt`${plural(
                { count: detail.subagents },
                {
                  one: part`${{ count: detail.subagents }} subagent`,
                  other: part`${{ count: detail.subagents }} subagents`,
                },
              )}`
            : null,
        ].filter((fact) => fact !== null)
      : [];
  return (
    <View className="px-[18px] py-4">
      {props.running ? <LiveRain surface={props.surfaceColor} color={props.rainColor} /> : null}
      <View className="flex-row items-center gap-2">
        {props.logo}
        <Text
          className="shrink text-foreground-muted"
          numberOfLines={1}
          style={{ fontFamily: TE_FONT_FAMILIES.medium, fontSize: 13, lineHeight: 18 }}
        >
          {props.projectTitle}
        </Text>
      </View>
      <View className="mt-1.5 flex-row items-baseline gap-2.5">
        <Text
          className={cn("shrink", props.running ? "text-primary-text" : "text-foreground-muted")}
          numberOfLines={1}
          adjustsFontSizeToFit
          style={LIVE_KEY_TIMER_STYLE}
        >
          {props.timer ?? <TimeSince at={props.ranAt} />}
        </Text>
        {props.caption ? (
          <Text
            className="shrink uppercase text-foreground-muted"
            numberOfLines={1}
            style={{ fontFamily: TE_FONT_FAMILIES.monoRegular, fontSize: 10, letterSpacing: 0.8 }}
          >
            {props.caption}
          </Text>
        ) : null}
      </View>
      <Text
        className="mt-6 text-foreground"
        numberOfLines={2}
        style={{
          fontFamily: TE_FONT_FAMILIES.semibold,
          fontSize: 21,
          lineHeight: 26,
          letterSpacing: -0.3,
        }}
      >
        {props.title}
      </Text>
      {detail.kind !== "facts" ? (
        <Text
          className={cn(
            "mt-1",
            detail.kind === "goal"
              ? "text-foreground-muted"
              : detail.limited
                ? "text-warning-foreground"
                : "text-danger-foreground",
          )}
          numberOfLines={2}
          style={{ fontFamily: TE_FONT_FAMILIES.regular, fontSize: 13, lineHeight: 19 }}
        >
          {detail.text}
        </Text>
      ) : (
        <View className="mt-1 flex-row gap-3">
          {facts.map((fact) => (
            <Text
              key={fact}
              className="shrink text-foreground-muted"
              numberOfLines={1}
              style={{ fontFamily: TE_FONT_FAMILIES.regular, fontSize: 13, lineHeight: 19 }}
            >
              {fact}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
