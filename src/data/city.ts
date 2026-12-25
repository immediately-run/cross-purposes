import { createCity, type City, type MapFile } from '../sim/city.ts';
import file from './budapest.json';

let city: City | null = null;
export const budapest = (): City => (city ??= createCity(file as unknown as MapFile));
