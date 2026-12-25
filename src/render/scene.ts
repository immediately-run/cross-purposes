// The city itself, drawn with WebGL: ground, streets, and buildings that take the colour of whoever
// holds their block. It only draws when the camera or a colour has changed.
import earcut from 'earcut';
import { unpack, type City } from '../sim/city.ts';
import { FLAT, groundX, groundY, RISE, shift, type Camera } from './camera.ts';
import { BRIDGE, GROUND, PLAYER_COLORS, rgb, STREETS } from './palette.ts';

const TILE = 420;
/** Vertex coordinates are stored in quarter metres. */
const UNIT = 4;
const WIDTHS = [5, 8, 12, 17];

const FLAT_VERTEX = `#version 300 es
in vec2 a_at;
in vec4 a_color;
uniform vec4 u_view;
uniform vec2 u_shift;
out vec4 v_color;
void main() {
  vec2 p = a_at / ${UNIT}.0 - u_view.xy;
  gl_Position = vec4(p.x * u_view.z + u_shift.x, -p.y * ${FLAT.toFixed(6)} * u_view.w + u_shift.y, 0.0, 1.0);
  v_color = a_color;
}`;

const FLAT_FRAGMENT = `#version 300 es
precision mediump float;
in vec4 v_color;
out vec4 color;
void main() { color = v_color; }`;

const HOUSE_VERTEX = `#version 300 es
in vec3 a_at;
in uint a_block;
in vec4 a_tone;
uniform vec4 u_view;
uniform vec2 u_shift;
uniform mediump sampler2D u_blocks;
flat out vec4 v_color;
flat out float v_pattern;
out vec2 v_at;
void main() {
  vec3 p = a_at / ${UNIT}.0;
  vec2 q = p.xy - u_view.xy;
  float up = -q.y * ${FLAT.toFixed(6)} + p.z * ${RISE.toFixed(6)};
  // Further north is further away; a roof is nearer than the foot of its wall.
  float depth = clamp((-q.y * 0.6428 - p.z * 0.345) / 6000.0, -0.99, 0.99);
  gl_Position = vec4(q.x * u_view.z + u_shift.x, up * u_view.w + u_shift.y, depth, 1.0);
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
  draw: (cam: Camera) => void;
  triangles: number;
  dispose: () => void;
}

export function createScene(canvas: HTMLCanvasElement, city: City): Scene | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power' });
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
    const ground = groundMesh(city);
    const houses = houseMesh(city);
    const flat = program(FLAT_VERTEX, FLAT_FRAGMENT);
    const house = program(HOUSE_VERTEX, HOUSE_FRAGMENT);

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
    attribute(flat, 'a_at', 2, gl.SHORT, false, 8, 0);
    attribute(flat, 'a_color', 4, gl.UNSIGNED_BYTE, true, 8, 4);
    const houseArray = buffers(houses.vertices, houses.indices);
    attribute(house, 'a_at', 3, gl.SHORT, false, 12, 0);
    attribute(house, 'a_block', 1, gl.UNSIGNED_SHORT, false, 12, 6);
    attribute(house, 'a_tone', 4, gl.UNSIGNED_BYTE, true, 12, 8);

    const blocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blocks);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const at = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
    return {
      flat, house, groundArray, houseArray, groundCount: ground.indices.length, tiles: houses.tiles,
      triangles: (ground.indices.length + houses.indices.length) / 3,
      flatView: at(flat, 'u_view'), flatShift: at(flat, 'u_shift'),
      houseView: at(house, 'u_view'), houseShift: at(house, 'u_shift'), detail: at(house, 'u_detail'),
    };
  };

  let ready = start();
  const rows = city.sites.length + 1;
  const pixels = new Uint8Array(rows * 2 * 4);
  let last = '';
  let dirty = true;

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
    draw(cam) {
      const key = `${cam.x.toFixed(2)},${cam.y.toFixed(2)},${cam.zoom.toFixed(4)},${cam.width},${cam.height},${cam.top},${cam.bottom},${cam.right}`;
      if ((!dirty && key === last) || gl.isContextLost()) return;
      last = key;
      dirty = false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      const [r, g, b] = rgb('#0c0d14');
      gl.clearColor(r / 255, g / 255, b / 255, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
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
      const [north, south] = [groundY(cam, 0) - 80, groundY(cam, cam.height) + 120];
      for (const t of ready.tiles) {
        if (t.x > right || t.x + TILE < left || t.y > south || t.y + TILE < north) continue;
        gl.drawElements(gl.TRIANGLES, t.count, gl.UNSIGNED_INT, t.from * 4);
      }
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

function groundMesh(city: City): Mesh {
  const at: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const vertex = (x: number, y: number, c: [number, number, number]) => {
    at.push(Math.round(x * UNIT), Math.round(y * UNIT));
    colors.push(...c, 255);
  };
  const quad = (points: number[], c: [number, number, number]) => {
    const n = at.length / 2;
    for (let i = 0; i < 8; i += 2) vertex(points[i], points[i + 1], c);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  const area = (rings: number[][], color: string) => {
    const flat: number[] = [];
    const holes: number[] = [];
    rings.forEach((ring, i) => {
      if (i > 0) holes.push(flat.length / 2);
      flat.push(...unpack(ring));
    });
    const n = at.length / 2;
    const c = rgb(color);
    for (let i = 0; i < flat.length; i += 2) vertex(flat[i], flat[i + 1], c);
    for (const i of earcut(flat, holes)) indices.push(n + i);
  };
  const line = (points: number[], width: number, color: string) => {
    const c = rgb(color);
    for (let i = 2; i < points.length; i += 2) {
      const [ax, ay, bx, by] = [points[i - 2], points[i - 1], points[i], points[i + 1]];
      const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
      const [ux, uy] = [((bx - ax) / d) * width * 0.5, ((by - ay) / d) * width * 0.5];
      // Reach a little past both ends, so that bends and junctions close.
      quad([ax - ux * 0.7 - uy, ay - uy * 0.7 + ux, bx + ux * 0.7 - uy, by + uy * 0.7 + ux, bx + ux * 0.7 + uy, by + uy * 0.7 - ux, ax - ux * 0.7 + uy, ay - uy * 0.7 - ux], c);
    }
  };
  const { width, height, file } = city;
  quad([0, 0, width, 0, width, height, 0, height], rgb(GROUND.land));
  for (const rings of file.parks) area(rings, GROUND.park);
  for (const rings of file.water) area(rings, GROUND.water);
  for (const track of file.rail) line(unpack(track), 5, GROUND.rail);
  for (let level = 0; level < 4; level++) {
    for (const e of city.edges) if (!e.metro && !e.bridge && e.level === level) line(e.points, WIDTHS[level], STREETS[level]);
  }
  for (const e of city.edges) {
    if (!e.bridge) continue;
    line(e.points, WIDTHS[e.level] + 6, '#0a0b11');
    line(e.points, WIDTHS[e.level], BRIDGE);
  }
  const vertices = new ArrayBuffer((at.length / 2) * 8);
  const shorts = new Int16Array(vertices);
  const bytes = new Uint8Array(vertices);
  for (let i = 0; i < at.length / 2; i++) {
    shorts[i * 4] = at[i * 2];
    shorts[i * 4 + 1] = at[i * 2 + 1];
    for (let k = 0; k < 4; k++) bytes[i * 8 + 4 + k] = colors[i * 4 + k];
  }
  return { vertices, indices: new Uint32Array(indices) };
}

function houseMesh(city: City): Mesh & { tiles: Array<{ x: number; y: number; from: number; count: number }> } {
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
      const variation = ((i * 7919) % 97) / 97;
      const special = flag === 1 ? 255 : 0;
      const vertex = (x: number, y: number, h: number, tone: number, roof: number) => {
        out.push(Math.round(x * UNIT), Math.round(y * UNIT), Math.round(h * UNIT), block + 1, Math.round(tone * 255), special, Math.round(variation * 255), roof);
      };
      let area = 0;
      for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) area += ring[j] * ring[k + 1] - ring[k] * ring[j + 1];
      const way = area > 0 ? 1 : -1;
      let n = out.length / 8;
      for (let k = 0; k < ring.length; k += 2) vertex(ring[k], ring[k + 1], height, 0.95, 255);
      for (const k of earcut(ring)) indices.push(n + k);
      for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) {
        const [ax, ay, bx, by] = [ring[j], ring[j + 1], ring[k], ring[k + 1]];
        const d = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1;
        // The way the wall faces; those facing north are never seen.
        const [nx, ny] = [((by - ay) / d) * way, (-(bx - ax) / d) * way];
        if (ny < -0.02) continue;
        const tone = 0.42 + 0.2 * ny + 0.14 * nx;
        n = out.length / 8;
        vertex(ax, ay, height, tone, 0);
        vertex(bx, by, height, tone, 0);
        vertex(bx, by, 0, tone * 0.8, 0);
        vertex(ax, ay, 0, tone * 0.8, 0);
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
