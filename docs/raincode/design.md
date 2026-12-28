# RainCode design

Starting point: the Tenon design language (TenonHarness `.claude/skills/tenon-design/SKILL.md`). Thin Archivo, JetBrains Mono caps labels, Doto readouts, 2px key lips, one signal color, light and dark for everything. Only the palette changes.

## Principles (draft)

1. **Work first, weather second.** Every animation says something (started, needs you, done). Effects that say nothing cost zero time.
2. **Calm until it matters.** Idle is quiet; motion grows with importance.
3. **The AI waiting on you is the loudest thing on screen.** One signal at a time.
4. **Fast hands.** Input never waits on animation; frequent actions have shortcuts.
5. **Show less, open on demand.** Reasoning, output and long diffs are folded by default.

Fancy test: remove the effect. If information is lost, keep it. If only vibes are lost, it may stay only if it costs zero time.

## Palette: monsoon · rain cyan (picked 2026-11-25)

| token       | light                                             | dark                                                         | use                                                                  |
| ----------- | ------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| canvas      | #eef0f2                                           | #0a0c0f                                                      | app ground                                                           |
| tile        | #dfe3e7                                           | #12161b                                                      | panels                                                               |
| key / lip   | #c5ccd3 / #a3acb5                                 | #1f252c / #040506 (+1px top highlight rgba(255,255,255,.05)) | idle keys                                                            |
| ink-2       | #4a535c                                           | #96a0aa                                                      | captions (6.9:1 / 7.4:1)                                             |
| ink         | #0d1117                                           | #eef1f4                                                      | headings, text                                                       |
| **signal**  | **#0fa3c4**, lip #0a6f86, **black label** (7.1:1) | **#2cc4e4**, lip #0a6f86, black label (10.1:1)               | THE next step, "needs you"                                           |
| signal-text | #0a6f86 (5.1:1)                                   | #2cc4e4 (9.4:1)                                              | cyan as readable text                                                |
| hint        | #5b5bd6 (4.7:1)                                   | #8f8fff (7.0:1)                                              | info; moved off blue and teal so it can't be mistaken for the signal |

**Accents (picked with home v6):** small touches only, never actions. Amber #9a5c00 (4.7:1 as text; #d98a0b only for non-text marks) / dark #f5b24a (10.6:1) = sun, clearing, time to good weather. Green #1f8a55 / #46c08a = saved, ok (used as dots and marks, 3.8:1 / 8.6:1). Indigo (the hint color) = model and info chips. Cyan stays the only "do something" color.

White on the cyan fails contrast (3.0:1), so labels on signal are always black.
warn / ok / stop keep Tenon's values until we check them against the cooler greys.

## Taken from TenonHarness (picked 2026-11-25)

- **In now:** the dot field background (breathing grid, reacts to typing).
- **Keep, may get redesigned:** the plan lanyard, the step readout (Doto counter + segment bar + step list), the next-step ghost chips.
- **Undecided:** the hatched top strip, sidebar cards, rotated edge text, icon keys under the input, the agent dot, paper user bubbles, mono caps labels, serials and nameplates.
- **Not picked:** the huge thin headline, quick-start chips, the sunken input box, the key shelf. (The key shelf still needs an answer for journey step 5.)
