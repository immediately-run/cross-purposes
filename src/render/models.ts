// The figures and vehicles, built from boxes and prisms. A person is 1 high; x points right, y
// forward and z up. The team's colour is on whatever is seen best from above.
import type { UnitKind } from '../sim/types.ts';

export type ModelName = UnitKind | 'person' | 'object';

/** What a face is made of; the shader turns these numbers into colours. */
const TEAM = 0, DARK = 1, SKIN = 2, BLACK = 3, STEEL = 4, LIGHT = 5, GOLD = 6, SAFETY = 7, CLOTH = 8, SAND = 9, NAVY = 10;

export interface Model {
  /** x, y, z, normal x, y, z, material, swing for each corner. */
  vertices: number[];
  indices: number[];
}

/** Legs swing at the hip and arms at the shoulder, each side against the other. */
type Swing = -2 | -1 | 0 | 1 | 2;

class Shape {
  readonly vertices: number[] = [];
  readonly indices: number[] = [];

  private face(corners: number[][], material: number, swing: Swing): void {
    const [a, b, c] = corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(...n) || 1;
    const first = this.vertices.length / 8;
    for (const p of corners) this.vertices.push(...p, n[0] / long, n[1] / long, n[2] / long, material, swing);
    for (let i = 2; i < corners.length; i++) this.indices.push(first, first + i - 1, first + i);
  }

  /** A box around x, y from height `z` up, its top `taper` times as wide as its foot. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, material: number, swing: Swing = 0, taper = 1): this {
    const [a, b] = [w / 2, d / 2];
    const low = [[x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z]];
    const top = [[x - a * taper, y - b * taper, z + h], [x + a * taper, y - b * taper, z + h], [x + a * taper, y + b * taper, z + h], [x - a * taper, y + b * taper, z + h]];
    this.face(top, material, swing);
    for (let i = 0; i < 4; i++) this.face([low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]], material, swing);
    return this;
  }

  /** A round thing standing up, seen as `n` sides. */
  round(x: number, y: number, z: number, r: number, h: number, material: number, top = r, n = 7): this {
    const ring = (radius: number, height: number) =>
      Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * radius, y + Math.sin((i / n) * Math.PI * 2) * radius, height]);
    const [low, up] = [ring(r, z), ring(top, z + h)];
    this.face(up, material, 0);
    for (let i = 0; i < n; i++) this.face([low[i], low[(i + 1) % n], up[(i + 1) % n], up[i]], material, 0);
    return this;
  }

  /** A wheel seen from the side. */
  wheel(x: number, y: number, r: number, w: number): this {
    const n = 8;
    const ring = (at: number) => Array.from({ length: n }, (_, i) => [at, y + Math.cos((i / n) * Math.PI * 2) * r, r + Math.sin((i / n) * Math.PI * 2) * r]);
    const [left, right] = [ring(x - w / 2), ring(x + w / 2)];
    this.face(right, BLACK, 0);
    this.face([...left].reverse(), BLACK, 0);
    for (let i = 0; i < n; i++) this.face([left[i], left[(i + 1) % n], right[(i + 1) % n], right[i]], BLACK, 0);
    return this;
  }
}

/** Legs, body, arms and a large head, which is what one sees from above; `wide` makes somebody burly. */
const body = (coat: number, legs: number, wide = 1, sleeves = coat): Shape =>
  new Shape()
    .box(-0.1 * wide, 0, 0, 0.15 * wide, 0.17, 0.4, legs, 1)
    .box(0.1 * wide, 0, 0, 0.15 * wide, 0.17, 0.4, legs, -1)
    .box(0, 0, 0.36, 0.38 * wide, 0.25 * wide, 0.32, coat, 0, 1.1)
    .box(-0.26 * wide, 0.03, 0.36, 0.12, 0.15, 0.31, sleeves, -2)
    .box(0.26 * wide, 0.03, 0.36, 0.12, 0.15, 0.31, sleeves, 2)
    .round(0, 0, 0.7, 0.15, 0.24, SKIN, 0.13);

const lorry = (length: number, cargo: number): Shape => {
  const s = new Shape();
  for (const side of [-0.36, 0.36]) for (const at of [-length * 0.3, length * 0.32]) s.wheel(side, at, 0.17, 0.14);
  return s
    .box(0, 0, 0.14, 0.72, length, 0.12, BLACK)
    .box(0, length * 0.34, 0.26, 0.74, length * 0.3, 0.26, cargo)
    .box(0, length * 0.32, 0.52, 0.7, length * 0.22, 0.24, LIGHT, 0, 0.86)
    .box(0, length * 0.31, 0.76, 0.58, length * 0.18, 0.05, cargo);
};

export const MODELS: Record<ModelName, Model> = {
  rifles: body(CLOTH, DARK, 1, TEAM).round(0, 0, 0.84, 0.2, 0.17, TEAM, 0.12).box(0.12, 0.3, 0.5, 0.07, 0.66, 0.09, BLACK).box(0, -0.19, 0.4, 0.28, 0.15, 0.26, TEAM),
  breachers: body(BLACK, BLACK, 1.25).round(0, 0, 0.82, 0.22, 0.22, SAFETY, 0.14).box(0, 0.3, 0.12, 0.6, 0.07, 0.64, TEAM).box(0, 0.35, 0.56, 0.34, 0.03, 0.11, LIGHT)
    .box(0, -0.24, 0.38, 0.38, 0.2, 0.36, SAFETY),
  agent: body(SAND, BLACK).box(0, 0, 0.14, 0.42, 0.3, 0.26, SAND, 0, 0.9).box(0, 0.02, 0.64, 0.3, 0.25, 0.09, TEAM).round(0, 0, 0.88, 0.27, 0.035, SAND, 0.26, 9).round(0, 0, 0.91, 0.165, 0.06, TEAM, 0.16).round(0, 0, 0.97, 0.16, 0.09, SAND, 0.12),
  lieutenant: body(TEAM, BLACK, 1.08, CLOTH).round(0.03, 0, 0.88, 0.2, 0.1, GOLD, 0.16).box(0, -0.22, 0.4, 0.3, 0.16, 0.32, CLOTH).box(0.12, -0.26, 0.66, 0.04, 0.04, 0.9, STEEL).box(0.31, -0.26, 1.24, 0.38, 0.04, 0.3, TEAM),
  head: body(NAVY, NAVY, 1.15).box(0, 0, 0.1, 0.46, 0.34, 0.3, NAVY, 0, 0.9).box(0, 0.16, 0.4, 0.15, 0.03, 0.26, LIGHT).box(0, 0.18, 0.4, 0.06, 0.03, 0.24, TEAM)
    .box(0, -0.03, 0.62, 0.62, 0.36, 0.07, TEAM).box(0, -0.2, 0.1, 0.56, 0.06, 0.56, TEAM, 0, 0.9).round(0, 0, 0.88, 0.3, 0.04, NAVY, 0.29, 9).round(0, 0, 0.92, 0.185, 0.06, GOLD, 0.18).round(0, 0, 0.98, 0.18, 0.11, NAVY, 0.15).box(0.38, 0.05, 0.14, 0.09, 0.3, 0.22, GOLD),
  person: body(LIGHT, STEEL).round(0, 0, 0.92, 0.155, 0.07, BLACK, 0.11),
  crew: lorry(1.5, TEAM).box(0, -0.3, 0.26, 0.7, 0.78, 0.12, STEEL).box(0, -0.12, 0.38, 0.2, 0.2, 0.42, SAFETY).box(0, -0.42, 0.76, 0.12, 0.78, 0.1, SAFETY).box(0, -0.78, 0.46, 0.05, 0.05, 0.32, BLACK).box(0, -0.78, 0.38, 0.2, 0.2, 0.1, STEEL),
  van: lorry(1.45, TEAM).box(0, -0.2, 0.26, 0.76, 0.96, 0.56, TEAM).box(0, -0.2, 0.82, 0.62, 0.78, 0.03, LIGHT),
  truck: lorry(2.1, TEAM).box(0, -0.36, 0.26, 0.82, 1.3, 0.14, DARK).box(0, -0.36, 0.4, 0.82, 1.3, 0.5, TEAM, 0, 0.9),
  armour: new Shape().wheel(-0.42, -0.55, 0.2, 0.16).wheel(-0.42, 0, 0.2, 0.16).wheel(-0.42, 0.55, 0.2, 0.16).wheel(0.42, -0.55, 0.2, 0.16).wheel(0.42, 0, 0.2, 0.16).wheel(0.42, 0.55, 0.2, 0.16)
    .box(0, 0, 0.2, 0.86, 1.75, 0.3, CLOTH, 0, 0.92).box(0, 0.05, 0.5, 0.74, 1.3, 0.16, TEAM, 0, 0.8).round(0, -0.1, 0.66, 0.32, 0.26, CLOTH, 0.24, 8).round(0, -0.1, 0.92, 0.14, 0.05, TEAM).box(0, 0.55, 0.7, 0.09, 1, 0.09, BLACK),
  object: new Shape().box(0, 0, 0, 0.5, 0.5, 0.44, GOLD).box(0, 0, 0.16, 0.54, 0.54, 0.1, BLACK),
};
