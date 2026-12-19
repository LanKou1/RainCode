import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { useGT, useLocale } from "gt-react-native";
import { use, useEffect, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Circle, Line, Path, Svg, Text as SvgText } from "react-native-svg";

import { ProviderInstanceIcon } from "../../components/ProviderIcon";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { useReduceMotionEnabled } from "../../lib/appState";
import { useNowMinuteMs } from "../../lib/clock";
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { scopedProjectKey } from "../../lib/scopedEntities";
import { NativeStackScreenOptions } from "../../native/StackHeader";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";
import { useProjects, useThreadShells } from "../../state/entities";
import { threadListEnvironmentsAtom } from "../../state/presentation";
import { useUsage } from "../../state/usage";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import { useThreadRowProviderInstanceResolver } from "../threads/thread-provider-instance";
import {
  activeStreak,
  busiestSlot,
  dailyWindow,
  hourlyDayWindows,
  localDayKey,
  logTimeline,
  monthSeries,
  monthWindow,
  startOfDay,
  tokensByHour,
  type LogTimelineEntry,
} from "./logData";

// RainCode: the dock's middle page, a recap of when agents worked, what they spent, and what
// finished, for any day, week or month. Sizes follow the Log design's day-clock canvas.

// The Log counts every provider; hiding one is a choice made on the Usage tab.
const NO_HIDDEN_PROVIDERS: ReadonlySet<never> = new Set();
const MONO = { fontFamily: TE_FONT_FAMILIES.monoRegular } as const;
const DIAL_SIZE = 220;
const DIAL_INNER = 58;
const WAVE_HEIGHT = 56;
const WEEK_DAYS = 7;
const STREAK_DAYS = 365;
const MONTH_ROWS = 30;
const INK = { lit: "#6f98ff", litLabel: "#9db6ff", value: "#e5e5e5", label: "#b2b2b2" } as const;
const HOUR_LABELS = [
  ["00", 0],
  ["06", 6],
  ["12", 12],
  ["18", 18],
] as const;

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedPath = Animated.createAnimatedComponent(Path);

type LogRange = "day" | "week" | "month";

/** A one-shot 0→1 reveal that starts when its component mounts. */
function useReveal(durationMs: number) {
  const reduceMotion = useReduceMotionEnabled();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the page's one-shot draw-in animation when the figure mounts
  useEffect(() => {
    progress.set(withTiming(1, { duration: durationMs, easing: Easing.out(Easing.cubic) }));
  }, [progress, durationMs]);
  return progress;
}

function DialTick(props: {
  readonly slot: number;
  readonly slots: number;
  readonly length: number;
  readonly color: string;
  readonly progress: SharedValue<number>;
}) {
  const angle = (props.slot / props.slots) * Math.PI * 2 - Math.PI / 2;
  const center = DIAL_SIZE / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const delay = props.slot / props.slots / 2;
  const animatedProps = useAnimatedProps(() => {
    const local = Math.min(1, Math.max(0, (props.progress.get() - delay) * 2));
    const reach = DIAL_INNER + props.length * local;
    return { x2: center + reach * cos, y2: center + reach * sin, opacity: local > 0 ? 1 : 0 };
  });
  return (
    <AnimatedLine
      x1={center + DIAL_INNER * cos}
      y1={center + DIAL_INNER * sin}
      stroke={props.color}
      strokeWidth={props.slots <= WEEK_DAYS ? 12 : props.slots > 24 ? 4 : 5}
      strokeLinecap="round"
      animatedProps={animatedProps}
    />
  );
}

/** A ring of ticks, one per hour of a day or day of a month, each as long as its tokens. */
function LogDial(props: {
  readonly values: ReadonlyArray<number>;
  readonly labels: ReadonlyArray<readonly [string, number]>;
}) {
  const progress = useReveal(900);
  const max = Math.max(...props.values, 1);
  const center = DIAL_SIZE / 2;
  const slots = props.values.length;
  const angleOf = (slot: number) => (slot / slots) * Math.PI * 2 - Math.PI / 2;
  return (
    <Svg width={DIAL_SIZE} height={DIAL_SIZE}>
      {props.values
        .map((tokens, slot) => ({ tokens, slot }))
        .map(({ tokens, slot }) => {
          if (tokens === 0) {
            return (
              <Circle
                key={`slot-${slot}`}
                cx={center + (DIAL_INNER + 4) * Math.cos(angleOf(slot))}
                cy={center + (DIAL_INNER + 4) * Math.sin(angleOf(slot))}
                r={1.4}
                fill="#2e2d33"
              />
            );
          }
          const share = tokens / max;
          return (
            <DialTick
              key={`slot-${slot}`}
              slot={slot}
              slots={slots}
              length={6 + share * 40}
              color={share >= 0.75 ? INK.lit : share >= 0.375 ? INK.value : "#6b6a70"}
              progress={progress}
            />
          );
        })}
      {props.labels.map(([label, slot]) => (
        <SvgText
          key={`${label}-${slot}`}
          x={center + (DIAL_INNER - 12) * Math.cos(angleOf(slot))}
          y={center + (DIAL_INNER - 12) * Math.sin(angleOf(slot)) + 3}
          textAnchor="middle"
          fontFamily={TE_FONT_FAMILIES.monoRegular}
          fontSize={8}
          fill="#6b6a70"
        >
          {label}
        </SvgText>
      ))}
    </Svg>
  );
}

function LogReadout(props: {
  readonly value: string;
  readonly cents?: string | undefined;
  readonly label: string;
  readonly lit?: boolean;
}) {
  return (
    <View>
      <View className="flex-row items-baseline">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            fontFamily: DOT_FONT_FAMILY,
            fontSize: 28,
            lineHeight: 30,
            color: props.lit ? INK.lit : INK.value,
          }}
        >
          {props.value}
        </Text>
        {props.cents ? (
          <Text style={{ ...MONO, marginLeft: 4, fontSize: 11, color: "#8a8990" }}>
            {props.cents}
          </Text>
        ) : null}
      </View>
      <Text
        className="uppercase"
        style={{
          ...MONO,
          marginTop: 3,
          fontSize: 10,
          letterSpacing: 0.8,
          color: props.lit ? INK.litLabel : INK.label,
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/** A dollar figure with its cents set small, as the display shows them. */
function splitCents(formatted: string): { readonly value: string; readonly cents?: string } {
  const match = /^(.*?)([.,]\d{2})$/.exec(formatted);
  return match ? { value: match[1]!, cents: match[2]! } : { value: formatted };
}

/** Tokens over time, traced like a seismograph as the page opens. */
function LogSeismograph(props: {
  readonly values: ReadonlyArray<number>;
  readonly slots: number;
  readonly color: string;
}) {
  const [width, setWidth] = useState(0);
  const progress = useReveal(1200);
  const max = Math.max(...props.values, 1);
  const points = props.values.map((tokens, index) => ({
    x: (index / Math.max(props.slots - 1, 1)) * width,
    y: WAVE_HEIGHT - 2 - (tokens / max) * (WAVE_HEIGHT - 4),
  }));
  const d = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)},${point.y.toFixed(1)}`)
    .join(" ");
  const length =
    points.reduce(
      (sum, point, index) =>
        index === 0
          ? 0
          : sum + Math.hypot(point.x - points[index - 1]!.x, point.y - points[index - 1]!.y),
      0,
    ) + 1;
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.get()),
  }));
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: WAVE_HEIGHT }}
    >
      {width > 0 && points.length > 1 ? (
        <Svg width={width} height={WAVE_HEIGHT}>
          <AnimatedPath
            d={d}
            fill="none"
            stroke={props.color}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeDasharray={[length, length]}
            animatedProps={animatedProps}
          />
        </Svg>
      ) : null}
    </View>
  );
}

function LogCard(props: { readonly children: ReactNode; readonly tight?: boolean }) {
  return (
    <View
      className="mx-3 mb-2.5 rounded-[18px] border border-border bg-card"
      style={{
        borderCurve: "continuous",
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: props.tight ? 2 : 14,
      }}
    >
      {props.children}
    </View>
  );
}

function LogCardHeader(props: {
  readonly title: string;
  readonly meta?: string | undefined;
  readonly lit?: boolean;
  readonly gap: number;
}) {
  return (
    <View className="flex-row items-baseline justify-between" style={{ marginBottom: props.gap }}>
      <Text
        className="text-foreground"
        style={{ fontFamily: TE_FONT_FAMILIES.semibold, fontSize: 16 }}
      >
        {props.title}
      </Text>
      {props.meta ? (
        <Text
          className={props.lit ? "uppercase text-primary-text" : "text-foreground-muted"}
          style={{ ...MONO, fontSize: 11 }}
        >
          {props.meta}
        </Text>
      ) : null}
    </View>
  );
}

/** The DAY / WEEK / MONTH keys: the selected one a raised key, as on the dock. */
function LogRangeKeys(props: {
  readonly range: LogRange;
  readonly onChange: (range: LogRange) => void;
}) {
  const gt = useGT();
  const keys: ReadonlyArray<{ readonly range: LogRange; readonly label: string }> = [
    { range: "day", label: gt({ context: "Log range key, today" })`Day` },
    { range: "week", label: gt({ context: "Log range key, the last seven days" })`Week` },
    { range: "month", label: gt({ context: "Log range key, a calendar month" })`Month` },
  ];
  return (
    <View
      accessibilityRole="tablist"
      className="flex-row bg-card"
      style={{
        gap: 2,
        padding: 3,
        borderRadius: 12,
        borderCurve: "continuous",
        boxShadow: "0 0 0 1px #2e2d33",
      }}
    >
      {keys.map((key) => {
        const selected = key.range === props.range;
        return (
          <Pressable
            key={key.range}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => props.onChange(key.range)}
            style={{
              height: 30,
              paddingHorizontal: 11,
              borderRadius: 9,
              borderCurve: "continuous",
              justifyContent: "center",
              backgroundColor: selected ? "#f2f1ee" : "transparent",
              boxShadow: selected ? "0 2px 0 #9a9a98" : undefined,
            }}
          >
            <Text
              className="uppercase"
              style={{
                ...MONO,
                fontSize: 11,
                letterSpacing: 0.88,
                color: selected ? "#0f0e12" : "#9a9a98",
              }}
            >
              {key.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** ‹ DATE ›: steps the range back and forth; the date itself returns to today. */
function LogDateStepper(props: {
  readonly label: string;
  readonly canGoForward: boolean;
  readonly atToday: boolean;
  readonly onStep: (direction: -1 | 1) => void;
  readonly onToday: () => void;
}) {
  const gt = useGT();
  const arrow = (direction: -1 | 1, enabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={direction < 0 ? gt`Earlier` : gt`Later`}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      hitSlop={10}
      onPress={() => props.onStep(direction)}
      style={({ pressed }) => ({ opacity: !enabled ? 0.25 : pressed ? 0.5 : 1, padding: 2 })}
    >
      <SymbolView
        name={direction < 0 ? "chevron.left" : "chevron.right"}
        size={10}
        tintColor="#8a8990"
        type="monochrome"
        weight="semibold"
      />
    </Pressable>
  );
  return (
    <View className="flex-row items-center" style={{ marginTop: 2, gap: 6 }}>
      {arrow(-1, true)}
      <Pressable
        accessibilityRole="button"
        accessibilityHint={props.atToday ? undefined : gt`Returns to today`}
        disabled={props.atToday}
        onPress={props.onToday}
      >
        <Text
          style={{
            ...MONO,
            fontSize: 11,
            letterSpacing: 0.88,
            color: props.atToday ? "#8a8990" : INK.litLabel,
          }}
        >
          {props.label}
        </Text>
      </Pressable>
      {arrow(1, props.canGoForward)}
    </View>
  );
}

function LogTimelineRow(props: {
  readonly entry: LogTimelineEntry;
  readonly first: boolean;
  readonly last: boolean;
  readonly range: LogRange;
  readonly projectTitle: string | null;
  readonly locale: string;
  readonly provider: ReturnType<ReturnType<typeof useThreadRowProviderInstanceResolver>>;
  readonly onOpen: (thread: EnvironmentThreadShell) => void;
}) {
  const gt = useGT();
  const { entry } = props;
  const when =
    props.range === "day"
      ? entry.completedAt.toLocaleTimeString(props.locale, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      : props.range === "week"
        ? entry.completedAt.toLocaleDateString(props.locale, { weekday: "short" }).toUpperCase()
        : entry.completedAt
            .toLocaleDateString(props.locale, { month: "short", day: "numeric" })
            .toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => props.onOpen(entry.thread)}
      className="flex-row"
      style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.6 : 1 })}
    >
      <Text
        className="text-foreground-muted"
        numberOfLines={1}
        style={{ ...MONO, width: 44, paddingTop: 2, fontSize: 11 }}
      >
        {when}
      </Text>
      <View className="items-center" style={{ width: 10 }}>
        {props.last ? null : (
          <View className="absolute w-px bg-input" style={{ top: 0, bottom: 0 }} />
        )}
        <View
          className={`size-2 rounded-full bg-card ${props.first ? "border-primary" : "border-foreground-muted"}`}
          style={{ marginTop: 5, borderWidth: 1.5 }}
        />
      </View>
      <View className="min-w-0 flex-1" style={{ paddingBottom: 14 }}>
        <Text
          className="text-foreground"
          numberOfLines={1}
          style={{ fontFamily: TE_FONT_FAMILIES.medium, fontSize: 14 }}
        >
          {entry.thread.title}
        </Text>
        <View className="flex-row items-center" style={{ gap: 6, marginTop: 3 }}>
          {props.provider ? (
            <ProviderInstanceIcon
              provider={props.provider.driverKind}
              size={13}
              displayName={props.provider.displayName}
              accentColor={props.provider.accentColor}
              showBadge={props.provider.showBadge}
            />
          ) : null}
          {props.projectTitle ? (
            <Text
              className="shrink text-foreground-muted"
              numberOfLines={1}
              style={{ fontFamily: TE_FONT_FAMILIES.regular, fontSize: 12 }}
            >
              {props.projectTitle}
            </Text>
          ) : null}
          {entry.mergedPullRequest !== null ? (
            <View style={{ backgroundColor: "#e9e7e2", borderRadius: 5, paddingHorizontal: 5 }}>
              <Text
                className="uppercase"
                style={{ ...MONO, fontSize: 9, lineHeight: 15, color: "#0f0e12" }}
              >
                {gt`#${{ number: entry.mergedPullRequest }} merged`}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** The anchor stepped by one range unit. */
function stepAnchor(anchor: Date, range: LogRange, direction: -1 | 1): Date {
  const next = new Date(anchor);
  if (range === "month") {
    next.setDate(1);
    next.setMonth(next.getMonth() + direction);
  } else {
    next.setDate(next.getDate() + direction * (range === "week" ? WEEK_DAYS : 1));
  }
  return next;
}

export function LogScreen() {
  const gt = useGT();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const headerOnly = use(NativeWorkspaceTabActivityContext)?.headerOnly === true;
  const { themeAppearance } = useAppearancePreferences();
  const now = new Date(useNowMinuteMs());
  const today = startOfDay(now);
  const [range, setRange] = useState<LogRange>("day");
  // The day the shown range ends on (its month, for a month).
  const [anchor, setAnchor] = useState(today);
  const anchorKey = localDayKey(anchor);
  const isCurrent =
    range === "month"
      ? anchor.getFullYear() === today.getFullYear() && anchor.getMonth() === today.getMonth()
      : anchorKey === localDayKey(today);
  // Built when the shown day changes, so today's open window doesn't refetch every minute.
  const buildWindows = () => ({
    key: anchorKey,
    hourly: hourlyDayWindows(anchor, WEEK_DAYS, now),
    month: monthWindow(anchor, now),
  });
  const [windows, setWindows] = useState(buildWindows);
  if (windows.key !== anchorKey) setWindows(buildWindows());
  const [streakWindow] = useState(() => dailyWindow(now, STREAK_DAYS));
  const load = !headerOnly;
  const loadHourly = (index: number) =>
    load && (range === "week" || (range === "day" && index === WEEK_DAYS - 1));
  // One request per calendar day: hourly usage only comes 24 hours at a time.
  const days = [
    useUsage(windows.hourly[0]!, null, NO_HIDDEN_PROVIDERS, loadHourly(0)).merged,
    useUsage(windows.hourly[1]!, null, NO_HIDDEN_PROVIDERS, loadHourly(1)).merged,
    useUsage(windows.hourly[2]!, null, NO_HIDDEN_PROVIDERS, loadHourly(2)).merged,
    useUsage(windows.hourly[3]!, null, NO_HIDDEN_PROVIDERS, loadHourly(3)).merged,
    useUsage(windows.hourly[4]!, null, NO_HIDDEN_PROVIDERS, loadHourly(4)).merged,
    useUsage(windows.hourly[5]!, null, NO_HIDDEN_PROVIDERS, loadHourly(5)).merged,
    useUsage(windows.hourly[6]!, null, NO_HIDDEN_PROVIDERS, loadHourly(6)).merged,
  ];
  const month = useUsage(
    windows.month,
    null,
    NO_HIDDEN_PROVIDERS,
    load && range === "month",
  ).merged;
  const streakUsage = useUsage(streakWindow, null, NO_HIDDEN_PROVIDERS, load).merged;
  const threads = useThreadShells();
  const projects = useProjects();
  const { providersByEnvironmentId } = useAtomValue(threadListEnvironmentsAtom);
  const resolveProvider = useThreadRowProviderInstanceResolver(providersByEnvironmentId);
  const selectDetail = useSelectWorkspaceDetail();

  const dayHours = days.map((day) => tokensByHour(day.hourly));
  const series = monthSeries(month.daily, anchor, now);
  const monthLength = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const dialValues =
    range === "day"
      ? dayHours.at(-1)!
      : range === "week"
        ? days.map((day) => day.totalTokens)
        : Array.from({ length: monthLength }, (_, index) => series[index]?.tokens ?? 0);
  const weekdayOf = (index: number, style: "narrow" | "short" | "long") =>
    new Date(windows.hourly[index]!.sinceTime!).toLocaleDateString(locale, { weekday: style });
  const dialLabels: ReadonlyArray<readonly [string, number]> =
    range === "month"
      ? [
          ["1", 0],
          ["8", 7],
          ["15", 14],
          ["22", 21],
        ]
      : range === "week"
        ? windows.hourly.map(
            (_, index) => [weekdayOf(index, "narrow").toUpperCase(), index] as const,
          )
        : HOUR_LABELS;
  const peak = busiestSlot(dialValues);
  // A week's busiest slot is one of its days, named rather than numbered.
  const peakLabel =
    peak === null
      ? "--"
      : range === "week"
        ? weekdayOf(peak, "short").toUpperCase()
        : String(range === "month" ? peak + 1 : peak).padStart(2, "0");
  const inRange = range === "day" ? days.slice(-1) : range === "week" ? days : [month];
  const tokens = inRange.reduce((sum, day) => sum + day.totalTokens, 0);
  const spent = splitCents(
    formatUsd(
      inRange.reduce((sum, day) => sum + day.costUsd, 0),
      locale,
    ),
  );
  const streak = activeStreak(streakUsage.daily, now);
  const since =
    range === "month"
      ? new Date(anchor.getFullYear(), anchor.getMonth(), 1)
      : startOfDay(anchor, range === "week" ? WEEK_DAYS - 1 : 0);
  const until =
    range === "month"
      ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)
      : startOfDay(anchor, -1);
  const timeline = logTimeline(threads, since, until);
  const projectTitles = new Map(
    projects.map((project) => [scopedProjectKey(project.environmentId, project.id), project.title]),
  );
  const shortDate = (date: Date) =>
    date.toLocaleDateString(locale, { month: "short", day: "numeric" }).toUpperCase();
  const dateLabel =
    range === "day"
      ? anchor
          .toLocaleDateString(locale, { weekday: "short", month: "short", day: "numeric" })
          .replace(",", " ·")
          .toUpperCase()
      : range === "week"
        ? `${shortDate(since)} – ${shortDate(anchor)}`
        : anchor.toLocaleDateString(locale, { month: "long", year: "numeric" }).toUpperCase();
  const doneLabel =
    isCurrent && range === "day"
      ? gt({ context: "count of threads finished today" })`Done today`
      : isCurrent && range === "week"
        ? gt({ context: "count of threads finished in the last seven days" })`Done this week`
        : gt({ context: "count of threads finished in the shown day, week or month" })`Done`;
  const timelineTitle = isCurrent
    ? range === "day"
      ? gt`Today`
      : range === "week"
        ? gt({ context: "card title, the last seven days" })`This week`
        : gt`This month`
    : gt({ context: "card title, threads finished in the shown range" })`Finished`;
  const waveTitle =
    range === "month"
      ? isCurrent
        ? gt`This month`
        : dateLabel
      : localDayKey(anchor) === localDayKey(today)
        ? gt({ context: "card title, the last seven days" })`This week`
        : `${shortDate(startOfDay(anchor, WEEK_DAYS - 1))} – ${shortDate(anchor)}`;
  const shownRows = range === "month" ? timeline.slice(0, MONTH_ROWS) : timeline;
  const changeRange = (next: LogRange) => {
    setRange(next);
    setAnchor(today);
  };

  return (
    <View className="flex-1 bg-screen">
      {/* The page draws its own title row, as the design sets it. */}
      <NativeStackScreenOptions options={{ headerShown: false }} />
      {headerOnly ? null : (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          className="flex-1"
          // Clears the floating dock.
          contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 110 }}
        >
          <View
            className="flex-row items-center justify-between"
            style={{ paddingLeft: 20, paddingRight: 16, paddingBottom: 6 }}
          >
            <View>
              <Text
                accessibilityRole="header"
                className="text-foreground"
                style={{
                  fontFamily: TE_FONT_FAMILIES.semibold,
                  fontSize: 28,
                  lineHeight: 32,
                  letterSpacing: -0.56,
                }}
              >
                {gt({ context: "screen title, recap of what agents got done" })`Log`}
              </Text>
              <LogDateStepper
                label={dateLabel}
                atToday={isCurrent}
                canGoForward={stepAnchor(anchor, range, 1) <= today}
                onStep={(direction) => {
                  const next = stepAnchor(anchor, range, direction);
                  setAnchor(range !== "month" && next > today ? today : next);
                }}
                onToday={() => setAnchor(today)}
              />
            </View>
            <LogRangeKeys range={range} onChange={changeRange} />
          </View>
          <View
            className="flex-row items-center"
            style={{
              marginHorizontal: 12,
              marginTop: 12,
              marginBottom: 10,
              borderRadius: 16,
              borderCurve: "continuous",
              backgroundColor: themeAppearance === "dark" ? "#050506" : "#0f0e12",
              boxShadow: themeAppearance === "dark" ? "0 0 0 1px #2e2d33" : undefined,
              paddingTop: 6,
              paddingHorizontal: 12,
              paddingBottom: 14,
              gap: 4,
            }}
          >
            <View style={{ width: DIAL_SIZE, height: DIAL_SIZE }}>
              {/* Keyed so the ticks draw in once usage arrives, and again for each range. */}
              <LogDial
                key={`${range}:${anchorKey}:${dialValues.some((value) => value > 0)}`}
                values={dialValues}
                labels={dialLabels}
              />
              <View
                className="absolute inset-0 items-center justify-center"
                accessible
                accessibilityLabel={
                  peak === null
                    ? gt`No agent activity in this range`
                    : range === "month"
                      ? gt`Busiest day ${{ day: peak + 1 }}`
                      : range === "week"
                        ? gt`Busiest day ${{ day: weekdayOf(peak, "long") }}`
                        : gt`Busiest hour ${{ hour: peak }}:00`
                }
              >
                <Text
                  style={{
                    fontFamily: DOT_FONT_FAMILY,
                    fontSize: 34,
                    lineHeight: 34,
                    color: INK.lit,
                  }}
                >
                  {peakLabel}
                </Text>
                <Text
                  style={{
                    ...MONO,
                    marginTop: 4,
                    fontSize: 9,
                    letterSpacing: 0.72,
                    color: INK.litLabel,
                  }}
                >
                  {range !== "day"
                    ? gt({
                        context: "label under the day of the month agents used the most tokens",
                      })`BUSIEST DAY`
                    : gt({
                        context: "label under the hour agents used the most tokens",
                      })`BUSIEST HOUR`}
                </Text>
              </View>
            </View>
            <View className="min-w-0 flex-1" style={{ gap: 14 }}>
              <LogReadout
                value={String(timeline.length).padStart(2, "0")}
                label={doneLabel}
                lit={timeline.length > 0}
              />
              <LogReadout
                value={formatTokens(tokens)}
                label={gt({ context: "tokens agents used today" })`Tokens`}
              />
              <LogReadout
                value={spent.value}
                cents={spent.cents}
                label={gt({ context: "money agents spent today" })`Spent`}
              />
            </View>
          </View>
          <LogCard>
            <LogCardHeader
              title={waveTitle}
              meta={range === "month" ? gt`tokens by day` : gt`tokens by hour`}
              gap={10}
            />
            {range === "month" ? (
              <LogSeismograph
                key={`month:${anchorKey}:${series.some((day) => day.tokens > 0)}`}
                values={series.map((day) => day.tokens)}
                slots={monthLength}
                color={themeAppearance === "dark" ? "#3b6ef0" : "#2b5cd8"}
              />
            ) : (
              <LogSeismograph
                key={`week:${anchorKey}:${dayHours.some((hours) => hours.some((value) => value > 0))}`}
                values={dayHours.flat()}
                slots={WEEK_DAYS * 24}
                color={themeAppearance === "dark" ? "#3b6ef0" : "#2b5cd8"}
              />
            )}
            <View
              className="flex-row justify-between"
              style={{ marginTop: 6, paddingHorizontal: 2 }}
            >
              {range === "month"
                ? [1, 8, 15, 22, monthLength].map((day) => (
                    <Text
                      key={day}
                      style={{
                        ...MONO,
                        fontSize: 10,
                        color: isCurrent && day === today.getDate() ? INK.litLabel : "#6b6a70",
                      }}
                    >
                      {day}
                    </Text>
                  ))
                : windows.hourly.map((window, index) => (
                    <Text
                      key={window.sinceDay}
                      style={{
                        ...MONO,
                        fontSize: 10,
                        color: index === WEEK_DAYS - 1 ? INK.litLabel : "#6b6a70",
                      }}
                    >
                      {new Date(window.sinceTime!)
                        .toLocaleDateString(locale, { weekday: "narrow" })
                        .toUpperCase()}
                    </Text>
                  ))}
            </View>
          </LogCard>
          <LogCard tight>
            <LogCardHeader
              title={timelineTitle}
              meta={streak > 1 ? gt`${{ count: streak }}-day streak` : undefined}
              lit
              gap={12}
            />
            {shownRows.length === 0 ? (
              <Text
                className="text-foreground-muted"
                style={{ fontFamily: TE_FONT_FAMILIES.regular, fontSize: 14, marginBottom: 14 }}
              >
                {isCurrent && range === "day"
                  ? gt`Nothing has finished yet today.`
                  : gt`Nothing finished in this range.`}
              </Text>
            ) : (
              shownRows.map((entry, index) => (
                <LogTimelineRow
                  key={`${entry.thread.environmentId}:${entry.thread.id}`}
                  entry={entry}
                  first={index === 0}
                  last={index === shownRows.length - 1}
                  range={range}
                  projectTitle={
                    projectTitles.get(
                      scopedProjectKey(entry.thread.environmentId, entry.thread.projectId),
                    ) ?? null
                  }
                  locale={locale}
                  provider={resolveProvider(entry.thread)}
                  onOpen={(thread) =>
                    selectDetail({
                      name: "Thread",
                      params: {
                        environmentId: String(thread.environmentId),
                        threadId: String(thread.id),
                      },
                    })
                  }
                />
              ))
            )}
            {timeline.length > shownRows.length ? (
              <Text
                className="text-foreground-muted"
                style={{ ...MONO, fontSize: 11, marginLeft: 66, marginBottom: 14 }}
              >
                {gt`+${{ count: timeline.length - shownRows.length }} more`}
              </Text>
            ) : null}
          </LogCard>
        </ScrollView>
      )}
    </View>
  );
}
