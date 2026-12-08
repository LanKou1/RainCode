import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT } from "gt-react";

import { resolveSidebarRowStatus } from "../Sidebar.logic";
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
  const marks = props.threads.map((thread) => ({
    key: `${thread.environmentId}:${thread.id}`,
    mark: resolveThreadMark(resolveSidebarRowStatus(thread), false),
  }));
  const needsYou = marks.filter((dot) => dot.mark === "needs-you").length;
  const working = marks.filter((dot) => dot.mark === "working").length;
  const busy = needsYou + working;
  const condition =
    busy === 0
      ? gt("Clear", { $context: "sidebar weather: nothing going on" })
      : busy <= 2
        ? gt("Drizzle", { $context: "sidebar weather: a little going on" })
        : busy <= 5
          ? gt("Light rain", { $context: "sidebar weather: a fair amount going on" })
          : gt("Storm", { $context: "sidebar weather: a lot going on" });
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
        {gt("{working} working · {settled} settled", {
          working,
          settled: props.settledCount,
        })}
        {needsYou > 0 ? (
          <span className="sr-only">
            {" · "}
            {gt("{count} waiting on you", { count: needsYou })}
          </span>
        ) : null}
      </p>
    </div>
  );
}
