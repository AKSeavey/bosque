import {
  ActionResult,
  Bird,
  BirdSpecies,
  GRID_COLS,
  GRID_ROWS,
  Milestone,
  Particle,
  Pollinator,
  Season,
  SimEvent,
  SimMetrics,
  TerrainType,
  Tile,
  ToolId,
  WeatherType,
} from './types';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_DURATION_SEC = 18; // 72 seconds per full year at 1x speed

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class BosqueEngine {
  public tiles: Tile[][] = [];
  public pollinators: Pollinator[] = [];
  public birds: Bird[] = [];
  public particles: Particle[] = [];
  public events: SimEvent[] = [];
  public milestones: Milestone[] = [];

  public year = 1;
  public seasonIndex = 0; // 0: spring, 1: summer, 2: autumn, 3: winter
  public seasonTime = 2.5; // start slightly into spring
  public totalTime = 0;
  public speed = 1; // 0 = paused, 1 = normal, 2 = fast

  public weather: WeatherType = 'snowmelt';
  public weatherTimer = 10;
  public riverLevel = 0.72; // 0.35 (low baseflow) to 1.0 (overbank flood)
  public waterPulseCharge = 1.0; // 0..1
  public waterPulseTimer = 0; // >0 while active
  public waterPulsesTriggered = 0;

  private rng: () => number;
  private nextAgentId = 1;
  private nextEventId = 1;
  private ecoAccum = 0;
  private metricsCache: SimMetrics;
  private onMilestoneCallback?: (milestone: Milestone) => void;
  private onBirdArrivalCallback?: () => void;

  constructor(seed = 202605) {
    this.rng = seededRandom(seed);
    this.initMilestones();
    this.initWorld();
    this.updateShade();
    this.metricsCache = this.computeMetrics();
    this.addEvent(
      'Spring snowmelt swells the Rio Grande. Restore native vegetation and water flow.',
      'info',
    );
  }

  public setCallbacks(callbacks: {
    onMilestone?: (m: Milestone) => void;
    onBirdArrival?: () => void;
  }): void {
    this.onMilestoneCallback = callbacks.onMilestone;
    this.onBirdArrivalCallback = callbacks.onBirdArrival;
  }

  public reset(seed = Math.floor(Math.random() * 1_000_000)): void {
    this.rng = seededRandom(seed);
    this.pollinators = [];
    this.birds = [];
    this.particles = [];
    this.events = [];
    this.year = 1;
    this.seasonIndex = 0;
    this.seasonTime = 2.5;
    this.totalTime = 0;
    this.weather = 'snowmelt';
    this.weatherTimer = 10;
    this.riverLevel = 0.72;
    this.waterPulseCharge = 1.0;
    this.waterPulseTimer = 0;
    this.waterPulsesTriggered = 0;
    this.ecoAccum = 0;
    this.initMilestones();
    this.initWorld();
    this.updateShade();
    this.metricsCache = this.computeMetrics();
    this.addEvent(
      'A new stretch of the Rio Grande bosque awaits stewardship.',
      'info',
    );
  }

  public get season(): Season {
    return SEASONS[this.seasonIndex];
  }

  public get seasonProgress(): number {
    return clamp(this.seasonTime / SEASON_DURATION_SEC, 0, 1);
  }

  public get yearProgress(): number {
    return (this.seasonIndex + this.seasonProgress) / 4;
  }

  public get metrics(): SimMetrics {
    return this.metricsCache;
  }

  public getTile(x: number, y: number): Tile | null {
    if (x < 0 || x >= GRID_COLS || y < 0 || y >= GRID_ROWS) return null;
    return this.tiles[y][x];
  }

  private initMilestones(): void {
    this.milestones = [
      {
        id: 'sprouts',
        title: 'First Sprouts',
        description: 'Establish 20 patches of native vegetation (cottonwood, willow, or grasses).',
        achieved: false,
        progress: 0,
      },
      {
        id: 'living-water',
        title: 'Living Water',
        description: 'Dig 2+ side-channel swales and release a seasonal Water Pulse.',
        achieved: false,
        progress: 0,
      },
      {
        id: 'meadow-buzz',
        title: 'Buzzing Meadow',
        description: 'Support 12+ active native pollinators across blooming patches.',
        achieved: false,
        progress: 0,
      },
      {
        id: 'canopy-song',
        title: 'Canopy & Song',
        description: 'Grow 6+ mature cottonwoods with willow cover to attract 6+ riparian birds.',
        achieved: false,
        progress: 0,
      },
      {
        id: 'thriving-bosque',
        title: 'Thriving Bosque',
        description: 'Reach 80+ Ecosystem Health with zero invasive saltcedar.',
        achieved: false,
        progress: 0,
      },
    ];
  }

  private riverCenterY(x: number): number {
    // Gentle S-curve meandering across the valley
    const norm = x / (GRID_COLS - 1);
    return 4.5 + Math.sin(norm * Math.PI * 1.65 - 0.55) * 1.75;
  }

  private initWorld(): void {
    this.tiles = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      const row: Tile[] = [];
      for (let x = 0; x < GRID_COLS; x++) {
        const centerY = this.riverCenterY(x);
        const dist = Math.abs(y + 0.5 - centerY);

        let terrain: TerrainType;
        let elevation: number;
        let moisture: number;

        if (dist < 0.92) {
          terrain = 'river';
          elevation = 0.0;
          moisture = 1.0;
        } else if (dist < 1.85) {
          terrain = 'sandbar';
          elevation = 0.28 + (dist - 0.92) * 0.12;
          moisture = 0.62 - (dist - 0.92) * 0.12;
        } else if (dist < 3.45) {
          terrain = 'floodplain';
          elevation = 0.45 + (dist - 1.85) * 0.1;
          moisture = 0.36 - (dist - 1.85) * 0.06;
        } else {
          terrain = 'terrace';
          elevation = 0.72 + clamp((dist - 3.45) * 0.06, 0, 0.15);
          moisture = 0.2;
        }

        row.push({
          x,
          y,
          terrain,
          elevation,
          moisture: clamp(moisture + (this.rng() - 0.5) * 0.06, 0.1, 1),
          organicMatter: terrain === 'sandbar' ? 0.2 : terrain === 'floodplain' ? 0.28 : 0.15,
          shade: 0,
          plant: 'none',
          plantAge: 0,
          plantHealth: 1,
          bloom: 0,
          pollinationBoost: 0,
          seed: this.rng(),
          pulseFlash: 0,
        });
      }
      this.tiles.push(row);
    }

    // Seed a realistic degraded starting bosque with remnant natives + a few saltcedar patches
    const findLandNear = (tx: number, preferred: TerrainType[], minRow = 1): Tile | null => {
      for (const tType of preferred) {
        for (let dy = minRow; dy < GRID_ROWS; dy++) {
          const tile = this.tiles[dy][tx];
          if (tile.terrain === tType && tile.plant === 'none') return tile;
        }
      }
      return null;
    };

    // 3 surviving mature cottonwoods
    const cwCols = [3, 9, 13];
    for (const cx of cwCols) {
      const t = findLandNear(cx, ['floodplain', 'sandbar']);
      if (t) {
        t.plant = 'cottonwood';
        t.plantAge = 0.78 + this.rng() * 0.2;
        t.organicMatter = 0.55;
        t.moisture = Math.max(t.moisture, 0.52);
      }
    }

    // 4 coyote willows along river sandbars
    const willowCols = [2, 6, 10, 14];
    for (const wx of willowCols) {
      const t = findLandNear(wx, ['sandbar']);
      if (t) {
        t.plant = 'willow';
        t.plantAge = 0.7 + this.rng() * 0.25;
      }
    }

    // 5 native grass patches
    const grassCoords: [number, number][] = [
      [1, 2],
      [4, 7],
      [7, 2],
      [11, 7],
      [14, 2],
    ];
    for (const [gx, gy] of grassCoords) {
      const t = this.getTile(gx, gy);
      if (t && t.terrain !== 'river' && t.plant === 'none') {
        t.plant = 'grass';
        t.plantAge = 0.65 + this.rng() * 0.3;
      }
    }

    // 3 encroaching invasive saltcedar patches on drier floodplain/terrace
    const saltCols = [5, 8, 12];
    for (const sx of saltCols) {
      for (let y = GRID_ROWS - 1; y >= 0; y--) {
        const t = this.tiles[y][sx];
        if ((t.terrain === 'floodplain' || t.terrain === 'terrace') && t.plant === 'none') {
          t.plant = 'saltcedar';
          t.plantAge = 0.6 + this.rng() * 0.3;
          break;
        }
      }
    }

    // Spawn a couple initial pollinators so the world feels alive from second 1
    this.spawnPollinator(4.5, 4.5);
    this.spawnPollinator(10.5, 5.2);
  }

  public addEvent(text: string, tone: SimEvent['tone'] = 'info'): void {
    this.events.unshift({
      id: this.nextEventId++,
      text,
      season: this.season,
      year: this.year,
      tone,
    });
    if (this.events.length > 14) {
      this.events.length = 14;
    }
  }

  public applyTool(x: number, y: number, tool: ToolId): ActionResult {
    const tile = this.getTile(x, y);
    if (!tile) return { ok: false, message: 'Out of bounds.', sound: 'error' };

    if (tool === 'inspect') {
      return { ok: true, message: 'Inspecting patch.', sound: 'inspect' };
    }

    if (tool === 'clear') {
      if (tile.terrain === 'river') {
        return { ok: false, message: 'Cannot clear the main river channel.', sound: 'error' };
      }
      if (tile.plant === 'saltcedar') {
        tile.plant = 'none';
        tile.plantAge = 0;
        tile.pulseFlash = 1;
        this.metricsCache = this.computeMetrics();
        this.addEvent('Cleared invasive saltcedar, freeing soil moisture for natives.', 'positive');
        return { ok: true, message: 'Invasive saltcedar cleared!', sound: 'clear' };
      }
      if (tile.plant !== 'none') {
        const old = tile.plant;
        tile.plant = 'none';
        tile.plantAge = 0;
        tile.pulseFlash = 0.7;
        this.updateShade();
        this.metricsCache = this.computeMetrics();
        return { ok: true, message: `Cleared ${old}.`, sound: 'clear' };
      }
      if (tile.terrain === 'swale') {
        tile.terrain = 'floodplain';
        tile.elevation = 0.48;
        tile.pulseFlash = 0.7;
        this.metricsCache = this.computeMetrics();
        return { ok: true, message: 'Filled side-channel swale.', sound: 'clear' };
      }
      return { ok: false, message: 'Nothing to clear here.', sound: 'error' };
    }

    if (tool === 'swale') {
      if (tile.terrain === 'river') {
        return { ok: false, message: 'Already part of the main river.', sound: 'error' };
      }
      if (tile.terrain === 'swale') {
        return { ok: false, message: 'Side-channel swale already dug here.', sound: 'error' };
      }
      if (tile.plant !== 'none') {
        return { ok: false, message: 'Clear vegetation first to dig a swale.', sound: 'error' };
      }
      tile.terrain = 'swale';
      tile.elevation = 0.18;
      tile.moisture = Math.max(tile.moisture, 0.55);
      tile.pulseFlash = 1;
      this.metricsCache = this.computeMetrics();
      this.addEvent('Dug a side-channel swale to carry seasonal water inland.', 'positive');
      return { ok: true, message: 'Side-channel swale created!', sound: 'water' };
    }

    // Planting tools
    if (tile.terrain === 'river' || tile.terrain === 'swale') {
      return { ok: false, message: 'Plant along banks and floodplain, not in open water.', sound: 'error' };
    }
    if (tile.plant === 'saltcedar') {
      return { ok: false, message: 'Remove invasive saltcedar here first.', sound: 'error' };
    }
    if (tile.plant === tool) {
      return { ok: false, message: 'Already growing here.', sound: 'error' };
    }

    if (tool === 'cottonwood') {
      if (tile.moisture < 0.34) {
        return {
          ok: false,
          message: 'Too dry for a cottonwood seedling—dig a swale or trigger a Water Pulse first.',
          sound: 'error',
        };
      }
      tile.plant = 'cottonwood';
      tile.plantAge = 0.12;
      tile.plantHealth = 0.9;
      tile.pulseFlash = 1;
      this.updateShade();
      this.metricsCache = this.computeMetrics();
      return { ok: true, message: 'Planted Rio Grande cottonwood seedling.', sound: 'plant' };
    }

    if (tool === 'willow') {
      if (tile.moisture < 0.36) {
        return {
          ok: false,
          message: 'Coyote willow needs damp bank soil (near river or a swale).',
          sound: 'error',
        };
      }
      tile.plant = 'willow';
      tile.plantAge = 0.2;
      tile.plantHealth = 0.92;
      tile.pulseFlash = 1;
      this.metricsCache = this.computeMetrics();
      return { ok: true, message: 'Planted coyote willow cuttings.', sound: 'plant' };
    }

    if (tool === 'grass') {
      tile.plant = 'grass';
      tile.plantAge = 0.25;
      tile.plantHealth = 0.92;
      tile.pulseFlash = 1;
      this.metricsCache = this.computeMetrics();
      return { ok: true, message: 'Seeded native grasses & wildflowers.', sound: 'plant' };
    }

    return { ok: false, message: 'Unknown tool.', sound: 'error' };
  }

  public triggerWaterPulse(): ActionResult {
    if (this.waterPulseTimer > 0) {
      return { ok: false, message: 'A flood pulse is already flowing!', sound: 'error' };
    }
    if (this.waterPulseCharge < 0.99) {
      const pct = Math.round(this.waterPulseCharge * 100);
      return {
        ok: false,
        message: `Upstream water allocation recharging (${pct}%).`,
        sound: 'error',
      };
    }

    this.waterPulseCharge = 0;
    this.waterPulseTimer = 9.0;
    this.waterPulsesTriggered += 1;

    // Immediately wet river banks & swales and spawn ripples
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if (t.terrain === 'river' || t.terrain === 'swale') {
          t.moisture = 1.0;
          t.pulseFlash = 0.85;
          if (this.rng() < 0.45) {
            this.particles.push({
              kind: 'ripple',
              x: x + 0.5,
              y: y + 0.5,
              vx: 0,
              vy: 0,
              life: 0,
              maxLife: 1.4,
              size: 0.15,
              color: '#d8f1f0',
              rotation: 0,
            });
          }
        } else if (t.terrain === 'sandbar') {
          t.moisture = clamp(t.moisture + 0.24, 0, 1);
          t.pulseFlash = 0.6;
        }
      }
    }

    this.addEvent(
      'Released an environmental Water Pulse — overbank flow recharges the floodplain!',
      'positive',
    );
    return { ok: true, message: 'Environmental Water Pulse released!', sound: 'water' };
  }

  public step(rawDt: number): void {
    const dt = Math.min(rawDt, 0.1) * this.speed;
    if (dt <= 0) return;

    this.totalTime += dt;
    this.advanceSeasonAndWeather(dt);

    // Recharge water pulse faster during Spring snowmelt and Monsoon
    const rechargeRate =
      this.season === 'spring' || this.weather === 'monsoon' ? 0.065 : 0.032;
    if (this.waterPulseTimer > 0) {
      this.waterPulseTimer = Math.max(0, this.waterPulseTimer - dt);
    } else {
      this.waterPulseCharge = clamp(this.waterPulseCharge + rechargeRate * dt, 0, 1);
    }

    // Smooth visual pulse flashes
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if (t.pulseFlash > 0) {
          t.pulseFlash = Math.max(0, t.pulseFlash - dt * 1.4);
        }
      }
    }

    // Run ecological simulation ticks ~4 times/sec for smooth, efficient updates
    this.ecoAccum += dt;
    while (this.ecoAccum >= 0.25) {
      this.stepEcology(0.25);
      this.ecoAccum -= 0.25;
    }

    this.stepPollinators(dt);
    this.stepBirds(dt);
    this.stepParticles(dt);
  }

  private advanceSeasonAndWeather(dt: number): void {
    this.seasonTime += dt;
    if (this.seasonTime >= SEASON_DURATION_SEC) {
      this.seasonTime -= SEASON_DURATION_SEC;
      this.seasonIndex = (this.seasonIndex + 1) % 4;
      if (this.seasonIndex === 0) {
        this.year += 1;
      }
      this.onSeasonChanged();
    }

    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.pickWeatherForSeason();
    }

    // Target river level based on season, weather, and active water pulse
    let targetRiver = 0.56;
    if (this.season === 'spring') targetRiver = 0.78;
    else if (this.season === 'summer') targetRiver = 0.5;
    else if (this.season === 'autumn') targetRiver = 0.55;
    else targetRiver = 0.44;

    if (this.weather === 'snowmelt') targetRiver += 0.12;
    if (this.weather === 'monsoon') targetRiver += 0.16;
    if (this.weather === 'heatwave') targetRiver -= 0.1;
    if (this.waterPulseTimer > 0) targetRiver += 0.26;

    targetRiver = clamp(targetRiver, 0.32, 1.0);
    this.riverLevel += (targetRiver - this.riverLevel) * Math.min(1, dt * 1.2);
  }

  private onSeasonChanged(): void {
    this.pickWeatherForSeason();
    if (this.season === 'spring') {
      this.addEvent(
        `Year ${this.year} Spring: Mountain snowmelt rises; willow catkins & cottonwood seeds stir.`,
        'info',
      );
    } else if (this.season === 'summer') {
      this.addEvent(
        `Year ${this.year} Summer: Heat builds — cottonwood shade shields understory from drought.`,
        'info',
      );
    } else if (this.season === 'autumn') {
      this.addEvent(
        `Year ${this.year} Autumn: Cottonwoods turn luminous gold and enrich soil with leaf litter.`,
        'info',
      );
      // Autumn leaf drop enriches organic matter beneath cottonwoods & willows
      for (let y = 0; y < GRID_ROWS; y++) {
        for (let x = 0; x < GRID_COLS; x++) {
          const t = this.tiles[y][x];
          if (t.plant === 'cottonwood' && t.plantAge >= 0.45) {
            t.organicMatter = clamp(t.organicMatter + 0.08, 0, 1);
          } else if (t.plant === 'willow') {
            t.organicMatter = clamp(t.organicMatter + 0.05, 0, 1);
          }
        }
      }
    } else {
      this.addEvent(
        `Year ${this.year} Winter: Low river baseflow and dormancy across the valley.`,
        'info',
      );
    }
  }

  private pickWeatherForSeason(): void {
    const r = this.rng();
    this.weatherTimer = 8 + this.rng() * 7;
    if (this.season === 'spring') {
      this.weather = r < 0.55 ? 'snowmelt' : r < 0.85 ? 'breeze' : 'clear';
    } else if (this.season === 'summer') {
      if (r < 0.38) {
        this.weather = 'monsoon';
        this.addEvent('Summer monsoon storm sweeps the valley, soaking the floodplain!', 'positive');
      } else if (r < 0.72) {
        this.weather = 'heatwave';
      } else {
        this.weather = 'clear';
      }
    } else if (this.season === 'autumn') {
      this.weather = r < 0.55 ? 'clear' : 'breeze';
    } else {
      this.weather = r < 0.65 ? 'clear' : 'breeze';
    }
  }

  private updateShade(): void {
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        this.tiles[y][x].shade = 0;
      }
    }
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if (t.plant === 'cottonwood' && t.plantAge >= 0.35) {
          const leafFactor = this.season === 'winter' ? 0.25 : 1.0;
          const strength = clamp((t.plantAge - 0.25) / 0.65, 0.2, 1.0) * leafFactor;
          t.shade = clamp(t.shade + strength * 0.78, 0, 1);
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nb = this.getTile(x + dx, y + dy);
              if (nb && nb.terrain !== 'river') {
                const falloff = dx === 0 || dy === 0 ? 0.42 : 0.22;
                nb.shade = clamp(nb.shade + strength * falloff, 0, 1);
              }
            }
          }
        }
      }
    }
  }

  private stepEcology(dt: number): void {
    this.updateShade();

    // 1. Hydrology: lateral seepage + rainfall + evaporation
    const nextMoisture: number[][] = Array.from({ length: GRID_ROWS }, () =>
      new Array(GRID_COLS).fill(0),
    );

    const baseEvap =
      this.season === 'summer'
        ? this.weather === 'heatwave'
          ? 0.036
          : 0.024
        : this.season === 'spring'
          ? 0.013
          : this.season === 'autumn'
            ? 0.014
            : 0.007;

    const rainGain = this.weather === 'monsoon' ? 0.042 : this.weather === 'snowmelt' ? 0.005 : 0;

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if (t.terrain === 'river') {
          nextMoisture[y][x] = 1.0;
          continue;
        }

        let m = t.moisture;

        // Lateral seepage from 4-neighbors
        let inflow = 0;
        let willowNeighborBonus = 0;
        const dirs = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        for (const [dx, dy] of dirs) {
          const nb = this.getTile(x + dx, y + dy);
          if (!nb) continue;
          if (nb.plant === 'willow') willowNeighborBonus += 0.14;

          let nbHead = nb.moisture;
          if (nb.terrain === 'river') {
            nbHead = 0.55 + this.riverLevel * 0.55;
          } else if (nb.terrain === 'swale') {
            nbHead = nb.moisture * (0.9 + this.riverLevel * 0.25);
          }

          const elevDiff = nb.elevation - t.elevation;
          const potential = nbHead + elevDiff * 0.22 - m;
          if (potential > 0) {
            const rate = nb.terrain === 'river' || nb.terrain === 'swale' ? 0.22 : 0.095;
            inflow += potential * rate;
          }
        }

        // Swales actively collect water when river is high or pulsing
        if (t.terrain === 'swale') {
          const swaleTarget = clamp(this.riverLevel * 0.92, 0.35, 1.0);
          if (m < swaleTarget) {
            inflow += (swaleTarget - m) * 0.16;
          }
        }

        // Evaporation buffered by shade, organic matter, native grass & neighbor willow
        const shadeBuffer = 1 - t.shade * 0.42;
        const organicBuffer = 1 - t.organicMatter * 0.22;
        const coverBuffer =
          t.plant === 'grass' ? 0.78 : t.plant === 'willow' ? 0.8 : 1.0;
        const retentionBuffer = Math.max(0.55, 1 - willowNeighborBonus);

        let evap = baseEvap * shadeBuffer * organicBuffer * coverBuffer * retentionBuffer;

        // Invasive saltcedar draws extra moisture
        if (t.plant === 'saltcedar') {
          evap += 0.018;
        }

        m = m + (inflow + rainGain - evap) * dt;
        nextMoisture[y][x] = clamp(m, 0.06, 1.0);
      }
    }

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        this.tiles[y][x].moisture = nextMoisture[y][x];
      }
    }

    // 2. Vegetation growth, blooms, health & emergent recruitment
    const growthSeasonMult =
      this.season === 'spring'
        ? 1.25
        : this.season === 'summer'
          ? 1.0
          : this.season === 'autumn'
            ? 0.45
            : 0.05;

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        t.pollinationBoost = Math.max(0, t.pollinationBoost - dt * 0.06);

        if (t.plant === 'none') {
          t.bloom = 0;
          continue;
        }

        // Growth & moisture stress
        if (t.plant === 'cottonwood') {
          // Young seedlings need high moisture; mature trees tap deeper groundwater
          const minMoisture = t.plantAge < 0.35 ? 0.34 : 0.2;
          if (t.moisture >= minMoisture) {
            t.plantHealth = clamp(t.plantHealth + 0.08 * dt, 0, 1);
            t.plantAge = clamp(t.plantAge + 0.011 * growthSeasonMult * dt, 0, 1.15);
            t.organicMatter = clamp(t.organicMatter + 0.004 * dt, 0, 1);
          } else {
            t.plantHealth = clamp(t.plantHealth - 0.05 * dt, 0, 1);
          }
          t.bloom = 0;

          // Emergent late-spring cottonwood seed recruitment onto bare moist sandbars!
          if (
            this.season === 'spring' &&
            this.seasonProgress > 0.38 &&
            t.plantAge >= 0.6 &&
            this.rng() < 0.045 * dt
          ) {
            const ox = Math.floor(this.rng() * 5) - 2;
            const oy = Math.floor(this.rng() * 5) - 2;
            const target = this.getTile(x + ox, y + oy);
            if (
              target &&
              target.terrain !== 'river' &&
              target.terrain !== 'swale' &&
              target.plant === 'none' &&
              target.moisture >= 0.54 &&
              target.shade < 0.35
            ) {
              target.plant = 'cottonwood';
              target.plantAge = 0.08;
              target.plantHealth = 0.88;
              target.pulseFlash = 0.7;
              this.addEvent(
                'Spring cottonwood fluff sprouted a natural seedling on moist soil!',
                'positive',
              );
            }
          }
        } else if (t.plant === 'willow') {
          if (t.moisture >= 0.3) {
            t.plantHealth = clamp(t.plantHealth + 0.09 * dt, 0, 1);
            t.plantAge = clamp(t.plantAge + 0.016 * growthSeasonMult * dt, 0, 1.0);
            t.organicMatter = clamp(t.organicMatter + 0.004 * dt, 0, 1);
          } else {
            t.plantHealth = clamp(t.plantHealth - 0.06 * dt, 0, 1);
          }
          // Early spring catkins are crucial early-season pollinator forage
          t.bloom =
            this.season === 'spring' && t.plantAge > 0.25
              ? clamp(0.85 * t.plantHealth, 0, 1)
              : 0;

          // Vegetative bank spread along wet edges
          if (
            (this.season === 'spring' || this.season === 'summer') &&
            t.plantAge > 0.55 &&
            this.rng() < 0.025 * dt
          ) {
            const dirs = [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ];
            const [dx, dy] = dirs[Math.floor(this.rng() * dirs.length)];
            const nb = this.getTile(x + dx, y + dy);
            if (
              nb &&
              (nb.terrain === 'sandbar' || nb.terrain === 'floodplain') &&
              nb.plant === 'none' &&
              nb.moisture >= 0.52
            ) {
              nb.plant = 'willow';
              nb.plantAge = 0.12;
              nb.plantHealth = 0.88;
              nb.pulseFlash = 0.5;
            }
          }
        } else if (t.plant === 'grass') {
          if (t.moisture >= 0.16) {
            t.plantHealth = clamp(t.plantHealth + 0.09 * dt, 0, 1);
            t.plantAge = clamp(t.plantAge + 0.022 * growthSeasonMult * dt, 0, 1.0);
            t.organicMatter = clamp(t.organicMatter + 0.005 * dt, 0, 1);
          } else {
            t.plantHealth = clamp(t.plantHealth - 0.04 * dt, 0, 1);
          }
          // Blooms in Spring, Summer, and early Autumn
          if (this.season === 'spring' || this.season === 'summer') {
            t.bloom = clamp((0.65 + t.moisture * 0.35) * t.plantHealth, 0, 1);
          } else if (this.season === 'autumn' && this.seasonProgress < 0.45) {
            t.bloom = clamp(0.35 * t.plantHealth, 0, 1);
          } else {
            t.bloom = 0;
          }

          // Pollinator-assisted spread to neighboring bare tiles!
          const spreadChance = (0.014 + t.pollinationBoost * 0.055) * dt;
          if (
            (this.season === 'spring' || this.season === 'summer') &&
            t.plantAge > 0.45 &&
            this.rng() < spreadChance
          ) {
            const dirs = [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ];
            const [dx, dy] = dirs[Math.floor(this.rng() * dirs.length)];
            const nb = this.getTile(x + dx, y + dy);
            if (
              nb &&
              nb.terrain !== 'river' &&
              nb.terrain !== 'swale' &&
              nb.plant === 'none' &&
              nb.moisture >= 0.24
            ) {
              nb.plant = 'grass';
              nb.plantAge = 0.15;
              nb.plantHealth = 0.88;
              nb.pulseFlash = 0.45;
            }
          }
        } else if (t.plant === 'saltcedar') {
          t.bloom = 0;
          // Shaded or very wet soil weakens saltcedar; dry sunny soil strengthens it
          if (t.shade > 0.48) {
            t.plantHealth = clamp(t.plantHealth - 0.035 * dt, 0, 1);
          } else {
            t.plantHealth = clamp(t.plantHealth + 0.04 * dt, 0, 1);
            t.plantAge = clamp(t.plantAge + 0.014 * growthSeasonMult * dt, 0, 1.0);
          }
        }

        // Dieback if health hits zero
        if (t.plantHealth <= 0.02) {
          const lost = t.plant;
          t.plant = 'none';
          t.plantAge = 0;
          t.bloom = 0;
          if (lost === 'saltcedar') {
            this.addEvent('Native cottonwood shade outcompeted a saltcedar patch!', 'positive');
          }
        }
      }
    }

    // 3. Occasional saltcedar encroachment on dry, bare, unshaded tiles in Summer/Autumn
    if (
      (this.season === 'summer' || this.season === 'autumn') &&
      this.rng() < 0.028 * dt
    ) {
      const rx = Math.floor(this.rng() * GRID_COLS);
      const ry = Math.floor(this.rng() * GRID_ROWS);
      const candidate = this.tiles[ry][rx];
      if (
        (candidate.terrain === 'floodplain' || candidate.terrain === 'terrace') &&
        candidate.plant === 'none' &&
        candidate.moisture < 0.3 &&
        candidate.shade < 0.2
      ) {
        candidate.plant = 'saltcedar';
        candidate.plantAge = 0.2;
        candidate.plantHealth = 0.8;
        this.addEvent(
          'Invasive saltcedar sprouted on dry, bare soil. Clear it or restore native cover.',
          'warning',
        );
      }
    }

    // 4. Update fauna target populations & metrics
    this.reconcileFauna();
    this.metricsCache = this.computeMetrics();
    this.updateMilestones();
  }

  private reconcileFauna(): void {
    // Pollinators driven by total floral bloom (dormant in Winter)
    let totalBloom = 0;
    let matureCottonwoods = 0;
    let willows = 0;
    let saltcedar = 0;

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        totalBloom += t.bloom;
        if (t.plant === 'cottonwood' && t.plantAge >= 0.55) matureCottonwoods++;
        if (t.plant === 'willow') willows++;
        if (t.plant === 'saltcedar') saltcedar++;
      }
    }

    const targetPollinators =
      this.season === 'winter'
        ? 0
        : Math.min(28, Math.floor(totalBloom * 1.35));

    if (this.pollinators.length < targetPollinators && this.rng() < 0.35) {
      const bloomTiles = this.getBloomingTiles();
      if (bloomTiles.length > 0) {
        const pick = bloomTiles[Math.floor(this.rng() * bloomTiles.length)];
        this.spawnPollinator(pick.x + 0.5, pick.y + 0.5);
      }
    } else if (this.pollinators.length > targetPollinators && this.rng() < 0.25) {
      this.pollinators.pop();
    }

    // Birds require multi-layered riparian structure: canopy + willow understory + insect/pollinator food
    const seasonalBirdMult =
      this.season === 'spring' || this.season === 'summer'
        ? 1.0
        : this.season === 'autumn'
          ? 0.7
          : 0.35;

    const habitatLayers =
      matureCottonwoods * 0.9 +
      Math.min(willows, matureCottonwoods + 4) * 0.55 +
      this.pollinators.length * 0.22 -
      saltcedar * 0.35;

    const targetBirds = Math.min(
      14,
      Math.max(0, Math.floor(habitatLayers * 0.52 * seasonalBirdMult)),
    );

    if (this.birds.length < targetBirds && this.rng() < 0.22) {
      this.spawnBird();
      if (this.birds.length === 1) {
        this.addEvent(
          'Riparian birds arrived! Multi-story cottonwood & willow habitat draws migratory flocks.',
          'positive',
        );
      }
      this.onBirdArrivalCallback?.();
    } else if (this.birds.length > targetBirds && this.rng() < 0.12) {
      this.birds.pop();
    }
  }

  private getBloomingTiles(): Tile[] {
    const out: Tile[] = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        if (this.tiles[y][x].bloom > 0.2) out.push(this.tiles[y][x]);
      }
    }
    return out;
  }

  private getPerchTiles(): Tile[] {
    const out: Tile[] = [];
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if ((t.plant === 'cottonwood' && t.plantAge >= 0.45) || t.plant === 'willow') {
          out.push(t);
        }
      }
    }
    return out;
  }

  private spawnPollinator(x: number, y: number): void {
    const isButterfly = this.rng() < 0.4;
    const butterflyColors = ['#f09d38', '#e6c24c', '#d97836'];
    this.pollinators.push({
      id: this.nextAgentId++,
      species: isButterfly ? 'butterfly' : 'bee',
      x,
      y,
      vx: 0,
      vy: 0,
      targetX: x,
      targetY: y,
      wingPhase: this.rng() * Math.PI * 2,
      color: isButterfly
        ? butterflyColors[Math.floor(this.rng() * butterflyColors.length)]
        : '#f2c14e',
      dwellTimer: 0.6,
    });
  }

  private spawnBird(): void {
    const speciesList: BirdSpecies[] = ['flycatcher', 'cuckoo', 'blackbird', 'kingfisher'];
    const species = speciesList[Math.floor(this.rng() * speciesList.length)];
    const fromLeft = this.rng() < 0.5;
    const startX = fromLeft ? -0.5 : GRID_COLS + 0.5;
    const startY = 1 + this.rng() * (GRID_ROWS - 2);
    const perches = this.getPerchTiles();
    const target =
      perches.length > 0
        ? perches[Math.floor(this.rng() * perches.length)]
        : { x: GRID_COLS / 2, y: GRID_ROWS / 2 };

    this.birds.push({
      id: this.nextAgentId++,
      species,
      x: startX,
      y: startY,
      vx: fromLeft ? 1.5 : -1.5,
      vy: 0,
      targetX: target.x + 0.5,
      targetY: target.y + 0.5,
      state: 'flying',
      perchTimer: 0,
      wingPhase: this.rng() * Math.PI * 2,
      altitude: 0.8,
    });
  }

  private stepPollinators(dt: number): void {
    const blooms = this.getBloomingTiles();
    for (const p of this.pollinators) {
      p.wingPhase += dt * (p.species === 'bee' ? 32 : 12);
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.22) {
        p.dwellTimer -= dt;
        // Boost pollination on the visited tile!
        const tile = this.getTile(Math.floor(p.x), Math.floor(p.y));
        if (tile && tile.bloom > 0.15) {
          tile.pollinationBoost = clamp(tile.pollinationBoost + dt * 0.4, 0, 1);
        }
        // Subtle hover bob
        p.x += Math.sin(this.totalTime * 5 + p.id) * dt * 0.12;
        p.y += Math.cos(this.totalTime * 4 + p.id) * dt * 0.12;

        if (p.dwellTimer <= 0 && blooms.length > 0) {
          const next = blooms[Math.floor(this.rng() * blooms.length)];
          p.targetX = next.x + 0.25 + this.rng() * 0.5;
          p.targetY = next.y + 0.25 + this.rng() * 0.5;
          p.dwellTimer = 1.2 + this.rng() * 2.0;
        }
      } else {
        const speed = p.species === 'bee' ? 1.6 : 1.15;
        p.vx = (dx / dist) * speed + Math.sin(this.totalTime * 6 + p.id) * 0.25;
        p.vy = (dy / dist) * speed + Math.cos(this.totalTime * 5 + p.id) * 0.25;
        p.x = clamp(p.x + p.vx * dt, 0.2, GRID_COLS - 0.2);
        p.y = clamp(p.y + p.vy * dt, 0.2, GRID_ROWS - 0.2);
      }
    }
  }

  private stepBirds(dt: number): void {
    const perches = this.getPerchTiles();
    for (const b of this.birds) {
      if (b.state === 'perched') {
        b.perchTimer -= dt;
        b.altitude += (0.25 - b.altitude) * Math.min(1, dt * 4);
        if (b.perchTimer <= 0) {
          b.state = 'flying';
          if (perches.length > 0 && this.rng() < 0.78) {
            const next = perches[Math.floor(this.rng() * perches.length)];
            b.targetX = next.x + 0.35 + this.rng() * 0.3;
            b.targetY = next.y + 0.3 + this.rng() * 0.3;
          } else {
            b.targetX = 1 + this.rng() * (GRID_COLS - 2);
            b.targetY = 1 + this.rng() * (GRID_ROWS - 2);
          }
        }
      } else {
        b.wingPhase += dt * 11;
        b.altitude += (0.85 - b.altitude) * Math.min(1, dt * 2.5);
        const dx = b.targetX - b.x;
        const dy = b.targetY - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.3) {
          const tile = this.getTile(Math.floor(b.x), Math.floor(b.y));
          if (
            tile &&
            ((tile.plant === 'cottonwood' && tile.plantAge >= 0.45) ||
              tile.plant === 'willow')
          ) {
            b.state = 'perched';
            b.perchTimer = 3.0 + this.rng() * 4.5;
            // Occasional bird seed dispersal onto adjacent moist bare tile
            if (this.rng() < 0.14) {
              const nb = this.getTile(
                tile.x + (this.rng() < 0.5 ? 1 : -1),
                tile.y + (this.rng() < 0.5 ? 1 : -1),
              );
              if (
                nb &&
                nb.terrain !== 'river' &&
                nb.terrain !== 'swale' &&
                nb.plant === 'none' &&
                nb.moisture >= 0.3
              ) {
                nb.plant = 'grass';
                nb.plantAge = 0.12;
                nb.plantHealth = 0.9;
              }
            }
          } else {
            b.targetX = 1 + this.rng() * (GRID_COLS - 2);
            b.targetY = 1 + this.rng() * (GRID_ROWS - 2);
          }
        } else {
          const speed = 2.6;
          b.vx += ((dx / dist) * speed - b.vx) * Math.min(1, dt * 3);
          b.vy += ((dy / dist) * speed - b.vy) * Math.min(1, dt * 3);
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
      }
    }
  }

  private stepParticles(dt: number): void {
    // Spawn seasonal & weather atmospheric particles
    if (this.weather === 'monsoon' && this.particles.length < 140) {
      for (let i = 0; i < 4; i++) {
        this.particles.push({
          kind: 'rain',
          x: this.rng() * (GRID_COLS + 2),
          y: -0.5,
          vx: -1.8,
          vy: 9.5,
          life: 0,
          maxLife: 1.2,
          size: 0.32,
          color: 'rgba(186, 224, 232, 0.65)',
          rotation: 0,
        });
      }
      if (this.rng() < 0.35) {
        const rx = Math.floor(this.rng() * GRID_COLS);
        const ry = Math.floor(this.rng() * GRID_ROWS);
        const t = this.tiles[ry][rx];
        if (t.terrain === 'river' || t.terrain === 'swale') {
          this.particles.push({
            kind: 'ripple',
            x: rx + this.rng(),
            y: ry + this.rng(),
            vx: 0,
            vy: 0,
            life: 0,
            maxLife: 0.9,
            size: 0.08,
            color: 'rgba(220, 245, 245, 0.6)',
            rotation: 0,
          });
        }
      }
    }

    // Late spring cottonwood fluff
    if (
      this.season === 'spring' &&
      this.seasonProgress > 0.35 &&
      this.metricsCache.matureCottonwoodCount > 0 &&
      this.particles.length < 100 &&
      this.rng() < 0.35
    ) {
      this.particles.push({
        kind: 'cotton',
        x: this.rng() * GRID_COLS,
        y: this.rng() * GRID_ROWS,
        vx: 0.45 + this.rng() * 0.3,
        vy: 0.12 + (this.rng() - 0.5) * 0.25,
        life: 0,
        maxLife: 4.5,
        size: 0.07 + this.rng() * 0.04,
        color: 'rgba(255, 252, 244, 0.85)',
        rotation: 0,
      });
    }

    // Autumn falling golden cottonwood leaves
    if (
      this.season === 'autumn' &&
      this.metricsCache.matureCottonwoodCount > 0 &&
      this.particles.length < 100 &&
      this.rng() < 0.4
    ) {
      this.particles.push({
        kind: 'leaf',
        x: this.rng() * GRID_COLS,
        y: this.rng() * (GRID_ROWS - 1),
        vx: 0.4 + this.rng() * 0.35,
        vy: 0.45 + this.rng() * 0.25,
        life: 0,
        maxLife: 3.4,
        size: 0.09,
        color: this.rng() < 0.65 ? '#e6a82e' : '#d6782a',
        rotation: this.rng() * Math.PI * 2,
      });
    }

    // Summer heatwave dust motes
    if (
      this.weather === 'heatwave' &&
      this.particles.length < 80 &&
      this.rng() < 0.22
    ) {
      this.particles.push({
        kind: 'dust',
        x: -0.2,
        y: this.rng() * GRID_ROWS,
        vx: 1.4 + this.rng() * 0.6,
        vy: (this.rng() - 0.5) * 0.3,
        life: 0,
        maxLife: 4.0,
        size: 0.06,
        color: 'rgba(214, 184, 138, 0.45)',
        rotation: 0,
      });
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ripple') {
        p.size += dt * 0.48;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += dt * 2.2;
      }
    }
  }

  public computeMetrics(): SimMetrics {
    let landTiles = 0;
    let moistureSum = 0;
    let nativeCount = 0;
    let cottonwoodCount = 0;
    let matureCottonwoodCount = 0;
    let willowCount = 0;
    let grassCount = 0;
    let saltcedarCount = 0;
    let swaleCount = 0;
    let shadedTiles = 0;

    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = this.tiles[y][x];
        if (t.terrain === 'river') continue;
        landTiles++;
        moistureSum += t.moisture;
        if (t.terrain === 'swale') swaleCount++;
        if (t.shade >= 0.3) shadedTiles++;
        if (t.plant === 'cottonwood') {
          cottonwoodCount++;
          nativeCount++;
          if (t.plantAge >= 0.55) matureCottonwoodCount++;
        } else if (t.plant === 'willow') {
          willowCount++;
          nativeCount++;
        } else if (t.plant === 'grass') {
          grassCount++;
          nativeCount++;
        } else if (t.plant === 'saltcedar') {
          saltcedarCount++;
        }
      }
    }

    const avgMoisture = landTiles > 0 ? moistureSum / landTiles : 0;
    const nativeCoverPct = landTiles > 0 ? (nativeCount / landTiles) * 100 : 0;
    const canopyPct = landTiles > 0 ? (shadedTiles / landTiles) * 100 : 0;

    // Composite Ecosystem Health (0..100) rewarding native diversity, hydrology, pollinators, birds, and low invasives
    const coverScore = clamp(nativeCoverPct / 45, 0, 1) * 28;
    const diversityScore =
      (clamp(cottonwoodCount / 8, 0, 1) * 0.35 +
        clamp(willowCount / 8, 0, 1) * 0.3 +
        clamp(grassCount / 14, 0, 1) * 0.35) *
      24;
    const waterScore = clamp(avgMoisture / 0.52, 0, 1) * 18;
    const faunaScore =
      (clamp(this.pollinators.length / 12, 0, 1) * 0.5 +
        clamp(this.birds.length / 6, 0, 1) * 0.5) *
      24;
    const invasiveBonus = clamp(1 - saltcedarCount * 0.25, 0, 1) * 6;

    const ecosystemHealth = Math.round(
      clamp(coverScore + diversityScore + waterScore + faunaScore + invasiveBonus, 0, 100),
    );

    return {
      ecosystemHealth,
      avgMoisture,
      nativeCoverPct,
      canopyPct,
      pollinatorCount: this.pollinators.length,
      birdCount: this.birds.length,
      cottonwoodCount,
      matureCottonwoodCount,
      willowCount,
      grassCount,
      saltcedarCount,
      swaleCount,
    };
  }

  private updateMilestones(): void {
    const m = this.metricsCache;
    const nativeTotal = m.cottonwoodCount + m.willowCount + m.grassCount;

    const updates: Record<string, { progress: number; done: boolean }> = {
      sprouts: {
        progress: clamp(nativeTotal / 20, 0, 1),
        done: nativeTotal >= 20,
      },
      'living-water': {
        progress: clamp(
          (Math.min(m.swaleCount, 2) / 2) * 0.5 + (this.waterPulsesTriggered > 0 ? 0.5 : 0),
          0,
          1,
        ),
        done: m.swaleCount >= 2 && this.waterPulsesTriggered >= 1,
      },
      'meadow-buzz': {
        progress: clamp(m.pollinatorCount / 12, 0, 1),
        done: m.pollinatorCount >= 12,
      },
      'canopy-song': {
        progress: clamp(
          (Math.min(m.matureCottonwoodCount, 6) / 6) * 0.5 +
            (Math.min(m.birdCount, 6) / 6) * 0.5,
          0,
          1,
        ),
        done: m.matureCottonwoodCount >= 6 && m.birdCount >= 6,
      },
      'thriving-bosque': {
        progress: clamp(
          (m.ecosystemHealth / 80) * (m.saltcedarCount === 0 ? 1 : 0.8),
          0,
          1,
        ),
        done: m.ecosystemHealth >= 80 && m.saltcedarCount === 0,
      },
    };

    for (const ms of this.milestones) {
      const u = updates[ms.id];
      if (!u) continue;
      ms.progress = ms.achieved ? 1 : u.progress;
      if (!ms.achieved && u.done) {
        ms.achieved = true;
        ms.progress = 1;
        this.addEvent(`Milestone reached: ${ms.title}!`, 'positive');
        this.onMilestoneCallback?.(ms);
      }
    }
  }
}
