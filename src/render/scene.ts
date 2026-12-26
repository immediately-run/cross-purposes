// The city and everybody in it, drawn with WebGL: hills, streets, buildings that take the colour of
// whoever holds their block, and figures that disappear behind them. It only draws when something moved.
import earcut from 'earcut';
import { unpack, type City } from '../sim/city.ts';
import { FLAT, groundX, groundY, NEARER, RISE, shift, type Camera } from './camera.ts';
import { baseOf, type Hills } from './hills.ts';
import { MODELS, type ModelName } from './models.ts';
import { BRIDGE, GROUND, PLAYER_COLORS, rgb, STREETS } from './palette.ts';
import { setBack } from './streets.ts';
import { PER_FIGURE, PER_PATCH, STRETCH, type Crowd } from './units.ts';

const TILE = 420;
/** Vertex coordinates are stored in quarter metres. */
const UNIT = 4;
const WIDTHS = [8, 12, 15, 19];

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

/** People and vehicles: colours by what they are made of, and legs with hips and knees. */
const UNIT_VERTEX = `#version 300 es
in vec3 a_at;
in vec3 a_normal;
in vec2 a_part;
in vec3 a_place;
in vec3 a_way;
in vec4 a_team;
in vec3 a_pose;
/** 0 the figure, 1 a dark rim around it. */
uniform int u_pass;
out vec3 v_color;
out vec3 v_normal;
/** How much it shines, and how much it glows by itself. */
flat out vec2 v_shine;
out float v_low;
${PROJECT}
vec2 turn(vec2 p, float a) { return vec2(p.x * cos(a) - p.y * sin(a), p.y * cos(a) + p.x * sin(a)); }
const vec3 STUFF[16] = vec3[16](vec3(0.0), vec3(0.0), vec3(0.88, 0.67, 0.53), vec3(0.10, 0.10, 0.13), vec3(0.52, 0.55, 0.62), vec3(0.88, 0.89, 0.94),
  vec3(0.93, 0.70, 0.30), vec3(0.98, 0.50, 0.15), vec3(0.33, 0.37, 0.40), vec3(0.76, 0.66, 0.50), vec3(0.17, 0.20, 0.36), vec3(0.09, 0.15, 0.24),
  vec3(1.0, 0.95, 0.78), vec3(1.0, 0.16, 0.12), vec3(0.42, 0.28, 0.19), vec3(0.47, 0.47, 0.40));
void main() {
  vec3 p = a_at;
  vec3 n = a_normal;
  int part = int(a_part.y + 0.5);
  float gait = a_pose.x;
  float kneel = a_pose.z;
  if (part >= 1 && part <= 4) {
    bool left = part <= 2;
    float s = a_team.w + (left ? 0.0 : 3.14159);
    float hip = mix(0.45 * gait * sin(s), left ? 1.45 : 0.0, kneel);
    float knee = mix(gait * (0.1 + 0.95 * max(0.0, cos(s))), left ? 1.45 : 1.5, kneel);
    if (part == 2 || part == 4) {
      p.yz = turn(p.yz - vec2(0.0, 0.27), -knee) + vec2(0.0, 0.27);
      n.yz = turn(n.yz, -knee);
    }
    p.yz = turn(p.yz - vec2(0.0, 0.5), hip) + vec2(0.0, 0.5);
    n.yz = turn(n.yz, hip);
  } else if (part >= 6) {
    float swing = 0.5 * gait * sin(a_team.w + (part == 6 ? 3.14159 : 0.0));
    p.yz = turn(p.yz - vec2(0.0, 0.77), swing) + vec2(0.0, 0.77);
    n.yz = turn(n.yz, swing);
  } else if (part == 5) p.z += 0.13 * a_pose.y;
  // Up and down with every step, and leaning into the walk.
  p.z += gait * 0.022 * (cos(2.0 * a_team.w) - 1.0) - kneel * 0.235;
  p.y += gait * 0.06 * max(0.0, p.z - 0.45);
  if (u_pass == 1) p += n * 0.026;
  vec2 right = vec2(-a_way.y, a_way.x);
  vec3 world = vec3(right * p.x + a_way.xy * p.y, p.z * ${STRETCH.toFixed(2)}) * a_way.z;
  v_normal = vec3(right * n.x + a_way.xy * n.y, n.z);
  int m = int(a_part.x + 0.5);
  v_color = m == 0 ? a_team.rgb : m == 1 ? a_team.rgb * 0.45 : STUFF[m];
  v_shine = vec2(m == 11 ? 1.0 : m == 0 || m == 4 || m == 5 ? 0.3 : 0.08, m == 12 || m == 13 ? 1.0 : 0.0);
  v_low = p.z;
  // A little towards the eye, so that nobody sinks into the wall they walk along.
  gl_Position = project(a_place + world, u_pass == 1 ? 1.0 : 5.0);
}`;

const UNIT_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_color;
in vec3 v_normal;
flat in vec2 v_shine;
in float v_low;
uniform highp int u_pass;
uniform float u_alpha;
out vec4 color;
const vec3 EYE = vec3(0.0, ${NEARER[0].toFixed(4)}, ${Math.sin((50 * Math.PI) / 180).toFixed(4)});
const vec3 SUN = vec3(-0.46, 0.38, 0.80);
void main() {
  if (u_pass == 1) {
    color = vec4(0.03, 0.03, 0.055, 1.0);
    return;
  }
  vec3 n = normalize(v_normal);
  if (dot(n, EYE) < 0.0) n = -n;
  // Light from the north-west as on the houses, a sky that is a little blue, and darker towards the feet.
  float sun = max(0.0, dot(n, SUN));
  vec3 light = vec3(0.98, 0.92, 0.84) * sun * 0.72 + mix(vec3(0.30, 0.28, 0.36), vec3(0.56, 0.58, 0.68), n.z * 0.5 + 0.5);
  light *= mix(0.68, 1.0, smoothstep(0.0, 0.45, v_low));
  float edge = 1.0 - max(0.0, dot(n, EYE));
  float glint = pow(max(0.0, dot(n, normalize(SUN + EYE))), 24.0);
  vec3 c = v_color * light + vec3(0.75, 0.82, 1.0) * (glint * v_shine.x * 0.8 + edge * edge * edge * 0.22);
  color = vec4(mix(c, v_color * 1.15, v_shine.y), u_alpha);
}`;

/** Everything as far away as can be. */
const AWAY_VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 1.0, 1.0); }`;
const AWAY_FRAGMENT = `#version 300 es
precision mediump float;
out vec4 color;
void main() { color = vec4(0.0); }`;

/** Soft patches on the ground: shadows under everybody, headlights ahead of vehicles. */
const PATCH_VERTEX = `#version 300 es
in vec2 a_corner;
in vec3 a_place;
in vec4 a_way;
in vec4 a_light;
out vec2 v_at;
out vec4 v_light;
${PROJECT}
void main() {
  vec2 right = vec2(-a_way.y, a_way.x);
  gl_Position = project(a_place + vec3(a_way.xy * a_corner.y * a_way.z + right * a_corner.x * a_way.w, 0.0), 3.0);
  v_at = a_corner;
  v_light = a_light;
}`;

const PATCH_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 v_at;
in vec4 v_light;
out vec4 color;
void main() {
  float soft = max(0.0, 1.0 - dot(v_at, v_at));
  color = v_light * soft * (v_light.a > 0.0 ? min(1.0, soft * 2.0) : soft);
}`;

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

  const rings = setBack(city);
  const start = () => {
    const ground = groundMesh(city, hills);
    const houses = houseMesh(city, hills, rings);
    const flat = program(FLAT_VERTEX, FLAT_FRAGMENT);
    const house = program(HOUSE_VERTEX, HOUSE_FRAGMENT);
    const unit = program(UNIT_VERTEX, UNIT_FRAGMENT);
    const away = program(AWAY_VERTEX, AWAY_FRAGMENT);
    const patch = program(PATCH_VERTEX, PATCH_FRAGMENT);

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
      for (const [attr, size, offset] of [['a_place', 3, 0], ['a_way', 3, 12], ['a_team', 4, 24], ['a_pose', 3, 40]] as const) {
        attribute(unit, attr, size, gl.FLOAT, false, PER_FIGURE * 4, offset);
        gl.vertexAttribDivisor(gl.getAttribLocation(unit, attr), 1);
      }
      models.set(name, { array, places, count: model.indices.length });
    }

    const patchArray = buffers(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]).buffer, new Uint32Array([0, 1, 2, 0, 2, 3]));
    attribute(patch, 'a_corner', 2, gl.FLOAT, false, 8, 0);
    const patches = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, patches);
    for (const [attr, size, offset] of [['a_place', 3, 0], ['a_way', 4, 12], ['a_light', 4, 28]] as const) {
      attribute(patch, attr, size, gl.FLOAT, false, PER_PATCH * 4, offset);
      gl.vertexAttribDivisor(gl.getAttribLocation(patch, attr), 1);
    }

    const blocks = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blocks);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const at = (p: WebGLProgram, name: string) => gl.getUniformLocation(p, name);
    return {
      flat, house, unit, away, patch, patchArray, patches, models, groundArray, houseArray, groundCount: ground.indices.length, tiles: houses.tiles,
      triangles: (ground.indices.length + houses.indices.length) / 3,
      flatView: at(flat, 'u_view'), flatShift: at(flat, 'u_shift'),
      houseView: at(house, 'u_view'), houseShift: at(house, 'u_shift'), detail: at(house, 'u_detail'),
      unitView: at(unit, 'u_view'), unitShift: at(unit, 'u_shift'), pass: at(unit, 'u_pass'), alpha: at(unit, 'u_alpha'),
      patchView: at(patch, 'u_view'), patchShift: at(patch, 'u_shift'),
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

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(ready.patch);
      gl.uniform4f(ready.patchView, ...view);
      gl.uniform2f(ready.patchShift, ...shift(cam));
      gl.bindBuffer(gl.ARRAY_BUFFER, ready.patches);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(crowd.patches), gl.DYNAMIC_DRAW);
      gl.bindVertexArray(ready.patchArray);
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0, crowd.patches.length / PER_PATCH);
      gl.disable(gl.BLEND);

      gl.useProgram(ready.unit);
      gl.uniform4f(ready.unitView, ...view);
      gl.uniform2f(ready.unitShift, ...shift(cam));
      gl.uniform1f(ready.alpha, 1);
      const lists = [...crowd.figures].map(([name, list]) => {
        const model = ready.models.get(name)!;
        gl.bindBuffer(gl.ARRAY_BUFFER, model.places);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
        return { ...model, copies: list.length / PER_FIGURE };
      });
      const all = (pass: 0 | 1) => {
        gl.uniform1i(ready.pass, pass);
        for (const m of lists) {
          gl.bindVertexArray(m.array);
          gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.copies);
        }
      };
      // Find out where somebody is behind a house, and forget how near the house is there.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.ALWAYS, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false);
      gl.depthFunc(gl.GREATER);
      all(0);
      gl.stencilFunc(gl.EQUAL, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.depthFunc(gl.ALWAYS);
      gl.depthMask(true);
      gl.useProgram(ready.away);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // Whoever is hidden is drawn like everybody else, only fainter: first the depth alone, so that each point counts once.
      gl.useProgram(ready.unit);
      gl.depthFunc(gl.LESS);
      all(0);
      gl.colorMask(true, true, true, true);
      gl.depthFunc(gl.EQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(ready.alpha, 0.55);
      all(0);
      gl.disable(gl.BLEND);
      gl.uniform1f(ready.alpha, 1);
      gl.depthFunc(gl.LESS);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      all(1);
      all(0);
      gl.disable(gl.STENCIL_TEST);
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

function houseMesh(city: City, hills: Hills, rings: number[][]): Mesh & { tiles: Array<{ x: number; y: number; from: number; count: number }> } {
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
      const ring = rings[i];
      if (ring.length < 6) continue;
      // Roofs stay where they are although the walls have moved.
      const { floor, foot } = baseOf(hills, unpack(buildings[i], 3));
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
