# What the T3 backend can do (plain English)

Pulled from `packages/contracts/src` (`rpc.ts` and `orchestrationV2.ts`). Each bucket is one job a UI has to give a home to.
Mark each bucket **v1**, **later** or **hide**.

## 1. Talk to the AI — core

- Send a message, attach files or images, pick a model and effort
- Mode: chat vs plan; permissions: full access vs ask first
- While it's working: **steer** it (add a message to the current run), **queue** messages (edit, reorder), **interrupt or stop**

## 2. Watch it work — core

Everything that streams into a thread:

- Reply text, reasoning
- Plan and todo list, proposed plan
- Commands it runs (with output), file edits, file and web searches
- Tool calls (MCP), subagents, context compaction, errors and notices

## 3. The AI is waiting on you — core

- Approve or deny a command or edit
- Answer a question (pick an option or type your own)
- Hand over a secret or API key, give feedback, open a link

## 4. Check the result — core

- Diffs per turn, per file, per branch
- **Checkpoints and rollback** (undo what the AI did)
- Fork a thread, merge it back

## 5. Your threads — core

- New, fork, archive, delete, pin, snooze, tag, mark unread, search
- Auto-titles, "settled" (done) state, background work

## 6. Your workspace — mostly core

- Projects: browse, read, write and search files
- Terminal, app preview (a built-in browser for the app being built), open in editor
- Git: branches, worktrees, pull, init

## 7. AI providers — setup

- Install, sign in and out of Claude, Codex, Gemini and others (the agent registry), usage limits

## 8. Power extras — probably hide at first

Issues and PRs (create, comment, watch CI), workflows, scheduled tasks, phone simulators and devices, guest sharing, remote access (relay), voice, keybindings, secrets vault, telemetry, diagnostics, storage cleanup
