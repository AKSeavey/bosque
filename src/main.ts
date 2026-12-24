import './ui/styles.css';
import { BosqueAudio } from './audio/sound';
import { ECOLOGY_COMPARISONS, PLANT_INFO, TERRAIN_INFO } from './data/ecologyGuide';
import { BosqueRenderer } from './render/renderer';
import { BosqueEngine } from './sim/engine';
import { Season, ToolId, WeatherType } from './sim/types';

const SEASON_LABELS: Record<Season, string> = {
  spring: 'Spring',
  summer: 'Summer',
  autumn: 'Autumn',
  winter: 'Winter',
};

const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Clear Sky',
  snowmelt: 'Snowmelt Surge',
  monsoon: 'Monsoon Rain',
  heatwave: 'Dry Heatwave',
  breeze: 'Valley Breeze',
};

const TOOL_DEFS: { id: ToolId; label: string; hint: string; icon: string }[] = [
  {
    id: 'inspect',
    label: 'Inspect',
    hint: 'Tap any patch to inspect soil, species, and real ecology notes',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`,
  },
  {
    id: 'cottonwood',
    label: 'Cottonwood',
    hint: 'Plant Rio Grande cottonwood (needs moist soil; casts cooling canopy shade)',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="9" r="5.5" fill="currentColor" fill-opacity="0.22"/><path d="M12 14v7M9 12l3 2 3-2"/></svg>`,
  },
  {
    id: 'willow',
    label: 'Willow',
    hint: 'Plant coyote willow along wet banks (stabilizes moisture & blooms early)',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20V9M12 17c-3-1-6-4-7-8M12 15c3-1 6-4 7-8M12 12c-2-2-3-5-3-7M12 12c2-2 3-5 3-7"/></svg>`,
  },
  {
    id: 'grass',
    label: 'Grasses',
    hint: 'Seed native grasses & wildflowers (drought-tolerant; feeds pollinators)',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 20c0-5-1-8-3-11M10 20c0-6 1-10 3-13M14 20c1-5 3-8 5-10M18 20c0-4 1-7 3-9"/><circle cx="13" cy="6" r="1.5" fill="currentColor"/></svg>`,
  },
  {
    id: 'swale',
    label: 'Swale',
    hint: 'Dig a shallow side-channel swale to carry seasonal water inland',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10c3 0 3 4 6 4s3-4 6-4 3 4 6 4M3 16c3 0 3 4 6 4s3-4 6-4 3 4 6 4"/></svg>`,
  },
  {
    id: 'clear',
    label: 'Clear',
    hint: 'Remove invasive saltcedar or clear a patch',
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 19L19 5M7 7l10 10"/></svg>`,
  },
];

function createApp(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
    <header class="hud-top">
      <div class="hud-group">
        <div class="brand">
          <span class="brand-title">BOSQUE</span>
          <span class="brand-sub">Rio Grande</span>
        </div>
        <div class="pill" id="season-pill">
          <span class="season-dot season-spring" id="season-dot"></span>
          <span id="season-text">Spring · Yr 1</span>
          <span class="season-bar"><span class="season-bar-fill" id="season-fill" style="width:15%"></span></span>
        </div>
        <div class="pill" id="weather-pill">Snowmelt Surge</div>
      </div>

      <div class="hud-group metrics-strip">
        <div class="metric-chip"><span class="metric-label">Health</span> <span id="m-health">0</span></div>
        <div class="metric-chip"><span class="metric-label">Pollinators</span> <span id="m-pollinators">0</span></div>
        <div class="metric-chip"><span class="metric-label">Birds</span> <span id="m-birds">0</span></div>
      </div>

      <div class="hud-group">
        <button class="hud-btn" id="btn-speed-0" title="Pause">❚❚</button>
        <button class="hud-btn active" id="btn-speed-1" title="Normal speed">1×</button>
        <button class="hud-btn" id="btn-speed-2" title="Fast speed">2×</button>
        <button class="hud-btn" id="btn-moisture" title="Toggle Soil Moisture Lens">Moisture</button>
        <button class="hud-btn" id="btn-audio" title="Toggle Sound">Sound</button>
        <button class="hud-btn guide-btn" id="btn-guide">Field Guide</button>
      </div>
    </header>

    <main class="stage">
      <canvas id="bosque-canvas"></canvas>
      <div class="toast" id="toast"></div>

      <div class="milestones-widget">
        <button class="milestones-toggle" id="btn-milestones">
          Milestones <span id="milestones-count">0/5</span>
        </button>
        <div class="milestones-panel" id="milestones-panel"></div>
      </div>

      <aside class="inspector" id="inspector">
        <div class="inspector-header">
          <div>
            <div class="inspector-title" id="insp-title">Patch</div>
            <div class="inspector-sub" id="insp-sub">Alluvial floodplain</div>
          </div>
          <button class="close-btn" id="insp-close" aria-label="Close inspector">×</button>
        </div>
        <div class="stat-bars">
          <div class="stat-box">Moisture<strong id="insp-moisture">0%</strong></div>
          <div class="stat-box">Shade<strong id="insp-shade">0%</strong></div>
          <div class="stat-box">Soil Organic<strong id="insp-organic">0%</strong></div>
        </div>
        <div id="insp-status" style="font-size:0.76rem;color:var(--ink);"></div>
        <div class="model-vs-real" id="insp-eco"></div>
      </aside>
    </main>

    <footer class="hud-bottom">
      <div class="tool-dock" id="tool-dock">
        ${TOOL_DEFS.map(
          (t) => `
          <button class="tool-btn ${t.id === 'cottonwood' ? 'active' : ''}" data-tool="${t.id}" title="${t.hint}">
            ${t.icon}
            <span>${t.label}</span>
          </button>`,
        ).join('')}
        <button class="pulse-btn" id="btn-pulse" title="Release an overbank seasonal Water Pulse">
          <span id="pulse-label">Water Pulse</span>
          <span class="pulse-charge-bar"><span class="pulse-charge-fill" id="pulse-fill" style="width:100%"></span></span>
        </button>
      </div>
    </footer>

    <!-- Welcome Overlay -->
    <div class="modal-backdrop open" id="welcome-modal">
      <div class="modal-card welcome-card">
        <h1>BOSQUE</h1>
        <p>
          Restore a living stretch of the <strong>Rio Grande bosque</strong>. Guide seasonal water through
          side-channel swales, plant cottonwoods, coyote willow, and native grasses, clear invasive saltcedar,
          and watch pollinators and riparian birds return across the seasons.
        </p>
        <p class="welcome-note">
          <strong>Educational Model:</strong> Bosque compresses decades of riparian succession into minutes.
          Open the <strong>Field Guide</strong> or tap any patch with <strong>Inspect</strong> to see how
          the game's simplifications compare with real Rio Grande ecology.
        </p>
        <button class="primary-cta" id="btn-start">Enter the Bosque</button>
      </div>
    </div>

    <!-- Field Guide Modal -->
    <div class="modal-backdrop" id="guide-modal">
      <div class="modal-card">
        <div class="modal-header">
          <h2>Bosque Field Guide & Ecology Notes</h2>
          <button class="close-btn" id="guide-close" aria-label="Close Field Guide">×</button>
        </div>
        <div class="modal-tabs">
          <button class="tab-btn active" data-tab="compare">Model vs. Real Ecology</button>
          <button class="tab-btn" data-tab="howto">How to Play</button>
          <button class="tab-btn" data-tab="log">Valley Log</button>
        </div>
        <div class="modal-body" id="guide-body"></div>
      </div>
    </div>
  `;

  const canvas = document.getElementById('bosque-canvas') as HTMLCanvasElement;
  const engine = new BosqueEngine();
  const renderer = new BosqueRenderer(canvas);
  const audio = new BosqueAudio();

  let activeTool: ToolId = 'cottonwood';
  let activeGuideTab: 'compare' | 'howto' | 'log' = 'compare';
  let toastTimeout: number | undefined;
  let lastEventId = engine.events[0]?.id ?? 0;

  // DOM refs
  const seasonDot = document.getElementById('season-dot')!;
  const seasonText = document.getElementById('season-text')!;
  const seasonFill = document.getElementById('season-fill')!;
  const weatherPill = document.getElementById('weather-pill')!;
  const mHealth = document.getElementById('m-health')!;
  const mPollinators = document.getElementById('m-pollinators')!;
  const mBirds = document.getElementById('m-birds')!;
  const toastEl = document.getElementById('toast')!;
  const pulseBtn = document.getElementById('btn-pulse') as HTMLButtonElement;
  const pulseLabel = document.getElementById('pulse-label')!;
  const pulseFill = document.getElementById('pulse-fill')!;
  const inspectorEl = document.getElementById('inspector')!;
  const milestonesPanel = document.getElementById('milestones-panel')!;
  const milestonesCount = document.getElementById('milestones-count')!;
  const guideModal = document.getElementById('guide-modal')!;
  const guideBody = document.getElementById('guide-body')!;
  const welcomeModal = document.getElementById('welcome-modal')!;

  function showToast(text: string, tone: 'info' | 'positive' | 'warning' = 'info'): void {
    toastEl.textContent = text;
    toastEl.className = `toast visible ${tone === 'warning' ? 'warning' : ''}`;
    if (toastTimeout) window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => {
      toastEl.classList.remove('visible');
    }, 3400);
  }

  engine.setCallbacks({
    onMilestone: (ms) => {
      audio.play('milestone');
      showToast(`Milestone achieved: ${ms.title}!`, 'positive');
    },
    onBirdArrival: () => {
      audio.play('bird');
    },
  });

  function setSpeed(s: number): void {
    engine.speed = s;
    [0, 1, 2].forEach((v) => {
      document.getElementById(`btn-speed-${v}`)?.classList.toggle('active', v === s);
    });
  }

  function renderGuideBody(): void {
    if (activeGuideTab === 'compare') {
      guideBody.innerHTML = `
        <p style="margin:0;color:var(--ink-muted);font-size:0.82rem;">
          Bosque uses transparent ecological simplifications so you can see feedback loops unfold in real time.
          Here is how each simulated system compares with real Middle Rio Grande processes:
        </p>
        ${ECOLOGY_COMPARISONS.map(
          (item) => `
          <article class="eco-card">
            <h3>${item.title}</h3>
            <div class="eco-card-sub">${item.subtitle}</div>
            <div class="eco-grid">
              <div class="eco-col model">
                <div><span class="badge-model">In Bosque (Model)</span></div>
                ${item.simplifiedModel}
              </div>
              <div class="eco-col reality">
                <div><span class="badge-real">Real Rio Grande</span></div>
                ${item.realEcology}
              </div>
            </div>
          </article>`,
        ).join('')}
      `;
    } else if (activeGuideTab === 'howto') {
      guideBody.innerHTML = `
        <article class="eco-card">
          <h3>Stewardship Loop</h3>
          <p style="margin:0;">
            1. <strong>Guide Water:</strong> Dig shallow <strong>Swales</strong> off the river to pull moisture into dry terraces, and trigger a <strong>Water Pulse</strong> in Spring to recharge banks and trigger natural cottonwood recruitment.<br/>
            2. <strong>Layer Native Plants:</strong> Plant <strong>Coyote Willow</strong> along wet banks, <strong>Cottonwoods</strong> on moist soil for cooling canopy shade, and <strong>Native Grasses & Wildflowers</strong> across open floodplain.<br/>
            3. <strong>Clear Invasives:</strong> Use <strong>Clear</strong> to remove dusty-pink <strong>Saltcedar</strong>, which drains soil moisture.<br/>
            4. <strong>Watch Emergent Life:</strong> Early spring willow catkins and summer wildflowers attract <strong>Pollinators</strong> (which accelerate meadow spread). Mature cottonwood canopy + willow cover + pollinators draw migratory <strong>Riparian Birds</strong>.
          </p>
        </article>
        <article class="eco-card">
          <h3>Reset Valley</h3>
          <p style="margin:0 0 8px;">Want to try a fresh river restoration strategy from Year 1?</p>
          <button class="hud-btn" id="btn-reset-world" style="align-self:flex-start;">Reset Bosque Simulation</button>
        </article>
      `;
      document.getElementById('btn-reset-world')?.addEventListener('click', () => {
        engine.reset();
        renderer.selectedTile = null;
        inspectorEl.classList.remove('open');
        guideModal.classList.remove('open');
        showToast('Started a fresh stretch of the Rio Grande bosque.');
      });
    } else {
      guideBody.innerHTML = `
        <div class="event-log-list">
          ${engine.events
            .map(
              (ev) => `
            <div class="event-row">
              <span class="event-meta">Yr ${ev.year} · ${SEASON_LABELS[ev.season]}</span>
              ${ev.text}
            </div>`,
            )
            .join('')}
        </div>
      `;
    }
  }

  function updateInspector(): void {
    const sel = renderer.selectedTile;
    if (!sel) {
      inspectorEl.classList.remove('open');
      return;
    }
    const tile = engine.getTile(sel.x, sel.y);
    if (!tile) return;

    const pInfo = PLANT_INFO[tile.plant];
    const tInfo = TERRAIN_INFO[tile.terrain];

    document.getElementById('insp-title')!.textContent =
      tile.terrain === 'river' || tile.terrain === 'swale' ? tInfo.label : pInfo.name;
    document.getElementById('insp-sub')!.textContent =
      tile.terrain === 'river' || tile.terrain === 'swale'
        ? `Elevation ${Math.round(tile.elevation * 100)}%`
        : `${pInfo.scientific} · ${tInfo.label}`;

    document.getElementById('insp-moisture')!.textContent = `${Math.round(tile.moisture * 100)}%`;
    document.getElementById('insp-shade')!.textContent = `${Math.round(tile.shade * 100)}%`;
    document.getElementById('insp-organic')!.textContent = `${Math.round(tile.organicMatter * 100)}%`;

    let statusText = tInfo.note;
    if (tile.plant === 'cottonwood') {
      const stage =
        tile.plantAge < 0.25
          ? 'Seedling'
          : tile.plantAge < 0.55
            ? 'Sapling'
            : tile.plantAge < 0.95
              ? 'Mature Canopy'
              : 'Old-Growth Grove';
      statusText = `Stage: ${stage} · Health ${Math.round(tile.plantHealth * 100)}%`;
    } else if (tile.plant !== 'none') {
      statusText = `Maturity ${Math.round(Math.min(1, tile.plantAge) * 100)}% · Health ${Math.round(tile.plantHealth * 100)}%${tile.bloom > 0.2 ? ' · Blooming' : ''}`;
    }
    document.getElementById('insp-status')!.textContent = statusText;

    document.getElementById('insp-eco')!.innerHTML = `
      <div><span class="badge-model">Model</span>${pInfo.modelNote}</div>
      <div><span class="badge-real">Reality</span>${pInfo.realityNote}</div>
    `;
    inspectorEl.classList.add('open');
  }

  function updateHud(): void {
    const m = engine.metrics;
    seasonDot.className = `season-dot season-${engine.season}`;
    seasonText.textContent = `${SEASON_LABELS[engine.season]} · Yr ${engine.year}`;
    seasonFill.style.width = `${Math.round(engine.seasonProgress * 100)}%`;
    weatherPill.textContent = WEATHER_LABELS[engine.weather];

    mHealth.textContent = `${m.ecosystemHealth}`;
    mPollinators.textContent = `${m.pollinatorCount}`;
    mBirds.textContent = `${m.birdCount}`;

    // Water pulse button state
    if (engine.waterPulseTimer > 0) {
      pulseBtn.disabled = true;
      pulseLabel.textContent = 'Pulsing...';
      pulseFill.style.width = `${Math.round((engine.waterPulseTimer / 9) * 100)}%`;
    } else if (engine.waterPulseCharge >= 0.99) {
      pulseBtn.disabled = false;
      pulseLabel.textContent = 'Water Pulse';
      pulseFill.style.width = '100%';
    } else {
      pulseBtn.disabled = true;
      pulseLabel.textContent = `Pulse ${Math.round(engine.waterPulseCharge * 100)}%`;
      pulseFill.style.width = `${Math.round(engine.waterPulseCharge * 100)}%`;
    }

    // Milestones widget
    const doneCount = engine.milestones.filter((ms) => ms.achieved).length;
    milestonesCount.textContent = `${doneCount}/${engine.milestones.length}`;
    if (milestonesPanel.classList.contains('open')) {
      milestonesPanel.innerHTML = engine.milestones
        .map(
          (ms) => `
          <div class="milestone-item ${ms.achieved ? 'done' : ''}">
            <div class="milestone-head">
              <span>${ms.achieved ? '✓ ' : ''}${ms.title}</span>
              <span>${Math.round(ms.progress * 100)}%</span>
            </div>
            <div class="milestone-desc">${ms.description}</div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.round(ms.progress * 100)}%"></div></div>
          </div>`,
        )
        .join('');
    }

    // Surface new ecological events gently
    const latest = engine.events[0];
    if (latest && latest.id !== lastEventId) {
      lastEventId = latest.id;
      showToast(latest.text, latest.tone);
    }

    if (renderer.selectedTile) {
      updateInspector();
    }
  }

  // Event bindings
  document.getElementById('btn-start')?.addEventListener('click', () => {
    welcomeModal.classList.remove('open');
    audio.play('inspect');
  });

  document.getElementById('btn-speed-0')?.addEventListener('click', () => setSpeed(0));
  document.getElementById('btn-speed-1')?.addEventListener('click', () => setSpeed(1));
  document.getElementById('btn-speed-2')?.addEventListener('click', () => setSpeed(2));

  const moistureBtn = document.getElementById('btn-moisture')!;
  moistureBtn.addEventListener('click', () => {
    renderer.showMoistureLens = !renderer.showMoistureLens;
    moistureBtn.classList.toggle('active', renderer.showMoistureLens);
  });

  const audioBtn = document.getElementById('btn-audio')!;
  audioBtn.addEventListener('click', () => {
    const muted = audio.toggleMute();
    audioBtn.textContent = muted ? 'Muted' : 'Sound';
    audioBtn.classList.toggle('active', !muted);
  });
  audioBtn.classList.add('active');

  document.getElementById('btn-guide')?.addEventListener('click', () => {
    renderGuideBody();
    guideModal.classList.add('open');
  });
  document.getElementById('guide-close')?.addEventListener('click', () => {
    guideModal.classList.remove('open');
  });
  guideModal.addEventListener('click', (e) => {
    if (e.target === guideModal) guideModal.classList.remove('open');
  });

  document.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeGuideTab = btn.dataset.tab as 'compare' | 'howto' | 'log';
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      renderGuideBody();
    });
  });

  document.getElementById('btn-milestones')?.addEventListener('click', () => {
    milestonesPanel.classList.toggle('open');
    updateHud();
  });

  document.getElementById('insp-close')?.addEventListener('click', () => {
    renderer.selectedTile = null;
    inspectorEl.classList.remove('open');
  });

  document.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTool = btn.dataset.tool as ToolId;
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (activeTool !== 'inspect') {
        renderer.selectedTile = null;
        inspectorEl.classList.remove('open');
      }
    });
  });

  pulseBtn.addEventListener('click', () => {
    const res = engine.triggerWaterPulse();
    if (res.sound) audio.play(res.sound);
    showToast(res.message, res.ok ? 'positive' : 'warning');
    updateHud();
  });

  // Canvas pointer & touch interaction (supports tap and gentle paint-drag for grasses/clear!)
  let pointerDown = false;
  let lastPaintedKey = '';

  function handleTileInteraction(clientX: number, clientY: number, isDrag: boolean): void {
    const hit = renderer.screenToTile(clientX, clientY);
    if (!hit) return;
    const key = `${hit.x},${hit.y}`;
    if (isDrag && key === lastPaintedKey) return;
    lastPaintedKey = key;

    if (activeTool === 'inspect') {
      renderer.selectedTile = hit;
      audio.play('inspect');
      updateInspector();
      return;
    }

    const res = engine.applyTool(hit.x, hit.y, activeTool);
    if (res.sound && (!isDrag || res.ok)) {
      audio.play(res.sound);
    }
    if (!isDrag || !res.ok) {
      if (!res.ok) {
        showToast(res.message, 'warning');
      }
    }
    updateHud();
  }

  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = true;
    lastPaintedKey = '';
    handleTileInteraction(e.clientX, e.clientY, false);
  });

  canvas.addEventListener('pointermove', (e) => {
    renderer.hoveredTile = renderer.screenToTile(e.clientX, e.clientY);
    if (pointerDown && (activeTool === 'grass' || activeTool === 'clear' || activeTool === 'willow')) {
      handleTileInteraction(e.clientX, e.clientY, true);
    }
  });

  window.addEventListener('pointerup', () => {
    pointerDown = false;
    lastPaintedKey = '';
  });

  canvas.addEventListener('pointerleave', () => {
    renderer.hoveredTile = null;
  });

  // Resize & animation loop
  const onResize = () => renderer.resize();
  window.addEventListener('resize', onResize);
  renderer.resize();

  let lastFrame = performance.now();
  let hudAccum = 0;

  function frame(now: number): void {
    const dt = (now - lastFrame) / 1000;
    lastFrame = now;

    engine.step(dt);
    renderer.render(engine);

    hudAccum += dt;
    if (hudAccum >= 0.2) {
      updateHud();
      hudAccum = 0;
    }
    requestAnimationFrame(frame);
  }

  updateHud();
  requestAnimationFrame(frame);
}

createApp();
