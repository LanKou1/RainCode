import { part, plural, useGT } from "gt-react-native";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import type { AppBarMenuItem } from "../../components/ui/AppBar.types";
import { Menu } from "../../components/ui/Menu";
import {
  findAppBarMenuItem,
  menuActionsFromAppBarItems,
} from "../../components/ui/menuActionItems";
import { cn } from "../../lib/cn";
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";
import type { ThreadCardMark } from "./threadListCards";

// RainCode: the thread list's project cards, in the monsoon TE-lite look.

const CARD_RADIUS = 18;
const SHEET_RADIUS = 28;
const TE = { fontFamily: TE_FONT_FAMILIES.regular } as const;
const MONO = { fontFamily: TE_FONT_FAMILIES.monoRegular } as const;

/** Wraps one list cell in its slice of a project card; the slices share one outline. */
export function ThreadCardChrome(props: {
  readonly edge: "top" | "middle" | "bottom";
  /** Full width under the umbrellas instead of a card with margins. */
  readonly sheet?: boolean;
  /** The sheet runs into the screen's right edge, so only its left corner is round. */
  readonly beside?: boolean;
  readonly children: ReactNode;
}) {
  if (props.sheet) {
    return (
      <View
        className="overflow-hidden bg-card px-1.5"
        style={
          props.edge === "top"
            ? {
                borderCurve: "continuous",
                borderTopLeftRadius: SHEET_RADIUS,
                borderTopRightRadius: props.beside ? 0 : SHEET_RADIUS,
                paddingTop: 8,
              }
            : undefined
        }
      >
        {props.children}
      </View>
    );
  }
  return (
    <View
      className="mx-3 overflow-hidden border-x border-border bg-card"
      style={
        props.edge === "top"
          ? {
              borderTopWidth: 1,
              borderTopLeftRadius: CARD_RADIUS,
              borderTopRightRadius: CARD_RADIUS,
              paddingTop: 4,
            }
          : props.edge === "bottom"
            ? {
                borderBottomWidth: 1,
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

const MAX_GAUGE_MARKS = 14;

/** One small mark per thread: a streak working, a dot waiting on you, a ring done, grey quiet. */
export function ThreadGauge(props: { readonly marks: ReadonlyArray<ThreadCardMark> }) {
  return (
    <View className="flex-row items-center gap-1" accessibilityElementsHidden>
      {props.marks.slice(0, MAX_GAUGE_MARKS).map((mark, index) => (
        <View
          // oxlint-disable-next-line react/no-array-index-key -- marks have no identity beyond their place
          key={index}
          className={
            mark === "working"
              ? "h-2 w-0.5 rounded-full bg-primary-text"
              : mark === "needs-you"
                ? "size-[5px] rounded-full bg-primary"
                : mark === "failed"
                  ? "size-[5px] rounded-full bg-danger-foreground"
                  : mark === "done"
                    ? "size-1.5 rounded-full border border-foreground"
                    : "size-[5px] rounded-full bg-foreground-muted opacity-40"
          }
          style={mark === "working" ? { transform: [{ rotate: "20deg" }] } : undefined}
        />
      ))}
    </View>
  );
}

export function ThreadCardHeader(props: {
  readonly title: string;
  readonly branch: string | null;
  readonly threadCount: number;
  readonly gauge: ReadonlyArray<ThreadCardMark> | null;
  readonly large: boolean;
  /** Folds a card opened from a tile. */
  readonly onFold: (() => void) | null;
  /** Set on the umbrellas' sheet: what the threads are up to, in place of the gauge. */
  readonly sheetSummary?: string;
  /** Next to the umbrella stand there is room for the title alone. */
  readonly beside?: boolean;
}) {
  const gt = useGT();
  const count = gt`${plural(
    { count: props.threadCount },
    {
      one: part`${{ count: props.threadCount }} thread`,
      other: part`${{ count: props.threadCount }} threads`,
    },
  )}`;
  const className = cn(
    "flex-row gap-2.5 px-3.5 pt-2.5 pb-1",
    props.gauge && !props.sheetSummary ? "items-center" : "items-baseline",
  );
  const content = (
    <>
      <Text
        className="shrink text-foreground"
        numberOfLines={1}
        style={{
          fontFamily: TE_FONT_FAMILIES.semibold,
          ...(props.large
            ? props.beside
              ? { fontSize: 25, lineHeight: 30, letterSpacing: -0.6 }
              : { fontSize: 32, lineHeight: 38, letterSpacing: -0.9 }
            : { fontSize: 18, lineHeight: 22, letterSpacing: -0.18 }),
        }}
      >
        {props.title}
      </Text>
      {props.beside ? null : props.sheetSummary ? (
        <Text
          className="ml-auto shrink text-foreground-muted"
          numberOfLines={1}
          style={{ ...TE, fontSize: 13 }}
        >
          {props.sheetSummary}
        </Text>
      ) : props.gauge ? (
        <View className="ml-auto shrink-0">
          <ThreadGauge marks={props.gauge} />
        </View>
      ) : (
        <Text
          className="ml-auto shrink text-foreground-muted"
          numberOfLines={1}
          ellipsizeMode="middle"
          style={{ ...TE, fontSize: 12 }}
        >
          {props.branch ? `${props.branch} · ${count}` : count}
        </Text>
      )}
      {props.onFold ? (
        <SymbolView
          name="chevron.up"
          size={11}
          tintColorClassName="accent-foreground-muted"
          type="monochrome"
          weight="semibold"
        />
      ) : null}
    </>
  );
  return (
    <ThreadCardChrome edge="top" sheet={props.sheetSummary !== undefined} beside={props.beside}>
      {props.onFold ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${props.title}, ${count}`}
          accessibilityState={{ expanded: true }}
          onPress={props.onFold}
          className={className}
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          {content}
        </Pressable>
      ) : (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${props.title}, ${count}`}
          className={className}
        >
          {content}
        </View>
      )}
    </ThreadCardChrome>
  );
}

export function ThreadCardQuietToggle(props: {
  readonly count: number;
  readonly expanded: boolean;
  readonly cardEnd: boolean;
  readonly sheet?: boolean;
  readonly onToggle: () => void;
}) {
  const gt = useGT();
  return (
    <ThreadCardChrome edge={props.cardEnd ? "bottom" : "middle"} sheet={props.sheet}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: props.expanded }}
        onPress={props.onToggle}
        className="min-h-[40px] flex-row items-center gap-1.5 pl-[38px]"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text
          className="text-foreground-muted"
          style={{ ...MONO, fontSize: 11, letterSpacing: 0.44 }}
        >
          {props.expanded
            ? gt`Hide quiet threads`
            : gt`${plural(
                { count: props.count },
                {
                  one: part`+${{ count: props.count }} quiet`,
                  other: part`+${{ count: props.count }} quiet`,
                },
              )}`}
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
          fontFamily: DOT_FONT_FAMILY,
          fontSize: 30,
          lineHeight: 32,
          color: props.lit ? "#6f98ff" : "#e5e5e5",
        }}
      >
        {String(props.value).padStart(2, "0")}
      </Text>
      <Text
        className="uppercase"
        style={{
          ...MONO,
          marginTop: 2,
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

export interface ThreadCardSummary {
  readonly needYou: number;
  readonly working: number;
  readonly doneToday: number;
}

export interface ThreadCardScope {
  readonly label: string;
  readonly filtered: boolean;
  readonly items: ReadonlyArray<AppBarMenuItem>;
}

export function useSummaryLabels() {
  const gt = useGT();
  return {
    needYou: gt({ context: "count of threads waiting on the user" })`Need you`,
    working: gt({ context: "count of threads an agent is working on" })`Working`,
    doneToday: gt({ context: "count of threads finished today" })`Done today`,
  };
}

/** The environment and project filter, shown as the scope it is set to. */
export function ThreadCardScopeMenu(props: {
  readonly scope: ThreadCardScope;
  /** On the app's own ground rather than an ink display. */
  readonly onGround?: boolean;
}) {
  const gt = useGT();
  const { scope } = props;
  const colorClassName = !props.onGround
    ? undefined
    : scope.filtered
      ? "text-primary-text"
      : "text-foreground-muted";
  const color = props.onGround ? undefined : scope.filtered ? "#9db6ff" : "#8a8990";
  return (
    <Menu
      title={gt`Filter threads`}
      actions={menuActionsFromAppBarItems(scope.items)}
      onPressAction={({ nativeEvent }) =>
        findAppBarMenuItem(scope.items, nativeEvent.event)?.onPress()
      }
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Filter threads`}
        accessibilityValue={{ text: scope.label }}
        hitSlop={12}
        className="flex-row items-center gap-1"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text
          className={cn("uppercase", colorClassName)}
          numberOfLines={1}
          style={{ ...MONO, maxWidth: 160, fontSize: 10, letterSpacing: 0.8, color }}
        >
          {scope.label}
        </Text>
        <SymbolView
          name="chevron.down"
          size={8}
          {...(props.onGround
            ? {
                tintColorClassName: scope.filtered
                  ? "accent-primary-text"
                  : "accent-foreground-muted",
              }
            : { tintColor: color })}
          type="monochrome"
          weight="bold"
        />
      </Pressable>
    </Menu>
  );
}

/** The ink ground the displays above the cards share. */
export function useInkDisplayStyle() {
  const dark = useAppearancePreferences().themeAppearance === "dark";
  return {
    borderCurve: "continuous",
    backgroundColor: dark ? "#050506" : "#0f0e12",
    borderWidth: dark ? 1 : 0,
    borderColor: "#2e2d33",
  } as const;
}

/**
 * The ink display above the cards: what needs you, what's working, what finished today. Its
 * scope readout opens the environment and project filter.
 */
export function ThreadCardSummaryDisplay(
  props: ThreadCardSummary & { readonly scope: ThreadCardScope | null },
) {
  const labels = useSummaryLabels();
  const ink = useInkDisplayStyle();
  return (
    <View className="mx-3 mb-3.5 rounded-2xl px-4 py-3" style={ink}>
      {props.scope ? (
        <View className="mb-2 self-end">
          <ThreadCardScopeMenu scope={props.scope} />
        </View>
      ) : null}
      <View
        accessible
        accessibilityLabel={`${props.needYou} ${labels.needYou}, ${props.working} ${labels.working}, ${props.doneToday} ${labels.doneToday}`}
        className="flex-row gap-2"
      >
        <LcdReadout value={props.needYou} label={labels.needYou} lit={props.needYou > 0} />
        <LcdReadout value={props.working} label={labels.working} />
        <LcdReadout value={props.doneToday} label={labels.doneToday} />
      </View>
    </View>
  );
}

/** The same counts as one quiet line, for layouts whose top is something else. */
export function ThreadCardTally(
  props: ThreadCardSummary & { readonly scope: ThreadCardScope | null },
) {
  const labels = useSummaryLabels();
  const counts = [
    { value: props.needYou, label: labels.needYou, lit: true },
    { value: props.working, label: labels.working, lit: false },
    { value: props.doneToday, label: labels.doneToday, lit: false },
  ].filter((count) => count.value > 0);
  return (
    <View className="mx-3 mb-2.5 min-h-7 flex-row items-center gap-3 px-1.5">
      {counts.map((count) => (
        <Text
          key={count.label}
          className={cn(
            "shrink uppercase",
            count.lit ? "text-primary-text" : "text-foreground-muted",
          )}
          numberOfLines={1}
          style={{ ...MONO, fontSize: 10, letterSpacing: 0.4 }}
        >
          {`${count.value} ${count.label}`}
        </Text>
      ))}
      {props.scope ? (
        <View className="ml-auto shrink-0">
          <ThreadCardScopeMenu scope={props.scope} onGround />
        </View>
      ) : null}
    </View>
  );
}
