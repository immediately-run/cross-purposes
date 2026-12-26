import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { View } from '../src/sim/view.ts';
import { Bands, roster } from '../src/render/band.ts';
import type { Camera } from '../src/render/camera.ts';
import type { Hills } from '../src/render/hills.ts';
import { MODELS, type ModelName } from '../src/render/models.ts';
import { Motion } from '../src/render/motion.ts';
import { setBack } from '../src/render/streets.ts';
import { depth, LONG } from '../src/render/traffic.ts';
import { crowdOf, PER_FIGURE, placeTeams, tall } from '../src/render/units.ts';
import { city } from './helpers.ts';

const cam: Camera = { x: 0, y: 0, zoom: 0.85, width: 4000, height: 4000, top: 0, bottom: 0, right: 0 };
const hills: Hills = { at: () => 0, roofs: city.sites.map(() => 0) };
type Figure = { x: number; y: number; fx: number; fy: number; size: number };
type Point = [x: number, y: number];

/** Plays some seconds of movement and gives every picture: 40 a second, with news from the host 5 times a second. */
function film(seconds: number, viewAt: (s: number) => object): Array<Map<ModelName, Figure[]>> {
  const [motion, bands] = [new Motion(city), new Bands()];
  const out: Array<Map<ModelName, Figure[]>> = [];
  let view!: View;
  for (let i = 0; i < seconds * 40; i++) {
    const now = 1000 + i * 25;
    if (i % 8 === 0) motion.update((view = { teams: [], workers: [], ...viewAt(i / 40) } as unknown as View), now);
    motion.follow(now);
    const crowd = crowdOf(cam, hills, view, motion, bands, placeTeams(cam, hills, view, motion, bands, now), now)!;
    out.push(new Map([...crowd.figures].map(([name, list]) =>
      [name, Array.from({ length: list.length / PER_FIGURE }, (_, n) => ({ x: list[n * PER_FIGURE], y: list[n * PER_FIGURE + 1], fx: list[n * PER_FIGURE + 3], fy: list[n * PER_FIGURE + 4], size: list[n * PER_FIGURE + 5] }))])));
  }
  return out;
}

/** Along a way at so many metres a second. */
const along = (way: Point[], metres: number): { x: number; y: number } => {
  let left = metres;
  for (let i = 1; i < way.length; i++) {
    const [[ax, ay], [bx, by]] = [way[i - 1], way[i]];
    const d = Math.hypot(bx - ax, by - ay);
    if (left <= d) return { x: ax + ((bx - ax) * left) / d, y: ay + ((by - ay) * left) / d };
    left -= d;
  }
  return { x: way.at(-1)![0], y: way.at(-1)![1] };
};
const van = (id: number, at: { x: number; y: number }) => ({ id, owner: 0, kind: 'van', load: 0, ...at });
const team = (kinds: string[], health: number[], at: { x: number; y: number }) => ({ id: 7, owner: 0, kinds, health, inside: -1, fighting: false, cargo: 0, led: 0, ride: 0, ...at });
const angle = (a: Figure, b: Figure) => Math.acos(Math.max(-1, Math.min(1, a.fx * b.fx + a.fy * b.fy)));

test('a unit is a band that gets smaller as it is hurt, but never vanishes', () => {
  const count = (hp: number) => roster({ kinds: ['rifles'], health: [hp], cargo: 0 }).length;
  assert.equal(count(100), 12);
  assert.ok(count(50) < 12 && count(50) > 3);
  assert.equal(count(1), 1);
  const six = roster({ kinds: Array(6).fill('rifles'), health: Array(6).fill(100), cargo: 0 }).length;
  assert.ok(six > 12 && six <= 36, `${six} people in a full team`);
});

test('vehicles turn corners and turn back smoothly, and stay on the way they came', () => {
  const way: Point[] = [[0, 0], [200, 0], [200, 160], [200, -100]];
  const pictures = film(24, (s) => ({ workers: [van(1, along(way, s * 20))] }));
  // Which way somebody faces is known from their first step.
  pictures.slice(1).forEach((p, i) => {
    if (i < 10) return;
    const [was, is] = [pictures[i].get('van')![0], p.get('van')![0]];
    assert.ok(Math.hypot(is.x - was.x, is.y - was.y) < 3, `jumps at ${i / 40} s`);
    assert.ok(angle(was, is) < 0.2, `flips at ${i / 40} s`);
    const off = Math.min(Math.abs(is.y), Math.abs(is.x - 200));
    assert.ok(off < 8, `${off} m off the street at ${i / 40} s`);
  });
});

test('vans that meet pass each other, and those on the same way keep their distance', () => {
  const near = (p: Map<ModelName, Figure[]>) => Math.hypot(p.get('van')![0].x - p.get('van')![1].x, p.get('van')![0].y - p.get('van')![1].y);
  const size = tall(cam);
  const meet = film(12, (s) => ({ workers: [van(1, { x: s * 20, y: 0 }), van(2, { x: 240 - s * 20, y: 0 })] }));
  const box = (c: Figure) => ({ ...c, half: LONG.van[0] * c.size, wide: LONG.van[1] * c.size });
  const clash = (p: Map<ModelName, Figure[]>) => depth(box(p.get('van')![0]), box(p.get('van')![1]));
  assert.ok(Math.max(...meet.map(clash)) < 0.05 * size, 'they drive through each other');
  const corner = film(12, (s) => ({ workers: [van(1, along([[0, 0], [120, 0], [120, 120]], s * 20)), van(2, along([[120, 120], [120, 0], [0, 0]], s * 20))] }));
  assert.ok(Math.max(...corner.map(clash)) < 0.05 * size, 'they drive through each other at a corner');
  const follow = film(12, (s) => ({ workers: [van(1, { x: s * 20, y: 0 }), van(2, { x: s * 20 - 2, y: 0 })] }));
  assert.ok(Math.min(...follow.slice(200).map(near)) > 1.3 * size, 'they drive inside each other');
});

test('no vehicle is ever in another one, whatever they do, and nobody stands in one', () => {
  const street: Point[] = [[0, 0], [400, 0]];
  const cars: ModelName[] = ['van', 'loaded', 'crew', 'truck', 'armour'];
  // Three vans go to and fro at the same place, one comes towards them, two crews are parked in the middle, and a
  // team with more squads than truck seats walks through all that and stops there.
  const pictures = film(60, (s) => ({
    workers: [
      ...[1, 2, 3].map((id) => van(id, along(street, 200 + 150 * Math.sin((s + id * 0.7) / 4)))),
      van(4, along(street, 400 - ((s * 25) % 400))),
      ...[5, 6].map((id) => ({ ...van(id, { x: 200, y: 0 }), kind: 'crew' })),
    ],
    teams: [team(['rifles', 'truck', 'rifles', 'rifles', 'rifles'], [100, 100, 100, 100, 100], along(street, Math.min(210, s * 8)))],
  }));
  let [stood, people, most] = [0, 0, 0];
  for (const picture of pictures) {
    const boxes = cars.flatMap((m) => (picture.get(m) ?? []).map((c) => ({ ...c, half: LONG[m as 'van'][0] * c.size, wide: LONG[m as 'van'][1] * c.size })));
    most = Math.max(most, boxes.length);
    for (const a of boxes) for (const b of boxes) if (a !== b) assert.ok(depth(a, b) < 0.08 * tall(cam), `${depth(a, b).toFixed(1)} m in each other`);
    for (const p of picture.get('rifleman') ?? []) {
      people++;
      if (boxes.some((c) => Math.abs((p.x - c.x) * c.fx + (p.y - c.y) * c.fy) < c.half && Math.abs((p.x - c.x) * c.fy - (p.y - c.y) * c.fx) < c.wide)) stood++;
    }
  }
  assert.equal(most, 7);
  assert.ok(people > 10_000 && stood < people * 0.02, `${stood} of ${people} stand in a vehicle`);
});

test('a band goes round a corner in the street and nobody jumps', () => {
  const way: Point[] = [[0, 0], [200, 0], [200, 200]];
  const pictures = film(40, (s) => ({ teams: [team(['rifles', 'breachers'], [100, 100], along(way, s * 9))] }));
  const of = (p: Map<ModelName, Figure[]>) => [...p.values()].flat();
  // Which way somebody faces is known from their first step.
  pictures.slice(1).forEach((p, i) => {
    if (i < 10) return;
    const [was, is] = [of(pictures[i]), of(p)];
    assert.equal(is.length, was.length);
    is.forEach((f, n) => {
      assert.ok(Math.hypot(f.x - was[n].x, f.y - was[n].y) < 1.5, `somebody jumps at ${i / 40} s`);
      if (i > 200) assert.ok(Math.min(Math.abs(f.y), Math.abs(f.x - 200)) < 0.9 * tall(cam), `somebody cuts the corner at ${i / 40} s`);
    });
  });
});

test('every model has sound corners and normals', () => {
  for (const [name, m] of Object.entries(MODELS)) {
    assert.ok(m.indices.length > 0 && m.indices.every((i) => i < m.vertices.length / 8), name);
    for (let i = 0; i < m.vertices.length; i += 8) assert.ok(Math.abs(Math.hypot(m.vertices[i + 3], m.vertices[i + 4], m.vertices[i + 5]) - 1) < 1e-3, `${name}: normal ${i / 8}`);
  }
});

test('whoever waits by a place stands in the street, not in the houses around it', () => {
  const houses = setBack(city).filter((r) => r.length > 0).map((ring) => {
    const [xs, ys] = [ring.filter((_, i) => i % 2 === 0), ring.filter((_, i) => i % 2 === 1)];
    return { ring, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), low: Math.max(...ys) };
  });
  const indoors = ({ x, y }: Figure) => houses.some(({ ring, left, right, top, low }) => {
    if (x < left || x > right || y < top || y > low) return false;
    let odd = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      if (ring[i + 1] > y !== ring[j + 1] > y && x < ((ring[j] - ring[i]) * (y - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) odd = !odd;
    }
    return odd;
  });
  let [all, wrong] = [0, 0];
  for (const site of city.sites) {
    const at = city.nodes[site.node];
    // As at the start of a match: nobody has been seen to move yet.
    const last = film(0.5, () => ({ workers: [1, 2, 3, 4].map((id) => van(id, at)), teams: [team(['rifles', 'rifles'], [100, 100], at)] })).at(-1)!;
    for (const f of [...last.values()].flat()) {
      if (f.x < 60 || f.y < 60 || f.x > city.width - 60 || f.y > city.height - 60) continue;
      all++;
      if (indoors(f)) wrong++;
    }
  }
  assert.ok(all > 1000 && wrong / all < 0.02, `${wrong} of ${all} stand in houses`);
});
