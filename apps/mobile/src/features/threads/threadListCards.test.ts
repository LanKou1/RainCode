import { ProjectId, ThreadId } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import { buildThreadCardItems } from "./threadListCards";
import { buildThreadListV2ListItems } from "./threadListV2";

function rows(
  threads: ReadonlyArray<{ id: string; project: string; slim?: boolean; approval?: boolean }>,
) {
  return buildThreadListV2ListItems({
    pendingTasks: [],
    items: threads.map((thread) => ({
      thread: makeThreadShellFixture({
        id: ThreadId.make(thread.id),
        projectId: ProjectId.make(thread.project),
        title: thread.id,
        hasPendingApprovals: thread.approval === true,
      }),
      variant: thread.slim ? "slim" : "card",
      snoozed: false,
      pinned: false,
      wokeAt: null,
      isLast: false,
    })),
  });
}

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
  const cards = buildThreadCardItems({ items, projectOf, expandedQuiet: new Set() });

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
  const cards = buildThreadCardItems({ items, projectOf, expandedQuiet: new Set(["alpha"]) });

  expect(
    cards.map((item) => (item.type === "card-thread" ? item.row.item.thread.id : item.type)),
  ).toEqual(["card-header", "a1", "a2", "card-quiet"]);
  expect(cards.at(-1)).toMatchObject({ type: "card-quiet", expanded: true, count: 1 });
});
