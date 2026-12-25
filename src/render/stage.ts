// The map on the screen: camera, city, overlay and touch. The panels tell it what to point out and
// hear from it what was tapped.
import { listen } from '../input/gestures.ts';
import { nearestNode, type City } from '../sim/city.ts';
import type { View } from '../sim/view.ts';
import { createCamera, FLAT, groundX, groundY, keepInside, screenX, screenY, ZOOM, zoomAt, type Camera } from './camera.ts';
import { Motion } from './motion.ts';
import { badges, drawOverlay, prominent, type Drawing, type Mark } from './overlay.ts';
import { createScene, type Scene } from './scene.ts';

/** What is under a finger. Several things can be; the panels decide what was meant. */
export interface Hit {
  x: number;
  y: number;
  node: number;
  teams: number[];
  site: number;
  bridge: number;
  /** Edge of a built link, or -1. */
  link: number;
}

export type Highlights = Omit<Drawing, 'view' | 'motion' | 'marks'>;

export const NOTHING: Highlights = {
  team: -1, site: -1, targets: [], choices: null, start: -1, plan: null, lines: { orders: [], routes: [], links: [] },
};

const REACH = 26;
/** More often than this looks no smoother on a map, and costs battery. */
const FRAME_MS = 1000 / 40;

export class Stage {
  readonly cam: Camera;
  onTap: (hit: Hit) => void = () => undefined;
  onHold: (hit: Hit) => void = () => undefined;
  onSecond: (hit: Hit) => void = () => undefined;
  highlights: Highlights = NOTHING;
  /** Called whenever the picture has moved. */
  onLook: () => void = () => undefined;

  private readonly city: City;
  private readonly scene: Scene | null;
  private readonly over: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly motion = new Motion();
  private readonly stops: Array<() => void> = [];
  private view: View | null = null;
  private marks: Mark[] = [];
  private fling = { x: 0, y: 0 };
  private glide: { x: number; y: number; zoom: number } | null = null;
  private request = 0;
  private lastFrame = 0;
  private lastDrawn = 0;

  constructor(ground: HTMLCanvasElement, over: HTMLCanvasElement, city: City) {
    this.city = city;
    this.over = over;
    this.ctx = over.getContext('2d')!;
    this.cam = createCamera(city);
    this.scene = createScene(ground, city);
    const observer = new ResizeObserver(([entry]) => this.resize(entry.contentRect.width, entry.contentRect.height));
    observer.observe(over.parentElement!);
    this.stops.push(
      () => observer.disconnect(),
      listen(over, {
        tap: (x, y) => this.onTap(this.pick(x, y)),
        hold: (x, y) => this.onHold(this.pick(x, y)),
        second: (x, y) => this.onSecond(this.pick(x, y)),
        drag: (dx, dy) => {
          this.glide = null;
          this.fling = { x: 0, y: 0 };
          this.cam.x -= dx / this.cam.zoom;
          this.cam.y += groundY(this.cam, 0) - groundY(this.cam, dy);
          keepInside(this.cam, city);
          this.onLook();
        },
        fling: (x, y) => (this.fling = { x, y }),
        zoom: (x, y, by) => {
          this.glide = null;
          zoomAt(this.cam, city, x, y, this.cam.zoom * by);
          this.onLook();
        },
      }),
    );
    this.request = requestAnimationFrame(this.frame);
  }

  get works(): boolean {
    return this.scene !== null;
  }

  dispose(): void {
    cancelAnimationFrame(this.request);
    for (const stop of this.stops) stop();
    this.scene?.dispose();
  }

  private resize(width: number, height: number): void {
    if (width === 0 || height === 0) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    Object.assign(this.cam, { width, height });
    keepInside(this.cam, this.city);
    this.scene?.resize(width, height, ratio);
    this.over.width = Math.round(width * ratio);
    this.over.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.onLook();
  }

  /** How much of the map the panels cover. */
  cover(top: number, right: number, bottom: number): void {
    if (this.cam.top === top && this.cam.bottom === bottom && this.cam.right === right) return;
    Object.assign(this.cam, { top, right, bottom });
    keepInside(this.cam, this.city);
  }

  update(view: View): void {
    if (view === this.view) return;
    if (this.view?.teams !== view.teams) this.motion.update(view, performance.now());
    this.view = view;
    this.scene?.paint(view.sites.map((s) => s.owner), view.sites.map((s) => !s.seen));
  }

  mark(x: number, y: number, color = '#ffffff'): void {
    const now = performance.now();
    this.marks = [...this.marks.filter((m) => now - m.born < 2400), { x, y, color, born: now }];
  }

  /** Move the view there, smoothly unless told otherwise. */
  look(x: number, y: number, zoom = this.cam.zoom, now = false): void {
    this.fling = { x: 0, y: 0 };
    if (now) {
      Object.assign(this.cam, { x, y, zoom });
      keepInside(this.cam, this.city);
      this.onLook();
    } else this.glide = { x, y, zoom };
  }

  /** Bring a place out from under a panel that covers the screen from `below` down. */
  uncover(y: number, below: number): void {
    const off = screenY(this.cam, y) - (this.cam.top + (below - this.cam.top) * 0.6);
    if (screenY(this.cam, y) > below - 40) this.look(this.cam.x, this.cam.y + off / this.cam.zoom / FLAT);
  }

  /** Between the whole city and the streets around the middle of the screen. */
  toggleZoom(): void {
    this.glide = { x: this.cam.x, y: this.cam.y, zoom: this.cam.zoom < 0.3 ? ZOOM.district : ZOOM.city };
  }

  /** Where a team is drawn right now. */
  whereIs(team: number): { x: number; y: number } | null {
    return this.motion.at(team, performance.now());
  }

  private pick(sx: number, sy: number): Hit {
    const { cam, city, view } = this;
    const [x, y] = [groundX(cam, sx), groundY(cam, sy)];
    const hit: Hit = { x, y, node: nearestNode(city, x, y), teams: [], site: -1, bridge: 0, link: -1 };
    if (!view) return hit;
    const d = { view, motion: this.motion, ...this.highlights };
    const teams = badges(cam, d, performance.now())
      .map((b) => ({ id: b.t.id, off: Math.hypot(b.x - sx, b.y - sy) }))
      .filter((b) => b.off < REACH)
      .sort((a, b) => a.off - b.off);
    let least = REACH;
    city.sites.forEach((s, i) => {
      const off = Math.hypot(screenX(cam, s.x) - sx, screenY(cam, s.y) - sy) + (prominent(cam, d, i) ? 0 : 8);
      if (off < least) {
        least = off;
        hit.site = i;
      }
    });
    // Teams stand right over the building they are in: the nearer of the two is meant.
    hit.teams = teams.filter((b) => b.off <= least).map((b) => b.id);
    least = REACH;
    city.bridgeAt.forEach((b, i) => {
      const off = Math.hypot(screenX(cam, b.x) - sx, screenY(cam, b.y) - sy);
      if (off < least) {
        least = off;
        hit.bridge = i + 1;
      }
    });
    least = 18;
    for (const l of view.links) {
      const [a, b] = [city.nodes[l.a], city.nodes[l.b]];
      const [ax, ay, bx, by] = [screenX(cam, a.x), screenY(cam, a.y), screenX(cam, b.x), screenY(cam, b.y)];
      const t = Math.max(0, Math.min(1, ((sx - ax) * (bx - ax) + (sy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      const off = Math.hypot(ax + (bx - ax) * t - sx, ay + (by - ay) * t - sy);
      if (off < least) {
        least = off;
        hit.link = l.edge;
      }
    }
    return hit;
  }

  private frame = (now: number): void => {
    this.request = requestAnimationFrame(this.frame);
    if (now - this.lastDrawn < FRAME_MS - 4 && !this.glide && this.fling.x === 0) return;
    this.lastDrawn = now;
    const dt = Math.min(50, now - this.lastFrame);
    this.lastFrame = now;
    const { cam, city } = this;
    if (this.glide) {
      const k = 1 - Math.exp(-dt / 90);
      cam.zoom *= (this.glide.zoom / cam.zoom) ** k;
      cam.x += (this.glide.x - cam.x) * k;
      cam.y += (this.glide.y - cam.y) * k;
      const near = Math.abs(this.glide.x - cam.x) * cam.zoom < 1 && Math.abs(this.glide.y - cam.y) * cam.zoom < 1 && Math.abs(this.glide.zoom / cam.zoom - 1) < 0.01;
      keepInside(cam, city);
      if (near) this.glide = null;
      this.onLook();
    } else if (this.fling.x || this.fling.y) {
      cam.x -= (this.fling.x * dt) / cam.zoom;
      cam.y += groundY(cam, 0) - groundY(cam, this.fling.y * dt);
      const slow = Math.exp(-dt / 170);
      this.fling = { x: this.fling.x * slow, y: this.fling.y * slow };
      if (Math.hypot(this.fling.x, this.fling.y) < 0.02) this.fling = { x: 0, y: 0 };
      keepInside(cam, city);
      this.onLook();
    }
    this.scene?.draw(cam);
    if (!this.view) return;
    drawOverlay(this.ctx, city, cam, { view: this.view, motion: this.motion, marks: this.marks, ...this.highlights }, now);
  };
}
