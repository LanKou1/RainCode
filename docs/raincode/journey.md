# RainCode journey (v1 scope, decided step by step)

1. First open, ever (bucket 7)
2. Every open after (bucket 5)
3. Start something (1)
4. It's working (2)
5. It needs you (3)
6. It's done: check, try, undo (4, 6)
7. What next (5)

Bucket 8 never appears in the journey, so it stays hidden in v1.

## 1. First open, ever ✅

- T3 today: a welcome page with set up an agent (finds installed CLIs), import projects and threads (scans for old Claude Code / Codex conversations), T3 Connect (phone).
- RainCode: keep agent detection and import, **cut T3 Connect**. One quick moment, not a form: the dot wakes up and says what it found ("found Claude and Codex, and 12 old conversations, bring them in?").

## 2. Every open after ✅

- T3 today: jumps straight into a blank draft thread in your most recent project, with the sidebar of projects and threads on the left.
- RainCode: **a light home moment, a "weather report"**. Above the input it shows what's still running, what's **waiting on you (first and loudest)** and what finished while you were away. The input is already focused, so you can type right away. If nothing happened, it's a calm empty sky and the input.
- **Refined 2026-11-25: a weather-app layout with code data.** Location line = project · branch. The hero "condition" (clear / drizzle / light rain / storm) comes from activity and shows counts for running, needs you and done today. Then the "needs you" row (the only cyan). Then an hourly strip of today's activity, then fixed tiles: usage limit 5h and weekly (`providerUsageLimits`: usedPercent, resetsAt), spend and tokens today (`usage`: costUsd, totals by hour), changes (`git` workingTree insertions/deletions/files), branch and commits ahead, last save point (checkpoints). Input docked at the bottom, all on the dot field. Tiles are fixed for now, customizable later.

## 3. Start something ✅

- T3 today: text box (formatting, code blocks), attachment strip, `/` commands and skills, `@` files, model and effort picker, permissions (full access vs ask), plan mode, voice.
- RainCode ✅: **three things visible**: the text box, a paperclip, and one chip like `claude · plan · ask first` (model, mode and permissions in one line, click to change). Everything else goes behind `/` and `@`. Dragging files onto the window turns it into a drop zone (Tenon's "loading bay").

### Home widgets, graphical pass (2026-11-25)

- Mixed sizes, not a uniform grid. The hero is a dot-matrix rain cloud (rains harder the more is running, cyan drops are live tasks) with the needs-you pill under it.
- Widgets: Claude limit as a rain gauge (weekly as a dashed line), tasks per hour as columns of dots (one dot = one task), spend as a barometer dial, save points as a timeline with times, changes as stacked +/− dots.
- **Rule: every widget has a caps label plus one plain-words takeaway line** ("busiest at 15:00 · 9 tasks"). If a graphic needs explaining beyond that line, simplify it. No git words on the home screen.
- **Widget visuals v4 (after research):** dot matrix used with restraint, one dot-matrix moment per widget (an icon or the hero cloud), and every number in clean thin Archivo (Nothing OS 5's lesson). Mercury Weather patterns: a hero card with a big number plus three small stats, its tint showing the condition; hourly data as one line with tiny icons and values sitting on it.

### Home v6: the direction, still being tweaked (2026-11-25) → `home-v6.html`

- **Sky above, ground below.** The dot field forms a cloud in the upper middle. Cyan drops with trails fall to a ground line, and the input box is the "puddle" they ripple into.
- **Condition** is huge thin type at left ("light rain"), with one line under it ("clearing around 16:00", the time in amber).
- **The needs-you card hangs from the cloud on a string** (borrowed from the lanyard), swaying slightly, with a clip on top. Two keys: skip / yes, run it.
- **Four corner notes**, weather-map style: today's tasks, Claude window, spend, save point. Nothing else.
- Composer centered on the ground; chips under it (claude · plan · ask first · + file).
- v5 (instrument panel) is kept for comparison: it read as "a bit better but not there" (too muted, generic layout, too much info, not premium).
