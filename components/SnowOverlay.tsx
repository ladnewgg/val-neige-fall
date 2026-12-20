"use client";

import { useEffect, useRef } from "react";

interface Flake {
  x: number;
  y: number;
  r: number;
  v: number;
  phase: number;
}

/** Flocons animés au-dessus de la carte, proportionnels à la chute de l'heure courante. */
export default function SnowOverlay({ intensity, windKmh, windDirDeg }: { intensity: number; windKmh: number; windDirDeg: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const params = useRef({ intensity, windKmh, windDirDeg });
  useEffect(() => {
    params.current = { intensity, windKmh, windDirDeg };
  }, [intensity, windKmh, windDirDeg]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let flakes: Flake[] = [];
    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    let last = performance.now();
    let drawn = false;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { intensity: I, windKmh, windDirDeg } = params.current;
      const target = Math.round(Math.min(1, I / 2.5) * (w * h) / 2200);
      while (flakes.length < target) {
        flakes.push({ x: Math.random() * w, y: -10 - Math.random() * h * 0.3, r: 0.8 + Math.random() * 2.2, v: 30 + Math.random() * 50, phase: Math.random() * 6.28 });
      }
      if (flakes.length > target) flakes = flakes.slice(0, Math.max(target, flakes.length - 3));
      // Vent « venant de » windDirDeg : dérive horizontale vers l'opposé (vue grossière).
      const drift = -Math.sin((windDirDeg * Math.PI) / 180) * windKmh * 1.6;
      if (flakes.length === 0 && target === 0) {
        if (drawn) ctx.clearRect(0, 0, w, h);
        drawn = false;
        raf = requestAnimationFrame(tick);
        return;
      }
      drawn = true;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.shadowColor = "rgba(15,23,42,0.25)";
      ctx.shadowBlur = 2;
      for (const f of flakes) {
        f.phase += dt * 1.5;
        f.y += f.v * dt * (0.6 + f.r / 3);
        f.x += (drift * (0.5 + f.r / 4) + Math.sin(f.phase) * 12) * dt;
        if (f.y > h + 5) {
          f.y = -5;
          f.x = Math.random() * w;
        }
        if (f.x > w + 5) f.x = -5;
        if (f.x < -5) f.x = w + 5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}
