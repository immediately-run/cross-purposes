// Building blocks for the models: rounded lofts, limbs, and car bodies with bevelled edges. A person is
// 1 high; x points right, y forward and z up.

/** What a face is made of; the shader turns these numbers into colours. */
export const TEAM = 0, DARK = 1, SKIN = 2, BLACK = 3, STEEL = 4, LIGHT = 5, GOLD = 6, SAFETY = 7, CLOTH = 8, SAND = 9, NAVY = 10, GLASS = 11, LAMP = 12, TAIL = 13, LEATHER = 14, CANVAS = 15;

/** Which part of a body moves: nothing, thigh and shin on each side, both arms at the gun, or an arm that swings. */
export const STILL = 0, THIGH_L = 1, SHIN_L = 2, THIGH_R = 3, SHIN_R = 4, GUN = 5, ARM_L = 6, ARM_R = 7;

export type Point = [x: number, y: number, z: number];
/** Height, middle and half axes of one slice of a loft. */
export type Slice = [z: number, rx: number, ry: number, x?: number, y?: number];

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Point): Point => {
  const d = Math.hypot(...a) || 1;
  return [a[0] / d, a[1] / d, a[2] / d];
};

export class Shape {
  /** x, y, z, normal x, y, z, material, part for each corner. */
  readonly vertices: number[] = [];
  readonly indices: number[] = [];

  private corner(p: Point, n: Point, material: number, part: number): number {
    this.vertices.push(...p, ...n, material, part);
    return this.vertices.length / 8 - 1;
  }

  /** A flat face; corners go round against the clock when seen from outside. */
  face(corners: Point[], material: number, part = STILL): this {
    const n = unit(cross(minus(corners[1], corners[0]), minus(corners[2], corners[0])));
    const ids = corners.map((p) => this.corner(p, n, material, part));
    for (let i = 2; i < ids.length; i++) this.indices.push(ids[0], ids[i - 1], ids[i]);
    return this;
  }

  /** Rings of the same number of points joined by a smooth skin, closed at both ends. */
  private skin(rings: Point[][], middles: Point[], material: number, part: number): this {
    const n = rings[0].length;
    const ids = rings.map((ring, r) => ring.map((p, i) => {
      const along = minus(rings[Math.min(r + 1, rings.length - 1)][i], rings[Math.max(r - 1, 0)][i]);
      const around = minus(ring[(i + 1) % n], ring[(i + n - 1) % n]);
      let normal = unit(cross(around, along));
      // A ring drawn together to a point has no way round.
      if (Math.hypot(...around) < 1e-4) normal = unit(minus(p, middles[r === 0 ? 1 : r - 1]));
      return this.corner(p, normal, material, part);
    }));
    for (let r = 1; r < rings.length; r++) {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        this.indices.push(ids[r - 1][i], ids[r - 1][j], ids[r][j], ids[r - 1][i], ids[r][j], ids[r][i]);
      }
    }
    this.face(rings[rings.length - 1], material, part);
    return this.face([...rings[0]].reverse(), material, part);
  }

  /** Something round standing up, described slice by slice from below. */
  loft(slices: Slice[], material: number, part = STILL, n = 8): this {
    const rings = slices.map(([z, rx, ry, x = 0, y = 0]) =>
      Array.from({ length: n }, (_, i): Point => [x + Math.cos(((i + 0.5) / n) * Math.PI * 2) * rx, y + Math.sin(((i + 0.5) / n) * Math.PI * 2) * ry, z]));
    return this.skin(rings, slices.map(([z, , , x = 0, y = 0]) => [x, y, z]), material, part);
  }

  /** A limb or pipe from `a` to `b`. */
  limb(a: Point, b: Point, ra: number, rb: number, material: number, part = STILL, n = 5): this {
    const way = unit(minus(b, a));
    const side = unit(cross(way, Math.abs(way[2]) > 0.8 ? [0, 1, 0] : [0, 0, 1]));
    const up = cross(side, way);
    const ring = (c: Point, r: number) => Array.from({ length: n }, (_, i): Point => {
      const [s, t] = [Math.cos((i / n) * Math.PI * 2) * r, -Math.sin((i / n) * Math.PI * 2) * r];
      return [c[0] + side[0] * s + up[0] * t, c[1] + side[1] * s + up[1] * t, c[2] + side[2] * s + up[2] * t];
    });
    return this.skin([ring(a, ra), ring(b, rb)], [a, b], material, part);
  }

  /** A box around x, y from height `z` up, its top `taper` times as wide as its foot. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, material: number, part = STILL, taper = 1): this {
    const at = (s: number, height: number): Point[] => [[x - s * w / 2, y - s * d / 2, height], [x + s * w / 2, y - s * d / 2, height], [x + s * w / 2, y + s * d / 2, height], [x - s * w / 2, y + s * d / 2, height]];
    const [low, top] = [at(1, z), at(taper, z + h)];
    this.face(top, material, part);
    for (let i = 0; i < 4; i++) this.face([low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]], material, part);
    return this;
  }

  /**
   * The body of a car: its outline from the side, back to front over the top and round underneath, as wide as
   * `half` on each side, with edges that catch the light. `paint` gives stretches of the outline another material.
   */
  hull(outline: Array<[y: number, z: number]>, half: number, bevel: number, material: number, paint: Record<number, number> = {}, x = 0): this {
    const n = outline.length;
    const cy = outline.reduce((s, p) => s + p[0], 0) / n;
    const cz = outline.reduce((s, p) => s + p[1], 0) / n;
    const inner = outline.map(([y, z]): [number, number] => {
      const d = Math.hypot(y - cy, z - cz) || 1;
      return [y - ((y - cy) / d) * bevel, z - ((z - cz) / d) * bevel];
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [outline[i], outline[j], inner[i], inner[j]];
      const m = paint[i] ?? material;
      const [l, r] = [half - bevel, half];
      this.face([[x - l, a[0], a[1]], [x + l, a[0], a[1]], [x + l, b[0], b[1]], [x - l, b[0], b[1]]], m);
      this.face([[x + l, a[0], a[1]], [x + r, c[0], c[1]], [x + r, d[0], d[1]], [x + l, b[0], b[1]]], m);
      this.face([[x - l, b[0], b[1]], [x - r, d[0], d[1]], [x - r, c[0], c[1]], [x - l, a[0], a[1]]], m);
      this.face([[x + r, cy, cz], [x + r, d[0], d[1]], [x + r, c[0], c[1]]], material);
      this.face([[x - r, cy, cz], [x - r, c[0], c[1]], [x - r, d[0], d[1]]], material);
    }
    return this;
  }

  /** The same thing on both sides: windows, mirrors and lines along the body. `z` and `y` give the corners as seen from the right. */
  sides(x: number, corners: Array<[y: number, z: number]>, material: number): this {
    this.face(corners.map(([y, z]): Point => [x, y, z]), material);
    return this.face([...corners].reverse().map(([y, z]): Point => [-x, y, z]), material);
  }

  /** A wheel with its rim, on both sides of the car. */
  wheels(x: number, y: number, r: number, w: number): this {
    const n = 10;
    for (const s of [-1, 1]) {
      this.limb([s * (x - w), y, r], [s * x, y, r], r, r, BLACK, STILL, n);
      const rim = Array.from({ length: n }, (_, i): Point => [s * (x + 0.004), y + Math.cos((i / n) * Math.PI * 2) * r * 0.55, r + Math.sin((i / n) * Math.PI * 2) * r * 0.55]);
      this.face(s > 0 ? rim : rim.reverse(), STEEL);
    }
    return this;
  }
}
