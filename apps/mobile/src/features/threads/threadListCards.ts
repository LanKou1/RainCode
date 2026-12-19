import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";

import {
  resolveThreadListRowStatus,
  threadHasUnseenCompletion,
  type ThreadListRowItem,
  type ThreadListPendingListItem,
  type ThreadListThreadRow,
} from "./threadList";

// RainCode: the thread list as one card per project, ordered by what needs attention.

export type ThreadCardMark = "needs-you" | "working" | "failed" | "done" | null;

export function threadCardMark(
  thread: Parameters<typeof resolveThreadListRowStatus>[0] &
    Parameters<typeof threadHasUnseenCompletion>[0],
): ThreadCardMark {
  const status = resolveThreadListRowStatus(thread);
  if (status === "approval" || status === "input" || status === "request") return "needs-you";
  if (status === "working") return "working";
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
  | ThreadListPendingListItem
  | ThreadCardHeaderItem
  | ThreadCardThreadItem
  | ThreadCardQuietItem;

interface ProjectGroup {
  readonly key: string;
  readonly title: string;
  readonly firstIndex: number;
  readonly active: Array<{ row: ThreadListThreadRow; mark: ThreadCardMark }>;
  readonly quiet: ThreadListThreadRow[];
}

/** Regroups the list's rows into project cards; snoozed and settled rows fold into "quiet". */
export function buildThreadCardItems(input: {
  readonly items: ReadonlyArray<ThreadListRowItem>;
  readonly projectOf: (thread: EnvironmentThreadShell) => {
    readonly key: string;
    readonly title: string;
  };
  readonly expandedQuiet: ReadonlySet<string>;
}): ThreadCardListItem[] {
  const pending: ThreadListPendingListItem[] = [];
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

  const result: ThreadCardListItem[] = [...pending];
  for (const group of ordered) {
    const expanded = input.expandedQuiet.has(group.key);
    const branch = (group.active[0]?.row ?? group.quiet[0])?.item.thread.branch ?? null;
    const card: Array<ThreadCardHeaderItem | ThreadCardThreadItem | ThreadCardQuietItem> = [
      {
        type: "card-header",
        key: `card-header:${group.key}`,
        title: group.title,
        branch,
        threadCount: group.active.length + group.quiet.length,
      },
    ];
    group.active.forEach(({ row, mark }, index) => {
      card.push({
        type: "card-thread",
        key: row.key,
        row,
        mark,
        star: index === 0 && mark === "needs-you",
        projectBranch: branch,
        cardEnd: false,
      });
    });
    if (expanded) {
      for (const row of group.quiet) {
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
    }
    if (group.quiet.length > 0) {
      card.push({
        type: "card-quiet",
        key: `card-quiet:${group.key}`,
        projectKey: group.key,
        count: group.quiet.length,
        expanded,
        cardEnd: false,
      });
    }
    const last = card.at(-1)!;
    if (last.type !== "card-header") card[card.length - 1] = { ...last, cardEnd: true };
    result.push(...card);
  }
  return result;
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
        previous.threadCount === item.threadCount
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
