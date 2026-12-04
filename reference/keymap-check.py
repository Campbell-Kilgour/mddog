"""Check that every test named in docs/behavior.md's tables ran and passed.

Usage: python3 keymap-check.py  (runs `cargo test --release` from the repo root)

On Windows some named tests aren't built: the pty tests in tests/help.rs, and the ones that need Unix signals, job
control or symlinks. There a name that isn't a test on this platform is listed as skipped instead of failed. macOS
and Linux build every named test, so there a skipped name is a failure, which also catches a misspelled one.
"""
import os
import re
import subprocess
import sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
section = open(os.path.join(root, "docs", "behavior.md"), encoding="utf-8").read()
rows = [l for l in section.splitlines() if l.startswith("| ") and not l.startswith("| #") and not l.startswith("|---")]


def cargo(*args):
    return subprocess.run(["cargo", "test", "--release", *args], cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


out = cargo()
passed = set(re.findall(r"^test (?:\S+::)*(\w+) \.\.\. ok$", out, re.M))
here = None
if sys.platform == "win32":
    here = set(re.findall(r"^(?:\S+::)*(\w+): test$", cargo("--", "--list"), re.M))
missing = []
skipped = []
checked = 0
for r in rows:
    cell = r.rstrip("|").split("|")[-1]
    names = re.findall(r"`([a-z]\w*)`", cell)
    checked += len(names)
    for n in names:
        if n in passed:
            continue
        row = r.split("|")[1].strip()
        if here is not None and n not in here:
            skipped.append((row, n))
        else:
            missing.append((row, n))
print(f"{len(rows)} rows, {checked} test names checked")
if skipped:
    print(f"{len(skipped)} named tests aren't built on this platform: " + ", ".join(sorted({n for _, n in skipped})))
for row, n in missing:
    print(f"row {row}: {n} did not pass")
sys.exit(1 if missing else 0)
