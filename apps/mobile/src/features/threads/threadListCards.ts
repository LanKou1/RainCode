import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  resolveThreadListRowStatus,
  threadHasUnseenCompletion,
  type ThreadListPendingListItem,
  type ThreadListThreadRow,
} from "@t3tools/client-runtime/state/thread-list";

import type { HomeLayout } from "../../lib/homeLayout";
import { scopedThreadKey } from "../../lib/scopedEntities";
import type { PendingNewTask } from "../../state/use-pending-new-tasks";
import type { ThreadListRowItem } from "./threadList";

// RainCode: the thread list as one card per project, ordered by what needs attention.

export type ThreadCardMark = "needs-you" | "working" | "failed" | "done" | null;

export function threadCardMark(
  thread: Parameters<typeof resolveThreadListRowStatus>[0] &
    Parameters<typeof threadHasUnseenCompletion>[0],
): ThreadCardMark {
  const status = resolveThreadListRowStatus(thread);
  if (status === "approval" || status === "input" || status === "request") return "needs-you";
  if (status === "preparing" || status === "working" || status === "waiting") return "working";
  if (status === "failed" || status === "limited") return "failed";
  return threadHasUnseenCompletion(thread) ? "done" : null;
}

const MARK_RANK: Record<NonNullable<ThreadCardMark> | "none", number> = {
  "needs-you": 0,
  working: 1,
  failed: 2,
  done: 3,
  none: 4,
};

export interface ThreadCardHeaderItem {
  readonly type: "card-header";
  readonly key: string;
  readonly title: string;
  /** The branch the card's lead thread is on; rows on it leave their branch chip out. */
  readonly branch: string | null;
  readonly threadCount: number;
  /** One mark per thread, drawn as a gauge in place of the branch and count; null in classic. */
  readonly gauge: ReadonlyArray<ThreadCardMark> | null;
  /** The tiles layout's lead project, titled large. */
  readonly large: boolean;
  /** Set on a card opened from a tile: folds it back into one. */
  readonly foldProjectKey: string | null;
}

/** The live layout's running thread, or its latest one, on a key of its own above the cards. */
export interface ThreadCardLiveItem {
  readonly type: "card-live";
  readonly key: string;
  readonly row: ThreadListThreadRow;
  readonly mark: ThreadCardMark;
  readonly projectTitle: string;
}

export interface ThreadCardProjectTile {
  readonly kind: "project";
  readonly key: string;
  readonly title: string;
  readonly gauge: ReadonlyArray<ThreadCardMark>;
  readonly lead: ThreadListThreadRow;
  readonly leadMark: ThreadCardMark;
}

export type ThreadCardTile = ThreadCardProjectTile | { readonly kind: "today" };

/** One row of the tiles layout: two tiles, or one across. */
export interface ThreadCardTilesItem {
  readonly type: "card-tiles";
  readonly key: string;
  readonly tiles: ReadonlyArray<ThreadCardTile>;
}

export interface ThreadCardThreadItem {
  readonly type: "card-thread";
  readonly key: string;
  readonly row: ThreadListThreadRow;
  readonly mark: ThreadCardMark;
  /** The card's top thread when it needs you: drawn raised. */
  readonly star: boolean;
  readonly projectBranch: string | null;
  readonly cardEnd: boolean;
}

export interface ThreadCardQuietItem {
  readonly type: "card-quiet";
  readonly key: string;
  readonly projectKey: string;
  readonly count: number;
  readonly expanded: boolean;
  readonly cardEnd: boolean;
}

export type ThreadCardListItem =
  | ThreadListPendingListItem<PendingNewTask>
  | ThreadCardHeaderItem
  | ThreadCardThreadItem
  | ThreadCardQuietItem
  | ThreadCardLiveItem
  | ThreadCardTilesItem;

interface ProjectGroup {
  readonly key: string;
  readonly title: string;
  readonly firstIndex: number;
  readonly active: Array<{ row: ThreadListThreadRow; mark: ThreadCardMark }>;
  readonly quiet: ThreadListThreadRow[];
}

function finishedAtMs(row: ThreadListThreadRow): number {
  const { latestRun, updatedAt } = row.item.thread;
  return Date.parse(latestRun?.completedAt ?? updatedAt);
}

/**
 * Takes the live layout's featured row out of its project: the first running one, else the one
 * that ran last. A thread that needs you keeps its raised row, and a snoozed one stays away.
 */
function takeLiveRow(groups: ReadonlyArray<ProjectGroup>): ThreadCardLiveItem | null {
  const candidates = groups.flatMap((group) => [
    ...group.active
      .filter((entry) => entry.mark !== "needs-you")
      .map((entry) => ({ group, ...entry })),
    ...group.quiet
      .filter((row) => !row.item.snoozed)
      .map((row) => ({ group, row, mark: null as ThreadCardMark })),
  ]);
  const [first, ...rest] = candidates;
  if (!first) return null;
  const { group, row, mark } =
    candidates.find((candidate) => candidate.mark === "working") ??
    rest.reduce(
      (latest, candidate) =>
        finishedAtMs(candidate.row) > finishedAtMs(latest.row) ? candidate : latest,
      first,
    );
  const activeIndex = group.active.findIndex((entry) => entry.row === row);
  if (activeIndex >= 0) group.active.splice(activeIndex, 1);
  else group.quiet.splice(group.quiet.indexOf(row), 1);
  return { type: "card-live", key: row.key, row, mark, projectTitle: group.title };
}

interface ThreadCardSource {
  readonly items: ReadonlyArray<ThreadListRowItem>;
  readonly projectOf: (thread: EnvironmentThreadShell) => {
    readonly key: string;
    readonly title: string;
  };
}

/** Groups rows by project, most urgent project first; snoozed and settled rows are quiet. */
function groupRows(input: ThreadCardSource) {
  const pending: ThreadListPendingListItem<PendingNewTask>[] = [];
  const groups = new Map<string, ProjectGroup>();
  input.items.forEach((item, index) => {
    if (item.type === "list-pending") {
      pending.push(item);
      return;
    }
    if (item.type !== "list-thread") return;
    const project = input.projectOf(item.item.thread);
    let group = groups.get(project.key);
    if (!group) {
      group = { key: project.key, title: project.title, firstIndex: index, active: [], quiet: [] };
      groups.set(project.key, group);
    }
    if (item.item.variant === "card") {
      group.active.push({ row: item, mark: threadCardMark(item.item.thread) });
    } else {
      group.quiet.push(item);
    }
  });

  const rankOf = (mark: ThreadCardMark) => MARK_RANK[mark ?? "none"];
  const ordered = [...groups.values()].map((group) => {
    // Array sort is stable, so equal ranks keep the list's own order.
    const active = [...group.active].sort((a, b) => rankOf(a.mark) - rankOf(b.mark));
    const rank = active.length > 0 ? rankOf(active[0]!.mark) : MARK_RANK.none + 1;
    return { ...group, active, rank };
  });
  ordered.sort((a, b) => a.rank - b.rank || a.firstIndex - b.firstIndex);
  return { pending, ordered };
}

/** One project as the umbrellas layout draws it: a mark per thread, most urgent first. */
export interface ThreadUmbrella {
  readonly key: string;
  readonly title: string;
  readonly marks: ReadonlyArray<ThreadCardMark>;
}

const groupMarks = (group: ProjectGroup): ReadonlyArray<ThreadCardMark> => [
  ...group.active.map((entry) => entry.mark),
  ...group.quiet.map(() => null),
];

export function buildThreadUmbrellas(input: ThreadCardSource): ReadonlyArray<ThreadUmbrella> {
  return groupRows(input).ordered.map((group) => ({
    key: group.key,
    title: group.title,
    marks: groupMarks(group),
  }));
}

/** Regroups the list's rows into project cards; snoozed and settled rows fold into "quiet". */
export function buildThreadCardItems(
  input: ThreadCardSource & {
    readonly expandedQuiet: ReadonlySet<string>;
    readonly layout: HomeLayout;
    /** The tiles layout's projects opened from a tile into a full card. */
    readonly openTiles: ReadonlySet<string>;
    /** The umbrellas layout's project in front, the only one listed. */
    readonly frontProjectKey?: string | null;
    /** Set beside an open thread: a folded project still lists it and its latest quiet threads. */
    readonly beside?: { readonly openThreadKey: string | null; readonly quietLimit: number };
  },
): ThreadCardListItem[] {
  const { pending, ordered: allGroups } = groupRows(input);
  const umbrellas = input.layout === "umbrellas";
  const { beside } = input;
  const ordered = umbrellas
    ? allGroups.filter((group) => group.key === input.frontProjectKey)
    : allGroups;

  const result: ThreadCardListItem[] = [...pending];
  if (input.layout === "live") {
    const live = takeLiveRow(ordered);
    if (live) result.push(live);
  }

  const tiles: ThreadCardTile[] = [];
  for (const [groupIndex, group] of ordered.entries()) {
    const lead = group.active[0]?.row ?? group.quiet[0];
    // The live key can take a project's only thread.
    if (!lead) continue;
    const gauge = input.layout === "classic" ? null : groupMarks(group);
    const opened = groupIndex > 0 && input.openTiles.has(group.key);
    if (input.layout === "tiles" && gauge && groupIndex > 0 && !opened) {
      tiles.push({
        kind: "project",
        key: group.key,
        title: group.title,
        gauge,
        lead,
        leadMark: group.active[0]?.mark ?? null,
      });
      continue;
    }
    const expanded = input.expandedQuiet.has(group.key);
    const branch = lead.item.thread.branch ?? null;
    const card: Array<ThreadCardHeaderItem | ThreadCardThreadItem | ThreadCardQuietItem> = [
      {
        type: "card-header",
        key: `card-header:${group.key}`,
        title: group.title,
        branch,
        threadCount: group.active.length + group.quiet.length,
        gauge,
        large: umbrellas || (input.layout === "tiles" && groupIndex === 0),
        foldProjectKey: input.layout === "tiles" && opened ? group.key : null,
      },
    ];
    group.active.forEach(({ row, mark }, index) => {
      card.push({
        type: "card-thread",
        key: row.key,
        row,
        mark,
        star: (!umbrellas || beside !== undefined) && index === 0 && mark === "needs-you",
        projectBranch: branch,
        cardEnd: false,
      });
    });
    const latest = new Set(
      beside ? group.quiet.filter((row) => !row.item.snoozed).slice(0, beside.quietLimit) : [],
    );
    const listed = expanded
      ? group.quiet
      : group.quiet.filter(
          (row) =>
            latest.has(row) ||
            scopedThreadKey(row.item.thread.environmentId, row.item.thread.id) ===
              beside?.openThreadKey,
        );
    for (const row of listed) {
      card.push({
        type: "card-thread",
        key: row.key,
        row,
        mark: null,
        star: false,
        projectBranch: branch,
        cardEnd: false,
      });
    }
    if (expanded ? group.quiet.length > latest.size : listed.length < group.quiet.length) {
      card.push({
        type: "card-quiet",
        key: `card-quiet:${group.key}`,
        projectKey: group.key,
        count: expanded ? group.quiet.length : group.quiet.length - listed.length,
        expanded,
        cardEnd: false,
      });
    }
    const last = card.at(-1)!;
    if (last.type !== "card-header") card[card.length - 1] = { ...last, cardEnd: true };
    result.push(...card);
  }
  if (input.layout === "tiles" && ordered.length > 0) {
    tiles.push({ kind: "today" });
    for (let index = 0; index < tiles.length; index += 2) {
      const pair = tiles.slice(index, index + 2);
      result.push({
        type: "card-tiles",
        key: `card-tiles:${pair.map((tile) => (tile.kind === "today" ? "today" : tile.key)).join("|")}`,
        tiles: pair,
      });
    }
  }
  return result;
}

function gaugesAreEqual(
  previous: ReadonlyArray<ThreadCardMark> | null,
  gauge: ReadonlyArray<ThreadCardMark> | null,
): boolean {
  if (previous === null || gauge === null) return previous === gauge;
  return previous.length === gauge.length && previous.every((mark, i) => mark === gauge[i]);
}

function tilesAreEqual(previous: ThreadCardTile, tile: ThreadCardTile | undefined): boolean {
  if (previous.kind === "today" || tile?.kind !== "project") return previous.kind === tile?.kind;
  return (
    previous.key === tile.key &&
    previous.title === tile.title &&
    previous.lead === tile.lead &&
    previous.leadMark === tile.leadMark &&
    gaugesAreEqual(previous.gauge, tile.gauge)
  );
}

export function threadCardItemsAreEqual(
  previous: ThreadCardListItem,
  item: ThreadCardListItem,
): boolean {
  if (previous.type !== item.type || previous.key !== item.key) return false;
  switch (item.type) {
    case "list-pending":
      return previous === item;
    case "card-header":
      return (
        previous.type === "card-header" &&
        previous.title === item.title &&
        previous.branch === item.branch &&
        previous.threadCount === item.threadCount &&
        previous.large === item.large &&
        previous.foldProjectKey === item.foldProjectKey &&
        gaugesAreEqual(previous.gauge, item.gauge)
      );
    case "card-live":
      return (
        previous.type === "card-live" &&
        previous.row === item.row &&
        previous.mark === item.mark &&
        previous.projectTitle === item.projectTitle
      );
    case "card-tiles":
      return (
        previous.type === "card-tiles" &&
        previous.tiles.length === item.tiles.length &&
        previous.tiles.every((tile, i) => tilesAreEqual(tile, item.tiles[i]))
      );
    case "card-thread":
      return (
        previous.type === "card-thread" &&
        previous.row === item.row &&
        previous.mark === item.mark &&
        previous.star === item.star &&
        previous.projectBranch === item.projectBranch &&
        previous.cardEnd === item.cardEnd
      );
    case "card-quiet":
      return (
        previous.type === "card-quiet" &&
        previous.count === item.count &&
        previous.expanded === item.expanded &&
        previous.cardEnd === item.cardEnd
      );
  }
}

/** The display's counts: threads that need you, are working, or finished today. */
export function threadCardSummary(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  now: string,
): { readonly needYou: number; readonly working: number; readonly doneToday: number } {
  const today = new Date(now).toDateString();
  let needYou = 0;
  let working = 0;
  let doneToday = 0;
  for (const thread of threads) {
    if (thread.archivedAt !== null) continue;
    const mark = threadCardMark(thread);
    if (mark === "needs-you") needYou += 1;
    else if (mark === "working") working += 1;
    const completedAt = thread.latestRun?.completedAt;
    if (
      thread.latestRun?.status === "completed" &&
      completedAt &&
      new Date(completedAt).toDateString() === today
    ) {
      doneToday += 1;
    }
  }
  return { needYou, working, doneToday };
}
