// The city and everybody in it, drawn with WebGL: hills, streets, buildings that take the colour of
// whoever holds their block, and figures that disappear behind them. It only draws when something moved.
import earcut from 'earcut';
import { unpack, type City } from '../sim/city.ts';
import { FLAT, groundX, groundY, NEARER, RISE, shift, type Camera } from './camera.ts';
import { baseOf, type Hills } from './hills.ts';
import { MODELS, type ModelName } from './models.ts';
import { BRIDGE, GROUND, PLAYER_COLORS, rgb, STREETS } from './palette.ts';
import { PER_FIGURE, STRETCH, type Crowd } from './units.ts';

const TILE = 420;
/** Vertex coordinates are stored in quarter metres. */
const UNIT = 4;
const WIDTHS = [5, 8, 12, 17];

/** Longest side of a piece of ground, so that it follows the hills. */
const PIECE = 60;

/** Metres of the map to clip space; `depth` is smaller for what is nearer to the eye. */
const PROJECT = `
uniform vec4 u_view;
uniform vec2 u_shift;
vec4 project(vec3 p, float nearer) {
  vec2 q = p.xy - u_view.xy;
  float depth = -(q.y * ${NEARER[0].toFixed(6)} + p.z * ${NEARER[1].toFixed(6)} + nearer) / 6000.0;
  return vec4(q.x * u_view.z + u_shift.x, (-q.y * ${FLAT.toFixed(6)} + p.z * ${RISE.toFixed(6)}) * u_view.w + u_shift.y, clamp(depth, -0.99, 0.99), 1.0);
}`;

const FLAT_VERTEX = `#version 300 es
in vec4 a_at;
in vec4 a_color;
out vec4 v_color;
out highp float v_height;
${PROJECT}
void main() {
  gl_Position = project(a_at.xyz / ${UNIT}.0, 0.0);
  v_color = a_color;
  v_height = a_at.w > 0.5 ? a_at.z / ${UNIT}.0 : -5.0;
}`;

const FLAT_FRAGMENT = `#version 300 es
precision highp float;
in vec4 v_color;
in float v_height;
out vec4 color;
void main() {
  // Lines of equal height, every ten metres, make the hills readable.
  float line = 0.0;
  if (v_height > 6.0) {
    float h = v_height / 10.0;
    float w = max(fwidth(h), 0.0001);
    line = (1.0 - smoothstep(0.6, 1.5, abs(fract(h - 0.5) - 0.5) / w)) * (1.0 - smoothstep(0.15, 0.5, w));
  }
  color = vec4(v_color.rgb + 0.055 * line, 1.0);
}`;

/** Figures: colours by what they are made of, legs that walk, and a plain shape for the hidden parts. */
const UNIT_VERTEX = `#version 300 es
in vec3 a_at;
in vec3 a_normal;
in vec2 a_part;
in vec3 a_place;
in vec3 a_way;
in vec4 a_team;
/** 0 the figure, 1 a plain shape, 2 a dark rim around it. */
uniform int u_pass;
out vec4 v_color;
${PROJECT}
void main() {
  vec3 p = a_at;
  float swing = sin(a_team.w) * (abs(a_part.y) > 1.5 ? 0.45 : 0.75) * sign(a_part.y) * (a_team.w > 0.0 ? 1.0 : 0.0);
  float pivot = abs(a_part.y) > 1.5 ? 0.74 : 0.46;
  if (u_pass == 2) p += a_normal * 0.034;
  if (a_part.y != 0.0) p.y += (pivot - p.z) * swing;
  vec2 right = vec2(-a_way.y, a_way.x);
  vec3 world = vec3(right * p.x + a_way.xy * p.y, p.z * ${STRETCH.toFixed(2)}) * a_way.z;
  vec3 normal = vec3(right * a_normal.x + a_way.xy * a_normal.y, a_normal.z);
  int m = int(a_part.x + 0.5);
  vec3 c = m == 0 ? a_team.rgb : m == 1 ? a_team.rgb * 0.42 : m == 2 ? vec3(0.86, 0.67, 0.54) : m == 3 ? vec3(0.11, 0.11, 0.15)
    : m == 4 ? vec3(0.55, 0.57, 0.64) : m == 5 ? vec3(0.86, 0.87, 0.93) : m == 6 ? vec3(0.98, 0.78, 0.30)
    : m == 7 ? vec3(0.98, 0.52, 0.18) : m == 8 ? vec3(0.30, 0.33, 0.38)
    : m == 9 ? vec3(0.80, 0.72, 0.60) : vec3(0.20, 0.22, 0.36);
  float light = 0.62 + 0.42 * max(0.0, dot(normal, normalize(vec3(-0.45, 0.45, 0.8))));
  v_color = u_pass == 1 ? vec4(mix(a_team.rgb, vec3(1.0), 0.15), 0.45) : u_pass == 2 ? vec4(0.03, 0.03, 0.06, 1.0) : vec4(c * light, 1.0);
  // A little towards the eye, so that nobody sinks into the wall they walk along.
  gl_Position = project(a_place + world, u_pass == 2 ? 1.0 : 5.0);
}`;

const UNIT_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 color;
void main() { color = v_color; }`;

const HOUSE_VERTEX = `#version 300 es
in vec3 a_at;
in uint a_block;
in vec4 a_tone;
uniform mediump sampler2D u_blocks;
flat out vec4 v_color;
flat out float v_pattern;
out vec2 v_at;
${PROJECT}
void main() {
  vec3 p = a_at / ${UNIT}.0;
  gl_Position = project(p, 0.0);
  vec4 owner = texelFetch(u_blocks, ivec2(int(a_block), 0), 0);
  float pattern = texelFetch(u_blocks, ivec2(int(a_block), 1), 0).r * 255.0;
  vec3 grey = vec3(0.235, 0.24, 0.30) + a_tone.z * 0.10;
  float hold = owner.a * mix(0.62, 1.0, a_tone.y);
  vec3 base = mix(grey + a_tone.y * 0.10, owner.rgb * mix(0.62, 0.92, a_tone.y), hold);
  v_color = vec4(base * a_tone.x, 1.0);
  v_pattern = a_tone.w > 0.5 ? pattern * step(0.3, owner.a) : 0.0;
  v_at = p.xy;
}`;

const HOUSE_FRAGMENT = `#version 300 es
precision mediump float;
flat in vec4 v_color;
flat in float v_pattern;
in highp vec2 v_at;
uniform float u_detail;
out vec4 color;
void main() {
  float dark = 0.0;
  if (v_pattern > 3.5) dark = step(0.62, fract(v_at.x / 9.0)) * step(0.62, fract(v_at.y / 9.0));
  else if (v_pattern > 2.5) dark = step(0.7, fract((v_at.x - v_at.y) / 11.0));
  else if (v_pattern > 1.5) dark = step(0.7, fract((v_at.x + v_at.y) / 11.0));
  color = vec4(v_color.rgb * (1.0 - 0.28 * dark * u_detail), 1.0);
}`;

export interface Scene {
  resize: (width: number, height: number, ratio: number) => void;
  /** Owner of each site's block, -1 for nobody, and whether that is only a memory. */
  paint: (owners: ArrayLike<number>, stale: ArrayLike<number | boolean>) => void;
  /** The city and these figures; null leaves the picture as it is unless the camera moved. */
  draw: (cam: Camera, crowd: Crowd | null) => void;
  triangles: number;
  dispose: () => void;
}

export function createScene(canvas: HTMLCanvasElement, city: City, hills: Hills): Scene | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil: true, powerPreference: 'low-power' });
  if (!gl) return null;

  const program = (vertex: string, fragment: string): WebGLProgram => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'shader');
    return p;
  };

  const start = () => {
    const ground = groundMesh(city, hills);
    const houses = houseMesh(city, hills);
    const flat = program(FLAT_VERTEX, FLAT_FRAGMENT);
    const house = program(HOUSE_VERTEX, HOUSE_FRAGMENT);
    const unit = program(UNIT_VERTEX, UNIT_FRAGMENT);

    const buffers = (vertices: ArrayBuffer, indices: Uint32Array) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
      return vao;
    };
    const attribute = (p: WebGLProgram, name: string, size: number, type: number, normal: boolean, stride: number, offset: number) => {
      const at = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(at);
      if (name === 'a_block') gl.vertexAttribIPointer(at, size, type, stride, offset);
      else gl.vertexAttribPointer(at, size, type, normal, stride, offset);
    };
    const groundArray = buffers(ground.vertices, ground.indices);
    attribute(flat, 'a_at', 4, gl.SHORT, false, 12, 0);
    attribute(flat, 'a_color', 4, gl.UNSIGNED_BYTE, true, 12, 8);
    const houseArray = buffers(houses.vertices, houses.indices);
    attribute(house, 'a_at', 3, gl.SHORT, false, 12, 0);
    attribute(house, 'a_block', 1, gl.UNSIGNED_SHORT, false, 12, 6);
    attribute(house, 'a_tone', 4, gl.UNSIGNED_BYTE, true, 12, 8);

    // Every model once, and one buffer that says where its copies stand.
    const models = new Map<ModelName, { array: WebGLVertexArrayObject; places: WebGLBuffer; count: number }>();
    for (const [name, model] of Object.entries(MODELS) as Array<[ModelName, (typeof MODELS)[ModelName]]>) {
      const array = buffers(new Float32Array(model.vertices).buffer, new Uint32Array(model.indices));
      attribute(unit, 'a_at', 3, gl.FLOAT, false, 32, 0);
      attribute(unit, 'a_normal', 3, gl.FLOAT, false, 32, 12);
      attribute(unit, 'a_part', 2, gl.FLOAT, false, 32, 24);
      const places = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      for (const [attr, size, offset] of [['a_place', 3, 0], ['a_way', 3, 12], ['a_team', 4, 24]] as const) {
        attribute(unit, attr, size, gl.FLOAT, false, PER_FIGURE * 4, offset);
        gl.vertexAttribDivisor(gl.getAttribLocation(unit, attr), 1);
      }
      models.set(name, { array, places, count: model.indices.length });
    }

    const blocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blocks);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const at = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
    return {
      flat, house, unit, models, groundArray, houseArray, groundCount: ground.indices.length, tiles: houses.tiles,
      triangles: (ground.indices.length + houses.indices.length) / 3,
      flatView: at(flat, 'u_view'), flatShift: at(flat, 'u_shift'),
      houseView: at(house, 'u_view'), houseShift: at(house, 'u_shift'), detail: at(house, 'u_detail'),
      unitView: at(unit, 'u_view'), unitShift: at(unit, 'u_shift'), pass: at(unit, 'u_pass'),
    };
  };

  let ready = start();
  const rows = city.sites.length + 1;
  const pixels = new Uint8Array(rows * 2 * 4);
  let last = '';
  let dirty = true;
  /** There were figures in the last picture. */
  let peopled = false;

  const upload = () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, rows, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    dirty = true;
  };
  upload();
  const lost = (e: Event) => e.preventDefault();
  const back = () => {
    ready = start();
    upload();
    last = '';
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);

  return {
    triangles: ready.triangles,
    resize(width, height, ratio) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      dirty = true;
    },
    paint(owners, stale) {
      let changed = false;
      const put = (i: number, value: number) => {
        if (pixels[i] === value) return;
        pixels[i] = value;
        changed = true;
      };
      for (let s = 0; s < city.sites.length; s++) {
        const owner = owners[s];
        const [r, g, b] = owner < 0 ? [0, 0, 0] : rgb(PLAYER_COLORS[owner % 4]);
        const i = (s + 1) * 4;
        put(i, r);
        put(i + 1, g);
        put(i + 2, b);
        put(i + 3, owner < 0 ? 0 : stale[s] ? 110 : 215);
        put(rows * 4 + i, owner < 0 ? 0 : (owner % 4) + 1);
      }
      if (changed && !gl.isContextLost()) upload();
    },
    draw(cam, crowd) {
      const key = `${cam.x.toFixed(2)},${cam.y.toFixed(2)},${cam.zoom.toFixed(4)},${cam.width},${cam.height},${cam.top},${cam.bottom},${cam.right}`;
      if ((!dirty && key === last && !crowd && !peopled) || gl.isContextLost()) return;
      last = key;
      dirty = false;
      peopled = crowd !== null;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const [r, g, b] = rgb('#0c0d14');
      gl.clearColor(r / 255, g / 255, b / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      const view: [number, number, number, number] = [cam.x, cam.y, (2 * cam.zoom) / cam.width, (2 * cam.zoom) / cam.height];

      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(ready.flat);
      gl.uniform4f(ready.flatView, ...view);
      gl.uniform2f(ready.flatShift, ...shift(cam));
      gl.bindVertexArray(ready.groundArray);
      gl.drawElements(gl.TRIANGLES, ready.groundCount, gl.UNSIGNED_INT, 0);

      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(ready.house);
      gl.uniform4f(ready.houseView, ...view);
      gl.uniform2f(ready.houseShift, ...shift(cam));
      gl.uniform1f(ready.detail, Math.max(0, Math.min(1, (cam.zoom - 0.25) * 4)));
      gl.bindVertexArray(ready.houseArray);
      const [left, right] = [groundX(cam, 0) - 80, groundX(cam, cam.width) + 80];
      // What stands on a hill south of the screen can still reach into it.
      const [north, south] = [groundY(cam, 0) - 80, groundY(cam, cam.height) + 200];
      for (const t of ready.tiles) {
        if (t.x > right || t.x + TILE < left || t.y > south || t.y + TILE < north) continue;
        gl.drawElements(gl.TRIANGLES, t.count, gl.UNSIGNED_INT, t.from * 4);
      }
      if (!crowd) return;

      gl.useProgram(ready.unit);
      gl.uniform4f(ready.unitView, ...view);
      gl.uniform2f(ready.unitShift, ...shift(cam));
      const lists = [...crowd].map(([name, list]) => {
        const model = ready.models.get(name)!;
        gl.bindBuffer(gl.ARRAY_BUFFER, model.places);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
        return { ...model, copies: list.length / PER_FIGURE };
      });
      const all = () => {
        for (const m of lists) {
          gl.bindVertexArray(m.array);
          gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.copies);
        }
      };
      // First what is behind houses, as a see-through shape in the team's colour, each point once.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthFunc(gl.GREATER);
      gl.depthMask(false);
      gl.uniform1i(ready.pass, 1);
      all();
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.BLEND);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
      gl.uniform1i(ready.pass, 2);
      all();
      gl.uniform1i(ready.pass, 0);
      all();
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', back);
    },
  };
}

interface Mesh {
  vertices: ArrayBuffer;
  indices: Uint32Array;
}

function groundMesh(city: City, hills: Hills): Mesh {
  // x, y, height, whether to draw lines of equal height.
  const at: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const vertex = (x: number, y: number, c: [number, number, number], lines: number): number => {
    const h = hills.at(x, y);
    // Light from the north-west, and higher ground a little brighter.
    const slope = (hills.at(x + 12, y) - hills.at(x - 12, y) + hills.at(x, y + 12) - hills.at(x, y - 12)) / 24;
    const light = Math.max(0.55, Math.min(2.6, 1 + 1.5 * slope)) * (1 + h / 160);
    at.push(Math.round(x * UNIT), Math.round(y * UNIT), Math.round(h * UNIT), lines);
    for (const v of c) colors.push(Math.min(255, Math.round(v * light)));
    colors.push(255);
    return at.length / 4 - 1;
  };
  const quad = (points: number[], c: [number, number, number], lines = 0) => {
    const [n] = [0, 2, 4, 6].map((i) => vertex(points[i], points[i + 1], c, lines));
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  /** A triangle, cut up until each piece is small enough to lie on the ground. */
  const triangle = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: [number, number, number], lines: number): void => {
    const [ab, bc, ca] = [(ax - bx) ** 2 + (ay - by) ** 2, (bx - cx) ** 2 + (by - cy) ** 2, (cx - ax) ** 2 + (cy - ay) ** 2];
    const long = Math.max(ab, bc, ca);
    if (long <= PIECE * PIECE) {
      indices.push(vertex(ax, ay, c, lines), vertex(bx, by, c, lines), vertex(cx, cy, c, lines));
      return;
    }
    if (long === ab) {
      const [x, y] = [(ax + bx) / 2, (ay + by) / 2];
      triangle(ax, ay, x, y, cx, cy, c, lines);
      triangle(x, y, bx, by, cx, cy, c, lines);
    } else if (long === bc) triangle(bx, by, cx, cy, ax, ay, c, lines);
    else triangle(cx, cy, ax, ay, bx, by, c, lines);
  };
  const area = (rings: number[][], color: string, lines: number) => {
    const flat: number[] = [];
    const holes: number[] = [];
    rings.forEach((ring, i) => {
      if (i > 0) holes.push(flat.length / 2);
      flat.push(...unpack(ring));
    });
    const c = rgb(color);
    const cut = earcut(flat, holes);
    for (let i = 0; i < cut.length; i += 3) {
      const [k, l, m] = [cut[i] * 2, cut[i + 1] * 2, cut[i + 2] * 2];
      triangle(flat[k], flat[k + 1], flat[l], flat[l + 1], flat[m], flat[m + 1], c, lines);
    }
  };
  const line = (points: number[], width: number, color: string) => {
    const c = rgb(color);
    for (let i = 2; i < points.length; i += 2) {
      const [ax, ay, bx, by] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
      const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
      const [ux, uy] = [((bx - ax) / d) * width * 0.5, ((by - ay) / d) * width * 0.5];
      const parts = Math.ceil(d / PIECE);
      for (let k = 0; k < parts; k++) {
        // Reach a little past both ends, so that bends and junctions close.
        const [from, to] = [(k / parts) * d - width * 0.35, ((k + 1) / parts) * d + width * 0.35];
        const [px, py, qx, qy] = [ax + ((bx - ax) * from) / d, ay + ((by - ay) * from) / d, ax + ((bx - ax) * to) / d, ay + ((by - ay) * to) / d];
        quad([px - uy, py + ux, qx - uy, qy + ux, qx + uy, qy - ux, px + uy, py - ux], c);
      }
    }
  };
  const { width, height, file } = city;
  const land = rgb(GROUND.land);
  const step = 40;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const [r, b] = [Math.min(width, x + step), Math.min(height, y + step)];
      quad([x, y, r, y, r, b, x, b], land, 1);
    }
  }
  for (const rings of file.parks) area(rings, GROUND.park, 1);
  for (const rings of file.water) area(rings, GROUND.water, 0);
  for (const track of file.rail) line(unpack(track), 5, GROUND.rail);
  for (let level = 0; level < 4; level++) {
    for (const e of city.edges) if (!e.metro && !e.bridge && e.level === level) line(e.points, WIDTHS[level], STREETS[level]);
  }
  for (const e of city.edges) {
    if (!e.bridge) continue;
    line(e.points, WIDTHS[e.level] + 6, '#0a0b11');
    line(e.points, WIDTHS[e.level], BRIDGE);
  }
  const count = at.length / 4;
  const vertices = new ArrayBuffer(count * 12);
  const shorts = new Int16Array(vertices);
  const bytes = new Uint8Array(vertices);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) {
      shorts[i * 6 + k] = at[i * 4 + k];
      bytes[i * 12 + 8 + k] = colors[i * 4 + k];
    }
  }
  return { vertices, indices: new Uint32Array(indices) };
}

function houseMesh(city: City, hills: Hills): Mesh & { tiles: Array<{ x: number; y: number; from: number; count: number }> } {
  const byTile = new Map<number, number[]>();
  const wide = Math.ceil(city.width / TILE);
  const { buildings } = city.file;
  buildings.forEach((b, i) => {
    const tile = Math.floor(b[4] / TILE) * wide + Math.floor(b[3] / TILE);
    byTile.set(tile, [...(byTile.get(tile) ?? []), i]);
  });
  // x, y, h, block, then tone, special, variation, roof.
  const out: number[] = [];
  const indices: number[] = [];
  const tiles: Array<{ x: number; y: number; from: number; count: number }> = [];
  for (const [tile, list] of byTile) {
    const from = indices.length;
    for (const i of list) {
      const [height, block, flag] = buildings[i];
      const ring = unpack(buildings[i], 3);
      const { floor, foot } = baseOf(hills, ring);
      const top = floor + height;
      const variation = ((i * 7919) % 97) / 97;
      const special = flag === 1 ? 255 : 0;
      const vertex = (x: number, y: number, h: number, tone: number, roof: number) => {
        out.push(Math.round(x * UNIT), Math.round(y * UNIT), Math.round(h * UNIT), block + 1, Math.round(tone * 255), special, Math.round(variation * 255), roof);
      };
      let area = 0;
      for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) area += ring[j] * ring[k + 1] - ring[k] * ring[j + 1];
      const way = area > 0 ? 1 : -1;
      let n = out.length / 8;
      for (let k = 0; k < ring.length; k += 2) vertex(ring[k], ring[k + 1], top, 0.95, 255);
      for (const k of earcut(ring)) indices.push(n + k);
      for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) {
        const [ax, ay, bx, by] = [ring[j], ring[j + 1], ring[k], ring[k + 1]];
        const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
        // The way the wall faces; those facing north are never seen.
        const [nx, ny] = [((by - ay) / d) * way, (-(bx - ax) / d) * way];
        if (ny < -0.02) continue;
        const tone = 0.42 + 0.2 * ny + 0.14 * nx;
        n = out.length / 8;
        vertex(ax, ay, top, tone, 0);
        vertex(bx, by, top, tone, 0);
        vertex(bx, by, foot, tone * 0.8, 0);
        vertex(ax, ay, foot, tone * 0.8, 0);
        indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }
    tiles.push({ x: (tile % wide) * TILE, y: Math.floor(tile / wide) * TILE, from, count: indices.length - from });
  }
  const count = out.length / 8;
  const vertices = new ArrayBuffer(count * 12);
  const shorts = new Int16Array(vertices);
  const words = new Uint16Array(vertices);
  const bytes = new Uint8Array(vertices);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) shorts[i * 6 + k] = out[i * 8 + k];
    words[i * 6 + 3] = out[i * 8 + 3];
    for (let k = 0; k < 4; k++) bytes[i * 12 + 8 + k] = out[i * 8 + 4 + k];
  }
  return { vertices, indices: new Uint32Array(indices), tiles };
}
