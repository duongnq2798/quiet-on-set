export interface Cue { id: 'sail' | 'bell' | 'water'; label: string; atS: number; toS?: number }
export const CUES: readonly Cue[] = Object.freeze([
  { id: 'sail', label: 'Sail fills', atS: 6 },
  { id: 'bell', label: 'Buoy bell', atS: 12 },
  { id: 'water', label: 'Water settles', atS: 17, toS: 20 },
]);
export const cueById = (id: string | null) => CUES.find((c) => c.id === id) ?? null;
