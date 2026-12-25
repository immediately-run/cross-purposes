// Everything that moves or can be tapped, drawn over the city on a plain canvas: sites, teams, vans,
// routes, links and orders. Sizes are in CSS pixels, so a marker is as big as a finger needs it.
import { ICONS, type IconName } from '../data/icons.ts';
import type { City } from '../sim/city.ts';
import { NEUTRAL, type LinkKind, type UnitKind } from '../sim/types.ts';
import type { TeamView, View } from '../sim/view.ts';
import { screenX, screenY, type Camera } from './camera.ts';
import type { Motion } from './motion.ts';
import { colorOf, shapeOf, type Shape } from './palette.ts';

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
  /** What is selected. */
  team: number;
  site: number;
  /** Sites to point out: mission targets, or the choices for the next tap. */
  targets: number[];
  choices: number[] | null;
  /** Junctions to choose from while building. */
  start: number;
  plan: Plan | null;
  marks: Mark[];
  lines: { orders: number[]; routes: Array<{ points: number[]; mission: boolean; strong: boolean }>; links: Array<{ kind: LinkKind; owner: number; points: number[] }> };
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
  if (t.kinds.includes('head')) return 'head';
  const count = (k: UnitKind) => t.kinds.filter((x) => x === k).length;
  return [...RANK].sort((a, b) => count(b) - count(a) || RANK.indexOf(a) - RANK.indexOf(b))[0];
};

/** Where on the screen each team's badge goes. Teams at the same place stand side by side. */
export function badges(cam: Camera, d: Pick<Drawing, 'view' | 'motion'>, now: number): Array<{ t: TeamView; x: number; y: number }> {
  const placed: Array<{ t: TeamView; x: number; y: number }> = [];
  const order = [...d.view.teams].sort((a, b) => a.id - b.id);
  for (const t of order) {
    const at = d.motion.at(t.id, now) ?? t;
    let x = screenX(cam, at.x);
    const y = screenY(cam, at.y) - (t.inside >= 0 ? (cam.zoom < 0.3 ? 20 : 38) : 0);
    if (x < -60 || y < -60 || x > cam.width + 60 || y > cam.height + 60) continue;
    for (let i = 0; i < 8 && placed.some((p) => Math.abs(p.x - x) < 30 && Math.abs(p.y - y) < 30); i++) x += 32;
    placed.push({ t, x, y });
  }
  return placed;
}

/** Whether a site is drawn as a full marker or only a dot at this zoom. */
export const prominent = (cam: Camera, d: Pick<Drawing, 'view' | 'targets' | 'site' | 'choices'>, site: number): boolean => {
  const s = d.view.sites[site];
  return cam.zoom > 0.3 || d.targets.includes(site) || d.site === site || (s.facility !== null) || (d.choices?.includes(site) ?? false);
};

export function drawOverlay(ctx: CanvasRenderingContext2D, city: City, cam: Camera, d: Drawing, now: number): void {
  const { view } = d;
  const X = (x: number) => screenX(cam, x);
  const Y = (y: number) => screenY(cam, y);
  ctx.clearRect(0, 0, cam.width, cam.height);
  const inView = (x: number, y: number, by = 40) => x > -by && y > -by && x < cam.width + by && y < cam.height + by;
  const trace = (points: number[]) => {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(X(points[i]), Y(points[i + 1]));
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
  if (d.lines.orders.length > 2) {
    trace(d.lines.orders);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -(now / 40) % 16;
    ctx.stroke();
    ctx.setLineDash([]);
    const end = d.lines.orders.slice(-2);
    ctx.beginPath();
    ctx.arc(X(end[0]), Y(end[1]), 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  if (d.start >= 0) {
    const at = city.nodes[d.start];
    ctx.beginPath();
    ctx.arc(X(at.x), Y(at.y), 9, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // ---- bridges
  city.bridgeAt.forEach((at, i) => {
    const [x, y] = [X(at.x), Y(at.y)];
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
      if (cam.zoom > 0.16 && inView(X(x), Y(y))) label(ctx, name, X(x), Y(y) - 30, 11, '#8f8ba8');
    }
  }

  // ---- sites
  const alarmed = new Map(view.alarms.map((a) => [a.site, a.player]));
  const slots = view.sites.map((s, i) => ({ s, i, def: city.sites[i] })).sort((a, b) => a.def.y - b.def.y);
  for (const { s, i, def } of slots) {
    const [x, y] = [X(def.x), Y(def.y)];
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
    outline(ctx, shapeOf(s.owner), x, y, r);
    ctx.fillStyle = s.owner === NEUTRAL ? '#1d1f2b' : color;
    ctx.fill();
    ctx.lineWidth = d.site === i ? 3.5 : 1.5;
    ctx.strokeStyle = d.site === i ? '#ffffff' : s.owner === NEUTRAL ? '#6d6a84' : '#0a0b11';
    ctx.stroke();
    icon(ctx, s.facility ?? def.kind, x, y, 18, s.owner === NEUTRAL ? '#d9d6e8' : '#14101a');
    if (target || choice) {
      outline(ctx, 'circle', x, y, r + 6);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = (now / 90) % 9;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (s.taking > 0) ring(ctx, x, y, r + 3, s.taking, colorOf(s.taker));
    if (s.tapped) icon(ctx, 'agent', x + r, y + r - 2, 14, colorOf(view.me));
    if (mine && s.queue.length > 0) bar(ctx, x, y + r + 5, 24, 0.5 + 0.5 * Math.sin(now / 300), '#ffffff');
    ctx.globalAlpha = 1;
  }

  // ---- jobs of our crews
  for (const j of view.jobs) {
    const at = city.nodes[j.node];
    const [x, y] = [X(at.x), Y(at.y)];
    if (!inView(x, y)) continue;
    ring(ctx, x + 14, y - 14, 10, 1 - j.left / j.total, '#ffffff');
    icon(ctx, 'crew', x + 14, y - 14, 13, '#ffffff');
  }

  // ---- vans and crews
  const small = cam.zoom < 0.3;
  for (const w of view.workers) {
    const at = d.motion.at(w.id, now) ?? w;
    const [x, y] = [X(at.x), Y(at.y)];
    if (!inView(x, y, 8)) continue;
    const r = small ? 2.5 : 5;
    outline(ctx, shapeOf(w.owner), x, y, r + 1.2);
    ctx.fillStyle = '#0a0b11';
    ctx.fill();
    outline(ctx, shapeOf(w.owner), x, y, r);
    ctx.fillStyle = colorOf(w.owner);
    ctx.fill();
    if (small) continue;
    ctx.fillStyle = '#0a0b11';
    if (w.kind === 'crew') {
      ctx.fillRect(x - 2.500, y - 0.800, 5, 1.600);
      ctx.fillRect(x - 0.800, y - 2.500, 1.600, 5);
    } else if (w.load === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 2.200, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- teams
  const at = badges(cam, d, now);
  for (const { t, x, y } of at) {
    if (!t.fighting) continue;
    // Shots go to the nearest rival badge.
    let foe: (typeof at)[number] | null = null;
    for (const o of at) {
      if (o.t.owner === t.owner || !o.t.fighting) continue;
      if (!foe || (o.x - x) ** 2 + (o.y - y) ** 2 < (foe.x - x) ** 2 + (foe.y - y) ** 2) foe = o;
    }
    if (!foe) continue;
    const k = (now / 260 + t.id * 0.37) % 1;
    ctx.beginPath();
    ctx.moveTo(x + (foe.x - x) * k, y + (foe.y - y) * k);
    ctx.lineTo(x + (foe.x - x) * Math.min(1, k + 0.18), y + (foe.y - y) * Math.min(1, k + 0.18));
    ctx.strokeStyle = colorOf(t.owner);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  for (const { t, x, y } of at) {
    const r = small ? 12 : 15;
    const mine = t.owner === view.me;
    if (t.id === d.team) {
      ctx.beginPath();
      ctx.arc(x, y, r + 7, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    outline(ctx, shapeOf(t.owner), x, y, r);
    ctx.fillStyle = '#0e0f17';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = colorOf(t.owner);
    ctx.stroke();
    icon(ctx, faceOf(t), x, y, small ? 14 : 18, colorOf(t.owner));
    const health = t.health.reduce((a, b) => a + b, 0) / t.health.length / 100;
    if (health < 0.98) bar(ctx, x, y + r + 4, 26, health, health > 0.5 ? '#8fe388' : '#ff6b6b');
    if (t.kinds.length > 1) chip(ctx, x + r - 1, y - r + 1, String(t.kinds.length), colorOf(t.owner));
    if (t.cargo > 0) {
      chip(ctx, x - r + 1, y - r + 1, '', '#ffffff');
      icon(ctx, t.cargo === 1 ? 'person' : 'object', x - r + 1, y - r + 1, 11, '#14101a');
    } else if (mine && !t.linked) {
      chip(ctx, x - r + 1, y - r + 1, '', '#ffd166');
      icon(ctx, 'offline', x - r + 1, y - r + 1, 11, '#14101a');
    }
  }

  // A person or object lying in the street.
  if (view.mission.dropped >= 0) {
    const n = city.nodes[view.mission.dropped];
    icon(ctx, view.mission.kind === 'heist' ? 'object' : 'person', X(n.x), Y(n.y) - 6 - 3 * Math.abs(Math.sin(now / 300)), 26, '#ffffff');
  }

  for (const m of d.marks) {
    const k = (now - m.born) / 2400;
    if (k < 0 || k > 1) continue;
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.arc(X(m.x), Y(m.y), 8 + ((k * 3) % 1) * 30, 0, Math.PI * 2);
    ctx.strokeStyle = m.color;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawLink(
  ctx: CanvasRenderingContext2D, trace: (points: number[]) => void, kind: LinkKind, points: number[], color: string, zoom: number,
  X: (x: number) => number, Y: (y: number) => number,
): void {
  const width = Math.max(2.5, Math.min(9, zoom * 9));
  if (kind === 'block') {
    icon(ctx, 'block', (X(points[0]) + X(points[points.length - 2])) / 2, (Y(points[1]) + Y(points[points.length - 1])) / 2, 24, color);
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
