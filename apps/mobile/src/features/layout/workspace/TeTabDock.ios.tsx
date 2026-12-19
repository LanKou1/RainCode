import { msg, useMessages } from "gt-react-native";
import { Pressable, View, useWindowDimensions } from "react-native";
import Animated, { ReduceMotion, ZoomIn, ZoomOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Circle, Path, Svg } from "react-native-svg";

import { SymbolView } from "../../../components/ui/AppSymbol";
import { useReduceMotionEnabled } from "../../../lib/appState";
import type { NavigationTab } from "./navigation-tab-order";
import { NAVIGATION_TAB_ICONS, WORKSPACE_TAB_LABELS } from "./navigation-tabs";

// RainCode: the phone's tab bar as a flat TE-lite dock, the selected tab a raised key.

const PALETTE = {
  light: {
    bar: "#e5e5e5",
    ring: "rgba(15, 14, 18, 0.06)",
    icon: "#4d4d4d",
    key: "#0f0e12",
    keyIcon: "#f5f5f5",
    keyShadow: "#000000",
    composeShadow: "#1b3d96",
  },
  dark: {
    bar: "#151418",
    ring: "#2e2d33",
    icon: "#9a9a98",
    key: "#f2f1ee",
    keyIcon: "#0f0e12",
    keyShadow: "#9a9a98",
    composeShadow: "#10286a",
  },
} as const;

const BAR_HEIGHT = 60;
const KEY_INSET = 9;
const KEY_WIDTH = 50;
const DOCK_MARGIN = 12;
const DOCK_GAP = 8;

/** The dock's own line icons, drawn rather than taken from the system's glyphs. */
function DockIcon(props: { readonly tab: NavigationTab | "settings"; readonly color: string }) {
  const line = {
    stroke: props.color,
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    fill: "none",
  } as const;
  if (props.tab === "workflows") {
    return (
      <SymbolView
        name={NAVIGATION_TAB_ICONS.workflows}
        size={20}
        tintColor={props.color}
        type="monochrome"
      />
    );
  }
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      {props.tab === "threads" ? (
        <Path {...line} d="M5 18l-1.5 3 4-1.6A8.5 8.5 0 1 0 5 18z" />
      ) : props.tab === "pullRequests" || props.tab === "issues" ? (
        // Pull requests and issues share the dock's Repo key, so it keeps one icon.
        <>
          <Circle {...line} cx={6} cy={5} r={2} />
          <Circle {...line} cx={6} cy={19} r={2} />
          <Circle {...line} cx={18} cy={19} r={2} />
          <Path {...line} d="M6 7v10M18 17V9a3 3 0 0 0-3-3h-4M13 3.5L10.5 6 13 8.5" />
        </>
      ) : props.tab === "log" ? (
        <>
          <Path {...line} d="M5 20V13M10 20V6M15 20V11M20 20V16" />
          <Circle cx={10} cy={3} r={0.6} fill={props.color} />
        </>
      ) : props.tab === "usage" ? (
        <Path {...line} d="M4 19a8 8 0 1 1 16 0M12 19l4-5" />
      ) : (
        <>
          <Path {...line} d="M4 7h10M18 7h2M4 17h2M10 17h10" />
          <Circle {...line} cx={16} cy={7} r={2} />
          <Circle {...line} cx={8} cy={17} r={2} />
        </>
      )}
    </Svg>
  );
}

export function TeTabDock(props: {
  readonly tabs: ReadonlyArray<NavigationTab | "settings">;
  readonly selectedTab: string;
  readonly colorScheme: "light" | "dark";
  readonly onSelect: (tab: NavigationTab | "settings") => void;
  readonly compose: { readonly label: string; readonly onPress: () => void } | null;
}) {
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const palette = PALETTE[props.colorScheme];
  const reduceMotion = useReduceMotionEnabled();
  const { width: windowWidth } = useWindowDimensions();
  // The bar's width is fixed by the window, since the compose slot always keeps its room.
  const barWidth = windowWidth - DOCK_MARGIN * 2 - DOCK_GAP - BAR_HEIGHT;
  const keyStep =
    props.tabs.length > 1 ? (barWidth - KEY_INSET * 2 - KEY_WIDTH) / (props.tabs.length - 1) : 0;
  const selectedIndex = props.tabs.findIndex((tab) => tab === props.selectedTab);
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        left: DOCK_MARGIN,
        right: DOCK_MARGIN,
        // Just clear of the home indicator, where the dock's design places it.
        bottom: Math.max(12, insets.bottom - 6),
        height: BAR_HEIGHT,
        flexDirection: "row",
        gap: DOCK_GAP,
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{
          flex: 1,
          borderRadius: 18,
          borderCurve: "continuous",
          backgroundColor: palette.bar,
          // An outer ring, so the bar keeps its full height inside the outline.
          boxShadow: `0 0 0 1px ${palette.ring}`,
          flexDirection: "row",
          // Square-ish keys spread across the bar with one inset at its ends, so the raised key
          // keeps its shape at any phone width.
          justifyContent: "space-between",
          padding: KEY_INSET,
        }}
      >
        {selectedIndex >= 0 ? (
          // One raised key slides to the selected tab rather than jumping between them.
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: KEY_INSET,
              left: KEY_INSET,
              width: KEY_WIDTH,
              height: BAR_HEIGHT - KEY_INSET * 2,
              borderRadius: 11,
              borderCurve: "continuous",
              backgroundColor: palette.key,
              boxShadow: `0 2px 0 ${palette.keyShadow}`,
              transform: [{ translateX: selectedIndex * keyStep }],
              transitionProperty: "transform",
              transitionDuration: reduceMotion ? 0 : 200,
              transitionTimingFunction: "ease-out",
            }}
          />
        ) : null}
        {props.tabs.map((tab) => {
          const selected = tab === props.selectedTab;
          const label = m(tab === "settings" ? msg("Settings") : WORKSPACE_TAB_LABELS[tab]);
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => props.onSelect(tab)}
              style={({ pressed }) => ({
                width: KEY_WIDTH,
                alignItems: "center",
                justifyContent: "center",
                opacity: !selected && pressed ? 0.6 : 1,
              })}
            >
              <DockIcon tab={tab} color={palette.icon} />
              {/* The key's icon colour fades in as the key arrives. */}
              <Animated.View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  opacity: selected ? 1 : 0,
                  transitionProperty: "opacity",
                  transitionDuration: reduceMotion ? 0 : 200,
                }}
              >
                <DockIcon tab={tab} color={palette.keyIcon} />
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
      {/* The slot keeps its room on tabs with nothing to start, so the tabs hold still. */}
      <View style={{ width: BAR_HEIGHT, height: BAR_HEIGHT }}>
        {props.compose ? (
          <Animated.View
            entering={ZoomIn.duration(180).reduceMotion(ReduceMotion.System)}
            exiting={ZoomOut.duration(140).reduceMotion(ReduceMotion.System)}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={props.compose.label}
              onPress={props.compose.onPress}
              className="bg-primary"
              style={({ pressed }) => ({
                width: BAR_HEIGHT,
                height: BAR_HEIGHT,
                borderRadius: 18,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: `0 ${pressed ? 0 : 3}px 0 ${palette.composeShadow}`,
                transform: [{ translateY: pressed ? 3 : 0 }],
              })}
            >
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path
                  d="M12 5v14M5 12h14"
                  stroke="#ffffff"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                />
              </Svg>
            </Pressable>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}
