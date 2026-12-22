#!/usr/bin/env python3
"""List lines RainCode added that a merge no longer has. usage: lost_changes.py BASE OURS [MERGED]

BASE is the merge base, OURS is RainCode before the merge; MERGED defaults to the files on disk.
Only looks at files upstream changed too, since the rest cannot lose anything.
"""
import subprocess, sys

def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, errors="replace").stdout

base, ours = sys.argv[1:3]
merged = sys.argv[3] if len(sys.argv) > 3 else None
upstream = set(git("diff", "--name-only", base, merged or "upstream/main").split("\n"))
total = 0
for p in filter(None, git("diff", "--name-only", "--diff-filter=AM", base, ours).split("\n")):
    if p not in upstream or p == "pnpm-lock.yaml" or "/i18n/translations/" in p:
        continue
    if merged:
        text = git("show", f"{merged}:{p}")
    else:
        try:
            text = open(p, errors="replace").read()
        except FileNotFoundError:
            print(f"\n{p}: FILE GONE"); total += 1; continue
    have = {l.strip() for l in text.split("\n")}
    added = [l[1:].strip() for l in git("diff", "-U0", base, ours, "--", p).split("\n") if l.startswith("+") and not l.startswith("+++")]
    lost = [l for l in added if len(l) > 3 and l not in have]
    if lost:
        total += len(lost)
        print(f"\n{p}")
        print("\n".join("  " + l[:160] for l in lost))
print(f"\n{total} RainCode line(s) missing after the merge" if total else "every RainCode line survived")
