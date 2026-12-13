import { useEffect, useRef } from "react";
import type { BandToken } from "../bands";

/**
 * Confirmation particles: a small puff of pegs thrown out from where a state change was confirmed
 * (a value landing in its box, a correct prediction). They mark cause and effect and then get out of
 * the way: ≤600ms, no loops, nothing on idle screens. Under `prefers-reduced-motion` no particle is
 * drawn; the board's own `gb-snap` settle remains the confirmation.
 *
 * Mount one <ParticleLayer /> per screen; any board or page calls `burst()` / `burstFrom()`.
 */

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  color: string;
}

export interface BurstOptions {
  /** Band colours the pegs take, cycled. */
  colors?: BandToken[];
  /** Number of pegs (default 14: a correct prediction; 6 is a value landing). */
  count?: number;
  /** Launch speed in px/s (default 260). */
  speed?: number;
}

/** Throw `count` pegs out from (x, y), evenly around the circle with a little jitter (pure, for tests). */
export function spawn(x: number, y: number, count: number, colors: string[], speed = 260, rand: () => number = Math.random): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const v = speed * (0.6 + rand() * 0.6);
    out.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.25,
      r: 2.2 + rand() * 1.6,
      age: 0,
      life: 0.42 + rand() * 0.16,
      color: colors[i % colors.length]!,
    });
  }
  return out;
}

/** Advance every peg by dt seconds: strong drag (they settle, not fly), a little gravity, retire the old. */
export function advance(ps: Particle[], dt: number): Particle[] {
  const drag = Math.exp(-6 * dt);
  const out: Particle[] = [];
  for (const p of ps) {
    const age = p.age + dt;
    if (age >= p.life) continue;
    out.push({ ...p, age, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vx: p.vx * drag, vy: p.vy * drag + 420 * dt });
  }
  return out;
}

type Emit = (x: number, y: number, opts: BurstOptions) => void;
const listeners = new Set<Emit>();

function reducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Burst at a viewport point (client coordinates). */
export function burst(x: number, y: number, opts: BurstOptions = {}) {
  if (reducedMotion()) return;
  for (const l of listeners) l(x, y, opts);
}

/** Burst from the centre of an element (a board shape, the chosen answer). */
export function burstFrom(el: Element | null | undefined, opts: BurstOptions = {}) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return;
  burst(r.left + r.width / 2, r.top + r.height / 2, opts);
}

export function ParticleLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    let ps: Particle[] = [];
    let raf = 0;
    let last = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(window.innerWidth * dpr);
      el.height = Math.round(window.innerHeight * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ps = advance(ps, dt);
      g.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const p of ps) {
        const k = 1 - p.age / p.life;
        g.globalAlpha = Math.min(1, k * 1.6);
        g.fillStyle = p.color;
        g.beginPath();
        g.arc(p.x, p.y, p.r * (0.6 + 0.4 * k), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      raf = ps.length > 0 ? requestAnimationFrame(frame) : 0;
    };

    const emit: Emit = (x, y, opts) => {
      // Band colours are theme-aware CSS variables: read them from the live surface.
      const style = getComputedStyle(el);
      const colors = (opts.colors ?? ["emerald"]).map((t) => style.getPropertyValue(`--color-band-${t}`).trim() || "#2f9e77");
      ps = ps.concat(spawn(x, y, opts.count ?? 14, colors, opts.speed));
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    listeners.add(emit);
    return () => {
      listeners.delete(emit);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
}
