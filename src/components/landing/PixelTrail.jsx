import { useEffect, useRef } from "react";

const CELL = 14; // px, square size including a 2 px gap
const FADE = 0.025; // brightness lost per frame (~0.7 s to fade out)

/**
 * Decorative: small brand-coloured squares light up under the pointer and fade out.
 * Listens on its parent; draws only while something is lit; off for touch and reduced motion.
 */
export const PixelTrail = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas.parentElement;
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    const lit = new Map(); // "col,row" → brightness 0..1
    let frame = 0;
    let color = "";
    let last = null; // previous cell, so fast moves still leave a continuous trail

    const resize = () => {
      const dpr = devicePixelRatio || 1;
      canvas.width = host.clientWidth * dpr;
      canvas.height = host.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      color = getComputedStyle(host).getPropertyValue("--brand").trim() || "#2563eb";
    };

    const draw = () => {
      ctx.clearRect(0, 0, host.clientWidth, host.clientHeight);
      ctx.fillStyle = color;
      for (const [key, value] of lit) {
        const [col, row] = key.split(",");
        ctx.globalAlpha = value * 0.7;
        ctx.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2);
        const next = value - FADE;
        if (next <= 0) lit.delete(key);
        else lit.set(key, next);
      }
      frame = lit.size ? requestAnimationFrame(draw) : 0;
    };

    const onMove = (event) => {
      const box = host.getBoundingClientRect();
      const col = Math.floor((event.clientX - box.left) / CELL);
      const row = Math.floor((event.clientY - box.top) / CELL);
      const steps = last ? Math.min(30, Math.max(Math.abs(col - last[0]), Math.abs(row - last[1]))) : 0;
      for (let i = 0; i <= steps; i++) {
        const c = Math.round(last ? last[0] + ((col - last[0]) * i) / (steps || 1) : col);
        const r = Math.round(last ? last[1] + ((row - last[1]) * i) / (steps || 1) : row);
        // The cell under the pointer plus a random neighbour or two, so the trail looks scattered.
        lit.set(`${c},${r}`, 1);
        for (let j = 0; j < 2; j++) {
          const key = `${c + Math.round((Math.random() - 0.5) * 4)},${r + Math.round((Math.random() - 0.5) * 4)}`;
          lit.set(key, Math.max(lit.get(key) ?? 0, 0.25 + Math.random() * 0.5));
        }
      }
      last = [col, row];
      if (!frame) frame = requestAnimationFrame(draw);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    const onLeave = () => (last = null);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    return () => {
      host.removeEventListener("pointerleave", onLeave);
      observer.disconnect();
      host.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden='true' className='pointer-events-none absolute inset-0 -z-10 h-full w-full' />;
};
