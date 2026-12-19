# Plots one probe run: chest trace with key marks, one panel per phase.
import csv, sys, os, glob
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
run = sys.argv[1] if len(sys.argv) > 1 else sorted(glob.glob(os.path.join(os.path.dirname(__file__), "runs", "2026-*")))[-1]
ev = list(csv.DictReader(open(os.path.join(run, "events.csv"), encoding="utf-8-sig")))
sm = [r for r in csv.DictReader(open(os.path.join(run, "samples.csv"), encoding="utf-8-sig")) if r["kind"] == "upper"]
t0 = int(next(e for e in ev if e["type"] == "session_start")["recv_ms"])
T = lambda ms: (int(ms) - t0) / 1000
ph = [(e["a"], T(e["recv_ms"])) for e in ev if e["type"] == "phase"]
stop = T(next(e for e in ev if e["type"] == "session_stop")["recv_ms"])
ph = [(n, a, ph[i + 1][1] if i + 1 < len(ph) else stop) for i, (n, a) in enumerate(ph)]
ts = [T(r["recv_ms"]) for r in sm]; vs = [float(r["value"]) for r in sm]; st = [r["stable"] == "1" for r in sm]
def spans(key):
    out, op = [], None
    for e in ev:
        if e["a"] != key: continue
        if e["type"] == "key_down": op = T(e["recv_ms"])
        if e["type"] == "key_up" and op is not None: out.append((op, T(e["recv_ms"]))); op = None
    return out
bad = []; cur = None
for e in ev:
    if e["type"] != "validation": continue
    t = T(e["recv_ms"]); ok = e["a"] == "0"
    if not ok and cur is None: cur = t
    if ok and cur is not None: bad.append((cur, t)); cur = None
show = [p for p in ph if p[0] != "framing"]
fig, axes = plt.subplots(len(show), 1, figsize=(16, 3.2 * len(show)))
for ax, (name, a, b) in zip(axes, show):
    for s, e in spans("Space"): ax.axvspan(s, e, color="#9be3a8", alpha=.6, lw=0)
    for s, e in spans("C"): ax.axvspan(s, e, color="#f2a7a0", alpha=.6, lw=0)
    for s, e in bad: ax.axvspan(s, e, ymin=0, ymax=.06, color="#d33", lw=0)
    for e in ev:
        if e["type"] == "key_down" and e["a"] == "R": ax.axvline(T(e["recv_ms"]), color="#a050d0", lw=2)
    xs = [(t, v, s) for t, v, s in zip(ts, vs, st) if a - 1 <= t <= b + 1]
    ax.plot([x[0] for x in xs], [x[1] for x in xs], color="#1f5fbf", lw=1.2)
    ax.set_xlim(a, b); ax.set_title(f"{name}  ({a:.0f}-{b:.0f} s)  green=Space(inhale)  red=C(cover)  purple=R  red bar=SDK not OK", fontsize=10, loc="left")
plt.tight_layout(); out = os.path.join(run, "trace.png"); plt.savefig(out, dpi=80); print(out)
