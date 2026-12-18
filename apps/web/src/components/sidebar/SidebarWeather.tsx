import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useGT } from "gt-react";

import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { resolveThreadMark } from "./SidebarThreadRow";

// ponytail: the gauge stops at 40 dots; past that the sentence below carries the counts.
const MAX_GAUGE_DOTS = 40;
const GAUGE_ORDER = { "needs-you": 0, working: 1, failed: 2, done: 3, quiet: 4 } as const;

/** RainCode: the top of the sidebar reads like a rain gauge, one dot per thread, with a weather report under it. */
export function SidebarWeather(props: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly settledCount: number;
}) {
  const gt = useGT();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const marks = props.threads.map((thread) => {
    const key = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
    const status = resolveThreadListRowStatus(thread);
    const lastVisitedAt = resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[key],
    );
    return {
      key,
      mark: resolveThreadMark(
        status,
        status === "ready" && hasUnseenCompletion({ ...thread, lastVisitedAt }),
      ),
    };
  });
  const needsYou = marks.filter((dot) => dot.mark === "needs-you").length;
  const working = marks.filter((dot) => dot.mark === "working").length;
  const busy = needsYou + working;
  const condition =
    busy === 0
      ? gt({ context: "sidebar weather: nothing going on" })`Clear`
      : busy <= 2
        ? gt({ context: "sidebar weather: a little going on" })`Drizzle`
        : busy <= 5
          ? gt({ context: "sidebar weather: a fair amount going on" })`Light rain`
          : gt({ context: "sidebar weather: a lot going on" })`Storm`;
  const dots = marks
    .toSorted((a, b) => GAUGE_ORDER[a.mark] - GAUGE_ORDER[b.mark])
    .slice(0, MAX_GAUGE_DOTS);
  return (
    <div role="status" data-rc-weather>
      {dots.length > 0 ? (
        <span aria-hidden data-rc-gauge>
          {dots.map((dot) => (
            <span key={dot.key} data-rc-pip={dot.mark} />
          ))}
        </span>
      ) : null}
      <p>
        {condition}
        {" · "}
        {gt`${{ working }} working · ${{ waiting: needsYou }} waiting`}
        {props.settledCount > 0 ? (
          <span className="sr-only">
            {" · "}
            {gt`${{ settled: props.settledCount }} settled`}
          </span>
        ) : null}
      </p>
    </div>
  );
}
