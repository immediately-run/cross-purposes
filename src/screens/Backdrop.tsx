import { useEffect, useRef } from 'react';
import { cityOf, hillsOf } from '../data/city.ts';
import { createCamera, keepInside } from '../render/camera.ts';
import { createScene } from '../render/scene.ts';

/** The city behind the start screen, drifting slowly past, some of it already taken. */
export default function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const city = cityOf('budapest');
    const scene = createScene(el, city, hillsOf('budapest'));
    if (!scene) return;
    const cam = { ...createCamera(city), x: 2300, y: 1500, zoom: 0.42 };
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const corners = [[1400, 900], [3300, 900], [2500, 2700], [4100, 2300]];
    const owners = city.sites.map((s) => corners.findIndex(([x, y]) => Math.hypot(s.x - x, s.y - y) < 620));
    scene.paint(owners, owners.map(() => false));
    const resize = () => {
      const { width, height } = el.getBoundingClientRect();
      Object.assign(cam, { width, height });
      scene.resize(width, height, Math.min(2, window.devicePixelRatio || 1));
    };
    resize();
    window.addEventListener('resize', resize);
    let request = 0;
    let last = 0;
    const frame = (now: number) => {
      request = requestAnimationFrame(frame);
      if (now - last < 33) return;
      last = now;
      if (!calm) {
        cam.x = 2500 + Math.sin(now / 47_000) * 900;
        cam.y = 1650 + Math.sin(now / 31_000) * 500;
      }
      keepInside(cam, city);
      scene.draw(cam, null);
    };
    request = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener('resize', resize);
      scene.dispose();
    };
  }, []);
  return <canvas ref={canvas} className="backdrop" aria-hidden="true" />;
}
