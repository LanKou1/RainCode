import { buildThreadListRowItems } from "@t3tools/client-runtime/state/thread-list";
import { ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import { scopedThreadKey } from "../../lib/scopedEntities";
import { assignUmbrellaColors } from "../../lib/umbrellaColors";
import type { PendingNewTask } from "../../state/use-pending-new-tasks";
import { makeThreadShellFixture } from "../../test-fixtures";
import { buildThreadCardItems, buildThreadUmbrellas } from "./threadListCards";

function rows(
  threads: ReadonlyArray<{
    id: string;
    project: string;
    slim?: boolean;
    approval?: boolean;
    running?: boolean;
    finishedAt?: string;
  }>,
) {
  return buildThreadListRowItems<PendingNewTask>({
    pendingTasks: [],
    items: threads.map((thread) => ({
      thread: makeThreadShellFixture({
        id: ThreadId.make(thread.id),
        projectId: ProjectId.make(thread.project),
        title: thread.id,
        hasPendingApprovals: thread.approval === true,
        remoteWorking: thread.running === true,
        ...(thread.finishedAt ? { updatedAt: thread.finishedAt } : {}),
      }),
      variant: thread.slim ? "slim" : "card",
      snoozed: false,
      pinned: false,
      wokeAt: null,
      isLast: false,
    })),
  });
}

const classic = { layout: "classic", openTiles: new Set<string>() } as const;

const projectOf = (thread: { readonly projectId: string }) => ({
  key: thread.projectId,
  title: thread.projectId,
});

it("puts the project that needs you first, raises that thread and folds quiet rows", () => {
  const items = rows([
    { id: "a1", project: "alpha" },
    { id: "a2", project: "alpha", slim: true },
    { id: "b1", project: "beta" },
    { id: "b2", project: "beta", approval: true },
  ]);
  const cards = buildThreadCardItems({ items, projectOf, expandedQuiet: new Set(), ...classic });

  expect(
    cards.map((item) => (item.type === "card-thread" ? item.row.item.thread.id : item.type)),
  ).toEqual(["card-header", "b2", "b1", "card-header", "a1", "card-quiet"]);
  const star = cards[1];
  expect(star?.type === "card-thread" && star.star).toBe(true);
  expect(cards.filter((item) => "cardEnd" in item && item.cardEnd).map((item) => item.key)).toEqual(
    [cards[2]!.key, "card-quiet:alpha"],
  );
});

it("lists a project's quiet rows above its toggle once expanded", () => {
  const items = rows([
    { id: "a1", project: "alpha" },
    { id: "a2", project: "alpha", slim: true },
  ]);
  const cards = buildThreadCardItems({
    items,
    projectOf,
    expandedQuiet: new Set(["alpha"]),
    ...classic,
  });

  expect(
    cards.map((item) => (item.type === "card-thread" ? item.row.item.thread.id : item.type)),
  ).toEqual(["card-header", "a1", "a2", "card-quiet"]);
  expect(cards.at(-1)).toMatchObject({ type: "card-quiet", expanded: true, count: 1 });
});

it("moves one running thread onto the live key and drops a project it empties", () => {
  const items = rows([
    { id: "a1", project: "alpha", running: true },
    { id: "b1", project: "beta", running: true },
    { id: "b2", project: "beta" },
  ]);
  const cards = buildThreadCardItems({
    items,
    projectOf,
    expandedQuiet: new Set(),
    layout: "live",
    openTiles: new Set(),
  });

  expect(
    cards.map((item) =>
      item.type === "card-thread" || item.type === "card-live"
        ? `${item.type}:${item.row.item.thread.id}`
        : item.type,
    ),
  ).toEqual(["card-live:a1", "card-header", "card-thread:b1", "card-thread:b2"]);
});

it("rests the live key on the latest session, settled or not, while nothing runs", () => {
  const items = rows([
    { id: "a1", project: "alpha", approval: true, finishedAt: "2026-12-21T09:00:00Z" },
    { id: "a2", project: "alpha", finishedAt: "2026-12-21T06:00:00Z" },
    { id: "b1", project: "beta", slim: true, finishedAt: "2026-12-21T08:00:00Z" },
  ]);
  const cards = buildThreadCardItems({
    items,
    projectOf,
    expandedQuiet: new Set(),
    layout: "live",
    openTiles: new Set(),
  });

  expect(cards.map((item) => item.type)).toEqual([
    "card-live",
    "card-header",
    "card-thread",
    "card-thread",
  ]);
  expect(cards[0]).toMatchObject({ mark: null, projectTitle: "beta" });
});

it("keeps the lead project whole, tiles the rest beside today and opens a tapped one", () => {
  const items = rows([
    { id: "a1", project: "alpha" },
    { id: "b1", project: "beta", running: true },
    { id: "c1", project: "gamma" },
  ]);
  const shape = (openTiles: ReadonlySet<string>) =>
    buildThreadCardItems({
      items,
      projectOf,
      expandedQuiet: new Set(),
      layout: "tiles",
      openTiles,
    }).flatMap((item) =>
      item.type === "card-header"
        ? [`card:${item.title}`]
        : item.type === "card-tiles"
          ? [item.tiles.map((tile) => (tile.kind === "today" ? "today" : tile.title)).join("+")]
          : [],
    );

  expect(shape(new Set())).toEqual(["card:beta", "alpha+gamma", "today"]);
  expect(shape(new Set(["alpha"]))).toEqual(["card:beta", "card:alpha", "gamma+today"]);
});

it("draws every project as an umbrella and lists only the one in front", () => {
  const items = rows([
    { id: "a1", project: "alpha", running: true },
    { id: "a2", project: "alpha", slim: true },
    { id: "b1", project: "beta" },
    { id: "b2", project: "beta", approval: true },
  ]);

  expect(buildThreadUmbrellas({ items, projectOf })).toEqual([
    { key: "beta", title: "beta", marks: ["needs-you", null] },
    { key: "alpha", title: "alpha", marks: ["working", null] },
  ]);
  const cards = buildThreadCardItems({
    items,
    projectOf,
    expandedQuiet: new Set(),
    openTiles: new Set(),
    layout: "umbrellas",
    frontProjectKey: "alpha",
  });
  expect(
    cards.map((item) => (item.type === "card-thread" ? item.row.item.thread.id : item.type)),
  ).toEqual(["card-header", "a1", "card-quiet"]);
});

it("beside an open thread, lists it and the latest quiet ones and folds the rest", () => {
  const items = rows([
    { id: "a1", project: "alpha", approval: true },
    { id: "q1", project: "alpha", slim: true },
    { id: "q2", project: "alpha", slim: true },
    { id: "q3", project: "alpha", slim: true },
  ]);
  const open = items.at(-1)!;
  if (open.type !== "list-thread") throw new Error("expected a thread row");
  const { environmentId, id } = open.item.thread;
  const cards = buildThreadCardItems({
    items,
    projectOf,
    expandedQuiet: new Set(),
    openTiles: new Set(),
    layout: "umbrellas",
    frontProjectKey: "alpha",
    beside: { openThreadKey: scopedThreadKey(environmentId, id), quietLimit: 1 },
  });
  expect(
    cards.map((item) => (item.type === "card-thread" ? item.row.item.thread.id : item.type)),
  ).toEqual(["card-header", "a1", "q1", "q3", "card-quiet"]);
  expect(cards[1]).toMatchObject({ star: true });
  expect(cards.at(-1)).toMatchObject({ count: 1 });
});

it("keeps saved umbrella colors and gives new projects unused ones", () => {
  const saved = { alpha: 1, gone: 0 };
  expect(assignUmbrellaColors(saved, ["alpha"])).toBe(saved);
  expect(assignUmbrellaColors(saved, ["beta", "alpha", "gamma"])).toEqual({
    ...saved,
    beta: 2,
    gamma: 3,
  });
  const full = assignUmbrellaColors({}, ["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
  expect(full["9"]).toBe(0);
});
