import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { UsageDay, type UsageSummaryInput } from "@t3tools/contracts/usage";

// RainCode: the Log page's figures, from what the app already holds: thread shells and usage.

/** A local calendar day as `YYYY-MM-DD`, the key usage buckets use. */
export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export interface LogTimelineEntry {
  readonly thread: EnvironmentThreadShell;
  readonly completedAt: Date;
  /** A pull request of the thread's that merged the same day. */
  readonly mergedPullRequest: number | null;
}

/** Local midnight `daysAgo` days before `now`. */
export function startOfDay(now: Date, daysAgo = 0): Date {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - daysAgo);
  return start;
}

/**
 * Threads whose latest run finished in `[since, until)`, newest first. Shells carry only the
 * latest run, so a thread that ran again later shows on its newest day alone.
 */
export function logTimeline(
  threads: ReadonlyArray<EnvironmentThreadShell>,
  since: Date,
  until: Date = new Date(8.64e15),
): LogTimelineEntry[] {
  const entries: LogTimelineEntry[] = [];
  const within = (date: Date) => date >= since && date < until;
  for (const thread of threads) {
    const run = thread.latestRun;
    if (run?.status !== "completed" || !run.completedAt) continue;
    const completedAt = new Date(run.completedAt);
    if (!within(completedAt)) continue;
    const merged = thread.pullRequests.find(
      (link) => link.snapshot?.mergedAt != null && within(new Date(link.snapshot.mergedAt)),
    );
    entries.push({ thread, completedAt, mergedPullRequest: merged?.number ?? null });
  }
  return entries.sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime());
}

/** Tokens per clock hour (0–23) from hourly usage buckets. */
export function tokensByHour(
  hourly: ReadonlyArray<{ readonly hourStart: string; readonly totalTokens: number }>,
): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const bucket of hourly) {
    const hour = new Date(bucket.hourStart).getHours();
    hours[hour] = (hours[hour] ?? 0) + bucket.totalTokens;
  }
  return hours;
}

/** The index (an hour, or a day of the month) with the most tokens, or null when none. */
export function busiestSlot(values: ReadonlyArray<number>): number | null {
  let best: number | null = null;
  values.forEach((tokens, index) => {
    if (tokens > 0 && (best === null || tokens > (values[best] ?? 0))) best = index;
  });
  return best;
}

/**
 * Days in a row with agent activity, counted back from today, or from yesterday while today
 * has none yet.
 */
export function activeStreak(
  daily: ReadonlyArray<{ readonly day: string; readonly totalTokens: number }>,
  now: Date,
): number {
  const active = new Set(daily.filter((day) => day.totalTokens > 0).map((day) => day.day));
  const cursor = new Date(now);
  if (!active.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (active.has(localDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** Each day of `anchor`'s month up to today, oldest first, with quiet days as zero. */
export function monthSeries(
  daily: ReadonlyArray<{ readonly day: string; readonly totalTokens: number }>,
  anchor: Date,
  now: Date,
): { readonly day: string; readonly tokens: number }[] {
  const byDay = new Map(daily.map((day) => [day.day, day.totalTokens]));
  const last = Math.min(
    new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate(),
    anchor.getFullYear() === now.getFullYear() && anchor.getMonth() === now.getMonth()
      ? now.getDate()
      : Number.POSITIVE_INFINITY,
  );
  return Array.from({ length: last }, (_, index) => {
    const day = localDayKey(new Date(anchor.getFullYear(), anchor.getMonth(), index + 1));
    return { day, tokens: byDay.get(day) ?? 0 };
  });
}

function usageTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

/** Daily usage for the `days` days ending today, for the streak. */
export function dailyWindow(now: Date, days: number): UsageSummaryInput {
  return {
    sinceDay: UsageDay.make(localDayKey(startOfDay(now, days - 1))),
    untilDay: UsageDay.make(localDayKey(now)),
    timeZone: usageTimeZone(),
    resolution: "day",
  };
}

/** Daily usage for `anchor`'s calendar month, up to today. */
export function monthWindow(anchor: Date, now: Date): UsageSummaryInput {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return {
    sinceDay: UsageDay.make(localDayKey(first)),
    untilDay: UsageDay.make(localDayKey(last < now ? last : now)),
    timeZone: usageTimeZone(),
    resolution: "day",
  };
}

/**
 * Hourly usage windows for the `days` calendar days ending on `endDay`, oldest first. The server
 * answers hourly usage 24 hours at a time, so each day is its own window; today's ends at `now`.
 */
export function hourlyDayWindows(endDay: Date, days: number, now: Date): UsageSummaryInput[] {
  const timeZone = usageTimeZone();
  const untilNow = Math.floor(now.getTime() / 60_000) * 60_000;
  return Array.from({ length: days }, (_, index) => {
    const start = startOfDay(endDay, days - 1 - index);
    const end = Math.min(startOfDay(start, -1).getTime(), untilNow);
    const day = UsageDay.make(localDayKey(start));
    return {
      sinceDay: day,
      untilDay: day,
      timeZone,
      resolution: "hour" as const,
      sinceTime: start.toISOString(),
      untilTime: new Date(Math.max(end, start.getTime() + 60_000)).toISOString(),
    };
  });
}
