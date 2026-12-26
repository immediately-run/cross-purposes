import { createHills, type Hills, type HillsFile } from '../render/hills.ts';
import { createCity, type City, type MapFile } from '../sim/city.ts';
import kosihyHeights from './batorove-kosihy-hills.json';
import kosihy from './batorove-kosihy.json';
import budapestHeights from './budapest-hills.json';
import budapest from './budapest.json';
import { PLACES, type PlaceId } from './places.ts';

const FILES: Record<PlaceId, { map: unknown; heights: HillsFile }> = {
  budapest: { map: budapest, heights: budapestHeights },
  'batorove-kosihy': { map: kosihy, heights: kosihyHeights },
};

const cities = new Map<PlaceId, City>();
export function cityOf(id: PlaceId): City {
  let city = cities.get(id);
  if (!city) cities.set(id, (city = createCity(FILES[id].map as MapFile, PLACES[id].words)));
  return city;
}

const hills = new Map<PlaceId, Hills>();
export function hillsOf(id: PlaceId): Hills {
  let found = hills.get(id);
  if (!found) hills.set(id, (found = createHills(FILES[id].heights, cityOf(id))));
  return found;
}
