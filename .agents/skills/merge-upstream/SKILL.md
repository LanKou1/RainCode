---
name: merge-upstream
description: Merge the latest T3 Code (upstream/main) into RainCode's tenon-home, keep every RainCode change, take the rest, then update the Mac app. Use when the user runs /merge-upstream or asks to check, pull or merge the latest T3 Code commits. Pass "check" to only report what is new, or "phone" to also rebuild the iPhone app.
---

# Merge T3 Code into RainCode

RainCode is a personal fork of T3 Code. `tenon-home` is its branch, `upstream/main` is T3 Code.
The rule for every conflict: **RainCode's look and behaviour stay, and upstream's fix goes in beside
it.** Picking one side whole is almost always wrong. If the two really cannot coexist, keep
RainCode's and tell the user what was left out.

Running this skill approves merging, landing on `tenon-home` and swapping the Mac app when it is
idle. It does not approve pushing: ask at the end.

Set these first. `vp` is not on PATH, and the build needs Node 24 and `cargo`:

```bash
export PATH=/opt/homebrew/opt/node@24/bin:/opt/homebrew/opt/rustup/bin:$PATH
MAIN=/Users/lankou./Developer/RainCode; WORK=/Users/lankou./Developer/RainCode-upstream
S=$WORK/.agents/skills/merge-upstream/scripts
```

## 1. See what is new

`git fetch upstream` (can take minutes), then record `BASE=$(git merge-base tenon-home upstream/main)`
and `OURS=$(git rev-parse tenon-home)`. Report the commit count, the features, fixes the user would
notice, new migrations, and the conflicts from
`git merge-tree --write-tree --name-only tenon-home upstream/main`. With "check", stop here.

## 2. Merge in the side checkout

Never merge in `$MAIN`: the login-item dev server runs from it, and other sessions leave uncommitted
work there. Work in `$WORK`. If `$WORK` is dirty with changes you did not make, leave it and use a new
`git worktree add` beside it.

1. `git checkout -b merge/t3-<date> tenon-home`, then `git merge upstream/main --no-commit --no-ff`.
2. Catalogs: `python3 $S/merge_catalogs.py`.
3. Lockfile: `git checkout --theirs pnpm-lock.yaml`, then `vp i --no-frozen-lockfile`.
4. Code: resolve by hand under the rule above. Read RainCode's side with `git diff $BASE $OURS -- <file>`.
5. `vp run i18n:generate` in `apps/web` and `apps/mobile`, `vp fmt` on both `src/i18n` folders, then
   `node scripts/i18n-check.ts`.
6. `python3 $S/lost_changes.py $BASE $OURS` must end with "every RainCode line survived", or you must
   be able to explain each line it lists (upstream renamed something, or you combined two lines).
7. `vp run check`. Errors here are usually upstream renaming a helper a RainCode file imports, which
   Git does not report as a conflict.
8. Commit. The message names the conflicts and how each was settled.

## 3. Prove it

Run these two at the same time, after committing (before the commit, `check:changed` runs everything):

- `vp run check:changed`. Three web tests always fail because they look for T3's stock composer
  controls: "a file picked after the phone composer collapses…", "returns focus to the pop-out
  composer…" and "sends a Codex follow-up on a cold Claude thread…". Look into any other failure. A new
  upstream sidebar test that cannot find its row usually needs `boringSidebarEnabled: false` in its
  settings: RainCode defaults to project folders, T3 to cards.
  A model picker test that cannot find "Search models..." needs "Search models". RainCode's picker
  (`ComposerModelPanel.tsx`) does not use the shared popover, so a fix made in `ui/popover.tsx` has to
  be added there too. Its button's name also carries the effort, so match it by its start. Rerun a `ChatView.browser.test.tsx` failure alone before trusting it.
- A throwaway server on a copy of the live data, to prove the migrations:
  `$S/copy_live_db.sh`, then `vp run dev` in `$WORK`. Never start it on a plain copy: the server thinks it
  was restarted and resumes every running thread with a second real agent in the user's projects (it
  did on 2026-12-26 and 2026-12-28). If the sidebar shows a thread working, stop the server at once. Look for "Migrations ran successfully", open the `pairingUrl`, and look
  at the sidebar and composer. Do not open or answer threads. Stop it by its task id.

## 4. Land it

`$MAIN` usually holds other sessions' uncommitted work. Keep it intact:

1. `W=$(git stash create)`, then `git merge-tree --write-tree --name-only --merge-base=HEAD merge/t3-<date> $W`.
   Conflicts there, or an untracked file the merge also adds: stop and ask.
2. `git update-ref refs/backup/pre-land-<date> $W`, and back up `~/.t3/dev/statev2.sqlite` into
   `~/.t3/backups/`. The dev server migrates its database, one way, as soon as the code changes.
3. `git stash`, `git merge --ff-only merge/t3-<date>`, `git stash pop`, `vp i`. Skip both stash
   commands when `$W` is empty.
4. The modified-file count must match the count from before, and the stash list must not have grown.

## 5. Update the Mac app

Build in `$WORK`, which leaves the running app alone:
`vp run dist:desktop:artifact --platform mac --target dir --arch arm64`.

Then run `$S/swap_mac_app.sh $WORK/release/mac-arm64/RainCode.app` in the background. It waits until no
thread is running, backs up the database, swaps, relaunches and checks the boot icon. If you are
yourself running inside RainCode, your own thread counts as running: tell the user, and let the swap
fire after your turn ends.

With "phone", also follow the `raincode-phone-app-build` memory.

## 6. Report

Say what upstream brought that the user will notice, each conflict and what was kept, test results,
and what was not done (push, phone). Then ask whether to push `tenon-home`.

T3 branding can come back through an upstream change. RainCode's own marks live in `apps/web/public`,
`RainWordmark.tsx`, `scripts/lib/brand-assets.ts` (release web icons) and the `expo-splash-screen`
block in `apps/mobile/app.config.ts` (no `ios` override).
