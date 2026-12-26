import { useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import { groundX, groundY } from '../render/camera.ts';
import { colorOf } from '../render/palette.ts';
import type { Stage } from '../render/stage.ts';
import { unpack, type City } from '../sim/city.ts';
import type { View } from '../sim/view.ts';

const WIDTH = 104;

interface Props {
  city: City;
  view: View;
  stage: RefObject<Stage | null>;
  targets: number[];
}

/** The whole city at a glance. Tap or drag to look somewhere else. */
export default function Minimap({ city, view, stage, targets }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = Math.round((WIDTH * city.height) / city.width);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const k = WIDTH / city.width;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, WIDTH, height);
    ctx.fillStyle = '#22344d';
    ctx.strokeStyle = '#22344d';
    ctx.lineWidth = 1.5;
    for (const [ring] of city.file.water) {
      const points = unpack(ring);
      ctx.beginPath();
      for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i] * k, points[i + 1] * k);
      ctx.closePath();
      ctx.fill();
      // A stream is thinner than a pixel at this size.
      ctx.stroke();
    }
    view.sites.forEach((s, i) => {
      if (s.owner < 0) return;
      ctx.fillStyle = colorOf(s.owner);
      const size = s.facility === 'hq' ? 5 : 3;
      ctx.fillRect(city.sites[i].x * k - size / 2, city.sites[i].y * k - size / 2, size, size);
    });
    for (const t of view.teams) {
      if (t.owner < 0) continue;
      ctx.beginPath();
      ctx.arc(t.x * k, t.y * k, 2, 0, Math.PI * 2);
      ctx.fillStyle = t.owner === view.me ? '#ffffff' : colorOf(t.owner);
      ctx.fill();
    }
    ctx.lineWidth = 1.2;
    for (const [list, color] of [[targets, '#ffffff'], [view.alarms.map((a) => a.site), '#ff8080']] as const) {
      ctx.strokeStyle = color;
      for (const s of list) {
        ctx.beginPath();
        ctx.arc(city.sites[s].x * k, city.sites[s].y * k, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const cam = stage.current?.cam;
    if (!cam) return;
    const [left, top] = [groundX(cam, 0) * k, groundY(cam, cam.top) * k];
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, groundX(cam, cam.width - cam.right) * k - left, groundY(cam, cam.height - cam.bottom) * k - top);
  });

  const look = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.type === 'pointermove' && e.buttons === 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    stage.current?.look(((e.clientX - box.left) / box.width) * city.width, ((e.clientY - box.top) / box.height) * city.height, undefined, e.type === 'pointermove');
  };

  return (
    <canvas
      ref={canvas}
      className="minimap"
      width={WIDTH * 2}
      height={height * 2}
      style={{ width: WIDTH, height }}
      role="img"
      aria-label="Map of the whole city"
      onPointerDown={look}
      onPointerMove={look}
    />
  );
}
