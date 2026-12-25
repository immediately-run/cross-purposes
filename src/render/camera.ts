// Looking down on the city at a fixed angle, north up, without perspective: a metre is the same
// number of pixels everywhere on the screen.
import type { City } from '../sim/city.ts';

const ELEVATION = (50 * Math.PI) / 180;
/** Depth on the ground looks this much shorter. */
export const FLAT = Math.sin(ELEVATION);
/** Everything is drawn a little lower than it is, so that streets stay visible behind houses. */
export const SQUASH = 0.8;
/** Pixels up per metre of height. */
export const RISE = Math.cos(ELEVATION) * SQUASH;
/** How much nearer a metre further south, and a metre further up, is to the eye. */
export const NEARER: [south: number, up: number] = [Math.cos(ELEVATION), Math.sin(ELEVATION) * SQUASH];

export interface Camera {
  /** The point of the city in the middle of the free part of the screen. */
  x: number;
  y: number;
  /** CSS pixels per metre. */
  zoom: number;
  width: number;
  height: number;
  /** How much of the screen panels cover at each side. */
  top: number;
  bottom: number;
  right: number;
}

export const ZOOM = { city: 0.13, district: 0.85, street: 1.6, max: 3.2 };

export const createCamera = (city: City): Camera => ({
  x: city.width / 2, y: city.height / 2, zoom: ZOOM.district, width: 1, height: 1, top: 0, bottom: 0, right: 0,
});

const middle = (cam: Camera): number => cam.top + (cam.height - cam.top - cam.bottom) / 2;

export const screenX = (cam: Camera, x: number): number => (x - cam.x) * cam.zoom + (cam.width - cam.right) / 2;
export const screenY = (cam: Camera, y: number, h = 0): number => ((y - cam.y) * FLAT - h * RISE) * cam.zoom + middle(cam);

export const groundX = (cam: Camera, sx: number): number => (sx - (cam.width - cam.right) / 2) / cam.zoom + cam.x;
export const groundY = (cam: Camera, sy: number): number => (sy - middle(cam)) / cam.zoom / FLAT + cam.y;

/** Offset of the camera in clip space, for the shaders. */
export const shift = (cam: Camera): [number, number] => [-cam.right / cam.width, 1 - (2 * middle(cam)) / cam.height];

export const leastZoom = (cam: Camera, city: City): number =>
  Math.min(ZOOM.city, Math.max((cam.width - cam.right) / city.width, 0.075));

/** On a phone held upright a panel can cover this much more: the southern edge must scroll clear of it. */
const PANEL = 210;

export function keepInside(cam: Camera, city: City): void {
  cam.zoom = Math.max(leastZoom(cam, city), Math.min(ZOOM.max, cam.zoom));
  const halfX = Math.min(city.width / 2, (cam.width - cam.right) / 2 / cam.zoom - 60);
  const halfY = Math.min(city.height / 2, (cam.height - cam.top - cam.bottom) / 2 / cam.zoom / FLAT - 60);
  cam.x = Math.max(halfX, Math.min(city.width - halfX, cam.x));
  const spare = cam.right === 0 && halfY < city.height / 2 ? PANEL / cam.zoom / FLAT : 0;
  cam.y = Math.max(halfY, Math.min(city.height - halfY + spare, cam.y));
}

/** Zoom while the point under the finger stays where it is. */
export function zoomAt(cam: Camera, city: City, sx: number, sy: number, zoom: number): void {
  const [x, y] = [groundX(cam, sx), groundY(cam, sy)];
  cam.zoom = zoom;
  keepInside(cam, city);
  cam.x += x - groundX(cam, sx);
  cam.y += y - groundY(cam, sy);
  keepInside(cam, city);
}
