import { BosqueEngine } from '../sim/engine';
import { Bird, GRID_COLS, GRID_ROWS, Pollinator, Season, Tile } from '../sim/types';

interface RGB {
  r: number;
  g: number;
  b: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(c1: RGB, c2: RGB, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp(c1.r, c2.r, k));
  const g = Math.round(lerp(c1.g, c2.g, k));
  const b = Math.round(lerp(c1.b, c2.b, k));
  return `rgb(${r},${g},${b})`;
}

const DRY_TERRACE: RGB = { r: 223, g: 196, b: 154 };
const MOIST_LOAM: RGB = { r: 122, g: 125, b: 92 };
const SANDBAR_DRY: RGB = { r: 218, g: 194, b: 152 };
const SANDBAR_WET: RGB = { r: 136, g: 132, b: 102 };

const COTTONWOOD_PALETTE: Record<Season, { dark: RGB; mid: RGB; light: RGB }> = {
  spring: {
    dark: { r: 82, g: 132, b: 68 },
    mid: { r: 124, g: 174, b: 84 },
    light: { r: 168, g: 206, b: 104 },
  },
  summer: {
    dark: { r: 58, g: 104, b: 58 },
    mid: { r: 84, g: 136, b: 74 },
    light: { r: 118, g: 166, b: 92 },
  },
  autumn: {
    dark: { r: 196, g: 116, b: 36 },
    mid: { r: 230, g: 166, b: 44 },
    light: { r: 248, g: 208, b: 82 },
  },
  winter: {
    dark: { r: 116, g: 104, b: 92 },
    mid: { r: 142, g: 130, b: 116 },
    light: { r: 166, g: 156, b: 142 },
  },
};

export interface BoardViewport {
  offsetX: number;
  offsetY: number;
  tileSize: number;
  boardW: number;
  boardH: number;
}

export class BosqueRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  public viewport: BoardViewport = {
    offsetX: 0,
    offsetY: 0,
    tileSize: 48,
    boardW: 48 * GRID_COLS,
    boardH: 48 * GRID_ROWS,
  };
  public hoveredTile: { x: number; y: number } | null = null;
  public selectedTile: { x: number; y: number } | null = null;
  public showMoistureLens = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = ctx;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padX = rect.width < 640 ? 8 : 24;
    const padY = rect.width < 640 ? 10 : 18;
    const availW = Math.max(100, rect.width - padX * 2);
    const availH = Math.max(100, rect.height - padY * 2);

    const tileSize = Math.floor(Math.min(availW / GRID_COLS, availH / GRID_ROWS));
    const boardW = tileSize * GRID_COLS;
    const boardH = tileSize * GRID_ROWS;
    const offsetX = Math.floor((rect.width - boardW) / 2);
    const offsetY = Math.floor((rect.height - boardH) / 2);

    this.viewport = { offsetX, offsetY, tileSize, boardW, boardH };
  }

  public screenToTile(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const { offsetX, offsetY, tileSize } = this.viewport;
    const gx = Math.floor((px - offsetX) / tileSize);
    const gy = Math.floor((py - offsetY) / tileSize);
    if (gx < 0 || gx >= GRID_COLS || gy < 0 || gy >= GRID_ROWS) return null;
    return { x: gx, y: gy };
  }

  public render(engine: BosqueEngine): void {
    const ctx = this.ctx;
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const { offsetX, offsetY, boardW, boardH } = this.viewport;

    // 1. Warm New Mexico valley parchment backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (engine.season === 'winter') {
      bgGrad.addColorStop(0, '#ddd6c7');
      bgGrad.addColorStop(1, '#cfc5b2');
    } else if (engine.season === 'autumn') {
      bgGrad.addColorStop(0, '#ebdcb9');
      bgGrad.addColorStop(1, '#dfc699');
    } else {
      bgGrad.addColorStop(0, '#e8dcc2');
      bgGrad.addColorStop(1, '#d8c5a0');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle framed diorama card shadow
    ctx.save();
    ctx.shadowColor = 'rgba(48, 36, 22, 0.22)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#c8b38f';
    this.roundRect(ctx, offsetX - 4, offsetY - 4, boardW + 8, boardH + 8, 16);
    ctx.fill();
    ctx.restore();

    // Clip to rounded valley diorama
    ctx.save();
    this.roundRect(ctx, offsetX, offsetY, boardW, boardH, 12);
    ctx.clip();

    // 2. Render terrain & water layer
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        this.drawTileTerrain(ctx, engine.tiles[y][x]);
      }
    }

    // 2b. Smooth organic Rio Grande riverbanks & meandering channel ribbon
    this.drawSmoothRiverChannel(ctx, engine);

    // 3. Render river flow ribbons & shimmer
    this.drawRiverFlow(ctx, engine);

    // 4. Optional Moisture Lens overlay
    if (this.showMoistureLens) {
      this.drawMoistureLens(ctx, engine);
    }

    // 5. Render hover & selection rings on ground plane
    if (this.hoveredTile) {
      this.drawTileOutline(ctx, this.hoveredTile.x, this.hoveredTile.y, 'rgba(255, 250, 236, 0.72)', 2);
    }
    if (this.selectedTile) {
      this.drawTileOutline(ctx, this.selectedTile.x, this.selectedTile.y, '#f5c242', 2.8);
    }

    // 6. Render vegetation back-to-front by row for natural 2.5D overlap
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const tile = engine.tiles[y][x];
        if (tile.plant !== 'none') {
          this.drawPlant(ctx, tile, engine);
        }
      }
    }

    // 7. Render pollinators
    for (const p of engine.pollinators) {
      this.drawPollinator(ctx, p);
    }

    // 8. Render birds (with ground shadow)
    for (const b of engine.birds) {
      this.drawBird(ctx, b);
    }

    // 9. Render atmospheric particles (rain, cotton fluff, autumn leaves, ripples, dust)
    this.drawParticles(ctx, engine);

    // 10. Subtle seasonal lighting veil
    this.drawAtmosphereVeil(ctx, engine, offsetX, offsetY, boardW, boardH);

    ctx.restore();

    // Subtle botanical border around diorama
    ctx.strokeStyle = 'rgba(92, 70, 44, 0.35)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, offsetX, offsetY, boardW, boardH, 12);
    ctx.stroke();
  }

  private drawTileTerrain(ctx: CanvasRenderingContext2D, tile: Tile): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const px = offsetX + tile.x * tileSize;
    const py = offsetY + tile.y * tileSize;

    if (tile.terrain === 'river') {
      // Base alluvial sandbar beneath the smooth meandering river channel
      ctx.fillStyle = lerpColor(SANDBAR_DRY, SANDBAR_WET, 0.85);
      ctx.fillRect(px - 0.5, py - 0.5, tileSize + 1, tileSize + 1);
    } else if (tile.terrain === 'swale') {
      // Earthen side channel that fills with water as moisture/river rises
      ctx.fillStyle = '#9f9172';
      ctx.fillRect(px - 0.5, py - 0.5, tileSize + 1, tileSize + 1);
      const waterFill = Math.max(0.25, Math.min(1, tile.moisture));
      ctx.fillStyle = lerpColor(
        { r: 104, g: 136, b: 126 },
        { r: 54, g: 126, b: 132 },
        waterFill,
      );
      const inset = tileSize * (0.18 - waterFill * 0.08);
      this.roundRect(ctx, px + inset, py + inset, tileSize - inset * 2, tileSize - inset * 2, tileSize * 0.25);
      ctx.fill();
    } else {
      const baseDry = tile.terrain === 'sandbar' ? SANDBAR_DRY : DRY_TERRACE;
      const baseWet = tile.terrain === 'sandbar' ? SANDBAR_WET : MOIST_LOAM;
      const moistureMix = Math.min(1, tile.moisture * 0.9 + tile.organicMatter * 0.28);
      ctx.fillStyle = lerpColor(baseDry, baseWet, moistureMix);
      ctx.fillRect(px - 0.5, py - 0.5, tileSize + 1, tileSize + 1);

      // Subtle organic pebble/sand grain texture
      const grainAlpha = tile.terrain === 'terrace' ? 0.09 : 0.06;
      ctx.fillStyle = `rgba(92, 68, 42, ${grainAlpha})`;
      const gx = px + (tile.seed * 0.65 + 0.15) * tileSize;
      const gy = py + (((tile.seed * 7.3) % 1) * 0.65 + 0.15) * tileSize;
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(1.2, tileSize * 0.055), 0, Math.PI * 2);
      ctx.fill();

      // Cooling canopy shade microclimate tint
      if (tile.shade > 0.05) {
        ctx.fillStyle = `rgba(34, 58, 44, ${tile.shade * 0.22})`;
        ctx.fillRect(px, py, tileSize, tileSize);
      }
    }

    // Subtle planting/water pulse highlight flash
    if (tile.pulseFlash > 0.01) {
      ctx.fillStyle = `rgba(250, 244, 214, ${tile.pulseFlash * 0.35})`;
      ctx.fillRect(px, py, tileSize, tileSize);
    }
  }

  private drawSmoothRiverChannel(ctx: CanvasRenderingContext2D, engine: BosqueEngine): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const depth = 0.4 + engine.riverLevel * 0.6;
    const waterMain = lerpColor(
      { r: 58, g: 126, b: 132 },
      { r: 35, g: 94, b: 102 },
      depth,
    );
    const waterDeep = lerpColor(
      { r: 46, g: 108, b: 114 },
      { r: 28, g: 78, b: 86 },
      depth,
    );

    const sampleY = (gx: number): number => {
      const norm = gx / (GRID_COLS - 1);
      return 4.5 + Math.sin(norm * Math.PI * 1.65 - 0.55) * 1.75;
    };

    const traceRiver = () => {
      ctx.beginPath();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const gx = -0.5 + (i / steps) * (GRID_COLS + 1);
        const px = offsetX + gx * tileSize;
        const py = offsetY + sampleY(gx) * tileSize;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    };

    const pulseExtra = engine.waterPulseTimer > 0 ? tileSize * 0.22 : 0;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Soft damp sandbank outer margin
    traceRiver();
    ctx.strokeStyle = 'rgba(138, 130, 98, 0.72)';
    ctx.lineWidth = tileSize * 2.15 + pulseExtra;
    ctx.stroke();

    // Shallow turquoise river edge
    traceRiver();
    ctx.strokeStyle = 'rgba(84, 152, 156, 0.85)';
    ctx.lineWidth = tileSize * 1.88 + pulseExtra;
    ctx.stroke();

    // Main Rio Grande channel
    traceRiver();
    ctx.strokeStyle = waterMain;
    ctx.lineWidth = tileSize * 1.66 + pulseExtra * 0.8;
    ctx.stroke();

    // Deeper thalweg center
    traceRiver();
    ctx.strokeStyle = waterDeep;
    ctx.lineWidth = tileSize * 0.85;
    ctx.stroke();

    ctx.restore();
  }

  private drawRiverFlow(ctx: CanvasRenderingContext2D, engine: BosqueEngine): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const t = engine.totalTime;
    const pulseBoost = engine.waterPulseTimer > 0 ? 1.7 : 1.0;

    ctx.save();
    ctx.lineCap = 'round';
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const tile = engine.tiles[y][x];
        if (tile.terrain !== 'river' && tile.terrain !== 'swale') continue;

        const px = offsetX + x * tileSize;
        const py = offsetY + y * tileSize;
        const flowOffset = ((t * 0.85 * pulseBoost + tile.seed * 4) % 1) * tileSize;

        ctx.strokeStyle =
          engine.waterPulseTimer > 0
            ? 'rgba(218, 247, 245, 0.45)'
            : 'rgba(196, 234, 234, 0.28)';
        ctx.lineWidth = Math.max(1.2, tileSize * 0.045);

        const wy = py + tileSize * (0.3 + tile.seed * 0.42);
        const startX = px + (flowOffset % (tileSize * 0.75));
        const len = tileSize * 0.32;
        ctx.beginPath();
        ctx.moveTo(startX, wy);
        ctx.quadraticCurveTo(
          startX + len * 0.5,
          wy + Math.sin(t * 2.5 + x) * tileSize * 0.06,
          startX + len,
          wy,
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawMoistureLens(ctx: CanvasRenderingContext2D, engine: BosqueEngine): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    ctx.save();
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const tile = engine.tiles[y][x];
        if (tile.terrain === 'river') continue;
        const px = offsetX + x * tileSize;
        const py = offsetY + y * tileSize;

        const alpha = 0.12 + tile.moisture * 0.46;
        ctx.fillStyle =
          tile.moisture > 0.5
            ? `rgba(45, 165, 175, ${alpha})`
            : tile.moisture > 0.3
              ? `rgba(116, 178, 134, ${alpha})`
              : `rgba(210, 126, 72, ${0.28})`;
        ctx.fillRect(px + 1, py + 1, tileSize - 2, tileSize - 2);

        if (tileSize >= 32) {
          ctx.fillStyle = 'rgba(255, 252, 245, 0.9)';
          ctx.font = `600 ${Math.max(9, Math.floor(tileSize * 0.22))}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${Math.round(tile.moisture * 100)}%`, px + tileSize * 0.5, py + tileSize * 0.5);
        }
      }
    }
    ctx.restore();
  }

  private drawTileOutline(
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    color: string,
    lineWidth: number,
  ): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const px = offsetX + gx * tileSize;
    const py = offsetY + gy * tileSize;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    this.roundRect(ctx, px + 2, py + 2, tileSize - 4, tileSize - 4, 6);
    ctx.stroke();
    ctx.restore();
  }

  private drawPlant(ctx: CanvasRenderingContext2D, tile: Tile, engine: BosqueEngine): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const cx = offsetX + (tile.x + 0.5) * tileSize;
    const cy = offsetY + (tile.y + 0.62) * tileSize;
    const windStrength =
      engine.weather === 'breeze' || engine.weather === 'monsoon' ? 1.7 : 0.85;
    const sway = Math.sin(engine.totalTime * 2.1 + tile.x * 0.7 + tile.seed * 6) * windStrength;

    if (tile.plant === 'grass') {
      this.drawGrass(ctx, tile, cx, cy, tileSize, sway, engine.season);
    } else if (tile.plant === 'willow') {
      this.drawWillow(ctx, tile, cx, cy, tileSize, sway, engine.season);
    } else if (tile.plant === 'cottonwood') {
      this.drawCottonwood(ctx, tile, cx, cy, tileSize, sway, engine);
    } else if (tile.plant === 'saltcedar') {
      this.drawSaltcedar(ctx, tile, cx, cy, tileSize, sway);
    }
  }

  private drawGrass(
    ctx: CanvasRenderingContext2D,
    tile: Tile,
    cx: number,
    cy: number,
    ts: number,
    sway: number,
    season: Season,
  ): void {
    const scale = 0.55 + Math.min(1, tile.plantAge) * 0.45;
    const bladeCount = 8;
    const baseColor =
      season === 'winter'
        ? '#b5a272'
        : season === 'autumn'
          ? '#a89f54'
          : '#6a964c';

    ctx.save();
    ctx.strokeStyle = baseColor;
    ctx.lineWidth = Math.max(1.3, ts * 0.045);
    ctx.lineCap = 'round';

    for (let i = 0; i < bladeCount; i++) {
      const frac = (i / (bladeCount - 1)) - 0.5;
      const bx = cx + frac * ts * 0.52;
      const by = cy + Math.sin(i * 2.1 + tile.seed * 9) * ts * 0.1;
      const h = ts * (0.26 + ((i * 37) % 10) * 0.016) * scale;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + sway * 1.4 + frac * ts * 0.08, by - h * 0.55, bx + sway * 2.3 + frac * ts * 0.16, by - h);
      ctx.stroke();
    }

    // Native wildflower blooms (globemallow, goldenrod, aster)
    if (tile.bloom > 0.2) {
      const flowerColors = ['#df673c', '#f0c446', '#9b7fd4'];
      const count = Math.max(2, Math.round(tile.bloom * 5));
      for (let i = 0; i < count; i++) {
        const fx = cx + Math.sin(tile.seed * 19 + i * 2.4) * ts * 0.28 + sway * 1.2;
        const fy = cy - ts * (0.14 + (i % 3) * 0.09) * scale;
        ctx.fillStyle = flowerColors[i % flowerColors.length];
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(1.8, ts * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawWillow(
    ctx: CanvasRenderingContext2D,
    tile: Tile,
    cx: number,
    cy: number,
    ts: number,
    sway: number,
    season: Season,
  ): void {
    const scale = 0.45 + Math.min(1, tile.plantAge) * 0.6;
    ctx.save();

    // Soft ground shadow
    ctx.fillStyle = 'rgba(42, 54, 38, 0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + ts * 0.04, ts * 0.34 * scale, ts * 0.13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arching willow stems
    const stems = 7;
    const leafColor =
      season === 'winter'
        ? '#9d8f75'
        : season === 'autumn'
          ? '#c7b552'
          : '#789e76';

    for (let i = 0; i < stems; i++) {
      const spread = ((i / (stems - 1)) - 0.5) * 2;
      const tipX = cx + spread * ts * 0.38 * scale + sway * 2.2;
      const tipY = cy - ts * (0.38 + (1 - Math.abs(spread)) * 0.16) * scale;

      ctx.strokeStyle = '#6f5c43';
      ctx.lineWidth = Math.max(1.2, ts * 0.036);
      ctx.beginPath();
      ctx.moveTo(cx + spread * ts * 0.06, cy);
      ctx.quadraticCurveTo(cx + spread * ts * 0.2 * scale, cy - ts * 0.25 * scale, tipX, tipY);
      ctx.stroke();

      // Silvery-green foliage puff along arching stem
      ctx.fillStyle = leafColor;
      ctx.beginPath();
      ctx.ellipse(
        (cx + tipX) * 0.5 + spread * ts * 0.05,
        (cy + tipY) * 0.5 - ts * 0.06 * scale,
        ts * 0.12 * scale,
        ts * 0.075 * scale,
        spread * 0.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // Spring willow catkins (early pollinator forage!)
      if (tile.bloom > 0.25 && i % 2 === 0) {
        ctx.fillStyle = '#f2d36b';
        ctx.beginPath();
        ctx.arc(tipX, tipY, Math.max(1.8, ts * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawCottonwood(
    ctx: CanvasRenderingContext2D,
    tile: Tile,
    cx: number,
    cy: number,
    ts: number,
    sway: number,
    engine: BosqueEngine,
  ): void {
    const age = tile.plantAge;
    const scale = 0.32 + Math.min(1.1, age) * 0.78;
    const trunkH = ts * (0.36 + Math.min(1, age) * 0.38);
    const trunkW = Math.max(2.2, ts * (0.065 + Math.min(1, age) * 0.075));

    ctx.save();

    // Grounded canopy shadow
    ctx.fillStyle = 'rgba(38, 46, 32, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cx + ts * 0.05, cy + ts * 0.06, ts * 0.42 * scale, ts * 0.17 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tapered cottonwood trunk + fork branches
    ctx.strokeStyle = '#6c533c';
    ctx.lineCap = 'round';
    ctx.lineWidth = trunkW;
    ctx.beginPath();
    ctx.moveTo(cx, cy + ts * 0.04);
    ctx.quadraticCurveTo(cx + sway * 0.5, cy - trunkH * 0.5, cx + sway * 1.2, cy - trunkH);
    ctx.stroke();

    if (age >= 0.35) {
      ctx.lineWidth = Math.max(1.5, trunkW * 0.55);
      ctx.beginPath();
      ctx.moveTo(cx + sway * 0.7, cy - trunkH * 0.68);
      ctx.lineTo(cx - ts * 0.2 * scale + sway * 1.3, cy - trunkH * 1.05);
      ctx.moveTo(cx + sway * 0.8, cy - trunkH * 0.72);
      ctx.lineTo(cx + ts * 0.22 * scale + sway * 1.4, cy - trunkH * 1.02);
      ctx.stroke();
    }

    // Seasonal foliage crown (bare sculptural twigs in winter)
    if (engine.season === 'winter') {
      ctx.strokeStyle = '#8b7a67';
      ctx.lineWidth = Math.max(1, ts * 0.025);
      for (let i = 0; i < 5; i++) {
        const ang = -Math.PI * 0.85 + (i / 4) * Math.PI * 0.7;
        const bx = cx + sway * 1.2 + Math.cos(ang) * ts * 0.3 * scale;
        const by = cy - trunkH + Math.sin(ang) * ts * 0.26 * scale;
        ctx.beginPath();
        ctx.moveTo(cx + sway * 1.1, cy - trunkH * 0.92);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }
    } else {
      const pal = COTTONWOOD_PALETTE[engine.season];
      const crownY = cy - trunkH - ts * 0.06 * scale;
      const crownX = cx + sway * 1.6;
      const rBase = ts * 0.34 * scale;

      // Multi-layered painterly foliage clusters
      const puffs = [
        { dx: -0.45, dy: 0.14, r: 0.72, color: lerpColor(pal.dark, pal.mid, 0.25) },
        { dx: 0.45, dy: 0.16, r: 0.7, color: lerpColor(pal.dark, pal.mid, 0.35) },
        { dx: 0.0, dy: 0.08, r: 0.82, color: lerpColor(pal.mid, pal.dark, 0.15) },
        { dx: -0.24, dy: -0.28, r: 0.68, color: lerpColor(pal.mid, pal.light, 0.35) },
        { dx: 0.24, dy: -0.24, r: 0.65, color: lerpColor(pal.mid, pal.light, 0.45) },
        { dx: 0.0, dy: -0.42, r: 0.6, color: lerpColor(pal.light, pal.mid, 0.15) },
      ];

      for (const puff of puffs) {
        ctx.fillStyle = puff.color;
        ctx.beginPath();
        ctx.arc(
          crownX + puff.dx * rBase,
          crownY + puff.dy * rBase,
          puff.r * rBase,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawSaltcedar(
    ctx: CanvasRenderingContext2D,
    tile: Tile,
    cx: number,
    cy: number,
    ts: number,
    sway: number,
  ): void {
    const scale = 0.5 + Math.min(1, tile.plantAge) * 0.55;
    ctx.save();
    // Tangled reddish-brown wispy tamarisk shrub with dusty pink plumes
    for (let i = 0; i < 6; i++) {
      const spread = ((i / 5) - 0.5) * 2;
      const tipX = cx + spread * ts * 0.34 * scale + sway * 1.5;
      const tipY = cy - ts * (0.34 + (i % 2) * 0.12) * scale;

      ctx.strokeStyle = '#7b4942';
      ctx.lineWidth = Math.max(1.2, ts * 0.036);
      ctx.beginPath();
      ctx.moveTo(cx, cy + ts * 0.02);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.fillStyle = i % 2 === 0 ? '#b77682' : '#967c72';
      ctx.beginPath();
      ctx.ellipse(tipX, tipY, ts * 0.11 * scale, ts * 0.06 * scale, spread * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPollinator(ctx: CanvasRenderingContext2D, p: Pollinator): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const px = offsetX + p.x * tileSize;
    const py = offsetY + p.y * tileSize;
    const flap = Math.sin(p.wingPhase);

    ctx.save();
    ctx.translate(px, py);

    if (p.species === 'butterfly') {
      const wingW = Math.max(3, tileSize * 0.11) * (0.35 + Math.abs(flap) * 0.65);
      const wingH = Math.max(2.5, tileSize * 0.09);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(-wingW * 0.7, 0, wingW, wingH, -0.3, 0, Math.PI * 2);
      ctx.ellipse(wingW * 0.7, 0, wingW, wingH, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2c20';
      ctx.fillRect(-1, -wingH * 0.6, 2, wingH * 1.2);
    } else {
      // Native bee
      const r = Math.max(2.2, tileSize * 0.055);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.6, -r * 0.9, r * 0.9, r * 0.45 * (0.5 + Math.abs(flap) * 0.5), -0.4, 0, Math.PI * 2);
      ctx.ellipse(r * 0.6, -r * 0.9, r * 0.9, r * 0.45 * (0.5 + Math.abs(flap) * 0.5), 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f0be3c';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15, r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#332418';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.2, -r * 0.65);
      ctx.lineTo(-r * 0.2, r * 0.65);
      ctx.moveTo(r * 0.35, -r * 0.6);
      ctx.lineTo(r * 0.35, r * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBird(ctx: CanvasRenderingContext2D, b: Bird): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    const px = offsetX + b.x * tileSize;
    const py = offsetY + b.y * tileSize;
    const lift = b.altitude * tileSize * 0.45;
    const dir = b.vx < -0.05 ? -1 : 1;

    const colors: Record<Bird['species'], { body: string; accent: string }> = {
      flycatcher: { body: '#6e7b58', accent: '#dfd7b2' },
      cuckoo: { body: '#8b6f52', accent: '#c97848' },
      blackbird: { body: '#2d2d30', accent: '#d64532' },
      kingfisher: { body: '#496e86', accent: '#eef3f5' },
    };
    const pal = colors[b.species];

    ctx.save();
    // Subtle ground shadow
    ctx.fillStyle = 'rgba(30, 36, 26, 0.16)';
    ctx.beginPath();
    ctx.ellipse(px, py + tileSize * 0.14, tileSize * 0.12, tileSize * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(px, py - lift);
    ctx.scale(dir, 1);

    const s = Math.max(4, tileSize * 0.14);
    if (b.state === 'perched') {
      ctx.fillStyle = pal.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.8, s * 0.55, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(s * 0.15, -s * 0.05, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
      // Tiny beak
      ctx.fillStyle = '#e4a438';
      ctx.beginPath();
      ctx.moveTo(s * 0.72, -s * 0.12);
      ctx.lineTo(s * 1.15, 0);
      ctx.lineTo(s * 0.72, s * 0.12);
      ctx.closePath();
      ctx.fill();
    } else {
      // Gliding / flapping bird silhouette
      const wingY = Math.sin(b.wingPhase) * s * 0.9;
      ctx.strokeStyle = pal.body;
      ctx.lineWidth = Math.max(2, s * 0.34);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 1.15, wingY);
      ctx.quadraticCurveTo(-s * 0.3, -s * 0.4, 0, 0);
      ctx.quadraticCurveTo(s * 0.3, -s * 0.4, s * 1.15, wingY * 0.85);
      ctx.stroke();

      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, engine: BosqueEngine): void {
    const { offsetX, offsetY, tileSize } = this.viewport;
    ctx.save();
    for (const p of engine.particles) {
      const px = offsetX + p.x * tileSize;
      const py = offsetY + p.y * tileSize;
      const alpha = 1 - p.life / p.maxLife;

      if (p.kind === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - tileSize * 0.09, py + tileSize * p.size);
        ctx.stroke();
      } else if (p.kind === 'ripple') {
        ctx.strokeStyle = `rgba(220, 246, 246, ${alpha * 0.65})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(px, py, p.size * tileSize, p.size * tileSize * 0.52, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * tileSize, p.size * tileSize * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(1.5, p.size * tileSize), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawAtmosphereVeil(
    ctx: CanvasRenderingContext2D,
    engine: BosqueEngine,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    if (engine.weather === 'monsoon') {
      ctx.fillStyle = 'rgba(34, 62, 74, 0.14)';
      ctx.fillRect(x, y, w, h);
    } else if (engine.weather === 'heatwave') {
      ctx.fillStyle = 'rgba(236, 174, 78, 0.09)';
      ctx.fillRect(x, y, w, h);
    } else if (engine.season === 'autumn') {
      ctx.fillStyle = 'rgba(230, 162, 54, 0.07)';
      ctx.fillRect(x, y, w, h);
    } else if (engine.season === 'winter') {
      ctx.fillStyle = 'rgba(130, 152, 174, 0.1)';
      ctx.fillRect(x, y, w, h);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
