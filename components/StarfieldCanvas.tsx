"use client";

import { useEffect, useRef } from "react";

const STAR_COUNT = 600;
const MAX_DEPTH = 1500;
const SPEED = 2.5;
const TRAIL_LENGTH = 4;

interface Star {
  x: number;
  y: number;
  z: number;
  prevZ: number;
  hue: number;
  brightness: number;
}

function createStar(initialZ?: number): Star {
  return {
    x: (Math.random() - 0.5) * 2000,
    y: (Math.random() - 0.5) * 2000,
    z: initialZ ?? Math.random() * MAX_DEPTH,
    prevZ: initialZ ?? Math.random() * MAX_DEPTH,
    hue: Math.random() < 0.3 ? 200 + Math.random() * 20 : 0,
    brightness: 0.6 + Math.random() * 0.4,
  };
}

export function StarfieldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const starsRef = useRef<Star[]>([]);
  const frameRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    starsRef.current = Array.from({ length: STAR_COUNT }, () => createStar());

    let w = 0;
    let h = 0;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = w;
      canvas!.height = h;
    }

    resize();
    window.addEventListener("resize", resize);

    let running = true;

    function draw() {
      if (!running || !ctx) return;

      ctx.fillStyle = "rgba(1, 3, 6, 0.25)";
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const fov = Math.min(w, h) * 0.8;
      const stars = starsRef.current;

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.prevZ = s.z;
        s.z -= SPEED;

        if (s.z <= 0) {
          Object.assign(s, createStar(MAX_DEPTH));
          s.prevZ = s.z;
          continue;
        }

        const sx = (s.x / s.z) * fov + cx;
        const sy = (s.y / s.z) * fov + cy;

        if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) {
          Object.assign(s, createStar(MAX_DEPTH));
          s.prevZ = s.z;
          continue;
        }

        const psx = (s.x / s.prevZ) * fov + cx;
        const psy = (s.y / s.prevZ) * fov + cy;

        const depthRatio = 1 - s.z / MAX_DEPTH;
        const radius = Math.max(0.3, depthRatio * 2.8);
        const alpha = depthRatio * s.brightness;

        if (s.hue > 0) {
          const sat = 60 + depthRatio * 30;
          const lum = 70 + depthRatio * 25;
          ctx.strokeStyle = `hsla(${s.hue}, ${sat}%, ${lum}%, ${alpha * 0.6})`;
        } else {
          ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.6})`;
        }

        ctx.lineWidth = radius * 0.8;
        ctx.beginPath();
        ctx.moveTo(psx, psy);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        if (s.hue > 0) {
          const sat = 50 + depthRatio * 40;
          const lum = 80 + depthRatio * 15;
          ctx.fillStyle = `hsla(${s.hue}, ${sat}%, ${lum}%, ${alpha})`;
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
        }

        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();

        if (depthRatio > 0.7) {
          ctx.beginPath();
          ctx.arc(sx, sy, radius * 2.5, 0, Math.PI * 2);
          const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius * 2.5);
          if (s.hue > 0) {
            glow.addColorStop(0, `hsla(${s.hue}, 80%, 90%, ${alpha * 0.3})`);
          } else {
            glow.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.3})`);
          }
          glow.addColorStop(1, "transparent");
          ctx.fillStyle = glow;
          ctx.fill();
        }
      }

      frameRef.current = requestAnimationFrame(draw);
    }

    frameRef.current = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: 0,
        pointerEvents: "none",
      }}
    />
  );
}
