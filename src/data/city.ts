import { createHills, type Hills, type HillsFile } from '../render/hills.ts';
import { createCity, type City, type MapFile } from '../sim/city.ts';
import heights from './budapest-hills.json';
import file from './budapest.json';

let city: City | null = null;
export const budapest = (): City => (city ??= createCity(file as unknown as MapFile));

let hills: Hills | null = null;
export const budapestHills = (): Hills => (hills ??= createHills(heights as HillsFile, budapest()));
