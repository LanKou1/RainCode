// Ported from TenonHarness (src/renderer/src/DotField.tsx + the home screen in Chat.tsx).
// Shown where T3 draws an empty thread: the breathing dot field, one question, and T3's own composer below.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { dotsSendStarted, inkColor, SIGNAL } from "./sendMotion";

const SPACING = 20;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EDITOR = '[data-testid="composer-editor"]';

type Pulse = {
  at: number;
  speed: number;
  width: number;
  amp: number;
  life: number;
  hot?: boolean;
  x?: number;
  y?: number;
};

// The first send: a few violet drops land at random spots and the field clears outward from each,
// the TenonHarness way (each dot swells, flashes violet, gone), slow start then faster.
const FALL_MS = 420,
  DROPS = 4,
  POP = 0.06,
  SCATTER_MS = 3200;

/** A breathing dot grid over the whole conversation area. It leans toward the composer while
 *  you're in it and ripples as you type. Canvas because it is thousands of dots. It stays up past
 *  `active` going false only to clear from a send, then unmounts, so nothing repaints after. */
export function TenonDotField({ active }: { active: boolean }) {
  const [clearFrom, setClearFrom] = useState<DOMRect | null>(null);
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    setClearFrom(active ? null : dotsSendStarted());
  }
  return active || clearFrom ? (
    <DotCanvas clearFrom={active ? null : clearFrom} onCleared={() => setClearFrom(null)} />
  ) : null;
}

function DotCanvas({ clearFrom, onCleared }: { clearFrom: DOMRect | null; onCleared: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const sending = useRef<{ box: DOMRect; done: () => void } | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the send to the running canvas loop
  useLayoutEffect(() => {
    sending.current = clearFrom ? { box: clearFrom, done: onCleared } : null;
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- runs the canvas loop and the document focus/typing listeners while mounted
  useEffect(() => {
    const l = {
      focused: false,
      focusAmt: 0,
      pulses: [] as Pulse[],
      reduce: reduced(),
      drops: [] as { at: number; x: number; y0: number; y1: number }[],
      lands: [] as { x: number; y: number; at: number }[],
      sent: false,
    };
    const pulse = (p: Omit<Pulse, "at">) => {
      if (!l.reduce) l.pulses.push({ at: performance.now(), ...p });
    };
    const inEditor = (e: Event) => e.target instanceof Element && !!e.target.closest(EDITOR);
    const onIn = (e: FocusEvent) => {
      if (inEditor(e) && !l.focused) pulse({ speed: 760, width: 46, amp: 1, life: 1.5 });
      if (inEditor(e)) l.focused = true;
    };
    const onOut = (e: FocusEvent) => {
      if (inEditor(e)) l.focused = false;
    };
    const onType = (e: Event) => {
      if (inEditor(e)) pulse({ speed: 520, width: 16, amp: 0.7, life: 0.9, hot: true });
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    document.addEventListener("input", onType, true);

    const t0 = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      const c = cv.current;
      if (!c) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const box = c.getBoundingClientRect();
      const W = box.width,
        H = box.height,
        dpr = devicePixelRatio || 1;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      const g = c.getContext("2d")!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const ink = inkColor();

      const t = l.reduce ? 0 : (now - t0) / 1000;
      const fade = Math.min(1, (now - t0) / 900);
      l.focusAmt += ((l.focused ? 1 : 0) - l.focusAmt) * 0.06;
      l.pulses = l.pulses.filter((p) => now - p.at < p.life * 1000);
      const cols = Math.ceil(W / SPACING) + 1,
        rows = Math.ceil(H / SPACING) + 1;
      const ox = (W - (cols - 1) * SPACING) / 2,
        oy = (H - (rows - 1) * SPACING) / 2;

      const send = sending.current;
      if (send && !l.sent) {
        l.sent = true;
        const fb = {
          l: send.box.left - box.left,
          t: send.box.top - box.top,
          r: send.box.right - box.left,
          b: send.box.bottom - box.top,
        };
        for (let n = 0, tries = 0; n < DROPS && tries < 200; tries++) {
          const gx = ox + Math.round((W * (0.08 + 0.84 * Math.random()) - ox) / SPACING) * SPACING;
          const gy = oy + Math.round((H * (0.12 + 0.76 * Math.random()) - oy) / SPACING) * SPACING;
          const nearBox = gx > fb.l - 40 && gx < fb.r + 40 && gy > fb.t - 40 && gy < fb.b + 40;
          const nearOther = l.drops.some(
            (d) => Math.hypot(d.x - gx, d.y1 - gy) < Math.min(W, H) * 0.28,
          );
          if (nearBox || nearOther) continue;
          const fall = 90 + Math.random() * 70;
          l.drops.push({ at: now + n * (110 + Math.random() * 120), x: gx, y0: gy - fall, y1: gy });
          n++;
        }
      }
      for (const d of l.drops)
        if (now - d.at >= FALL_MS) {
          pulse({ x: d.x, y: d.y1, speed: 210, width: 7, amp: 0.95, life: 1.5, hot: true });
          l.lands.push({ x: d.x, y: d.y1, at: now });
        }
      l.drops = l.drops.filter((d) => now - d.at < FALL_MS);
      if (send && l.sent && !l.drops.length && l.lands.every((s) => now - s.at > SCATTER_MS)) {
        g.clearRect(0, 0, W, H);
        send.done();
        return;
      }
      const maxD = Math.hypot(W, H) * 0.7;
      const Ps = l.lands.map((s) => ({
        s,
        P: 1.2 * Math.min(1, (now - s.at) / SCATTER_MS) ** 2.2,
      }));

      const rel = (el: Element) => {
        const a = el.getBoundingClientRect();
        return {
          l: a.left - box.left,
          t: a.top - box.top,
          r: a.right - box.left,
          b: a.bottom - box.top,
        };
      };
      let fx = W / 2,
        fy = H / 2;
      const composer = document.querySelector("[data-chat-composer-form]");
      if (composer) {
        const r = rel(composer);
        fx = (r.l + r.r) / 2;
        fy = (r.t + r.b) / 2;
      }

      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const x = ox + i * SPACING,
            y = oy + j * SPACING;
          // slow drifting interference, so the field breathes in patches
          let v =
            Math.sin(x * 0.011 + t * 0.55) * Math.sin(y * 0.014 - t * 0.4) +
            0.7 * Math.sin((x - y) * 0.006 + t * 0.75) +
            0.5 * Math.sin(Math.hypot(x - W * 0.3, y - H * 0.75) * 0.012 - t * 0.9);
          v = Math.min(1, Math.max(0, (v / 2.2) * 0.5 + 0.5));
          v = v * v * (3 - 2 * v);
          let a = 0.05 + 0.4 * v,
            r = 0.6 + 1.5 * v,
            hot = 0;
          const df = Math.hypot(x - fx, y - fy);
          if (l.focusAmt > 0.01) {
            const k = Math.max(0, 1 - df / 460) * l.focusAmt;
            a += 0.22 * k;
            r += 0.5 * k;
          }
          for (const p of l.pulses) {
            const dist = p.x == null ? df : Math.hypot(x - p.x, y - p.y!);
            const age = (now - p.at) / 1000,
              d = dist - age * p.speed;
            const w = Math.exp(-(d * d) / (2 * p.width * p.width)) * p.amp * (1 - age / p.life);
            a += 0.55 * w;
            r += 1.4 * w;
            if (p.hot) hot = Math.max(hot, w);
          }
          if (Ps.length) {
            // TenonHarness's per-dot moment, measured from the nearest landing instead of the screen centre
            const rnd = Math.abs((Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1);
            const n =
              0.5 +
              0.25 * Math.sin(x * 0.009 + 1.7) * Math.sin(y * 0.011 + 0.4) +
              0.25 * Math.sin((x + 2 * y) * 0.005 + 2.3);
            let gone = false,
              pop = -1;
            for (const { s, P } of Ps) {
              const thr =
                0.02 + (0.6 * Math.hypot(x - s.x, y - s.y)) / maxD + 0.22 * n + 0.18 * rnd;
              if (P >= thr) {
                gone = true;
                break;
              }
              if (P > thr - POP) pop = Math.max(pop, 1 - (thr - P) / POP);
            }
            if (gone) continue;
            if (pop >= 0) {
              const k = 1 - pop;
              r = r * k + 6.4 * (1 - k) * k;
              a = Math.max(a, 0.9) * Math.min(1, k * 3);
              hot = 1;
            }
          }
          a *= fade;
          if (a < 0.01 || r < 0.2) continue;
          g.globalAlpha = Math.min(1, a);
          g.fillStyle = hot > 0.55 ? SIGNAL : ink;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
        }
      // the falling drop: gravity ease-in, stretches a little as it speeds up
      for (const d of l.drops) {
        if (now < d.at) continue;
        const k = Math.min(1, (now - d.at) / FALL_MS),
          e = k * k;
        g.globalAlpha = Math.min(1, k * 5);
        g.fillStyle = SIGNAL;
        g.shadowColor = SIGNAL;
        g.shadowBlur = 8;
        g.beginPath();
        g.ellipse(d.x, d.y0 + (d.y1 - d.y0) * e, 2.6, 2.6 * (1 + 1.6 * e), 0, 0, Math.PI * 2);
        g.fill();
        g.shadowBlur = 0;
      }
      g.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
      document.removeEventListener("input", onType, true);
    };
  }, []);

  return (
    <canvas ref={cv} aria-hidden className="pointer-events-none absolute inset-0 z-0 size-full" />
  );
}
