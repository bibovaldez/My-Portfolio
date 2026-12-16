import { MechanicalAudioEngine } from './audioEngine';
import { CATEGORY_META, COMPONENT_CATALOG, getDefinition } from './catalog';
import {
  buildAutoRigBlueprint,
  buildStarterAssembly,
  ENGINEERING_CHALLENGES,
  SANDBOX_ACHIEVEMENTS,
  UndoRedoHistory,
} from './gameModes';
import { compute3DSnap, MechanicalSimulationEngine } from './simulationEngine';
import type {
  ComponentCategory,
  ComponentDefinition,
  MeshContact,
  PlacedComponent,
  SimulationTelemetry,
  TransmissionLink,
} from './types';
import { ManipulationTool, MechanicalWorkshop3D } from './workshop3D';

function renderPartTechnicalSvg(def: ComponentDefinition): string {
  const stroke =
    def.materialPreset === 'signal-orange'
      ? '#FF4B1F'
      : def.materialPreset === 'electric-blue'
        ? '#347CF0'
        : def.materialPreset === 'phosphor-bronze' || def.materialPreset === 'copper-winding'
          ? '#D49A5A'
          : '#E9EAE7';

  if (def.linkToolKind) {
    return `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="${stroke}" stroke-width="1.8">
      <circle cx="10" cy="18" r="6"/><circle cx="26" cy="18" r="6"/>
      <line x1="10" y1="12" x2="26" y2="12"/><line x1="10" y1="24" x2="26" y2="24"/>
    </svg>`;
  }
  if (def.isMotor || def.isGenerator) {
    return `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="${stroke}" stroke-width="1.7">
      <rect x="5" y="10" width="18" height="16" rx="3"/><line x1="23" y1="18" x2="31" y2="18"/>
      <circle cx="30" cy="18" r="3.5"/><line x1="9" y1="14" x2="19" y2="14"/><line x1="9" y1="22" x2="19" y2="22"/>
    </svg>`;
  }
  if (def.category === 'engine') {
    return `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="${stroke}" stroke-width="1.7">
      <rect x="11" y="4" width="14" height="15" rx="2"/><line x1="11" y1="11" x2="25" y2="11"/>
      <line x1="18" y1="14" x2="18" y2="25"/><circle cx="18" cy="28" r="5"/>
    </svg>`;
  }
  if (def.category === 'structural' || def.teeth === 0) {
    return `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="${stroke}" stroke-width="1.7">
      <rect x="7" y="9" width="22" height="18" rx="2.5"/><circle cx="18" cy="18" r="5"/>
      <circle cx="11" cy="13" r="1.2"/><circle cx="25" cy="13" r="1.2"/>
    </svg>`;
  }
  // Technical gear icon
  return `<svg viewBox="0 0 36 36" width="28" height="28" fill="none" stroke="${stroke}" stroke-width="1.7">
    <circle cx="18" cy="18" r="10"/><circle cx="18" cy="18" r="3.8"/>
    <path d="M18 4v3M18 29v3M4 18h3M29 18h3M8.2 8.2l2.1 2.1M25.7 25.7l2.1 2.1M27.8 8.2l-2.1 2.1M10.3 25.7l-2.1 2.1"/>
  </svg>`;
}

export function initMechanicalSandbox3D(stageEl: HTMLElement): () => void {
  // Build clean modular 3D CAD studio shell directly inside #footer-physics-stage
  stageEl.innerHTML = `
    <div class="sbx-shell" id="sbx-shell">
      <!-- 1. TOP CONTROL DASHBOARD -->
      <header class="sbx-topbar" role="region" aria-label="Simulation controls and readouts">
        <div class="sbx-status-cluster">
          <button type="button" class="sbx-mobile-lib-toggle" id="sbx-lib-toggle" aria-controls="sbx-left-panel" aria-expanded="false">
            Parts
          </button>
          <span class="sbx-led" id="sbx-power-led" aria-hidden="true"></span>
          <span class="sbx-power-badge" id="sbx-power-text">Stopped</span>
          <div class="sbx-metrics-strip">
            <span class="sbx-metric">RATIO <strong id="sbx-cur-ratio">0.00×</strong></span>
            <span class="sbx-metric">PEAK <strong id="sbx-peak-ratio">0.00×</strong></span>
            <span class="sbx-metric">PRESSURE <strong id="sbx-psi">0 PSI</strong></span>
            <span class="sbx-metric">POWER <strong id="sbx-watts">0 W</strong></span>
            <span class="sbx-metric">ACTIVE <strong id="sbx-active-nodes">0/0</strong></span>
          </div>
        </div>

        <div class="sbx-drive-cluster">
          <label class="sbx-rpm-control" for="sbx-rpm-slider">
            <span>MOTOR</span>
            <input type="range" id="sbx-rpm-slider" min="-280" max="320" step="5" value="120" aria-label="Motor target RPM" />
            <strong id="sbx-rpm-readout">120 RPM</strong>
          </label>

          <button type="button" class="sbx-btn sbx-btn-run" id="sbx-startstop-btn" title="Start or stop the motor">
            Start
          </button>
          <button type="button" class="sbx-btn sbx-btn-orange" id="sbx-autobuild-btn" title="Build a sample assembly">
            Auto-build
          </button>
          <button type="button" class="sbx-btn" id="sbx-reset-btn" title="Reset workshop to starter assembly">
            RESET
          </button>
          <button type="button" class="sbx-mobile-insp-toggle" id="sbx-insp-toggle" aria-controls="sbx-right-panel" aria-expanded="false">
            Inspect
          </button>
        </div>
      </header>

      <!-- 2. MAIN WORKSPACE ROW: LEFT LIBRARY + CENTER 3D VIEWPORT + RIGHT INSPECTOR -->
      <div class="sbx-main-grid">
        <!-- LEFT SIDEBAR: SEARCHABLE 60-COMPONENT LIBRARY -->
        <aside class="sbx-left-panel" id="sbx-left-panel" aria-label="Mechanical Component Library">
          <div class="sbx-panel-head">
            <span class="sbx-panel-title">Parts library</span>
            <input
              type="search"
              id="sbx-search"
              class="sbx-search-input"
              placeholder="Search gears, UR, piston, belt..."
              aria-label="Search mechanical components"
            />
            <div class="sbx-cat-tabs" id="sbx-cat-tabs" role="group" aria-label="Component categories"></div>
          </div>
          <div class="sbx-catalog-list" id="sbx-catalog-list"></div>
        </aside>

        <!-- CENTER: INTERACTIVE 3D THREE.JS MECHANICAL WORKSPACE -->
        <div class="sbx-viewport" id="sbx-viewport">
          <canvas id="footer-physics-canvas" tabindex="0" aria-label="3D mechanical sandbox workspace" aria-describedby="sbx-hint-pill"></canvas>

          <!-- Floating Top-Center Semi-3D CAD Toolbar -->
          <div class="sbx-cad-toolbar" role="group" aria-label="Workspace tools">
            <button type="button" class="sbx-tool-btn is-active" data-tool="select" title="Select & Magnetic Semi-3D Drag">Drag</button>
            <button type="button" class="sbx-tool-btn" data-tool="link" id="sbx-link-tool-btn" title="Connect Timing Belt or Chain">Link Belt</button>
            <span class="sbx-tool-sep"></span>
            <button type="button" class="sbx-tool-btn" id="sbx-rot90-btn" title="Rotate placement preview 90° (R)">Rot 90°</button>
            <button type="button" class="sbx-tool-btn" id="sbx-dup-btn" title="Duplicate selected component (Ctrl+D)">Dup</button>
            <button type="button" class="sbx-tool-btn" id="sbx-del-btn" title="Delete selected component (Del / Right-Click)">Del</button>
            <button type="button" class="sbx-tool-btn" id="sbx-undo-btn" title="Undo (Ctrl+Z)">Undo</button>
            <button type="button" class="sbx-tool-btn" id="sbx-redo-btn" title="Redo (Ctrl+Y)">Redo</button>
            <span class="sbx-tool-sep"></span>
            <button type="button" class="sbx-tool-btn" id="sbx-proj-btn" title="Switch Perspective / Orthographic CAD Camera">Persp</button>
            <button type="button" class="sbx-tool-btn" id="sbx-focus-btn" title="Focus Selected Component (F)">Focus</button>
            <button type="button" class="sbx-tool-btn" id="sbx-camreset-btn" title="Reset Semi-3D Camera">Cam ⟲</button>
            <button type="button" class="sbx-tool-btn" id="sbx-explode-btn" title="Toggle Exploded Assembly Inspection View">Explode</button>
          </div>

          <!-- Live Connection & Blueprint Placement Hint Pill -->
          <div class="sbx-hint-pill" id="sbx-hint-pill">
            Drag parts to mesh gears. Use the toolbar to link, rotate, or remove parts.
          </div>

          <!-- Subtle Achievement Unlocked Toast -->
          <div class="sbx-achievement-toast" id="sbx-ach-toast" role="status" hidden></div>

          <!-- Expandable Multi-Bus Audio Mixer Popover -->
          <div class="sbx-audio-popover" id="sbx-audio-popover" hidden role="dialog" aria-label="Mechanical Audio Mixer">
            <div class="sbx-audio-head">
              <span>SYNCHRONIZED FOLEY MIXER</span>
              <select id="sbx-audio-quality" class="sbx-mini-select" aria-label="Audio synthesis quality">
                <option value="high" selected>High Quality (12 Voices)</option>
                <option value="eco">Eco Mobile (6 Voices)</option>
              </select>
            </div>
            <label class="sbx-mixer-row"><span>Master</span><input type="range" data-bus="masterVolume" min="0" max="100" value="72" /></label>
            <label class="sbx-mixer-row"><span>Gears / Belts</span><input type="range" data-bus="mechanicalVolume" min="0" max="100" value="78" /></label>
            <label class="sbx-mixer-row"><span>Motors / Gen</span><input type="range" data-bus="motorVolume" min="0" max="100" value="70" /></label>
            <label class="sbx-mixer-row"><span>4-Stroke Engine</span><input type="range" data-bus="engineVolume" min="0" max="100" value="82" /></label>
            <label class="sbx-mixer-row"><span>Interactions</span><input type="range" data-bus="interactionVolume" min="0" max="100" value="80" /></label>
            <label class="sbx-mixer-row"><span>Lab Ambience</span><input type="range" data-bus="ambientVolume" min="0" max="100" value="25" /></label>
          </div>
        </div>

        <!-- RIGHT SIDEBAR: COMPONENT INSPECTOR, PERFORMANCE MONITOR & CHALLENGES -->
        <aside class="sbx-right-panel" id="sbx-right-panel" aria-label="Component Inspector and Engineering Challenges">
          <div class="sbx-right-tabs">
            <button type="button" class="sbx-rtab is-active" data-rtab="inspect">Inspector</button>
            <button type="button" class="sbx-rtab" data-rtab="perf">Monitor</button>
            <button type="button" class="sbx-rtab" data-rtab="challenges">Challenges</button>
          </div>
          <div class="sbx-right-body" id="sbx-right-body"></div>
        </aside>
      </div>

      <!-- 3. BOTTOM STATUS, MODE, CHALLENGE PROGRESS & AUDIO BAR -->
      <footer class="sbx-bottombar">
        <div class="sbx-mode-pills" role="group" aria-label="Sandbox game modes">
          <button type="button" class="sbx-mode-btn is-active" data-mode="sandbox">Sandbox</button>
          <button type="button" class="sbx-mode-btn" data-mode="challenge">Challenge</button>
        </div>

        <div class="sbx-challenge-strip" id="sbx-challenge-strip">
          <span class="sbx-ch-label" id="sbx-bottom-summary">Simulated estimates</span>
        </div>

        <div class="sbx-audio-controls">
          <span class="sbx-ach-counter" id="sbx-ach-counter" title="Unlocked engineering milestones">★ 0/7</span>
          <button type="button" class="sbx-btn" id="sbx-sound-toggle" aria-pressed="true">
            Sound on
          </button>
          <button type="button" class="sbx-btn" id="sbx-mixer-btn" aria-expanded="false" aria-controls="sbx-audio-popover">
            Mixer
          </button>
        </div>
      </footer>
    </div>
  `;

  const canvas = stageEl.querySelector('#footer-physics-canvas') as HTMLCanvasElement;
  const viewportEl = stageEl.querySelector('#sbx-viewport') as HTMLElement;
  canvas.addEventListener('pointerdown', () => canvas.focus({ preventScroll: true }));

  const sim = new MechanicalSimulationEngine();
  sim.isRunning = false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const compact = window.matchMedia('(max-width: 1010px)');
  const touchPointer = window.matchMedia('(pointer: coarse)');
  const audio = new MechanicalAudioEngine();
  const history = new UndoRedoHistory();

  const starter = buildStarterAssembly();
  let parts: PlacedComponent[] = starter.parts;
  let links: TransmissionLink[] = starter.links;
  let latestMeshes: MeshContact[] = [];
  let latestTelemetry: SimulationTelemetry = sim.step(parts, links, 0.016).telemetry;

  let uidCounter = 100;
  let activeCategory: ComponentCategory = 'gears';
  let searchQuery = '';
  let activeRightTab: 'inspect' | 'perf' | 'challenges' = 'inspect';
  let activeGameMode: 'sandbox' | 'challenge' = 'sandbox';
  let activeChallengeIdx = 0;
  const completedChallenges = new Set<string>();
  const unlockedAchievements = new Set<string>();
  const autoBuildTimers: number[] = [];

  sim.onCombustionPulse = (_part, rpm) => {
    audio.triggerCombustionPulse(rpm);
  };

  const hintEl = stageEl.querySelector('#sbx-hint-pill') as HTMLElement;
  const setHint = (msg: string) => {
    if (hintEl) hintEl.textContent = msg;
  };

  const workshop = new MechanicalWorkshop3D(canvas, viewportEl, {
    onUserGesture: () => {
      audio.unlockFromUserGesture();
    },
    onSelectPart: (uid) => {
      if (uid) audio.playInteraction('select');
      renderRightPanel();
    },
    onRemovePart: (uid) => {
      deletePartByUid(uid);
    },
    onSparkBurst: () => {
      audio.playInteraction('spark');
    },
    onPlaceNewPart: (defId, pos, rotY, snapped) => {
      history.record(parts, links);
      const def = getDefinition(defId);
      uidCounter += 1;
      const newPart: PlacedComponent = {
        uid: `part-${uidCounter}`,
        defId,
        label: `${def.shortName.toUpperCase()} #${uidCounter - 99}`,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        rotX: 0,
        rotY,
        rotZ: 0,
        spinAngle: 0,
        cyclePhase: 0,
        omega: 0,
        rpm: 0,
        ratioToSource: 0,
        stageDepth: 0,
        powered: false,
        sourceMotorUid: null,
        connectedUids: [],
        clutchEngaged: true,
        ignitionFlash: 0,
      };
      parts.push(newPart);
      workshop.selectedUid = newPart.uid;
      audio.playInteraction(snapped ? 'connect-gear' : 'place');
      setHint(`Bolted ${newPart.label} onto workbench${snapped ? ' (Synchronized Snap!)' : ''}.`);
      syncCatalogSelectionHighlight();
      renderRightPanel();
    },
    onPartMovedBegin: () => {
      history.record(parts, links);
      audio.playInteraction('pickup');
    },
    onPartMovedEnd: (_uid, snapped) => {
      audio.playInteraction(snapped ? 'connect-gear' : 'place');
      renderRightPanel();
    },
    onLinkPairClicked: (fromUid, toUid, kind) => {
      history.record(parts, links);
      const existingIdx = links.findIndex(
        (l) => (l.fromUid === fromUid && l.toUid === toUid) || (l.fromUid === toUid && l.toUid === fromUid)
      );
      if (existingIdx >= 0) {
        links.splice(existingIdx, 1);
        audio.playInteraction('remove');
        setHint('Removed belt/chain connection between selected shafts.');
      } else {
        uidCounter += 1;
        links.push({
          id: `link-${uidCounter}`,
          kind,
          fromUid,
          toUid,
          crossed: false,
          travelPhase: 0,
          linearSpeed: 0,
          powered: false,
          ratio: 1,
        });
        audio.playInteraction(kind === 'chain' ? 'connect-chain' : 'connect-belt');
        setHint(`Connected ${kind.toUpperCase()} transmission!`);
      }
      renderRightPanel();
    },
    onInvalidAction: (reason) => {
      audio.playInteraction('invalid');
      setHint(reason);
    },
    onStatusHint: (msg) => {
      setHint(msg);
    },
  });

  // Default select starter motor so Inspector immediately displays rich engineering telemetry!
  workshop.selectedUid = parts[0]?.uid ?? null;

  // ===========================================================================
  // LEFT PANEL: CATEGORY TABS + SEARCHABLE 60-PART LIBRARY
  // ===========================================================================
  const catTabsEl = stageEl.querySelector('#sbx-cat-tabs') as HTMLElement;
  const catalogListEl = stageEl.querySelector('#sbx-catalog-list') as HTMLElement;
  const searchInput = stageEl.querySelector('#sbx-search') as HTMLInputElement;

  function renderCategoryTabs(): void {
    catTabsEl.innerHTML = '';
    for (const cat of CATEGORY_META) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sbx-cat-tab${cat.id === activeCategory ? ' is-active' : ''}`;
      btn.textContent = cat.shortLabel;
      btn.title = cat.label;
      btn.setAttribute('aria-label', cat.label);
      btn.setAttribute('aria-pressed', String(cat.id === activeCategory));
      btn.addEventListener('click', () => {
        audio.unlockFromUserGesture();
        audio.playInteraction('select');
        activeCategory = cat.id;
        catTabsEl.querySelectorAll('button').forEach((tab) => {
          tab.classList.toggle('is-active', tab === btn);
          tab.setAttribute('aria-pressed', String(tab === btn));
        });
        renderCatalogItems();
      });
      catTabsEl.appendChild(btn);
    }
  }

  function syncCatalogSelectionHighlight(): void {
    catalogListEl.querySelectorAll<HTMLElement>('.sbx-part-card').forEach((card) => {
      const id = card.dataset.defId;
      const isPlacing = id && workshop.placingDefId === id;
      const def = id ? getDefinition(id) : null;
      const isLinking =
        def?.linkToolKind && workshop.currentTool === 'link' && workshop.pendingLinkKind === def.linkToolKind;
      card.classList.toggle('is-armed', Boolean(isPlacing || isLinking));
    });
  }

  function armCatalogComponent(def: ComponentDefinition, keyboard: boolean): void {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');

    if (def.linkToolKind) {
      workshop.setPlacingPart(null);
      workshop.pendingLinkKind = def.linkToolKind;
      setActiveTool('link');
      setHint(`Select two pulleys or sprockets to connect with ${def.shortName}.`);
      if (compact.matches) setDrawer(null, libraryToggle);
      syncCatalogSelectionHighlight();
      return;
    }

    // On compact mobile touchscreens, spawn directly into nearest open/meshed slot so user doesn't fight hover!
    if (keyboard || touchPointer.matches) {
      history.record(parts, links);
      const anchor = parts[parts.length - 1] ?? { x: 0, y: 1.1, z: 0 };
      const snap = compute3DSnap(def, { x: anchor.x + 0.65, y: anchor.y, z: 0 }, parts, null, false);
      uidCounter += 1;
      const p: PlacedComponent = {
        uid: `part-${uidCounter}`,
        defId: def.id,
        label: `${def.shortName.toUpperCase()} #${uidCounter - 99}`,
        x: snap.x,
        y: snap.y,
        z: snap.z,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        spinAngle: 0,
        cyclePhase: 0,
        omega: 0,
        rpm: 0,
        ratioToSource: 0,
        stageDepth: 0,
        powered: false,
        sourceMotorUid: null,
        connectedUids: [],
        clutchEngaged: true,
        ignitionFlash: 0,
      };
      parts.push(p);
      workshop.selectedUid = p.uid;
      audio.playInteraction(snap.snappedToUid ? 'connect-gear' : 'place');
      if (compact.matches) setDrawer(null, libraryToggle);
      setHint(`Placed ${def.shortName}. Drag it to adjust its position.`);
      renderRightPanel();
      return;
    }

    if (workshop.placingDefId === def.id) {
      workshop.setPlacingPart(null);
      setHint('Placement cancelled.');
    } else {
      setActiveTool('select');
      workshop.setPlacingPart(def.id);
      setHint(`Click in the workspace to place ${def.shortName}. Hold Shift to place more than one.`);
      if (compact.matches) setDrawer(null, libraryToggle);
    }
    syncCatalogSelectionHighlight();
  }

  function renderCatalogItems(): void {
    const q = searchQuery.trim().toLowerCase();
    const filtered = COMPONENT_CATALOG.filter((item) => {
      if (q.length > 0) {
        return (
          item.name.toLowerCase().includes(q) ||
          item.subType.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return item.category === activeCategory;
    });

    catalogListEl.innerHTML = '';
    for (const def of filtered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sbx-part-card';
      card.dataset.defId = def.id;
      card.draggable = !def.linkToolKind;
      card.title = def.description;

      const specBadge = def.linkToolKind
        ? 'LINK TOOL'
        : def.innerTeeth
          ? `${def.teeth}/${def.innerTeeth}T`
          : def.teeth > 0
            ? `${def.teeth}T`
            : 'STRUCT';

      card.innerHTML = `
        <span class="sbx-part-icon" aria-hidden="true">${renderPartTechnicalSvg(def)}</span>
        <span class="sbx-part-info">
          <span class="sbx-part-name">${def.shortName}</span>
          <span class="sbx-part-sub">${def.subType}</span>
        </span>
        <span class="sbx-part-badge">${specBadge}</span>
      `;

      card.addEventListener('click', (event) => armCatalogComponent(def, event.detail === 0));
      card.addEventListener('dragstart', (ev) => {
        audio.unlockFromUserGesture();
        ev.dataTransfer?.setData('text/plain', def.id);
        workshop.setPlacingPart(def.id);
        syncCatalogSelectionHighlight();
      });

      catalogListEl.appendChild(card);
    }
    syncCatalogSelectionHighlight();
  }

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    renderCatalogItems();
  });

  // ===========================================================================
  // RIGHT PANEL: INSPECTOR, PERFORMANCE MONITOR & 7 ENGINEERING CHALLENGES
  // ===========================================================================
  const rightBodyEl = stageEl.querySelector('#sbx-right-body') as HTMLElement;

  function renderRightPanel(): void {
    if (!rightBodyEl) return;

    if (activeRightTab === 'inspect') {
      const sel = parts.find((p) => p.uid === workshop.selectedUid);
      if (!sel) {
        rightBodyEl.innerHTML = `
          <div class="sbx-empty-inspect">
            <p class="sbx-empty-title">NO COMPONENT SELECTED</p>
            <p class="sbx-empty-copy">Click any 3D gear, motor, piston, bearing, or shaft in the workspace to inspect dimensions, metallurgy, live RPM, gear ratio, and shaft connections.</p>
          </div>
        `;
        return;
      }

      const def = getDefinition(sel.defId);
      const attachedLinks = links.filter((l) => l.fromUid === sel.uid || l.toUid === sel.uid);
      const connectedNames = sel.connectedUids
        .map((id) => parts.find((p) => p.uid === id)?.label)
        .filter(Boolean);

      rightBodyEl.innerHTML = `
        <div class="sbx-inspect-card">
          <div class="sbx-inspect-header">
            <span class="sbx-inspect-cat">${def.category} &middot; ${def.subType}</span>
            <h4 class="sbx-inspect-name">${sel.label}</h4>
            <span class="sbx-inspect-power ${sel.powered ? 'is-powered' : ''}">
              ${sel.powered ? 'Powered' : 'Unpowered'}
            </span>
          </div>

          <dl class="sbx-spec-grid">
            <div><dt>Model</dt><dd>${def.name}</dd></div>
            <div><dt>Dimensions</dt><dd>${def.dimensionsLabel}</dd></div>
            <div><dt>Material</dt><dd>${def.materialLabel}</dd></div>
            <div><dt>Gear Teeth</dt><dd>${def.innerTeeth ? `${def.teeth}T Outer / ${def.innerTeeth}T Step` : def.teeth > 0 ? `${def.teeth} Teeth` : 'Non-Toothed'}</dd></div>
            <div><dt>Shaft Speed</dt><dd>${Math.round(sel.rpm)} RPM (${sel.rpm >= 0 ? 'CCW' : 'CW'})</dd></div>
            <div><dt>Ratio to Motor</dt><dd>${sel.powered ? `${sel.ratioToSource.toFixed(2)}× (1 : ${(1 / Math.max(0.01, sel.ratioToSource)).toFixed(2)})` : 'n/a'}</dd></div>
            <div><dt>3D Coordinates</dt><dd>X ${sel.x.toFixed(2)} · Y ${sel.y.toFixed(2)} · Z ${sel.z.toFixed(2)}</dd></div>
            ${sel.strokeStage ? `<div><dt>4-Stroke Cycle</dt><dd class="sbx-stroke-tag">${sel.strokeStage}</dd></div>` : ''}
          </dl>

          ${
            def.id === 'tx-clutch'
              ? `<button type="button" class="sbx-action-wide ${sel.clutchEngaged ? 'is-orange' : ''}" id="sbx-toggle-clutch">
                  CLUTCH: ${sel.clutchEngaged ? 'ENGAGED (CLICK TO DISCONNECT)' : 'DISENGAGED (CLICK TO ENGAGE)'}
                 </button>`
              : ''
          }

          ${
            attachedLinks
              .filter((l) => l.kind !== 'chain')
              .map(
                (l) => `
                <button type="button" class="sbx-action-wide" data-cross-link="${l.id}">
                  ${l.kind.toUpperCase()}: ${l.crossed ? 'CROSSED (REVERSE DIR)' : 'OPEN (SAME DIR)'} · TOGGLE
                </button>`
              )
              .join('')
          }

          <div class="sbx-conn-box">
            <span class="sbx-conn-label">CONNECTED COMPONENTS (${connectedNames.length})</span>
            <p class="sbx-conn-list">${connectedNames.length > 0 ? connectedNames.join(' · ') : 'No connections. Move parts together to mesh gears, or use a belt or chain.'}</p>
          </div>

          <p class="sbx-inspect-desc">${def.description}</p>
        </div>
      `;

      rightBodyEl.querySelector('#sbx-toggle-clutch')?.addEventListener('click', () => {
        audio.unlockFromUserGesture();
        sel.clutchEngaged = !sel.clutchEngaged;
        audio.playInteraction(sel.clutchEngaged ? 'connect-gear' : 'remove');
        renderRightPanel();
      });

      rightBodyEl.querySelectorAll<HTMLButtonElement>('[data-cross-link]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const link = links.find((l) => l.id === btn.dataset.crossLink);
          if (link) {
            link.crossed = !link.crossed;
            audio.playInteraction('connect-belt');
            renderRightPanel();
          }
        });
      });
      return;
    }

    if (activeRightTab === 'perf') {
      const t = latestTelemetry;
      rightBodyEl.innerHTML = `
        <div class="sbx-perf-panel">
          <div class="sbx-perf-disclaimer">SIMULATED KINEMATIC ESTIMATES (IDEAL RIGID-BODY MODEL)</div>
          <dl class="sbx-spec-grid">
            <div><dt>Input Motor RPM</dt><dd>${t.actualMotorRpm} RPM (Target ${t.targetMotorRpm})</dd></div>
            <div><dt>Final Stage RPM</dt><dd>${t.outputRpm} RPM</dd></div>
            <div><dt>Final Stage Ratio</dt><dd>${t.currentRatio.toFixed(2)}×</dd></div>
            <div><dt>Peak Speed Ratio</dt><dd>${t.peakRatio.toFixed(2)}×</dd></div>
            <div><dt>Transmission Stages</dt><dd>${t.stagesCount} Stages</dd></div>
            <div><dt>Motor Load</dt><dd>${t.motorLoadPct}% Capacity</dd></div>
            <div><dt>Est. Output Torque</dt><dd>${t.estimatedTorqueNm} N·m (Sim)</dd></div>
            <div><dt>Motor Draw / Gen Out</dt><dd>${t.motorWatts} W in · ${t.generatedWatts} W harvested</dd></div>
            <div><dt>Manifold Pressure</dt><dd>${t.psiPressure} PSI</dd></div>
            <div><dt>Drivetrain Health</dt><dd>${t.hasJam ? '⚠ GEAR RATIO LOCK / JAM' : t.isRunning ? '● SYNCHRONIZED' : '○ STANDBY'}</dd></div>
          </dl>

          <div class="sbx-ach-section">
            <span class="sbx-conn-label">ENGINEERING MILESTONES (${unlockedAchievements.size}/${SANDBOX_ACHIEVEMENTS.length})</span>
            <div class="sbx-ach-list">
              ${SANDBOX_ACHIEVEMENTS.map((a) => {
                const done = unlockedAchievements.has(a.id);
                return `<div class="sbx-ach-item ${done ? 'is-done' : ''}">
                  <span>${done ? '★' : '☆'} ${a.title}</span>
                  <small>${a.detail}</small>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
      return;
    }

    // Challenges Tab (All 7 Engineering Challenges)
    rightBodyEl.innerHTML = `
      <div class="sbx-challenges-list">
        ${ENGINEERING_CHALLENGES.map((ch, idx) => {
          const res = ch.evaluate(parts, links, latestMeshes, latestTelemetry);
          const done = completedChallenges.has(ch.id) || res.completed;
          const isSelected = idx === activeChallengeIdx;
          return `
            <button type="button" class="sbx-ch-card ${done ? 'is-complete' : ''} ${isSelected ? 'is-selected' : ''}" data-ch-idx="${idx}" aria-pressed="${isSelected}">
              <span class="sbx-ch-top">
                <span class="sbx-ch-code">${ch.code}</span>
                <span class="sbx-ch-badge">${done ? 'Complete' : `${res.progressPct}%`}</span>
              </span>
              <span class="sbx-ch-title">${ch.title}</span>
              <span class="sbx-ch-obj">${ch.objective}</span>
              <span class="sbx-ch-hint">Tip: ${ch.requiredHint}</span>
              <span class="sbx-ch-bar"><span style="width:${done ? 100 : res.progressPct}%"></span></span>
              <span class="sbx-ch-status">${res.statusText}</span>
            </button>
          `;
        }).join('')}
      </div>
    `;

    rightBodyEl.querySelectorAll<HTMLElement>('[data-ch-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        activeChallengeIdx = Number(el.dataset.chIdx || 0);
        activeGameMode = 'challenge';
        syncModeButtons();
        updateChallengeCards();
      });
    });
  }

  function updateChallengeCards(): void {
    rightBodyEl.querySelectorAll<HTMLButtonElement>('[data-ch-idx]').forEach((button) => {
      const index = Number(button.dataset.chIdx);
      const challenge = ENGINEERING_CHALLENGES[index];
      const result = challenge.evaluate(parts, links, latestMeshes, latestTelemetry);
      const complete = completedChallenges.has(challenge.id) || result.completed;
      const selected = index === activeChallengeIdx;
      button.classList.toggle('is-complete', complete);
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.querySelector('.sbx-ch-badge')!.textContent = complete ? 'Complete' : `${result.progressPct}%`;
      button.querySelector('.sbx-ch-status')!.textContent = result.statusText;
      button.querySelector<HTMLElement>('.sbx-ch-bar > span')!.style.width = `${complete ? 100 : result.progressPct}%`;
    });
  }

  stageEl.querySelectorAll<HTMLButtonElement>('.sbx-rtab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      audio.unlockFromUserGesture();
      audio.playInteraction('select');
      activeRightTab = (tabBtn.dataset.rtab as 'inspect' | 'perf' | 'challenges') || 'inspect';
      stageEl.querySelectorAll('.sbx-rtab').forEach((b) => b.classList.toggle('is-active', b === tabBtn));
      renderRightPanel();
    });
  });

  // ===========================================================================
  // TOP DASHBOARD, CAD TOOLBAR, GAME MODES & AUDIO MIXER CONTROLS
  // ===========================================================================
  const toolBtns = Array.from(stageEl.querySelectorAll<HTMLButtonElement>('.sbx-tool-btn[data-tool]'));
  function setActiveTool(tool: ManipulationTool): void {
    workshop.setTool(tool, parts);
    toolBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.tool === tool));
  }

  toolBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlockFromUserGesture();
      audio.playInteraction('select');
      const t = btn.dataset.tool as ManipulationTool;
      setActiveTool(t);
      if (t === 'link') {
        setHint(`LINK MODE (${workshop.pendingLinkKind.toUpperCase()}): Click two gears, pulleys, or sprockets.`);
      } else if (t === 'translate' || t === 'rotate') {
        setHint(`3D GIZMO (${t.toUpperCase()}): Drag X / Y / Z gizmo handles on selected component.`);
      } else {
        setHint('SELECT & DRAG: Drag components to mesh teeth · Shift-drag over hub to stack coaxial shaft.');
      }
      syncCatalogSelectionHighlight();
    });
  });

  function deletePartByUid(uid: string | null): void {
    if (!uid) return;
    const idx = parts.findIndex((p) => p.uid === uid);
    if (idx === -1) return;
    history.record(parts, links);
    const removed = parts[idx];
    parts.splice(idx, 1);
    links = links.filter((l) => l.fromUid !== removed.uid && l.toUid !== removed.uid);
    if (workshop.selectedUid === removed.uid) {
      workshop.selectedUid = parts[parts.length - 1]?.uid ?? null;
    }
    workshop.syncGizmoAttachment(parts);
    audio.playInteraction('remove');
    setHint(`Unbolted ${removed.label} (Right-click any part to remove).`);
    renderRightPanel();
  }

  function deleteSelectedPart(): void {
    deletePartByUid(workshop.selectedUid);
  }

  function duplicateSelectedPart(): void {
    const sel = parts.find((p) => p.uid === workshop.selectedUid);
    if (!sel) return;
    history.record(parts, links);
    const def = getDefinition(sel.defId);
    const snap = compute3DSnap(def, { x: sel.x + 0.62, y: sel.y, z: sel.z }, parts, null, false);
    uidCounter += 1;
    const copy: PlacedComponent = {
      ...sel,
      uid: `part-${uidCounter}`,
      label: `${def.shortName.toUpperCase()} #${uidCounter - 99}`,
      x: snap.x,
      y: snap.y,
      z: snap.z,
      connectedUids: [],
    };
    parts.push(copy);
    workshop.selectedUid = copy.uid;
    workshop.syncGizmoAttachment(parts);
    audio.playInteraction('place');
    setHint(`Duplicated ${copy.label}.`);
    renderRightPanel();
  }

  function clearAutoBuildTimers(): void {
    while (autoBuildTimers.length > 0) {
      window.clearTimeout(autoBuildTimers.pop());
    }
  }

  function runSequentialAutoBuild(): void {
    audio.unlockFromUserGesture();
    clearAutoBuildTimers();
    history.record(parts, links);
    workshop.setPlacingPart(null);

    const blueprint = buildAutoRigBlueprint();
    parts = [];
    links = [];
    sim.isRunning = true;
    syncRunButton();
    workshop.resetCamera();
    if (reducedMotion.matches) {
      parts = blueprint.parts;
      links = blueprint.links;
      workshop.selectedUid = parts.at(-1)?.uid ?? null;
      setHint('Sample assembly ready.');
      renderRightPanel();
      return;
    }

    setHint('Building the sample assembly...');

    blueprint.parts.forEach((part, index) => {
      const tid = window.setTimeout(() => {
        parts.push(part);
        workshop.selectedUid = part.uid;
        audio.playInteraction(index === 0 ? 'place' : 'connect-gear');
        renderRightPanel();

        if (index === blueprint.parts.length - 1) {
          links = blueprint.links;
          audio.playInteraction('connect-chain');
          setHint('Sample assembly ready.');
          renderRightPanel();
        }
      }, index * 125);
      autoBuildTimers.push(tid);
    });
  }

  // Wire buttons
  const rpmSlider = stageEl.querySelector('#sbx-rpm-slider') as HTMLInputElement;
  const rpmReadout = stageEl.querySelector('#sbx-rpm-readout') as HTMLElement;
  rpmSlider.addEventListener('input', () => {
    audio.unlockFromUserGesture();
    sim.targetMotorRpm = Number(rpmSlider.value);
    rpmReadout.textContent = `${sim.targetMotorRpm} RPM`;
  });

  const startStopBtn = stageEl.querySelector('#sbx-startstop-btn') as HTMLButtonElement;
  function syncRunButton(): void {
    startStopBtn.textContent = sim.isRunning ? 'Stop' : 'Start';
    startStopBtn.classList.toggle('is-running', sim.isRunning);
  }

  startStopBtn.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    sim.isRunning = !sim.isRunning;
    audio.playInteraction(sim.isRunning ? 'motor-start' : 'motor-stop');
    syncRunButton();
  });

  stageEl.querySelector('#sbx-autobuild-btn')?.addEventListener('click', runSequentialAutoBuild);

  stageEl.querySelector('#sbx-reset-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    clearAutoBuildTimers();
    history.record(parts, links);
    const fresh = buildStarterAssembly();
    parts = fresh.parts;
    links = fresh.links;
    sim.isRunning = false;
    sim.targetMotorRpm = 120;
    rpmSlider.value = '120';
    rpmReadout.textContent = '120 RPM';
    syncRunButton();
    workshop.selectedUid = parts[0]?.uid ?? null;
    workshop.explodeAmount = 0;
    stageEl.querySelector('#sbx-explode-btn')?.classList.remove('is-active');
    workshop.resetCamera();
    audio.playInteraction('motor-stop');
    setHint('Starter assembly restored.');
    renderRightPanel();
  });

  stageEl.querySelector('#sbx-rot90-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');
    if (workshop.placingDefId) {
      workshop.rotatePlacementPreview();
    } else if (workshop.selectedUid) {
      const sel = parts.find((p) => p.uid === workshop.selectedUid);
      if (sel) {
        history.record(parts, links);
        sel.rotY = (sel.rotY + Math.PI / 2) % (Math.PI * 2);
      }
    }
  });

  stageEl.querySelector('#sbx-dup-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    duplicateSelectedPart();
  });

  stageEl.querySelector('#sbx-del-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    deleteSelectedPart();
  });

  stageEl.querySelector('#sbx-undo-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    const snap = history.undo(parts, links);
    if (snap) {
      parts = snap.parts;
      links = snap.links;
      audio.playInteraction('select');
      renderRightPanel();
    }
  });

  stageEl.querySelector('#sbx-redo-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    const snap = history.redo(parts, links);
    if (snap) {
      parts = snap.parts;
      links = snap.links;
      audio.playInteraction('select');
      renderRightPanel();
    }
  });

  let orthoActive = false;
  const projBtn = stageEl.querySelector('#sbx-proj-btn') as HTMLButtonElement;
  projBtn?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');
    orthoActive = !orthoActive;
    workshop.setProjectionMode(orthoActive);
    projBtn.textContent = orthoActive ? 'Ortho' : 'Persp';
    projBtn.classList.toggle('is-active', orthoActive);
  });

  stageEl.querySelector('#sbx-focus-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');
    workshop.focusComponent(parts.find((p) => p.uid === workshop.selectedUid));
  });

  stageEl.querySelector('#sbx-camreset-btn')?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');
    workshop.resetCamera();
  });

  const explodeBtn = stageEl.querySelector('#sbx-explode-btn') as HTMLButtonElement;
  explodeBtn?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    audio.playInteraction('select');
    workshop.explodeAmount = workshop.explodeAmount > 0.1 ? 0 : 1;
    explodeBtn.classList.toggle('is-active', workshop.explodeAmount > 0.1);
    setHint(
      workshop.explodeAmount > 0.1
        ? 'EXPLODED VIEW ACTIVE: Axial Z-layers separated with CAD datum lines.'
        : 'Assembled view restored.'
    );
  });

  const library = stageEl.querySelector<HTMLElement>('#sbx-left-panel')!;
  const inspector = stageEl.querySelector<HTMLElement>('#sbx-right-panel')!;
  const libraryToggle = stageEl.querySelector<HTMLButtonElement>('#sbx-lib-toggle')!;
  const inspectorToggle = stageEl.querySelector<HTMLButtonElement>('#sbx-insp-toggle')!;
  let drawer: 'library' | 'inspector' | null = null;

  function setDrawer(next: typeof drawer, focusAfterClose?: HTMLElement): void {
    drawer = next;
    library.classList.toggle('is-open', next === 'library');
    inspector.classList.toggle('is-open', next === 'inspector');
    libraryToggle.setAttribute('aria-expanded', String(next === 'library'));
    inspectorToggle.setAttribute('aria-expanded', String(next === 'inspector'));

    if (next === 'library') {
      const initialControl = touchPointer.matches ? library.querySelector<HTMLElement>('.sbx-cat-tab.is-active') : searchInput;
      initialControl?.focus({ preventScroll: true });
    } else if (next === 'inspector') {
      inspector.querySelector<HTMLElement>('.sbx-rtab.is-active')?.focus({ preventScroll: true });
    } else {
      focusAfterClose?.focus({ preventScroll: true });
    }
  }

  libraryToggle.addEventListener('click', () => setDrawer(drawer === 'library' ? null : 'library'));
  inspectorToggle.addEventListener('click', () => setDrawer(drawer === 'inspector' ? null : 'inspector'));
  const onDrawerBreakpoint = () => setDrawer(null);
  compact.addEventListener('change', onDrawerBreakpoint);

  // Game Mode Pills
  const modeBtns = Array.from(stageEl.querySelectorAll<HTMLButtonElement>('.sbx-mode-btn'));
  function syncModeButtons(): void {
    modeBtns.forEach((button) => {
      const selected = button.dataset.mode === activeGameMode;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }
  syncModeButtons();
  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlockFromUserGesture();
      audio.playInteraction('select');
      activeGameMode = (btn.dataset.mode as 'sandbox' | 'challenge') || 'sandbox';
      syncModeButtons();
      if (activeGameMode === 'challenge') {
        activeRightTab = 'challenges';
        stageEl
          .querySelectorAll<HTMLElement>('.sbx-rtab')
          .forEach((t) => t.classList.toggle('is-active', t.dataset.rtab === 'challenges'));
        renderRightPanel();
        if (compact.matches) setDrawer('inspector');
      }
    });
  });

  // Audio Controls & Mixer Popover
  const soundToggleBtn = stageEl.querySelector('#sbx-sound-toggle') as HTMLButtonElement;
  const mixerBtn = stageEl.querySelector('#sbx-mixer-btn') as HTMLButtonElement;
  const mixerPopover = stageEl.querySelector('#sbx-audio-popover') as HTMLElement;

  soundToggleBtn?.addEventListener('click', () => {
    const nextMuted = !audio.settings.muted;
    if (!nextMuted) audio.unlockFromUserGesture();
    audio.updateSettings({ muted: nextMuted });
    soundToggleBtn.textContent = nextMuted ? 'Sound off' : 'Sound on';
    soundToggleBtn.setAttribute('aria-pressed', String(!nextMuted));
  });

  mixerBtn?.addEventListener('click', () => {
    audio.unlockFromUserGesture();
    const open = mixerPopover.hidden;
    mixerPopover.hidden = !open;
    mixerBtn.setAttribute('aria-expanded', String(open));
  });

  mixerPopover.querySelectorAll<HTMLInputElement>('input[data-bus]').forEach((slider) => {
    slider.addEventListener('input', () => {
      audio.unlockFromUserGesture();
      const key = slider.dataset.bus as keyof typeof audio.settings;
      audio.updateSettings({ [key]: Number(slider.value) / 100 });
    });
  });

  const qualitySelect = stageEl.querySelector('#sbx-audio-quality') as HTMLSelectElement;
  qualitySelect?.addEventListener('change', () => {
    audio.updateSettings({ quality: qualitySelect.value === 'eco' ? 'eco' : 'high' });
  });

  // Keyboard shortcuts when interacting with sandbox
  const onKeyDown = (e: KeyboardEvent) => {
    if (!workshop.isVisible || !stageEl.contains(e.target as Node)) return;
    if (e.key === 'Escape' && drawer) {
      setDrawer(null, drawer === 'library' ? libraryToggle : inspectorToggle);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape') {
      workshop.setPlacingPart(null);
      if (workshop.currentTool === 'link') setActiveTool('select');
      if (!mixerPopover.hidden) {
        mixerPopover.hidden = true;
        mixerBtn.setAttribute('aria-expanded', 'false');
        mixerBtn.focus();
      }
      syncCatalogSelectionHighlight();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      deleteSelectedPart();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      const snap = history.undo(parts, links);
      if (snap) {
        parts = snap.parts;
        links = snap.links;
        renderRightPanel();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      const snap = history.redo(parts, links);
      if (snap) {
        parts = snap.parts;
        links = snap.links;
        renderRightPanel();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      duplicateSelectedPart();
    } else if (e.key.toLowerCase() === 'f' && workshop.selectedUid) {
      workshop.focusComponent(parts.find((p) => p.uid === workshop.selectedUid));
    } else if (e.key.toLowerCase() === 'r' && workshop.placingDefId) {
      workshop.rotatePlacementPreview();
    }
  };
  stageEl.addEventListener('keydown', onKeyDown);

  // ===========================================================================
  // LIVE SIMULATION, TELEMETRY, CHALLENGE & ACHIEVEMENT LOOP
  // ===========================================================================
  const powerLedEl = stageEl.querySelector('#sbx-power-led') as HTMLElement;
  const powerTextEl = stageEl.querySelector('#sbx-power-text') as HTMLElement;
  const curRatioEl = stageEl.querySelector('#sbx-cur-ratio') as HTMLElement;
  const peakRatioEl = stageEl.querySelector('#sbx-peak-ratio') as HTMLElement;
  const psiEl = stageEl.querySelector('#sbx-psi') as HTMLElement;
  const wattsEl = stageEl.querySelector('#sbx-watts') as HTMLElement;
  const activeNodesEl = stageEl.querySelector('#sbx-active-nodes') as HTMLElement;
  const bottomSummaryEl = stageEl.querySelector('#sbx-bottom-summary') as HTMLElement;
  const achCounterEl = stageEl.querySelector('#sbx-ach-counter') as HTMLElement;
  const achToastEl = stageEl.querySelector('#sbx-ach-toast') as HTMLElement;

  let toastTimer = 0;
  function showAchievementToast(title: string, detail: string): void {
    if (!achToastEl) return;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const description = document.createElement('span');
    description.textContent = detail;
    achToastEl.replaceChildren(heading, description);
    achToastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      achToastEl.hidden = true;
    }, 3600);
  }

  renderCategoryTabs();
  renderCatalogItems();
  renderRightPanel();

  let rafId = 0;
  let lastNow = performance.now();
  let uiRefreshAcc = 0;
  let disposed = false;

  const onVisibilityChange = () => {
    audio.setViewportAudible(document.visibilityState !== 'hidden' && workshop.isVisible);
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);

    const onScreen = document.visibilityState !== 'hidden' && workshop.isVisible;
    audio.setViewportAudible(onScreen);

    if (!onScreen) {
      lastNow = now;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    const result = sim.step(parts, links, dt);
    latestMeshes = result.meshes;
    latestTelemetry = result.telemetry;

    workshop.renderSimulationFrame(parts, links, latestMeshes, latestTelemetry, dt);
    audio.syncFromSimulation(parts, links, latestTelemetry);

    uiRefreshAcc += dt;
    if (uiRefreshAcc >= 0.16) {
      uiRefreshAcc = 0;
      const t = latestTelemetry;
      powerLedEl.classList.toggle('is-on', t.isRunning);
      powerLedEl.classList.toggle('is-jam', t.hasJam);
      powerTextEl.textContent = t.hasJam ? 'Jammed' : t.isRunning ? 'Running' : 'Stopped';
      curRatioEl.textContent = `${t.currentRatio.toFixed(2)}×`;
      peakRatioEl.textContent = `${t.peakRatio.toFixed(2)}×`;
      psiEl.textContent = `${t.psiPressure} PSI`;
      wattsEl.textContent =
        t.generatedWatts > 0 ? `${t.motorWatts}W / +${t.generatedWatts}W` : `${t.motorWatts} W`;
      activeNodesEl.textContent = `${t.poweredCount}/${t.totalCount}`;

      // Evaluate achievements
      for (const ach of SANDBOX_ACHIEVEMENTS) {
        if (!unlockedAchievements.has(ach.id) && ach.check(parts, links, latestMeshes, t)) {
          unlockedAchievements.add(ach.id);
          audio.playInteraction('success');
          showAchievementToast(ach.title, ach.detail);
        }
      }
      achCounterEl.textContent = `★ ${unlockedAchievements.size}/${SANDBOX_ACHIEVEMENTS.length}`;

      // Evaluate active challenge
      const activeCh = ENGINEERING_CHALLENGES[activeChallengeIdx];
      if (activeCh) {
        const evalRes = activeCh.evaluate(parts, links, latestMeshes, t);
        if (evalRes.completed && !completedChallenges.has(activeCh.id)) {
          completedChallenges.add(activeCh.id);
          audio.playInteraction('success');
          showAchievementToast(`${activeCh.code} COMPLETE`, activeCh.title);
        }
        if (activeGameMode === 'challenge') {
          bottomSummaryEl.textContent = `${activeCh.code}: ${activeCh.title.toUpperCase()} \u00b7 ${evalRes.statusText}`;
        } else {
          bottomSummaryEl.textContent = `SIMULATED ESTIMATE · ${t.stagesCount} STAGES · ${t.estimatedTorqueNm} N·m TORQUE · ${t.motorLoadPct}% MOTOR LOAD`;
        }
      }

      if (activeRightTab === 'perf') {
        renderRightPanel();
      } else if (activeRightTab === 'challenges') {
        updateChallengeCards();
      } else if (activeRightTab === 'inspect' && workshop.selectedUid) {
        // Lightly refresh live RPM & stroke readout inside Inspector without destroying button listeners
        const sel = parts.find((p) => p.uid === workshop.selectedUid);
        const power = rightBodyEl.querySelector('.sbx-inspect-power');
        if (sel && power) {
          power.classList.toggle('is-powered', sel.powered);
          power.textContent = sel.powered ? 'Powered' : 'Unpowered';
        }
        const dds = rightBodyEl.querySelectorAll('dd');
        if (sel && dds.length >= 7) {
          dds[4].textContent = `${Math.round(sel.rpm)} RPM (${sel.rpm >= 0 ? 'CCW' : 'CW'})`;
          dds[5].textContent = sel.powered
            ? `${sel.ratioToSource.toFixed(2)}× (1 : ${(1 / Math.max(0.01, sel.ratioToSource)).toFixed(2)})`
            : 'n/a';
          dds[6].textContent = `X ${sel.x.toFixed(2)} · Y ${sel.y.toFixed(2)} · Z ${sel.z.toFixed(2)}`;
          if (sel.strokeStage && dds[7]) dds[7].textContent = sel.strokeStage;
        }
      }
    }
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    clearAutoBuildTimers();
    window.clearTimeout(toastTimer);
    stageEl.removeEventListener('keydown', onKeyDown);
    compact.removeEventListener('change', onDrawerBreakpoint);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    audio.dispose();
    workshop.dispose();
  };
}
