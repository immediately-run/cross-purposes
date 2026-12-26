// What can be tapped and what is planned, drawn over the city on a plain canvas: sites, routes, links,
// orders, and a tag at the feet of every team. Sizes are in CSS pixels, so that a finger can hit them.
import { ICONS, type IconName } from '../data/icons.ts';
import type { City } from '../sim/city.ts';
import { NEUTRAL, type LinkKind, type UnitKind } from '../sim/types.ts';
import { BALANCE } from '../data/balance.ts';
import type { View } from '../sim/view.ts';
import { FLAT, screenX, screenY, type Camera } from './camera.ts';
import type { Hills } from './hills.ts';
import type { Motion } from './motion.ts';
import { colorOf, shapeOf, type Shape } from './palette.ts';
import { FIGURES_FROM, headroom, type Placed } from './units.ts';

/** Something that just happened, shown on the map for a moment. */
export interface Mark {
  x: number;
  y: number;
  color: string;
  /** Milliseconds, on the clock of `performance.now()`. */
  born: number;
}

export interface Plan {
  kind: LinkKind | 'route';
  points: number[];
  ok: boolean;
}

export interface Drawing {
  view: View;
  motion: Motion;
  hills: Hills;
  placed: Placed[];
  /** Where vans and crews are drawn on the screen, if they are. */
  vans: Map<number, [sx: number, sy: number]>;
  /** What people and vehicles hide of the lines on the ground, as in `Crowd`. */
  covers: number[];
  /** What is selected. */
  team: number;
  worker: number;
  site: number;
  /** Sites to point out: mission targets, or the choices for the next tap. */
  targets: number[];
  choices: number[] | null;
  /** Junctions to choose from while building. */
  start: number;
  plan: Plan | null;
  marks: Mark[];
  /** A place to point at with an arrow. */
  point: { x: number; y: number } | null;
  lines: { orders: Array<{ points: number[]; ride: number[] | null }>; routes: Array<{ points: number[]; mission: boolean; strong: boolean }>; links: Array<{ kind: LinkKind; owner: number; points: number[] }> };
}

const paths = new Map<IconName, Path2D>();
function icon(ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, color: string): void {
  let path = paths.get(name);
  if (!path) paths.set(name, (path = new Path2D(ICONS[name])));
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.restore();
}

export function outline(ctx: CanvasRenderingContext2D, shape: Shape, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (shape === 'circle') ctx.arc(x, y, r, 0, Math.PI * 2);
  else if (shape === 'square') ctx.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.3);
  else {
    const corners = shape === 'diamond' ? 4 : 6;
    const out = shape === 'diamond' ? 1.18 : 1.06;
    for (let i = 0; i < corners; i++) {
      const a = (i / corners) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(a) * r * out, y + Math.sin(a) * r * out);
    }
    ctx.closePath();
  }
}

const RANK: UnitKind[] = ['head', 'truck', 'armour', 'lieutenant', 'agent', 'breachers', 'rifles'];
export const faceOf = (t: { kinds: UnitKind[] }): UnitKind => {
  if (t.kinds.includes('truck')) return 'truck';
  if (t.kinds.includes('head')) return 'head';
  const count = (k: UnitKind) => t.kinds.filter((x) => x === k).length;
  return [...RANK].sort((a, b) => count(b) - count(a) || RANK.indexOf(a) - RANK.indexOf(b))[0];
};

/** Middle of a site's marker on the screen: over the roof, and higher when somebody stands there. */
export function markerAt(cam: Camera, d: Pick<Drawing, 'hills' | 'placed'>, city: City, site: number): [x: number, y: number] {
  const { x, y } = city.sites[site];
  if (cam.zoom < FIGURES_FROM) return [screenX(cam, x), screenY(cam, y, d.hills.at(x, y))];
  const taken = d.placed.some((p) => p.t.inside === site);
  return [screenX(cam, x), screenY(cam, y, d.hills.roofs[site]) - (taken ? headroom(cam) * 1.2 + 20 : 14)];
}

/** Whether a site is drawn as a full marker or only a dot at this zoom. */
export const prominent = (cam: Camera, d: Pick<Drawing, 'view' | 'targets' | 'site' | 'choices'>, site: number): boolean => {
  const s = d.view.sites[site];
  return cam.zoom > 0.3 || d.targets.includes(site) || d.view.intel.some((i) => i.sites.includes(site)) || d.site === site || (s.facility !== null) || (d.choices?.includes(site) ?? false);
};

export function drawOverlay(ctx: CanvasRenderingContext2D, city: City, cam: Camera, d: Drawing, now: number): void {
  const { view } = d;
  const X = (x: number) => screenX(cam, x);
  const Y = (x: number, y: number) => screenY(cam, y, d.hills.at(x, y));
  ctx.clearRect(0, 0, cam.width, cam.height);
  const inView = (x: number, y: number, by = 40) => x > -by && y > -by && x < cam.width + by && y < cam.height + by;
  const trace = (points: number[]) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(X(points[i]), Y(points[i], points[i + 1]));
  };

  // ---- links and routes
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const l of d.lines.links) drawLink(ctx, trace, l.kind, l.points, colorOf(l.owner), cam.zoom, X, Y);
  for (const r of d.lines.routes) {
    trace(r.points);
    ctx.strokeStyle = colorOf(view.me);
    ctx.globalAlpha = r.strong ? 0.95 : 0.4;
    ctx.lineWidth = r.strong || r.mission ? 3 : 2;
    ctx.setLineDash([3, 7]);
    // The dashes run the way the goods go.
    ctx.lineDashOffset = -(now / 60) % 10;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  if (d.plan) {
    if (d.plan.kind === 'route' || !d.plan.ok) {
      trace(d.plan.points);
      ctx.strokeStyle = d.plan.ok ? '#ffffff' : '#ff6b6b';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else drawLink(ctx, trace, d.plan.kind, d.plan.points, '#ffffff', Math.max(cam.zoom, 0.6), X, Y);
  }
  if (d.lines.orders.length > 0) {
    for (const { points, ride } of d.lines.orders) {
      trace(points);
      if (ride) {
        // A ride is a line on a metro map: solid, whatever stands above it.
        ctx.strokeStyle = '#0e0f17';
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      ctx.strokeStyle = ride ? '#ffffff' : 'rgba(255,255,255,.85)';
      ctx.lineWidth = ride ? 4 : 2.5;
      ctx.setLineDash(ride ? [] : [9, 7]);
      ctx.lineDashOffset = -(now / 40) % 16;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const end = d.lines.orders[d.lines.orders.length - 1].points.slice(-2);
    ctx.beginPath();
    ctx.arc(X(end[0]), Y(end[0], end[1]), 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  // These lines are on the ground: whoever stands or drives there is in front of them.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < d.covers.length; i += 5) {
    ctx.beginPath();
    ctx.moveTo(d.covers[i], d.covers[i + 1]);
    ctx.lineTo(d.covers[i + 2], d.covers[i + 3]);
    ctx.lineWidth = d.covers[i + 4];
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  if (d.start >= 0) {
    const at = city.nodes[d.start];
    ctx.beginPath();
    ctx.arc(X(at.x), Y(at.x, at.y), 9, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // ---- bridges
  city.bridgeAt.forEach((at, i) => {
    const [x, y] = [X(at.x), Y(at.x, at.y)];
    if (!inView(x, y)) return;
    const strength = view.bridges[i];
    if (strength < 1) {
      icon(ctx, strength <= 0 ? 'close' : 'cut', x, y, 26, strength <= 0 ? '#ff6b6b' : '#ffd166');
      if (strength > 0) bar(ctx, x, y + 18, 30, strength, '#ffd166');
    }
    if (cam.zoom > 0.22) label(ctx, city.file.bridges[i], x, y - 18, 11, strength <= 0 ? '#ff9a9a' : '#a9adc6');
  });
  if (cam.zoom < 0.9) {
    for (const [name, x, y] of city.file.labels as Array<[string, number, number]>) {
      if (cam.zoom > 0.16 && inView(X(x), Y(x, y))) label(ctx, name, X(x), Y(x, y) - 30, 11, '#8f8ba8');
    }
  }

  // ---- sites
  const near = cam.zoom >= FIGURES_FROM;
  const alarmed = new Map(view.alarms.map((a) => [a.site, a.player]));
  const slots = view.sites.map((s, i) => ({ s, i, def: city.sites[i] })).sort((a, b) => a.def.y - b.def.y);
  for (const { s, i, def } of slots) {
    const [x, y] = markerAt(cam, d, city, i);
    if (!inView(x, y)) continue;
    const mine = s.owner === view.me;
    const color = colorOf(s.owner);
    const target = d.targets.includes(i);
    const choice = d.choices?.includes(i) ?? false;
    ctx.globalAlpha = d.choices && !choice ? 0.3 : s.seen || s.owner === NEUTRAL ? 1 : 0.6;
    if (alarmed.has(i)) {
      const beat = (now / 1100) % 1;
      ctx.beginPath();
      ctx.arc(x, y, 18 + beat * 26, 0, Math.PI * 2);
      ctx.strokeStyle = colorOf(alarmed.get(i)!);
      ctx.globalAlpha = 1 - beat;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (!prominent(cam, d, i)) {
      outline(ctx, shapeOf(s.owner), x, y, s.owner === NEUTRAL ? 3 : 5);
      ctx.fillStyle = s.owner === NEUTRAL ? '#8a87a0' : color;
      ctx.fill();
      ctx.globalAlpha = 1;
      continue;
    }
    const r = s.facility ? 17 : 15;
    if (near && !d.placed.some((p) => p.t.inside === i)) {
      // A pole down to the roof says which building it is.
      ctx.beginPath();
      ctx.moveTo(x, y + r);
      ctx.lineTo(x, screenY(cam, def.y, d.hills.roofs[i]));
      ctx.strokeStyle = s.owner === NEUTRAL ? '#6d6a84' : color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    outline(ctx, shapeOf(s.owner), x, y, r);
    ctx.fillStyle = s.owner === NEUTRAL ? '#1d1f2b' : color;
    ctx.fill();
    ctx.lineWidth = d.site === i ? 3.5 : 1.5;
    ctx.strokeStyle = d.site === i ? '#ffffff' : s.owner === NEUTRAL ? '#6d6a84' : '#0a0b11';
    ctx.stroke();
    icon(ctx, s.facility ?? (def.kind === 'station' ? city.words.icon : def.kind), x, y, 18, s.owner === NEUTRAL ? '#d9d6e8' : '#14101a');
    if (target || choice) {
      outline(ctx, 'circle', x, y, r + 6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = (now / 90) % 9;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // What we know of rivals' plans.
    const plan = view.intel.find((o) => o.sites.includes(i));
    if (plan && !choice) {
      outline(ctx, shapeOf(plan.player), x, y, r + 8);
      ctx.strokeStyle = colorOf(plan.player);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      icon(ctx, 'eye', x + r + 4, y - r - 2, 15, colorOf(plan.player));
    }
    if (s.taking > 0) ring(ctx, x, y, r + 3, s.taking, colorOf(s.taker));
    if (s.tapped) icon(ctx, 'agent', x + r, y + r - 2, 14, colorOf(view.me));
    if (mine && s.queue.length > 0) bar(ctx, x, y + r + 5, 24, 0.5 + 0.5 * Math.sin(now / 300), '#ffffff');
    ctx.globalAlpha = 1;
  }

  // ---- jobs of our crews
  for (const j of view.jobs) {
    const at = city.nodes[j.node];
    const [x, y] = [X(at.x), Y(at.x, at.y)];
    if (!inView(x, y)) continue;
    ring(ctx, x + 14, y - 14, 10, 1 - j.left / j.total, '#ffffff');
    icon(ctx, 'crew', x + 14, y - 14, 13, '#ffffff');
  }

  // ---- vans and crews: figures from near, dots from far
  const ground = (x: number, y: number, r: number, color: string, width: number, dash: number[] = []) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * FLAT, 0, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  for (const w of view.workers) {
    const at = d.motion.at(w.id, now) ?? w;
    const [x, y] = (near && d.vans.get(w.id)) || [X(at.x), Y(at.x, at.y)];
    if (!inView(x, y, 8)) continue;
    if (w.id === d.worker) ground(x, y, 20, '#ffffff', 3);
    if (near) continue;
    outline(ctx, shapeOf(w.owner), x, y, 3.7);
    ctx.fillStyle = '#0a0b11';
    ctx.fill();
    outline(ctx, shapeOf(w.owner), x, y, 2.5);
    ctx.fillStyle = colorOf(w.owner);
    ctx.fill();
  }

  // ---- teams
  const height = near ? headroom(cam) * 0.55 : 0;
  for (const p of d.placed) {
    if (!p.t.fighting) continue;
    // Shots go to the nearest rival.
    let foe: Placed | null = null;
    for (const o of d.placed) {
      if (o.t.owner === p.t.owner || !o.t.fighting) continue;
      if (!foe || (o.sx - p.sx) ** 2 + (o.sy - p.sy) ** 2 < (foe.sx - p.sx) ** 2 + (foe.sy - p.sy) ** 2) foe = o;
    }
    if (!foe) continue;
    for (const shift of near ? [0, 0.23, 0.45, 0.71] : [0]) {
      // Each shot goes from one of them to one of the others.
      const shot = now / 260 + p.t.id * 0.37 + shift;
      const k = shot % 1;
      const one = (feet: number[], by: number) => (Math.floor(Math.floor(shot + shift * 40) * by) % (feet.length / 2)) * 2;
      const [a, b] = [one(p.feet, 7), one(foe.feet, 5)];
      const [x, y] = [p.feet[a], p.feet[a + 1] - height];
      const [dx, dy] = [foe.feet[b] - x, foe.feet[b + 1] - height - y];
      ctx.beginPath();
      ctx.moveTo(x + dx * k, y + dy * k);
      ctx.lineTo(x + dx * Math.min(1, k + 0.18), y + dy * Math.min(1, k + 0.18));
      ctx.strokeStyle = colorOf(p.t.owner);
      ctx.lineWidth = near ? 1.6 : 2.5;
      ctx.stroke();
    }
  }
  for (const { t, sx: x, sy: y, feet, tag: [tx, ty] } of d.placed) {
    const color = colorOf(t.owner);
    const chosen = t.id === d.team;
    const health = t.health.reduce((a, b) => a + b, 0) / t.health.length / 100;
    if (chosen) {
      // How far its leader inspires.
      const lead = t.kinds.includes('head') ? BALANCE.lead.head.range : t.kinds.includes('lieutenant') ? BALANCE.lead.lieutenant.range : 0;
      if (lead > 0) ground(x, y, lead * cam.zoom, 'rgba(255,209,102,.8)', 2, [6, 6]);
      let [cx, cy, r] = [0, 0, near ? 22 : 19];
      for (let i = 0; i < feet.length; i += 2) [cx, cy] = [cx + (feet[i] * 2) / feet.length, cy + (feet[i + 1] * 2) / feet.length];
      for (let i = 0; near && i < feet.length; i += 2) r = Math.max(r, Math.hypot(feet[i] - cx, (feet[i + 1] - cy) / FLAT) + 9);
      ground(cx, cy, r, '#ffffff', 3);
    }
    if (near && t.ride !== 3) {
      tag(ctx, tx, ty, t.kinds.length, health, color, shapeOf(t.owner), t.led, chosen);
      if (t.ride === 1) icon(ctx, 'van', tx + 38, ty, 19, '#ffffff');
      if (t.ride === 2) icon(ctx, faceOf(t), x, y - headroom(cam) - 8, 16, '#ffffff');
      if (t.cargo > 0) icon(ctx, t.cargo === 1 ? 'person' : 'object', x, y - headroom(cam) * 1.25 - 8 - 2 * Math.abs(Math.sin(now / 350)), 18, '#ffffff');
      continue;
    }
    const r = 12;
    outline(ctx, shapeOf(t.owner), x, y, r);
    ctx.fillStyle = '#0e0f17';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();
    icon(ctx, t.ride === 3 ? city.words.icon : faceOf(t), x, y, 14, color);
    if (health < 0.98) bar(ctx, x, y + r + 4, 26, health, health > 0.5 ? '#8fe388' : '#ff6b6b');
    if (t.kinds.length > 1) chip(ctx, x + r - 1, y - r + 1, String(t.kinds.length), color);
    if (t.cargo > 0) {
      chip(ctx, x - r + 1, y - r + 1, '', '#ffffff');
      icon(ctx, t.cargo === 1 ? 'person' : 'object', x - r + 1, y - r + 1, 11, '#14101a');
    }
  }

  // A person or object lying in the street.
  if (view.mission.dropped >= 0) {
    const n = city.nodes[view.mission.dropped];
    icon(ctx, view.mission.kind === 'heist' ? 'object' : 'person', X(n.x), Y(n.x, n.y) - 6 - 3 * Math.abs(Math.sin(now / 300)), 26, '#ffffff');
  }

  if (d.point) {
    const [x, y] = [X(d.point.x), Y(d.point.x, d.point.y) - 44 - 9 * Math.abs(Math.sin(now / 260))];
    ctx.beginPath();
    for (const [dx, dy] of [[-7, -30], [7, -30], [7, -12], [16, -12], [0, 8], [-16, -12], [-7, -12]]) ctx.lineTo(x + dx, y + dy);
    ctx.closePath();
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#0a0b11';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
  }

  for (const m of d.marks) {
    const k = (now - m.born) / 2400;
    if (k < 0 || k > 1) continue;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.arc(X(m.x), Y(m.x, m.y), 8 + ((k * 3) % 1) * 30, 0, Math.PI * 2);
    ctx.strokeStyle = m.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawLink(
  ctx: CanvasRenderingContext2D, trace: (points: number[]) => void, kind: LinkKind, points: number[], color: string, zoom: number,
  X: (x: number) => number, Y: (x: number, y: number) => number,
): void {
  const width = Math.max(2.5, Math.min(9, zoom * 9));
  if (kind === 'block') {
    icon(ctx, 'block', (X(points[0]) + X(points[points.length - 2])) / 2, (Y(points[0], points[1]) + Y(points[points.length - 2], points[points.length - 1])) / 2, 24, color);
    return;
  }
  trace(points);
  ctx.strokeStyle = color;
  if (kind === 'track') {
    ctx.lineWidth = width;
    ctx.setLineDash([2, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1, width / 4);
    ctx.stroke();
  } else if (kind === 'tunnel') {
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = width;
    ctx.setLineDash([width * 1.5, width * 1.5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  } else {
    ctx.globalAlpha = kind === 'express' ? 0.45 : 0.9;
    ctx.lineWidth = width * 1.3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, part: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, Math.min(1, part)));
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();
}

/** At a team's feet: whose it is, how many they are, how they are, and whether a leader is with them. */
function tag(ctx: CanvasRenderingContext2D, x: number, y: number, count: number, health: number, color: string, shape: Shape, led: number, chosen: boolean): void {
  const wide = 52;
  ctx.beginPath();
  ctx.roundRect(x - wide / 2, y - 13, wide, 27, 7);
  ctx.fillStyle = '#0a0b11';
  ctx.fill();
  if (chosen) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  outline(ctx, shape, x - 15, y - 2, 6);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.font = '700 15px "Public Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), x, y - 2);
  if (led > 0) star(ctx, x + 15, y - 2, 7.5, led === 2 ? '#ffd166' : '#d9d6e8');
  ctx.fillStyle = '#33364a';
  ctx.fillRect(x - wide / 2 + 4, y + 7, wide - 8, 4);
  ctx.fillStyle = health > 0.5 ? '#8fe388' : '#ff6b6b';
  ctx.fillRect(x - wide / 2 + 4, y + 7, (wide - 8) * health, 4);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const out = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * out, y + Math.sin(a) * out);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, part: number, color: string): void {
  ctx.fillStyle = '#0a0b11';
  ctx.fillRect(x - width / 2 - 1, y - 1, width + 2, 5);
  ctx.fillStyle = color;
  ctx.fillRect(x - width / 2, y, width * part, 3);
}

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, 7.5, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  if (!text) return;
  ctx.fillStyle = '#14101a';
  ctx.font = '700 11px "Public Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string): void {
  ctx.font = `600 ${size}px "Public Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(10,11,17,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
