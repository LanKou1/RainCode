# Review RainCode's own changes to T3 Code

You are reviewing a fork. **RainCode** is a personal customization of T3 Code (upstream: `pingdotgg/t3code`, the `upstream` remote, read-only). Upstream ships constantly from many contributors; that code is **out of scope**. Review only what _we_ changed, and answer two questions:

1. **Does any of our code break, bypass, or quietly change backend behavior or client↔server interactions?** (server, wire contracts, shared client runtime, RPC payloads, persisted settings, mobile↔server pairing, remote/relay use)
2. **What in our code can be made smaller, faster, or simpler?**

Read `AGENTS.md` first. Its rules apply, especially "Hit every surface", "Taste", and the performance section. Our design intent is in `docs/raincode/design.md`: calm, subtle motion, and input never waits on animation.

## Hard rules (this checkout is live)

- **Read-only.** Do not edit, commit, push, stash, checkout, or reset. Write your report as your reply, not as a file.
- A dev server is running as `pnpm dev --share` and an iPhone is paired through it. **Do not start, restart, or kill any process.** Do not run `vp run dev`, Metro, or builds.
- Never open `~/.t3/userdata` read-write.
- Allowed: `git` reads, `grep`/`rg`, reading files, `vp test run <specific files>`, `vp run typecheck`, `vp run i18n:check`. No repo-wide checks (`vp check`, `vp run -r test`).
- To see how upstream does something: `git show upstream/main:<path>`.

## Defining "ours" exactly

Our commits are every non-merge commit by **LanKou1**:

```bash
git log --no-merges --author=LanKou1 --format='%h %ad %s' --date=short
```

Our last upstream merge brought in upstream at `f1568fae66`; today `git merge-base HEAD upstream/main` returns that commit. So **everything in this diff is ours**, including how we resolved merge conflicts:

```bash
BASE=$(git merge-base HEAD upstream/main)   # f1568fae66 today
git diff --stat $BASE HEAD
git diff $BASE HEAD -- <path>
```

Our newest 3 commits (2026-12-04) are the least reviewed. Give them extra attention:

- `b19ca37255`: hold the model badge for a knob, click it for a panel over the composer. Adds `ComposerModelKnob`, `ComposerModelPanel`, and `ComposerModelFan`, each with `.logic.ts` and tests. Reworks `ProviderModelPicker` (about 320 lines), `ThreadDetailsUsage`, `ComposerModelEffort`, and `ComposerControlsBar`, and adds about 840 lines to `raincode.css`.
- `8d1109e508`: one key in the composer for dictation and send (`ComposerPrimaryActions`, `ComposerSpeechButton`).
- `4fa11ed5e0`: the composer glows with your voice while you dictate. Adds `ComposerVoiceGlow` and the `voice-glow@0.5.0` dependency.

The working tree is clean apart from `docs/raincode/` (design notes and mockups). Skip that folder. If `git status` shows other changes when you start, they are new work by me: review them too.

If a hunk inside one of these diffs is really upstream code (for example, i18n catalog churn from regenerating after the merge), say so and drop it. Report an upstream bug only when our change triggers or worsens it.

## An upstream merge comes right after this review

We are about 2,500 commits behind `upstream/main`. A dry-run merge (`git merge-tree --write-tree --name-only HEAD upstream/main`, which writes nothing to the checkout) conflicts in 31 files. These include `ChatComposer`, `ComposerPrimaryActions`, `ThreadDetailsUsage`, `MessagesTimeline`, `ChatView`, `ComposerAttachmentStrip`, `threadExecution.ts`, `AnalyticsService.test.ts`, mobile `app.config.ts`, the deleted `DraftHero*` files, and every web and mobile locale.

Use that to make the review useful for the merge:

- For each finding, say whether its file conflicts.
- Point out what we should **delete or revert before merging** so there are fewer conflicts: dead code, changes to upstream files we no longer need.
- Where upstream has since reworked something we changed, say so with `git log --oneline $BASE..upstream/main -- <path>`. Our change may be moot, or it may need a different approach.

Do not review upstream's new commits themselves.

## Where our code crosses into the backend (go deep here)

For each item, trace the real flow end to end before you judge it.

1. **Wire contracts: `packages/contracts/src/settings.ts`.**
   - New `ClientSettings` fields: `raincodeTheme`, `raincodeArrival`, `contextWarningPercent`, `modelNamePreview`. Also patch entries.
   - `ServerSettings.branchNamePrefix` default changed from `"t3"` to `"rain"`.
   - Questions to answer:
     - Where are client settings persisted and synced (server, local storage, across devices)?
     - What happens when an upstream client (app.t3.codes, the store mobile app, an older desktop) connects to this server? What about our client on an upstream server? Does anything get rejected, stripped, or reset?
     - Is every new field in the patch schema, and handled wherever settings are read, migrated, or diffed?
     - Does the prefix default change rename anything for existing users, or only for unset values?
     - Does any code match on a literal `t3/` or `"t3"` branch prefix: worktree cleanup, PR detection, branch naming, scheduled tasks, MCP tools? `rg` for it.
2. **Server: `apps/server/src/orchestration-v2/Adapters/ClaudeAdapterV2.ts`.** The MCP "needs-auth" filter now skips plugin connectors (`status.source === "plugin" || status.name.startsWith("plugin:")`).
   - Does `source` exist on the SDK's status type?
   - Can the name heuristic hide a sign-in the user really needs to act on?
   - Is the test meaningful?
3. **Shared client runtime: `packages/client-runtime/src/state/threadExecution.ts`.** This is shared by web and mobile. `sameProviderAnsweredLast` hides "Starting <provider>" when the same provider answered last.
   - Correctness: does it hide a _genuine_ cold start? Cases: after a server restart or crash, an idle session teardown, a provider instance being re-created, or a switch between two instances of the same provider.
   - Performance: `findLast` over all `turnItems` plus `runs.find`, per run, per projection update. What does this cost on a long thread? How often is it called? Can it be derived once?
4. **Telemetry: `packages/shared/src/otelEnvironment.ts` and `apps/server/src/telemetry/AnalyticsService.test.ts`** (about 400 test lines removed, commit `db27a033c7`).
   - What exactly did we turn off?
   - Does anything still send data off the machine?
   - Did deleting the tests drop coverage of server behavior we still rely on? Check `docs/internals/08_product-analytics.md` and `16_performance-regressions.md`.
5. **Composer to server paths (web).** Files: `ChatView.tsx`, `ChatComposer.tsx`, `ComposerControlsBar.tsx`, `ComposerPrimaryActions.tsx`, `ProviderModelPicker.tsx`, `ComposerModelBadge*`, `ComposerModelKnob*`, `ComposerModelPanel*`, `ComposerModelFan*`, `ComposerModelEffort.tsx`, `ThreadDetailsUsage.tsx`, `useComposerSend.ts`, `ComposerSpeechButton.tsx`, and `ComposerVoiceGlow.tsx`.
   - Confirm that send, steer, queue, interrupt/stop, attachments, plan/chat mode, permission mode, model, effort, and provider-instance selection still produce the **same RPC calls and payloads** as upstream. Diff the payload construction against `upstream/main`.
   - **The reworked `ProviderModelPicker`.** It is upstream's picker, and it is also reached from Settings, the command palette, and keybindings. Do those paths still work and write the same selection? Do the knob and the panel go through the same selection path, or around it? Check model changes mid-thread, provider-instance switching, unavailable or unauthenticated providers, and per-model effort options.
   - **Hold vs click on the badge.** Is that gesture usable by keyboard and screen reader, and on touch (remote browsers, iPad)? Do pointer-capture, long-press timers, and outside-click handlers clean up, including when the composer unmounts mid-gesture?
   - **One key for dictation and send.** Map every state: empty or non-empty draft, agent idle or running (where send means steer or queue), recording, transcribing, attachments only, send disabled. Can a tap send by accident, or start dictation when the user meant to send? Does Enter/Cmd+Enter still match upstream? Does stop/interrupt stay reachable while the agent runs?
   - **`ThreadDetailsUsage` and the context ring.** Do they read usage from state that already exists, or add subscriptions, RPCs, or wider websocket data?
   - **Voice glow and `voice-glow@0.5.0`.** Do they open their own mic stream or AudioContext alongside the existing recorder? Do they stop the analyser loop when dictation stops or the composer unmounts? Do they animate only while recording?
6. **Removed upstream UI.** We deleted `DraftHeroHeadline`, `DraftHeroProjectHeading`, `DraftProjectName`, and `TriageDraftHero`, and touched `useStartTriage.ts`, `rightPanelStore.ts`, `SidebarChrome.tsx`, and `standalone-page.tsx`.
   - Is every entry point those components served still reachable? Check triage, new-thread-in-project, the command palette, and keybindings.
   - Did anything become a one-way door?
7. **Mobile: `apps/mobile`.** Files: `app.config.ts`, `modules/raincode-app-icon` (Swift), `plugins/withAlternateAppIcon.cjs`, theme files, `clerk-theme.json`, and `thread-work-log.tsx`.
   - Did the bundle ID, URL scheme, associated domains, updates channel, or Clerk config change in a way that breaks pairing links, deep links, auth, or OTA updates against a T3 server?
   - Does the alternate-icon native module behave correctly on Android and when the icon is absent?
8. **Branding.** Files: `vite.config.ts` title, `index.html`, `manifest.webmanifest`, `branding.ts`, icons, and `assets/prod/*`. Does anything (desktop shell, hosted-app channel, updater, tests) match on the "T3 Code" string or on icon paths we replaced?

## Optimization pass (our code only)

- **Motion and CSS.** Files: `apps/web/src/components/raincode/sendMotion.ts` (about 800 lines) and `apps/web/src/raincode.css` (about 1,100 lines, most of it added in the last 2 commits).
  - Check for any continuously repainting animation, uncleared `requestAnimationFrame` or timers, layout reads inside write loops, `will-change` left on, and missing `prefers-reduced-motion`.
  - Does the send wait on, or get wrapped by, the motion? It must not.
  - Find unused selectors and duplicated tokens.
- **Model picker sprawl.** The commit wires up the knob (hold) and the panel (click). `ComposerModelFan` (about 600 lines) was committed alongside them.
  - Is the fan rendered anywhere? If not, it is a deletion candidate.
  - The knob, panel, and fan are each 500 to 600 lines. How much do they duplicate one another and the reworked `ProviderModelPicker` (model lists, grouping, effort options, availability)? What would a shared core look like?
  - The direction: the panel is interim, and long-term the circular badge itself should do more. Say what the smallest set looks like.
- **Re-renders and React Compiler.** Commit `77022bd4df` fixed a compiler bailout on the home screen. Check our new components for bailouts (mutating in render, unstable props), effects that sync state (`t3code/no-unreasoned-state-sync`), and broad store subscriptions in hot components like the composer and timeline rows.
- **Bundle.** `@fontsource/archivo`, `@fontsource/jetbrains-mono`, and `voice-glow`: what does each weigh, is it lazy-loaded, and is it needed on first paint?
- **Reuse.** Look for helpers we re-implemented that already exist in `packages/shared`, `packages/client-runtime`, or `apps/web/src/components/ui`. Look for `components/ui` restyles that break `shadcn/no-restyle`.
- **i18n.** Run `vp run i18n:check`. Look for hardcoded English in our components and for keys we added in English only. Figure out how much of the roughly 540-line churn per web locale is ours and how much is regeneration noise.

## Method

1. Map the scope with the commands above and list every file that is ours.
2. Audit each boundary item. Use `rg` to find every caller or consumer of anything we changed in `packages/*` or `apps/server`.
3. For each suspected problem, **try to disprove it** before reporting: read the consuming code, run the relevant `vp test run <file>`, or check upstream. Mark each finding **CONFIRMED** (evidence in hand) or **PLAUSIBLE** (reasoned, not proven).
4. Fan out with subagents if you want, one per boundary item. Verify their claims yourself before including them.

## Report format

- **Verdict:** one paragraph. Is our layer safe to keep merging upstream into, and what are the top 3 actions?
- **A. Backend and interaction risks**, most severe first. For each: `file:line`, what breaks, a concrete scenario (inputs and state that lead to the wrong result), CONFIRMED or PLAUSIBLE, and the smallest fix as a short diff sketch.
- **B. Optimizations**, ranked by payoff over effort. For each: `file:line`, the cost today (renders, bytes, frames, lines), and the smaller version.
- **C. Deletable code:** dead components, unused CSS, abandoned variants (for example, the fan).
- **D. Checked and fine:** one line each, so I know what was covered.
- **E. Questions only I can answer.**

Do not apply fixes. Be concrete and skip generic advice. If something is fine, say so in one line and move on.
