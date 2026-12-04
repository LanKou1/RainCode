import { useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Platform, Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { FONT_FAMILIES } from "../../lib/fontFamilies";

// RainCode: the thread list's project cards, in the monsoon TE-lite look.

const CARD_RADIUS = 18;
const LCD_LABEL_FONT = Platform.OS === "ios" ? "Menlo" : "monospace";

/** Wraps one list cell in its slice of a project card. */
export function ThreadCardChrome(props: {
  readonly edge: "top" | "middle" | "bottom";
  readonly children: ReactNode;
}) {
  return (
    <View
      className="mx-4 overflow-hidden bg-card"
      style={
        props.edge === "top"
          ? { borderTopLeftRadius: CARD_RADIUS, borderTopRightRadius: CARD_RADIUS, paddingTop: 6 }
          : props.edge === "bottom"
            ? {
                borderBottomLeftRadius: CARD_RADIUS,
                borderBottomRightRadius: CARD_RADIUS,
                paddingBottom: 6,
                marginBottom: 10,
              }
            : undefined
      }
    >
      {props.children}
    </View>
  );
}

export function ThreadCardHeader(props: { readonly title: string; readonly threadCount: number }) {
  const gt = useGT();
  return (
    <ThreadCardChrome edge="top">
      <View accessibilityRole="header" className="flex-row items-baseline gap-2 px-3.5 pt-2 pb-0.5">
        <Text className="shrink text-lg font-t3-bold text-foreground" numberOfLines={1}>
          {props.title}
        </Text>
        <Text className="text-2xs text-foreground-muted">
          {gt("{count, plural, one {{count} thread} other {{count} threads}}", {
            count: props.threadCount,
          })}
        </Text>
      </View>
    </ThreadCardChrome>
  );
}

export function ThreadCardQuietToggle(props: {
  readonly count: number;
  readonly expanded: boolean;
  readonly cardEnd: boolean;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  return (
    <ThreadCardChrome edge={props.cardEnd ? "bottom" : "middle"}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: props.expanded }}
        onPress={props.onToggle}
        className="min-h-[44px] flex-row items-center gap-1 px-3.5"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text className="text-xs text-foreground-muted">
          {props.expanded
            ? gt("Hide quiet threads")
            : gt("{count, plural, one {+{count} quiet} other {+{count} quiet}}", {
                count: props.count,
              })}
        </Text>
        <SymbolView
          name={props.expanded ? "chevron.up" : "chevron.right"}
          size={10}
          tintColorClassName="accent-foreground-muted"
          type="monochrome"
          weight="semibold"
        />
      </Pressable>
    </ThreadCardChrome>
  );
}

function LcdReadout(props: {
  readonly value: number;
  readonly label: string;
  readonly lit?: boolean;
}) {
  return (
    <View className="flex-1">
      <Text
        style={{
          fontFamily: FONT_FAMILIES.dot,
          fontSize: 26,
          lineHeight: 30,
          color: props.lit ? "#6f98ff" : "#e5e5e5",
        }}
      >
        {String(props.value).padStart(2, "0")}
      </Text>
      <Text
        className="uppercase"
        style={{
          fontFamily: LCD_LABEL_FONT,
          fontSize: 10,
          letterSpacing: 0.8,
          color: props.lit ? "#9db6ff" : "#b2b2b2",
        }}
      >
        {props.label}
      </Text>
    </View>
  );
}

/** The ink display above the cards: what needs you, what's working, what finished today. */
export function ThreadCardSummaryDisplay(props: {
  readonly needYou: number;
  readonly working: number;
  readonly doneToday: number;
}) {
  const gt = useGT();
  const needYouLabel = gt("Need you", { $context: "count of threads waiting on the user" });
  const workingLabel = gt("Working", { $context: "count of threads an agent is working on" });
  const doneLabel = gt("Done today", { $context: "count of threads finished today" });
  return (
    <View
      accessible
      accessibilityLabel={`${props.needYou} ${needYouLabel}, ${props.working} ${workingLabel}, ${props.doneToday} ${doneLabel}`}
      className={cn("mx-4 mb-3 flex-row gap-2 rounded-2xl border border-border px-3.5 py-2.5")}
      style={{ backgroundColor: "#0f0e12" }}
    >
      <LcdReadout value={props.needYou} label={needYouLabel} lit={props.needYou > 0} />
      <LcdReadout value={props.working} label={workingLabel} />
      <LcdReadout value={props.doneToday} label={doneLabel} />
    </View>
  );
}
