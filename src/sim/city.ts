// The city as the rules see it: junctions, streets, sites and walls. Built once from the map file
// and never changed; what players build lives in the world.
import { PLACES, type Words } from '../data/places.ts';
import type { SiteKind } from './types.ts';

export interface MapFile {
  name: string;
  width: number;
  height: number;
  source: string;
  bridges: string[];
  nodes: number[];
  edges: number[][];
  sites: Array<Array<string | number>>;
  metro: Array<{ name: string; stops: number[] }>;
  buildings: number[][];
  water: number[][][];
  parks: number[][][];
  rail: number[][];
  labels: Array<Array<string | number>>;
}

export interface Edge {
  id: number;
  a: number;
  b: number;
  length: number;
  /** 0 is a lane, 3 an avenue. */
  level: number;
  /** Number of the named bridge it is part of, from 1, or 0. */
  bridge: number;
  /** x, y pairs from a to b, ends included. */
  points: number[];
  /** Metres from a to each point. */
  marks: number[];
  metro: boolean;
}

export interface SiteDef {
  id: number;
  kind: SiteKind;
  name: string;
  x: number;
  y: number;
  node: number;
}

export interface City {
  file: MapFile;
  words: Words;
  width: number;
  height: number;
  nodes: Array<{ x: number; y: number }>;
  edges: Edge[];
  /** Edge ids at each junction. */
  around: number[][];
  sites: SiteDef[];
  siteAt: Int32Array;
  /** Metres from each junction to the nearest station, as the crow flies. */
  toStation: Float64Array;
  bridgeNodes: number[][];
  bridgeAt: Array<{ x: number; y: number }>;
  /** Which bank a junction is on, 0 or 1, from the network with every bridge gone. */
  bank: Uint8Array;
  walls: Uint8Array;
  cols: number;
}

const CELL = 5;

/** The points of a ring or line stored as a start and steps. */
export function unpack(steps: number[], from = 0): number[] {
  const out = [steps[from], steps[from + 1]];
  for (let i = from + 2; i + 1 < steps.length; i += 2) {
    out.push(out[out.length - 2] + steps[i], out[out.length - 1] + steps[i + 1]);
  }
  return out;
}

export const distance = (ax: number, ay: number, bx: number, by: number): number =>
  Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

export function measure(points: number[]): number[] {
  const marks = [0];
  for (let i = 2; i < points.length; i += 2) {
    marks.push(marks[marks.length - 1] + distance(points[i - 2], points[i - 1], points[i], points[i + 1]));
  }
  return marks;
}

export function createCity(file: MapFile, words: Words = PLACES.budapest.words): City {
  const nodes: City['nodes'] = [];
  for (let i = 0; i < file.nodes.length; i += 2) nodes.push({ x: file.nodes[i], y: file.nodes[i + 1] });
  const edges: Edge[] = [];
  const around: number[][] = nodes.map(() => []);
  const addEdge = (a: number, b: number, level: number, bridge: number, inner: number[], metro: boolean) => {
    const points = [nodes[a].x, nodes[a].y, ...inner, nodes[b].x, nodes[b].y];
    const marks = measure(points);
    const id = edges.length;
    edges.push({ id, a, b, level, bridge, points, marks, length: Math.max(1, marks[marks.length - 1]), metro });
    around[a].push(id);
    around[b].push(id);
  };
  for (const [a, b, level, bridge, ...inner] of file.edges) addEdge(a, b, level, bridge, inner, false);
  const sites = file.sites.map(([kind, name, x, y, node], id) => ({ id, kind, name, x, y, node }) as SiteDef);
  // The metro goes from every station to every other; changing trains is part of the ride.
  const stations = sites.filter((s) => s.kind === 'station');
  stations.forEach((s, i) => {
    for (const t of stations.slice(i + 1)) addEdge(s.node, t.node, 3, 0, [], true);
  });
  const toStation = Float64Array.from(nodes, (n) => Math.min(...stations.map((s) => distance(n.x, n.y, nodes[s.node].x, nodes[s.node].y))));

  const siteAt = new Int32Array(nodes.length).fill(-1);
  for (const s of sites) siteAt[s.node] = s.id;

  const bridgeNodes = file.bridges.map(() => new Set<number>());
  const bridgeAt = file.bridges.map(() => ({ x: 0, y: 0, l: 0 }));
  for (const e of edges) {
    if (!e.bridge) continue;
    bridgeNodes[e.bridge - 1].add(e.a).add(e.b);
    const at = bridgeAt[e.bridge - 1];
    if (e.length > at.l) {
      const middle = pointOn(e.points, e.marks, e.length / 2);
      Object.assign(at, middle, { l: e.length });
    }
  }

  const bank = new Uint8Array(nodes.length).fill(255);
  let side = 0;
  for (let start = 0; start < nodes.length && side < 2; start++) {
    if (bank[start] !== 255) continue;
    const part = [start];
    bank[start] = side;
    for (let i = 0; i < part.length; i++) {
      for (const id of around[part[i]]) {
        const e = edges[id];
        if (e.bridge || e.metro) continue;
        const next = e.a === part[i] ? e.b : e.a;
        if (bank[next] === 255) {
          bank[next] = side;
          part.push(next);
        }
      }
    }
    if (part.length > nodes.length / 10) side++;
    else for (const n of part) bank[n] = 254;
  }
  for (let i = 0; i < bank.length; i++) if (bank[i] > 1) bank[i] = nodes[i].x < file.width * 0.36 ? bank[0] : 1 - bank[0];

  const cols = Math.ceil(file.width / CELL);
  const walls = new Uint8Array(cols * Math.ceil(file.height / CELL));
  for (const b of file.buildings) fillWalls(unpack(b, 3), walls, cols);

  return {
    file, words, width: file.width, height: file.height, nodes, edges, around, sites, siteAt, toStation,
    bridgeNodes: bridgeNodes.map((s) => [...s]), bridgeAt, bank, walls, cols,
  };
}

/** Mark the cells whose centre lies in the ring. */
function fillWalls(ring: number[], walls: Uint8Array, cols: number): void {
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 1; i < ring.length; i += 2) {
    top = Math.min(top, ring[i]);
    bottom = Math.max(bottom, ring[i]);
  }
  for (let row = Math.max(0, Math.floor(top / CELL)); row <= bottom / CELL; row++) {
    const y = (row + 0.5) * CELL;
    const hits: number[] = [];
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      if (ring[i + 1] > y !== ring[j + 1] > y) {
        hits.push(ring[i] + ((y - ring[i + 1]) / (ring[j + 1] - ring[i + 1])) * (ring[j] - ring[i]));
      }
    }
    hits.sort((a, b) => a - b);
    for (let k = 0; k + 1 < hits.length; k += 2) {
      const to = Math.min(cols - 1, Math.floor(hits[k + 1] / CELL - 0.5));
      for (let col = Math.max(0, Math.ceil(hits[k] / CELL - 0.5)); col <= to; col++) {
        if (row * cols + col < walls.length) walls[row * cols + col] = 1;
      }
    }
  }
}

/** Whether two points on streets see each other. The first and last few metres do not count. */
export function clearLine(city: City, ax: number, ay: number, bx: number, by: number): boolean {
  const d = distance(ax, ay, bx, by);
  const steps = Math.floor(d / CELL);
  let blocked = 0;
  for (let i = 2; i < steps - 1; i++) {
    const t = i / steps;
    const col = Math.floor((ax + (bx - ax) * t) / CELL);
    const row = Math.floor((ay + (by - ay) * t) / CELL);
    // One clipped corner does not hide anybody; a building does.
    if (city.walls[row * city.cols + col] && ++blocked > 1) return false;
  }
  return true;
}

export function pointOn(points: number[], marks: number[], along: number): { x: number; y: number } {
  let i = 1;
  while (i < marks.length - 1 && marks[i] < along) i++;
  const from = marks[i - 1];
  const t = marks[i] > from ? Math.max(0, Math.min(1, (along - from) / (marks[i] - from))) : 0;
  const k = (i - 1) * 2;
  return { x: points[k] + (points[k + 2] - points[k]) * t, y: points[k + 1] + (points[k + 3] - points[k + 1]) * t };
}

export function nearestNode(city: City, x: number, y: number): number {
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < city.nodes.length; i++) {
    const d = (city.nodes[i].x - x) ** 2 + (city.nodes[i].y - y) ** 2;
    if (d < least) {
      least = d;
      best = i;
    }
  }
  return best;
}

/** A corner to listen from: close to a place, but not right in front of it. */
export function lookout(city: City, x: number, y: number): number {
  let best = 0;
  let least = Infinity;
  city.nodes.forEach((n, i) => {
    const off = Math.abs(distance(n.x, n.y, x, y) - 80);
    if (off < least) [best, least] = [i, off];
  });
  return best;
}

/** Museums and government offices belong to nobody: this is where the contracts are. */
export const isPublic = (kind: SiteKind): boolean => kind === 'museum' || kind === 'gov';
