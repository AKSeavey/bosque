import { describe, expect, it } from 'vitest';
import { BosqueEngine, SEASON_DURATION_SEC } from './engine';
import { GRID_COLS, GRID_ROWS } from './types';

describe('BosqueEngine', () => {
  it('initializes a Rio Grande bosque stretch with river, natives, and invasive saltcedar', () => {
    const engine = new BosqueEngine(42);
    expect(engine.tiles.length).toBe(GRID_ROWS);
    expect(engine.tiles[0].length).toBe(GRID_COLS);

    const m = engine.metrics;
    expect(m.cottonwoodCount).toBeGreaterThanOrEqual(2);
    expect(m.willowCount).toBeGreaterThanOrEqual(2);
    expect(m.grassCount).toBeGreaterThanOrEqual(3);
    expect(m.saltcedarCount).toBeGreaterThanOrEqual(1);
    expect(engine.season).toBe('spring');
    expect(engine.year).toBe(1);
  });

  it('recharges floodplain moisture via side-channel swales and Water Pulse', () => {
    const engine = new BosqueEngine(101);
    // Find an empty dry floodplain tile
    let target = null;
    for (let y = 0; y < GRID_ROWS && !target; y++) {
      for (let x = 0; x < GRID_COLS && !target; x++) {
        const t = engine.tiles[y][x];
        if (t.terrain === 'floodplain' && t.plant === 'none') {
          target = t;
        }
      }
    }
    expect(target).not.toBeNull();
    const resSwale = engine.applyTool(target!.x, target!.y, 'swale');
    expect(resSwale.ok).toBe(true);
    expect(target!.terrain).toBe('swale');

    const resPulse = engine.triggerWaterPulse();
    expect(resPulse.ok).toBe(true);
    expect(target!.moisture).toBe(1);
    expect(engine.waterPulsesTriggered).toBe(1);
  });

  it('advances smoothly through all four seasons and increments the year', () => {
    const engine = new BosqueEngine(7);
    const seen = new Set<string>([engine.season]);

    // Step across a full year (4 seasons)
    const steps = Math.ceil((SEASON_DURATION_SEC * 4.2) / 0.1);
    for (let i = 0; i < steps; i++) {
      engine.step(0.1);
      seen.add(engine.season);
    }

    expect(seen.has('spring')).toBe(true);
    expect(seen.has('summer')).toBe(true);
    expect(seen.has('autumn')).toBe(true);
    expect(seen.has('winter')).toBe(true);
    expect(engine.year).toBeGreaterThanOrEqual(2);
  });

  it('supports emergent pollinators and riparian birds when multi-layered native habitat is restored', () => {
    const engine = new BosqueEngine(99);

    // Clear saltcedar and restore a lush multi-story bosque
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const t = engine.tiles[y][x];
        if (t.plant === 'saltcedar') {
          engine.applyTool(x, y, 'clear');
        }
        if (t.terrain === 'sandbar' && t.plant === 'none') {
          t.moisture = 0.7;
          engine.applyTool(x, y, 'willow');
          t.plantAge = 0.85;
        } else if (t.terrain === 'floodplain' && t.plant === 'none') {
          t.moisture = 0.65;
          if ((x + y) % 2 === 0) {
            engine.applyTool(x, y, 'cottonwood');
            t.plantAge = 0.85;
          } else {
            engine.applyTool(x, y, 'grass');
            t.plantAge = 0.85;
          }
        }
      }
    }

    // Run simulation through spring/summer
    for (let i = 0; i < 200; i++) {
      engine.step(0.1);
    }

    expect(engine.metrics.saltcedarCount).toBe(0);
    expect(engine.metrics.pollinatorCount).toBeGreaterThan(5);
    expect(engine.metrics.birdCount).toBeGreaterThan(0);
    expect(engine.metrics.ecosystemHealth).toBeGreaterThan(70);
  });
});
