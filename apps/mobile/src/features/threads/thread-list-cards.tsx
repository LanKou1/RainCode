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
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { useAppearancePreferences } from "../settings/appearance/AppearancePreferencesProvider";

// RainCode: the thread list's project cards, in the monsoon TE-lite look.

const CARD_RADIUS = 18;
const TE = { fontFamily: TE_FONT_FAMILIES.regular } as const;
const MONO = { fontFamily: TE_FONT_FAMILIES.monoRegular } as const;

/** Wraps one list cell in its slice of a project card; the slices share one outline. */
export function ThreadCardChrome(props: {
  readonly edge: "top" | "middle" | "bottom";
  readonly children: ReactNode;
}) {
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

export function ThreadCardHeader(props: {
  readonly title: string;
  readonly branch: string | null;
  readonly threadCount: number;
}) {
  const gt = useGT();
  const count = gt`${plural(
    { count: props.threadCount },
    {
      one: part`${{ count: props.threadCount }} thread`,
      other: part`${{ count: props.threadCount }} threads`,
    },
  )}`;
  return (
    <ThreadCardChrome edge="top">
      <View
        accessibilityRole="header"
        className="flex-row items-baseline gap-2.5 px-3.5 pt-2.5 pb-1"
      >
        <Text
          className="shrink text-foreground"
          numberOfLines={1}
          style={{
            fontFamily: TE_FONT_FAMILIES.semibold,
            fontSize: 18,
            lineHeight: 22,
            letterSpacing: -0.18,
          }}
        >
          {props.title}
        </Text>
        <Text
          className="ml-auto shrink text-foreground-muted"
          numberOfLines={1}
          ellipsizeMode="middle"
          style={{ ...TE, fontSize: 12 }}
        >
          {props.branch ? `${props.branch} · ${count}` : count}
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

/**
 * The ink display above the cards: what needs you, what's working, what finished today. Its
 * scope readout opens the environment and project filter.
 */
export function ThreadCardSummaryDisplay(props: {
  readonly needYou: number;
  readonly working: number;
  readonly doneToday: number;
  readonly scope: {
    readonly label: string;
    readonly filtered: boolean;
    readonly items: ReadonlyArray<AppBarMenuItem>;
  } | null;
}) {
  const gt = useGT();
  const { themeAppearance } = useAppearancePreferences();
  const needYouLabel = gt({ context: "count of threads waiting on the user" })`Need you`;
  const workingLabel = gt({ context: "count of threads an agent is working on" })`Working`;
  const doneLabel = gt({ context: "count of threads finished today" })`Done today`;
  const readouts = (
    <View
      accessible
      accessibilityLabel={`${props.needYou} ${needYouLabel}, ${props.working} ${workingLabel}, ${props.doneToday} ${doneLabel}`}
      className="flex-row gap-2"
    >
      <LcdReadout value={props.needYou} label={needYouLabel} lit={props.needYou > 0} />
      <LcdReadout value={props.working} label={workingLabel} />
      <LcdReadout value={props.doneToday} label={doneLabel} />
    </View>
  );
  const scope = props.scope;
  return (
    <View
      className="mx-3 mb-3.5 rounded-2xl px-4 py-3"
      style={{
        borderCurve: "continuous",
        backgroundColor: themeAppearance === "dark" ? "#050506" : "#0f0e12",
        borderWidth: themeAppearance === "dark" ? 1 : 0,
        borderColor: "#2e2d33",
      }}
    >
      {scope ? (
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
            hitSlop={8}
            className="mb-2 flex-row items-center gap-1 self-end"
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <Text
              className="uppercase"
              numberOfLines={1}
              style={{
                ...MONO,
                maxWidth: 220,
                fontSize: 10,
                letterSpacing: 0.8,
                color: scope.filtered ? "#9db6ff" : "#8a8990",
              }}
            >
              {scope.label}
            </Text>
            <SymbolView
              name="chevron.down"
              size={8}
              tintColor={scope.filtered ? "#9db6ff" : "#8a8990"}
              type="monochrome"
              weight="bold"
            />
          </Pressable>
        </Menu>
      ) : null}
      {readouts}
    </View>
  );
}
