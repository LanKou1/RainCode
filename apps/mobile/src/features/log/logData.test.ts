import { RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import {
  activeStreak,
  busiestSlot,
  monthSeries,
  localDayKey,
  hourlyDayWindows,
  logTimeline,
  tokensByHour,
} from "./logData";

const now = new Date(2026, 11, 5, 18, 0);
const at = (day: number, hour: number) => new Date(2026, 11, day, hour, 0).toISOString();

function finished(
  id: string,
  completedAt: string | null,
  status: "completed" | "failed" = "completed",
) {
  return makeThreadShellFixture({
    id: ThreadId.make(id),
    latestRun: {
      runId: RunId.make(`run-${id}`),
      status,
      requestedAt: null,
      startedAt: null,
      completedAt,
      assistantMessageId: null,
    } as never,
  });
}

describe("logTimeline", () => {
  it("lists today's finished runs newest first and skips other days and failures", () => {
    const entries = logTimeline(
      [
        finished("morning", at(5, 9)),
        finished("yesterday", at(4, 22)),
        finished("evening", at(5, 17)),
        finished("broken", at(5, 12), "failed"),
        finished("open", null),
      ],
      new Date(2026, 11, 5),
    );
    expect(entries.map((entry) => entry.thread.id)).toEqual(["evening", "morning"]);
  });
});

describe("hourly figures", () => {
  it("buckets tokens by clock hour and finds the busiest one", () => {
    const hours = tokensByHour([
      { hourStart: at(5, 9), totalTokens: 100 },
      { hourStart: at(4, 21), totalTokens: 400 },
      { hourStart: at(5, 21), totalTokens: 50 },
    ]);
    expect(hours[9]).toBe(100);
    expect(hours[21]).toBe(450);
    expect(busiestSlot(hours)).toBe(21);
    expect(busiestSlot(Array.from({ length: 24 }, () => 0))).toBeNull();
  });
});

describe("daily figures", () => {
  const day = (offset: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() - offset);
    return localDayKey(date);
  };

  it("counts the streak back from today, or from yesterday before today's first run", () => {
    const daily = [0, 1, 2, 4].map((offset) => ({ day: day(offset), totalTokens: 10 }));
    expect(activeStreak(daily, now)).toBe(3);
    expect(activeStreak(daily.slice(1), now)).toBe(2);
    expect(activeStreak([], now)).toBe(0);
  });

  it("lists the anchor month's days up to today", () => {
    const series = monthSeries(
      [{ day: localDayKey(new Date(2026, 11, 2)), totalTokens: 7 }],
      now,
      now,
    );
    expect(series).toHaveLength(5);
    expect(series[1]).toEqual({ day: localDayKey(new Date(2026, 11, 2)), tokens: 7 });
    expect(monthSeries([], new Date(2026, 10, 10), now)).toHaveLength(30);
  });
});

describe("hourlyDayWindows", () => {
  it("cuts the week into calendar days, the last ending now", () => {
    const windows = hourlyDayWindows(now, 7, now);
    expect(windows).toHaveLength(7);
    expect(windows.at(-1)?.sinceDay).toBe(localDayKey(now));
    expect(new Date(windows.at(-1)!.untilTime!).getTime()).toBe(now.getTime());
    expect(new Date(windows[0]!.sinceTime!).getDate()).toBe(29);
    expect(
      new Date(windows[0]!.untilTime!).getTime() - new Date(windows[0]!.sinceTime!).getTime(),
    ).toBe(24 * 3_600_000);
  });
});

describe("logTimeline range", () => {
  it("keeps only runs inside the range", () => {
    const entries = logTimeline(
      [finished("today", at(5, 9)), finished("yesterday", at(4, 22))],
      new Date(2026, 11, 4),
      new Date(2026, 11, 5),
    );
    expect(entries.map((entry) => entry.thread.id)).toEqual(["yesterday"]);
  });
});
