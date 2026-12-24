import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListRowStatus,
  threadHasUnseenCompletion,
} from "@t3tools/client-runtime/state/thread-list";
import { useGT, useMessages } from "gt-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Path, Svg } from "react-native-svg";

import { ProviderInstanceIcon } from "../../components/ProviderIcon";
import { AppText as Text } from "../../components/ui/AppText";
import { cn } from "../../lib/cn";
import { useNowMinuteMs } from "../../lib/clock";
import { DOT_FONT_FAMILY, TE_FONT_FAMILIES } from "../../lib/fontFamilies";
import { useUsage } from "../../state/usage";
import { hourlyDayWindows, tokensByHour } from "../log/logData";
import { dotPath, RAIN_CELL } from "./rainPattern";
import { ThreadCardMarkView, threadRowStatusLabel } from "./thread-list-items";
import { TimeSince } from "./ThreadLiveKey";
import { ThreadGauge, useInkDisplayStyle, useSummaryLabels } from "./thread-list-cards";
import type { ThreadRowProviderInstance } from "./thread-provider-instance";
import type { ThreadCardProjectTile, ThreadCardTile } from "./threadListCards";

// RainCode: the tiles layout's small squares: a quieter project each, and today's activity.

const TILE_HEIGHT = 190;
const MONO = { fontFamily: TE_FONT_FAMILIES.monoRegular, fontSize: 11 } as const;
const HOURS = 24;
const CHART_ROWS = 9;
const NO_HIDDEN_PROVIDERS: ReadonlySet<never> = new Set();

function ProjectTile(props: {
  readonly tile: ThreadCardProjectTile;
  readonly provider: ThreadRowProviderInstance | null;
  readonly onOpen: () => void;
  readonly onSelectThread: (thread: EnvironmentThreadShell) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { tile, provider } = props;
  const thread = tile.lead.item.thread;
  const quiet = tile.leadMark === null;
  // A row's time label is blank while it has a status to show instead.
  const statusLabel = threadRowStatusLabel(resolveThreadListRowStatus(thread), {
    goalActive: thread.goal?.status === "active",
    unread: threadHasUnseenCompletion(thread),
  })?.label;
  const status = statusLabel ? m(statusLabel) : null;
  return (
    <View
      className="flex-1 overflow-hidden rounded-[20px] border border-border bg-card"
      style={{ borderCurve: "continuous", minHeight: TILE_HEIGHT }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={gt`Show all threads in ${{ project: tile.title }}`}
        accessibilityState={{ expanded: false }}
        onPress={props.onOpen}
        className="gap-2.5 px-4 pt-3.5 pb-3"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text
          className="text-foreground"
          numberOfLines={1}
          style={{
            fontFamily: TE_FONT_FAMILIES.semibold,
            fontSize: 21,
            lineHeight: 26,
            letterSpacing: -0.4,
          }}
        >
          {tile.title}
        </Text>
        <View className="overflow-hidden">
          <ThreadGauge marks={tile.gauge} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={status ? `${thread.title}, ${status}` : thread.title}
        onPress={() => props.onSelectThread(thread)}
        className="flex-1 justify-end gap-2 px-4 pt-2 pb-3.5"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <Text
          className={quiet ? "text-foreground-muted" : "text-foreground"}
          numberOfLines={2}
          style={{ fontFamily: TE_FONT_FAMILIES.medium, fontSize: 15, lineHeight: 20 }}
        >
          {thread.title}
        </Text>
        <View className="flex-row items-center gap-1.5">
          {quiet ? null : <ThreadCardMarkView mark={tile.leadMark} lineHeight={16} />}
          {provider ? (
            <ProviderInstanceIcon
              provider={provider.driverKind}
              size={14}
              displayName={provider.displayName}
              accentColor={provider.accentColor}
              showBadge={provider.showBadge}
            />
          ) : null}
          <Text
            className={cn(
              "shrink",
              tile.leadMark === "working" || tile.leadMark === "needs-you"
                ? "text-primary-text"
                : "text-foreground-muted",
            )}
            numberOfLines={1}
            style={MONO}
          >
            {status ?? <TimeSince at={thread.latestRun?.completedAt ?? thread.updatedAt} />}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}

/** Today's agent tokens by hour, as columns of display dots; the hour under way is lit. */
function TodayChart() {
  const [width, setWidth] = useState(0);
  const now = new Date(useNowMinuteMs());
  const hour = now.getHours();
  // Rebuilt on the hour, so today's open window doesn't refetch every minute.
  const [window, setWindow] = useState(() => ({ hour, input: hourlyDayWindows(now, 1, now)[0]! }));
  if (window.hour !== hour) setWindow({ hour, input: hourlyDayWindows(now, 1, now)[0]! });
  const usage = useUsage(window.input, null, NO_HIDDEN_PROVIDERS).merged;
  const hours = tokensByHour(usage.hourly);
  const most = Math.max(...hours, 1);
  const columns = (shows: (slot: number) => boolean) =>
    hours
      .flatMap((tokens, slot) =>
        shows(slot)
          ? Array.from(
              { length: Math.max(1, Math.round((tokens / most) * CHART_ROWS)) },
              (_, row) =>
                dotPath(((slot + 0.5) * width) / HOURS, (CHART_ROWS - row - 0.5) * RAIN_CELL),
            )
          : [],
      )
      .join("");
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <Svg width={width} height={CHART_ROWS * RAIN_CELL}>
        {width > 0 ? (
          <>
            <Path d={columns((slot) => hours[slot] === 0 && slot !== hour)} fill="#2e2d33" />
            <Path d={columns((slot) => hours[slot] !== 0 && slot !== hour)} fill="#8a8990" />
            <Path d={columns((slot) => slot === hour)} fill="#7fa3ff" />
          </>
        ) : null}
      </Svg>
      <View className="mt-1.5 flex-row justify-between">
        {["00", "12", "24"].map((label) => (
          <Text key={label} style={{ ...MONO, fontSize: 10, color: "#9a9a98" }}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function TodayTile(props: { readonly doneToday: number }) {
  const labels = useSummaryLabels();
  const ink = useInkDisplayStyle();
  return (
    <View
      accessible
      accessibilityLabel={`${props.doneToday} ${labels.doneToday}`}
      className="flex-1 justify-between rounded-[20px] px-4 pt-3.5 pb-3"
      style={{ ...ink, minHeight: TILE_HEIGHT }}
    >
      <View>
        <Text
          style={{
            fontFamily: DOT_FONT_FAMILY,
            fontSize: 34,
            lineHeight: 36,
            color: "#e5e5e5",
          }}
        >
          {String(props.doneToday).padStart(2, "0")}
        </Text>
        <Text
          className="uppercase"
          style={{ ...MONO, marginTop: 2, fontSize: 10, letterSpacing: 0.8, color: "#b2b2b2" }}
        >
          {labels.doneToday}
        </Text>
      </View>
      <TodayChart />
    </View>
  );
}

export function ThreadCardTileRow(props: {
  readonly tiles: ReadonlyArray<ThreadCardTile>;
  readonly doneToday: number;
  readonly resolveProvider: (thread: EnvironmentThreadShell) => ThreadRowProviderInstance | null;
  readonly onOpenProject: (projectKey: string) => void;
  readonly onSelectThread: (thread: EnvironmentThreadShell) => void;
}): ReactNode {
  return (
    <View className="mx-3 mb-2.5 flex-row gap-2.5">
      {props.tiles.map((tile) =>
        tile.kind === "today" ? (
          <TodayTile key="today" doneToday={props.doneToday} />
        ) : (
          <ProjectTile
            key={tile.key}
            tile={tile}
            provider={props.resolveProvider(tile.lead.item.thread)}
            onOpen={() => props.onOpenProject(tile.key)}
            onSelectThread={props.onSelectThread}
          />
        ),
      )}
    </View>
  );
}
