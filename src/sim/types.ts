export const GRID_COLS = 16;
export const GRID_ROWS = 10;

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type WeatherType = 'clear' | 'snowmelt' | 'monsoon' | 'heatwave' | 'breeze';

export type TerrainType = 'river' | 'swale' | 'sandbar' | 'floodplain' | 'terrace';

export type PlantType = 'none' | 'cottonwood' | 'willow' | 'grass' | 'saltcedar';

export type ToolId = 'inspect' | 'cottonwood' | 'willow' | 'grass' | 'swale' | 'clear';

export interface Tile {
  x: number;
  y: number;
  terrain: TerrainType;
  elevation: number; // 0 (riverbed) to 0.85 (upper terrace)
  moisture: number; // 0..1
  organicMatter: number; // 0..1
  shade: number; // 0..1
  plant: PlantType;
  plantAge: number; // 0..1.2 (cottonwood: <0.25 seedling, <0.6 sapling, >=0.6 mature)
  plantHealth: number; // 0..1
  bloom: number; // 0..1
  pollinationBoost: number; // 0..1 decays over time, set by visiting pollinators
  seed: number; // deterministic per-tile visual seed
  pulseFlash: number; // 0..1 visual highlight feedback
}

export interface Pollinator {
  id: number;
  species: 'bee' | 'butterfly';
  x: number; // in grid coordinates (0..GRID_COLS)
  y: number; // in grid coordinates (0..GRID_ROWS)
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  wingPhase: number;
  color: string;
  dwellTimer: number;
}

export type BirdSpecies = 'flycatcher' | 'cuckoo' | 'blackbird' | 'kingfisher';

export interface Bird {
  id: number;
  species: BirdSpecies;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  state: 'flying' | 'perched';
  perchTimer: number;
  wingPhase: number;
  altitude: number; // 0..1
}

export type ParticleKind = 'rain' | 'cotton' | 'leaf' | 'pollen' | 'ripple' | 'dust';

export interface Particle {
  kind: ParticleKind;
  x: number; // grid coords
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rotation: number;
}

export interface Milestone {
  id: string;
  title: string;
  description: string;
  achieved: boolean;
  progress: number; // 0..1
}

export interface SimEvent {
  id: number;
  text: string;
  season: Season;
  year: number;
  tone: 'info' | 'positive' | 'warning';
}

export interface SimMetrics {
  ecosystemHealth: number; // 0..100
  avgMoisture: number; // 0..1
  nativeCoverPct: number; // 0..100
  canopyPct: number; // 0..100
  pollinatorCount: number;
  birdCount: number;
  cottonwoodCount: number;
  matureCottonwoodCount: number;
  willowCount: number;
  grassCount: number;
  saltcedarCount: number;
  swaleCount: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  sound?: 'plant' | 'water' | 'clear' | 'error' | 'inspect';
}
