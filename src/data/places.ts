// Where a match can take place, and what things are called there.

export type PlaceId = 'budapest' | 'batorove-kosihy';

/** Texts name these as {ride}, {stop} and so on; `say` fills them in. */
export interface Words {
  /** The sign on a station. */
  icon: 'station' | 'bus';
  /** What people ride between stations, and what leaves with the contact of an extraction. */
  ride: string;
  leaves: string;
  stop: string;
  Stop: string;
  water: string;
  place: string;
  bridges: string;
}

export interface Place {
  id: PlaceId;
  name: string;
  words: Words;
}

export const PLACES: Record<PlaceId, Place> = {
  budapest: {
    id: 'budapest', name: 'Budapest',
    words: { icon: 'station', ride: 'metro', leaves: 'train', stop: 'station', Stop: 'Station', water: 'river', place: 'city', bridges: 'Danube bridges' },
  },
  'batorove-kosihy': {
    id: 'batorove-kosihy', name: 'Bátorove Kosihy',
    words: { icon: 'bus', ride: 'bus', leaves: 'bus', stop: 'bus stop', Stop: 'Bus stop', water: 'stream', place: 'village', bridges: 'bridges over the stream' },
  },
};

export const say = (words: Words, text: string): string => text.replace(/\{(\w+)\}/g, (whole, key: string) => words[key as keyof Words] ?? whole);
