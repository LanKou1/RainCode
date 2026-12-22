#!/usr/bin/env python3
"""Three-way merge of conflicted translation catalogs, by key. Run inside an unfinished merge.

Upstream wins a key both sides changed; a key only RainCode changed keeps RainCode's text.
"""
import json, subprocess

def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, check=True).stdout

def merge(base, ours, theirs):
    out = {k: v for k, v in ours.items() if k in theirs or k not in base}
    for k, v in theirs.items():
        ours_only = k in ours and ours[k] != v and base.get(k) == v
        if k in ours or k not in base:
            out[k] = ours[k] if ours_only else v
    return out

assert merge({"a": 1, "b": 1, "c": 1, "d": 1}, {"a": 2, "b": 1, "c": 2, "x": 9, "d": 1}, {"a": 1, "b": 3, "c": 4, "y": 8}) == {
    "a": 2, "b": 3, "c": 4, "x": 9, "y": 8}

paths = [p for p in git("diff", "--name-only", "--diff-filter=U").split("\n") if "/i18n/translations/" in p and p.endswith(".json")]
for p in paths:
    base, ours, theirs = (json.loads(git("show", f":{n}:{p}")) for n in (1, 2, 3))
    clash = [k for k in ours if k in theirs and k in base and len({json.dumps(s[k]) for s in (base, ours, theirs)}) == 3]
    with open(p, "w") as f:
        json.dump(merge(base, ours, theirs), f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(p, f"- both sides changed: {[(ours[k], theirs[k]) for k in clash]}" if clash else "ok")
