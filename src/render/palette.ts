// Colours of the map. The four players differ in brightness as well as hue, and each also has a
// shape and a roof pattern of its own, so nobody has to tell them apart by colour alone.
export const PLAYER_COLORS = ['#ff7ccf', '#ffb93b', '#45c8f5', '#9be564'];
export const PLAYER_SHAPES = ['circle', 'square', 'diamond', 'hexagon'] as const;
export type Shape = (typeof PLAYER_SHAPES)[number];

export const GUARD_COLOR = '#c9c6d6';

export const colorOf = (owner: number): string => (owner < 0 ? GUARD_COLOR : PLAYER_COLORS[owner % 4]);
export const shapeOf = (owner: number): Shape => (owner < 0 ? 'circle' : PLAYER_SHAPES[owner % 4]);

export const rgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16),
];

export const GROUND: Record<'land' | 'water' | 'park' | 'rail', string> = {
  land: '#12131b', water: '#16263c', park: '#15221f', rail: '#2a2836',
};
/** From lanes to avenues. */
export const STREETS = ['#22242f', '#292b38', '#323544', '#3d4052'];
export const BRIDGE = '#5b5f78';
