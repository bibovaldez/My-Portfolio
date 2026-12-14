/**
 * Interactive Mechanical Gear, Toothed Timing Belt & Speed-Slider Transmission Sandbox
 * - Fixed motorized 16T master drive gear ("AUTOMATION") controlled by a live RPM & direction slider
 * - 5 draggable gears of varied tooth counts & profiles (20T Bull Gear, 14T Pulley, 12T Spur, 10T Pulley, 8T High-Speed Pinion)
 * - Magnetic pitch-circle snapping + exact involute tooth-in-valley phase alignment (zero tooth collision)
 * - Dynamic circle-to-circle outer-tangent Toothed Timing Belts with moving belt teeth & user "+ BELT LINK" mode
 * - 1-click "AUTO-MESH 6/6" full transmission assembly & live connected telemetry readout
 */

interface GearNode {
  id: string;
  label: string;
  teeth: number;
  color: string;
  hubColor: string;
  textColor: string;
  style: 'motor' | 'bull' | 'pulley' | 'spur' | 'pinion';
  fixed: boolean;
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  pitchR: number;
  outerR: number;
  rootR: number;
  pulleyR: number;
  angle: number;
  omega: number; // rad/s
  powered: boolean;
  homeRx: number;
  homeRy: number;
}

interface BeltLink {
  a: number;
  b: number;
  phase: number; // linear travel in px for animated timing teeth
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const BASE_MOTOR_OMEGA = (90 * Math.PI * 2) / 60; // 90 RPM at 100% slider (9.424 rad/s -> scaled nicely for visual clarity)
const VISUAL_RAD_SCALE = 0.22; // Keeps 90 RPM visually crisp & readable at 60fps

function shortestAngleDiff(current: number, target: number, period: number): number {
  const diff = ((target - current) % period + period * 1.5) % period - period * 0.5;
  return diff;
}

function traceSpurGear(
  ctx: CanvasRenderingContext2D,
  teeth: number,
  rootR: number,
  outerR: number,
  pitchR: number
): void {
  const step = (Math.PI * 2) / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const c = i * step;
    const a0 = c - step * 0.5;
    const a1 = c - step * 0.31;
    const a2 = c - step * 0.22;
    const a3 = c - step * 0.13;
    const a4 = c + step * 0.13;
    const a5 = c + step * 0.22;
    const a6 = c + step * 0.31;

    const x0 = Math.cos(a0) * rootR;
    const y0 = Math.sin(a0) * rootR;
    if (i === 0) ctx.moveTo(x0, y0);
    else ctx.lineTo(x0, y0);

    ctx.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    ctx.lineTo(Math.cos(a2) * pitchR, Math.sin(a2) * pitchR);
    ctx.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    ctx.lineTo(Math.cos(a4) * outerR, Math.sin(a4) * outerR);
    ctx.lineTo(Math.cos(a5) * pitchR, Math.sin(a5) * pitchR);
    ctx.lineTo(Math.cos(a6) * rootR, Math.sin(a6) * rootR);
  }
  ctx.closePath();
}

export function initFooterPlayground(
  canvas: HTMLCanvasElement,
  containerEl: HTMLElement
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  // HUD Controls
  const speedSlider = document.getElementById('gear-speed-slider') as HTMLInputElement | null;
  const speedReadout = document.getElementById('gear-speed-readout');
  const telemetryEl = document.getElementById('gear-telemetry');
  const statusDot = document.getElementById('gear-status-dot');
  const beltBtn = document.getElementById('gear-belt-btn') as HTMLButtonElement | null;
  const autoMeshBtn = document.getElementById('gear-automesh-btn') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('gear-reset-btn') as HTMLButtonElement | null;

  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'pan-y';

  let width = 1200;
  let height = 440;
  let lastW = 0;
  let lastH = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastDpr = 0;
  let modulePx = 9.5; // px per tooth module (pitchDiameter = teeth * modulePx)
  let hudPad = 24; // HUD now sits cleanly above the canvas stage — zero overlap!

  let speedFactor = 1.0; // 1.0 = 90 RPM
  let beltMode = false;
  let beltPendingIdx: number | null = null;

  const gears: GearNode[] = [
    {
      id: 'automation',
      label: 'AUTOMATION',
      teeth: 16,
      color: '#FF5E2B',
      hubColor: '#090A0C',
      textColor: '#F5F5F7',
      style: 'motor',
      fixed: true,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: true,
      homeRx: 0.14,
      homeRy: 0.58,
    },
    {
      id: 'web-dev',
      label: 'WEB DEV',
      teeth: 14,
      color: '#A1A1A6',
      hubColor: '#090A0C',
      textColor: '#F5F5F7',
      style: 'pulley',
      fixed: false,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      homeRx: 0.27,
      homeRy: 0.58,
    },
    {
      id: 'systems',
      label: 'SYSTEMS',
      teeth: 10,
      color: '#ECEEE9',
      hubColor: '#161E29',
      textColor: '#0B0F14',
      style: 'pulley',
      fixed: false,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      homeRx: 0.52,
      homeRy: 0.52,
    },
    {
      id: 'azure-ops',
      label: 'AZURE OPS',
      teeth: 20,
      color: '#ECEEE9',
      hubColor: '#0B0F14',
      textColor: '#0B0F14',
      style: 'bull',
      fixed: false,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      homeRx: 0.71,
      homeRy: 0.61,
    },
    {
      id: 'ghl-crm',
      label: 'GHL CRM',
      teeth: 12,
      color: '#8E8E93',
      hubColor: '#090A0C',
      textColor: '#F5F5F7',
      style: 'spur',
      fixed: false,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      homeRx: 0.85,
      homeRy: 0.44,
    },
    {
      id: 'ai-agents',
      label: 'AI AGENTS',
      teeth: 8,
      color: '#FF5E2B',
      hubColor: '#090A0C',
      textColor: '#F5F5F7',
      style: 'pinion',
      fixed: false,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      homeRx: 0.92,
      homeRy: 0.72,
    },
  ];

  // Start with a live Toothed Timing Belt between WEB DEV (14T) and SYSTEMS (10T)
  let belts: BeltLink[] = [{ a: 1, b: 2, phase: 0 }];
  const sparks: SparkParticle[] = [];

  function computeRadii(): void {
    const minScale = width < 640 ? 0.5 : 0.54;
    const scaleByW = Math.min(1.08, Math.max(minScale, width / 1280));
    const scaleByH = Math.min(1.08, Math.max(minScale, height / 440));
    const s = Math.min(scaleByW, scaleByH);
    modulePx = 10.2 * s;

    for (const g of gears) {
      g.pitchR = (g.teeth * modulePx) / 2;
      g.outerR = g.pitchR + 0.85 * modulePx;
      g.rootR = Math.max(14, g.pitchR - 1.05 * modulePx);
      g.pulleyR = g.pitchR * 0.66;
    }
  }

  function spawnSparks(x: number, y: number, color = '#FF5A1F', count = 10): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 1.0,
        color,
      });
    }
  }

  // Phone layout: motor + web dev + belt on row 1, bull gear / pinion / spur hanging below
  function narrowMeshPositions(): Array<[number, number]> {
    computeRadii();
    const x0 = Math.max(gears[0].outerR + 18, width * 0.15);
    const y0 = hudPad + gears[0].outerR + 8;
    const d01 = gears[0].pitchR + gears[1].pitchR;
    const x1 = x0 + d01;
    const span = Math.max(modulePx * 14, 64);
    const x2 = Math.min(width - gears[2].outerR - 14, x1 + span);
    const d23 = gears[2].pitchR + gears[3].pitchR;
    const x3 = x2 + Math.cos(1.45) * d23;
    const y3 = y0 + Math.sin(1.45) * d23;
    const d04 = gears[0].pitchR + gears[4].pitchR;
    const x4 = x0 + Math.cos(1.1) * d04;
    const y4 = y0 + Math.sin(1.1) * d04;
    const d35 = gears[3].pitchR + gears[5].pitchR;
    const x5 = x3 + Math.cos(0.2) * d35;
    const y5 = y3 + Math.sin(0.2) * d35;
    return [
      [x0, y0],
      [x1, y0],
      [x2, y0],
      [x3, y3],
      [x4, y4],
      [x5, y5],
    ];
  }

  function applyNarrowLayout(): void {
    const pos = narrowMeshPositions();
    // Motor, web dev (meshed) and systems (belt-driven) start live
    for (let i = 0; i < 3; i++) {
      gears[i].x = pos[i][0];
      gears[i].y = pos[i][1];
      gears[i].targetX = null;
      gears[i].targetY = null;
    }
    // The three loose gears wait along the bottom row, ready to drag
    const rowY = (g: GearNode) => height - g.outerR - 14;
    const slots = [0.2, 0.52, 0.84];
    [3, 4, 5].forEach((gi, k) => {
      gears[gi].x = Math.max(gears[gi].outerR + 10, Math.min(width - gears[gi].outerR - 10, width * slots[k]));
      gears[gi].y = rowY(gears[gi]);
      gears[gi].targetX = null;
      gears[gi].targetY = null;
    });
    belts = [{ a: 1, b: 2, phase: 0 }];
  }

  function applyInitialLayout(): void {
    computeRadii();
    if (width < 640) {
      applyNarrowLayout();
      return;
    }
    const hudTopPad = hudPad;
    const usableH = Math.max(180, height - hudTopPad);

    // Fixed Motor 16T on left
    gears[0].x = Math.max(gears[0].outerR + 28, width * 0.14);
    gears[0].y = hudTopPad + usableH * 0.52;
    gears[0].targetX = null;
    gears[0].targetY = null;

    // Pre-mesh Gear 1 (WEB DEV 14T Pulley) straight to Motor 16T so the belt machine is LIVE immediately!
    const meshDist01 = gears[0].pitchR + gears[1].pitchR;
    const meshAngle01 = -0.18;
    gears[1].x = gears[0].x + Math.cos(meshAngle01) * meshDist01;
    gears[1].y = gears[0].y + Math.sin(meshAngle01) * meshDist01;
    gears[1].targetX = null;
    gears[1].targetY = null;

    // Gear 2 (SYSTEMS 10T Pulley) driven across a stretched Timing Belt!
    gears[2].x = Math.min(width - gears[2].outerR - 30, gears[1].x + Math.max(170, width * 0.21));
    gears[2].y = hudTopPad + usableH * 0.44;
    gears[2].targetX = null;
    gears[2].targetY = null;

    // Remaining 3 loose gears arranged cleanly on the right pegboard inviting drag-and-drop!
    gears[3].x = Math.min(width - gears[3].outerR - 24, width * 0.69);
    gears[3].y = hudTopPad + usableH * 0.56;
    gears[3].targetX = null;
    gears[3].targetY = null;

    gears[4].x = Math.min(width - gears[4].outerR - 24, width * 0.83);
    gears[4].y = hudTopPad + usableH * 0.36;
    gears[4].targetX = null;
    gears[4].targetY = null;

    gears[5].x = Math.min(width - gears[5].outerR - 24, width * 0.91);
    gears[5].y = hudTopPad + usableH * 0.68;
    gears[5].targetX = null;
    gears[5].targetY = null;

    belts = [{ a: 1, b: 2, phase: 0 }];
  }

  function triggerAutoMeshAll(): void {
    computeRadii();
    if (width < 640) {
      const pos = narrowMeshPositions();
      for (let i = 1; i < gears.length; i++) {
        gears[i].targetX = pos[i][0];
        gears[i].targetY = pos[i][1];
      }
      gears[0].x = pos[0][0];
      gears[0].y = pos[0][1];
      if (!belts.some((b) => (b.a === 1 && b.b === 2) || (b.a === 2 && b.b === 1))) {
        belts.push({ a: 1, b: 2, phase: 0 });
      }
      spawnSparks(pos[3][0], pos[3][1], '#FF5A1F', 16);
      return;
    }
    const hudTopPad = hudPad;
    const midY = hudTopPad + (height - hudTopPad) * 0.52;

    // Build a complete 6-gear + timing-belt multi-stage transmission across the pegboard!
    const x0 = gears[0].x;
    const y0 = gears[0].y;

    // 1. WEB DEV (14T) meshes upper-right of AUTOMATION (16T)
    const d01 = gears[0].pitchR + gears[1].pitchR;
    const a01 = -0.26;
    const x1 = x0 + Math.cos(a01) * d01;
    const y1 = y0 + Math.sin(a01) * d01;

    // 2. GHL CRM (12T) meshes lower-right of AUTOMATION (16T)
    const d04 = gears[0].pitchR + gears[4].pitchR;
    const a04 = 0.58;
    const x4 = x0 + Math.cos(a04) * d04;
    const y4 = y0 + Math.sin(a04) * d04;

    // 3. SYSTEMS (10T) connected via Timing Belt to the right of WEB DEV (14T)
    const beltSpan = Math.max(155, Math.min(width * 0.22, 270));
    const x2 = Math.min(width * 0.56, x1 + beltSpan);
    const y2 = midY - 16;

    // 4. AZURE OPS (20T Bull Gear) meshes right of SYSTEMS (10T)
    const d23 = gears[2].pitchR + gears[3].pitchR;
    const a23 = 0.14;
    const x3 = x2 + Math.cos(a23) * d23;
    const y3 = y2 + Math.sin(a23) * d23;

    // 5. AI AGENTS (8T High-Speed Pinion) meshes upper-right of AZURE OPS (20T)
    const d35 = gears[3].pitchR + gears[5].pitchR;
    const a35 = -0.35;
    const x5 = x3 + Math.cos(a35) * d35;
    const y5 = y3 + Math.sin(a35) * d35;

    gears[1].targetX = x1;
    gears[1].targetY = y1;
    gears[4].targetX = x4;
    gears[4].targetY = y4;
    gears[2].targetX = x2;
    gears[2].targetY = y2;
    gears[3].targetX = x3;
    gears[3].targetY = y3;
    gears[5].targetX = x5;
    gears[5].targetY = y5;

    if (!belts.some((b) => (b.a === 1 && b.b === 2) || (b.a === 2 && b.b === 1))) {
      belts.push({ a: 1, b: 2, phase: 0 });
    }
    spawnSparks(x3, y3, '#FF5A1F', 16);
  }

  let draggingIdx: number | null = null;
  let hoveredIdx: number | null = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let snapPreviewPair: [number, number] | null = null;
  let lastPoweredCount = 3;

  function clampToStage(g: GearNode, nx: number, ny: number): [number, number] {
    const minX = g.outerR + 14;
    const maxX = Math.max(minX, width - g.outerR - 14);
    const minY = hudPad - 12 + g.outerR;
    const maxY = Math.max(minY, height - g.outerR - 12);
    return [Math.max(minX, Math.min(maxX, nx)), Math.max(minY, Math.min(maxY, ny))];
  }

  function resolvePlacement(idx: number, rawX: number, rawY: number): void {
    const g = gears[idx];
    let [nx, ny] = clampToStage(g, rawX, rawY);
    snapPreviewPair = null;

    // 1. Check magnetic pitch-circle snap to the nearest gear
    let bestSnapDist = Infinity;
    let snapX = nx;
    let snapY = ny;
    let snappedOther = -1;

    for (let j = 0; j < gears.length; j++) {
      if (j === idx) continue;
      const other = gears[j];
      const dx = nx - other.x;
      const dy = ny - other.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const idealPitch = g.pitchR + other.pitchR;
      const diff = Math.abs(dist - idealPitch);

      if (diff < 22 && diff < bestSnapDist) {
        bestSnapDist = diff;
        snapX = other.x + (dx / dist) * idealPitch;
        snapY = other.y + (dy / dist) * idealPitch;
        snappedOther = j;
      }
    }

    if (snappedOther !== -1) {
      nx = snapX;
      ny = snapY;
      snapPreviewPair = [idx, snappedOther];
    }

    // 2. Push apart any overlapping gears so two gears never overlap physically
    for (let pass = 0; pass < 2; pass++) {
      for (let j = 0; j < gears.length; j++) {
        if (j === idx) continue;
        const other = gears[j];
        const dx = nx - other.x;
        const dy = ny - other.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minSep = g.pitchR + other.pitchR - 0.5;
        if (dist < minSep) {
          nx = other.x + (dx / dist) * (g.pitchR + other.pitchR);
          ny = other.y + (dy / dist) * (g.pitchR + other.pitchR);
        }
      }
    }

    [g.x, g.y] = clampToStage(g, nx, ny);
  }

  // BFS Kinematic Drivetrain Solver (Exact Tooth Ratios + Belt Ratios + Tooth Phase Lock)
  function solveKinematics(dt: number): Array<[number, number]> {
    for (let i = 0; i < gears.length; i++) {
      gears[i].powered = i === 0;
      gears[i].omega = i === 0 ? BASE_MOTOR_OMEGA * speedFactor : 0;
    }

    const activeMeshPairs: Array<[number, number]> = [];
    const queue: number[] = [0];
    const MESH_TOL = Math.max(4.5, modulePx * 0.48);

    while (queue.length > 0) {
      const currIdx = queue.shift()!;
      const curr = gears[currIdx];

      // 1. Tooth-meshed neighbors
      for (let j = 0; j < gears.length; j++) {
        if (j === currIdx) continue;
        const next = gears[j];
        const dx = next.x - curr.x;
        const dy = next.y - curr.y;
        const dist = Math.hypot(dx, dy);
        const ideal = curr.pitchR + next.pitchR;

        if (Math.abs(dist - ideal) <= MESH_TOL) {
          if (currIdx < j || !activeMeshPairs.some(([a, b]) => (a === j && b === currIdx))) {
            activeMeshPairs.push([currIdx, j]);
          }

          if (!next.powered) {
            next.powered = true;
            next.omega = -curr.omega * (curr.teeth / next.teeth);
            queue.push(j);

            // Exact tooth-in-valley phase alignment!
            const phi = Math.atan2(dy, dx);
            const stepCurr = (Math.PI * 2) / curr.teeth;
            const stepNext = (Math.PI * 2) / next.teeth;
            const toothCountToContact = (phi - curr.angle) / stepCurr;
            const exactNextAngle = phi + Math.PI - (toothCountToContact + 0.5) * stepNext;
            const delta = shortestAngleDiff(next.angle, exactNextAngle, stepNext);
            next.angle += delta * Math.min(1, dt * 26);
          }
        }
      }

      // 2. Toothed Timing Belt neighbors (same rotational sense, pulley radius ratio)
      for (const belt of belts) {
        const partnerIdx = belt.a === currIdx ? belt.b : belt.b === currIdx ? belt.a : -1;
        if (partnerIdx === -1) continue;
        const partner = gears[partnerIdx];
        if (!partner.powered) {
          partner.powered = true;
          partner.omega = curr.omega * (curr.pulleyR / partner.pulleyR);
          queue.push(partnerIdx);
        }
      }
    }

    // Advance gear angles & belt linear tooth phases
    for (const g of gears) {
      g.angle += g.omega * VISUAL_RAD_SCALE * dt;
    }

    for (const belt of belts) {
      const gA = gears[belt.a];
      const gB = gears[belt.b];
      const linearV = gA.powered
        ? gA.omega * VISUAL_RAD_SCALE * gA.pulleyR
        : gB.powered
          ? gB.omega * VISUAL_RAD_SCALE * gB.pulleyR
          : 0;
      belt.phase = (belt.phase + linearV * dt) % 2000;
    }

    return activeMeshPairs;
  }

  function updateHudTelemetry(): void {
    const poweredCount = gears.filter((g) => g.powered).length;
    if (poweredCount > lastPoweredCount) {
      const newly = gears.find((g, i) => i > 0 && g.powered);
      if (newly) spawnSparks(newly.x, newly.y, '#FF5A1F', 10);
    }
    lastPoweredCount = poweredCount;

    const motorRpm = Math.round(90 * speedFactor);
    const maxRpm = Math.round(
      Math.max(...gears.map((g) => Math.abs((g.omega * 60) / (Math.PI * 2))))
    );

    if (speedReadout) {
      speedReadout.textContent = `${motorRpm >= 0 ? '' : ''}${motorRpm} RPM`;
    }
    if (telemetryEl) {
      if (poweredCount === gears.length && Math.abs(motorRpm) > 0) {
        telemetryEl.textContent = `ALL 6/6 SYSTEMS MESHED · PEAK ${maxRpm} RPM`;
      } else {
        telemetryEl.textContent = `POWERED: ${poweredCount}/${gears.length} · PEAK ${maxRpm} RPM`;
      }
    }
    if (statusDot) {
      statusDot.classList.toggle('is-full', poweredCount === gears.length && Math.abs(motorRpm) > 0);
    }
  }

  // Draw True Outer-Tangent Toothed Timing Belt between two pulley drums
  function drawTimingBelt(c: CanvasRenderingContext2D, belt: BeltLink): void {
    const g1 = gears[belt.a];
    const g2 = gears[belt.b];
    const r1 = g1.pulleyR;
    const r2 = g2.pulleyR;
    const dx = g2.x - g1.x;
    const dy = g2.y - g1.y;
    const d = Math.hypot(dx, dy);

    if (d <= Math.abs(r1 - r2) + 2) return;

    const theta = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (r1 - r2) / d));
    const alpha = Math.acos(cosA);

    const a1Start = theta + alpha;
    const a1End = theta + Math.PI * 2 - alpha;
    const a2Start = theta - alpha;
    const a2End = theta + alpha;

    const buildBeltLoop = (radOffset: number) => {
      const R1 = r1 + radOffset;
      const R2 = r2 + radOffset;
      c.beginPath();
      c.arc(g1.x, g1.y, R1, a1Start, a1End, false);
      c.arc(g2.x, g2.y, R2, a2Start, a2End, false);
      c.closePath();
    };

    const isPowered = (g1.powered || g2.powered) && Math.abs(speedFactor) > 0.01;

    c.save();
    // 1. Belt drop shadow
    c.save();
    c.translate(0, 5);
    buildBeltLoop(3);
    c.lineWidth = 12;
    c.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    c.stroke();
    c.restore();

    // 2. Heavy dark rubber timing belt body
    buildBeltLoop(3);
    c.lineWidth = 11;
    c.strokeStyle = '#18202B';
    c.stroke();

    // 3. Outer tension cord edge
    buildBeltLoop(7.5);
    c.lineWidth = 2;
    c.strokeStyle = isPowered ? '#FF5A1F' : 'rgba(236, 238, 233, 0.35)';
    c.stroke();

    // 4. Animated inner timing belt teeth racing around the loop!
    buildBeltLoop(0.5);
    c.lineWidth = 5;
    c.setLineDash([7, 9]);
    c.lineDashOffset = -belt.phase;
    c.strokeStyle = isPowered ? '#ECEEE9' : 'rgba(236, 238, 233, 0.42)';
    c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  function drawMotorBracket(c: CanvasRenderingContext2D, motor: GearNode): void {
    const plateW = motor.outerR * 1.35;
    const plateH = motor.outerR * 2.15;
    c.save();
    c.translate(motor.x, motor.y);

    c.fillStyle = '#141B24';
    c.strokeStyle = 'rgba(255, 90, 31, 0.45)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-plateW / 2, -plateH / 2, plateW, plateH, 12);
    c.fill();
    c.stroke();

    // 4 Mounting Hex Bolts
    const bx = plateW / 2 - 11;
    const by = plateH / 2 - 11;
    c.fillStyle = '#FF5A1F';
    for (const [sx, sy] of [
      [-bx, -by],
      [bx, -by],
      [-bx, by],
      [bx, by],
    ]) {
      c.beginPath();
      c.arc(sx, sy, 3.2, 0, Math.PI * 2);
      c.fill();
    }

    c.fillStyle = 'rgba(245, 245, 247, 0.5)';
    c.font = '600 8.5px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('DRIVE', 0, -plateH / 2 + 12);
    c.restore();
  }

  function drawGear(c: CanvasRenderingContext2D, g: GearNode, idx: number, time: number): void {
    const isDragged = draggingIdx === idx;
    const isHovered = hoveredIdx === idx;
    const isBeltSelected = beltMode && beltPendingIdx === idx;
    const hasBelt = belts.some((b) => b.a === idx || b.b === idx);

    c.save();
    c.translate(g.x, g.y);

    // Subtle pulsing invitation halo on unpowered draggable gears
    if (!g.powered && !isDragged) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + idx);
      c.beginPath();
      c.arc(0, 0, g.outerR + 7 + pulse * 3, 0, Math.PI * 2);
      c.strokeStyle = `rgba(236, 238, 233, ${0.12 + pulse * 0.14})`;
      c.setLineDash([5, 6]);
      c.lineWidth = 1.5;
      c.stroke();
      c.setLineDash([]);
    }

    if (isBeltSelected || (beltMode && isHovered)) {
      c.beginPath();
      c.arc(0, 0, g.outerR + 10, 0, Math.PI * 2);
      c.strokeStyle = '#FF5A1F';
      c.lineWidth = 2.5;
      c.stroke();
    }

    // Shadow
    c.save();
    c.translate(isDragged ? 6 : 3, isDragged ? 9 : 5);
    c.rotate(g.angle);
    traceSpurGear(c, g.teeth, g.rootR, g.outerR, g.pitchR);
    c.fillStyle = 'rgba(0, 0, 0, 0.5)';
    c.fill();
    c.restore();

    // Rotating Gear Body
    c.save();
    c.rotate(g.angle);

    traceSpurGear(c, g.teeth, g.rootR, g.outerR, g.pitchR);
    // Subtle metallic radial gradient
    const grad = c.createRadialGradient(-g.outerR * 0.25, -g.outerR * 0.25, 4, 0, 0, g.outerR);
    if (g.color === '#FF5E2B' || g.color === '#FF5A1F') {
      grad.addColorStop(0, '#FF7A4D');
      grad.addColorStop(1, '#E54B1A');
    } else if (g.color === '#A1A1A6' || g.color === '#8E8E93') {
      grad.addColorStop(0, '#8E939D');
      grad.addColorStop(1, '#585D66');
    } else {
      grad.addColorStop(0, '#F5F5F7');
      grad.addColorStop(1, '#C7CBD2');
    }
    c.fillStyle = grad;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#0B0F14';
    c.stroke();

    // Pitch circle dashed technical etching
    c.beginPath();
    c.arc(0, 0, g.pitchR, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(11, 15, 20, 0.24)';
    c.setLineDash([4, 4]);
    c.lineWidth = 1;
    c.stroke();
    c.setLineDash([]);

    // Custom internal machining per gear style!
    if (g.style === 'bull') {
      // 6 CNC weight-relief spoke cutouts on the 20T Bull Gear
      const cutRingR = g.rootR * 0.62;
      const cutR = g.rootR * 0.16;
      c.fillStyle = '#0D1219';
      c.strokeStyle = '#0B0F14';
      c.lineWidth = 1.8;
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        c.beginPath();
        c.arc(Math.cos(ka) * cutRingR, Math.sin(ka) * cutRingR, cutR, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    } else if (g.style === 'spur') {
      // Degree tick ring on 12T GHL CRM spur gear
      c.strokeStyle = 'rgba(11, 15, 20, 0.42)';
      c.lineWidth = 1.4;
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * Math.PI * 2;
        c.beginPath();
        c.moveTo(Math.cos(ka) * (g.rootR * 0.62), Math.sin(ka) * (g.rootR * 0.62));
        c.lineTo(Math.cos(ka) * (g.rootR * 0.8), Math.sin(ka) * (g.rootR * 0.8));
        c.stroke();
      }
    }

    // Inner V-Belt Pulley Drum Groove if belted or pulley-style
    if (g.style === 'pulley' || hasBelt) {
      c.beginPath();
      c.arc(0, 0, g.pulleyR, 0, Math.PI * 2);
      c.fillStyle = 'rgba(11, 15, 20, 0.25)';
      c.fill();
      c.lineWidth = 2.2;
      c.strokeStyle = '#0B0F14';
      c.stroke();
    }

    // Center hub + rotating index notch so spin speed is unmistakably visible
    const hubR = Math.max(17, g.rootR * 0.42);
    c.beginPath();
    c.arc(0, 0, hubR, 0, Math.PI * 2);
    c.fillStyle = g.hubColor;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = g.powered ? '#FF5A1F' : 'rgba(236, 238, 233, 0.35)';
    c.stroke();

    // Rotating pointer keyway notch on hub
    c.beginPath();
    c.arc(hubR * 0.65, 0, 2.8, 0, Math.PI * 2);
    c.fillStyle = g.powered ? '#FF5A1F' : '#8892A0';
    c.fill();

    c.restore(); // End rotating gear body — keep text upright & 100% readable!

    // Upright crisp technical label plate & live RPM badge!
    const rpm = Math.round(Math.abs((g.omega * 60) / (Math.PI * 2)));
    const pillText = width < 640 ? `${g.teeth}T` : `${g.label} · ${g.teeth}T`;
    c.font = '700 11px "Antonio", sans-serif';
    const textW = Math.max(c.measureText(pillText).width + 16, 44);

    const badgeY = g.outerR + 12;
    c.fillStyle = 'rgba(14, 16, 20, 0.92)';
    c.strokeStyle = g.powered ? 'rgba(255, 94, 43, 0.55)' : 'rgba(245, 245, 247, 0.18)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(-textW / 2, badgeY - 9, textW, 18, 9);
    c.fill();
    c.stroke();

    c.fillStyle = '#F5F5F7';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(pillText, 0, badgeY);

    // Center axle pin & live RPM micro-readout (never collides with label below!)
    c.font = '600 9px "JetBrains Mono", monospace';
    c.fillStyle = g.powered && rpm > 0 ? '#FF5E2B' : 'rgba(245, 245, 247, 0.55)';
    c.fillText(g.fixed ? 'DRIVE' : rpm > 0 ? `${rpm}` : 'DRAG', 0, 0.5);

    c.restore();
  }

  // Pointer Interaction (Drag & Drop + Belt Link Click Mode)
  function getLocalCoords(e: PointerEvent): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function hitTestGear(px: number, py: number): number {
    for (let i = gears.length - 1; i >= 0; i--) {
      const g = gears[i];
      if (Math.hypot(px - g.x, py - g.y) <= g.outerR + 6) {
        return i;
      }
    }
    return -1;
  }

  const onPointerDown = (e: PointerEvent) => {
    const [px, py] = getLocalCoords(e);
    const hit = hitTestGear(px, py);
    if (hit === -1) return;

    // Belt Link Mode: click Gear A then Gear B to toggle a Toothed Timing Belt!
    if (beltMode) {
      if (beltPendingIdx === null) {
        beltPendingIdx = hit;
      } else if (beltPendingIdx === hit) {
        beltPendingIdx = null;
      } else {
        const a = beltPendingIdx;
        const b = hit;
        const existingIdx = belts.findIndex(
          (link) => (link.a === a && link.b === b) || (link.a === b && link.b === a)
        );
        if (existingIdx !== -1) {
          belts.splice(existingIdx, 1);
        } else {
          belts.push({ a, b, phase: 0 });
          spawnSparks(gears[b].x, gears[b].y, '#3B82F6', 14);
        }
        beltPendingIdx = null;
        setBeltMode(false);
      }
      return;
    }

    if (gears[hit].fixed) {
      // Clicking the fixed motor reverses direction playfully!
      speedFactor = -speedFactor || 1;
      if (speedSlider) speedSlider.value = String(Math.round(speedFactor * 100));
      spawnSparks(gears[0].x, gears[0].y, '#FF5A1F', 12);
      return;
    }

    draggingIdx = hit;
    gears[hit].targetX = null;
    gears[hit].targetY = null;
    dragOffsetX = gears[hit].x - px;
    dragOffsetY = gears[hit].y - py;
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    const [px, py] = getLocalCoords(e);
    if (draggingIdx !== null) {
      const prevSnap = snapPreviewPair?.[1] ?? -1;
      resolvePlacement(draggingIdx, px + dragOffsetX, py + dragOffsetY);
      const nextSnap = snapPreviewPair?.[1] ?? -1;
      if (nextSnap !== -1 && nextSnap !== prevSnap) {
        const gA = gears[draggingIdx];
        const gB = gears[nextSnap];
        const cx = gA.x + ((gB.x - gA.x) * gA.pitchR) / (gA.pitchR + gB.pitchR);
        const cy = gA.y + ((gB.y - gA.y) * gA.pitchR) / (gA.pitchR + gB.pitchR);
        spawnSparks(cx, cy, '#FF5A1F', 8);
      }
      return;
    }

    hoveredIdx = hitTestGear(px, py);
    if (beltMode) {
      canvas.style.cursor = hoveredIdx !== -1 ? 'crosshair' : 'default';
    } else if (hoveredIdx === 0) {
      canvas.style.cursor = 'pointer';
    } else {
      canvas.style.cursor = hoveredIdx !== -1 ? 'grab' : 'default';
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (draggingIdx !== null) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      draggingIdx = null;
      snapPreviewPair = null;
      canvas.style.cursor = hoveredIdx !== -1 ? 'grab' : 'default';
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (draggingIdx !== null && e.cancelable) {
      e.preventDefault();
    }
  };

  function setBeltMode(next: boolean): void {
    beltMode = next;
    if (!next) beltPendingIdx = null;
    if (beltBtn) {
      beltBtn.classList.toggle('is-active', beltMode);
      beltBtn.setAttribute('aria-pressed', beltMode ? 'true' : 'false');
      beltBtn.textContent = beltMode ? 'SELECT 2 GEARS...' : '+ BELT LINK';
    }
  }

  const onSpeedInput = () => {
    if (!speedSlider) return;
    speedFactor = Number(speedSlider.value) / 100;
  };

  const onBeltClick = () => {
    setBeltMode(!beltMode);
  };

  const onAutoMeshClick = () => {
    setBeltMode(false);
    triggerAutoMeshAll();
  };

  const onResetClick = () => {
    setBeltMode(false);
    speedFactor = 1.0;
    if (speedSlider) speedSlider.value = '100';
    applyInitialLayout();
  };

  speedSlider?.addEventListener('input', onSpeedInput);
  beltBtn?.addEventListener('click', onBeltClick);
  autoMeshBtn?.addEventListener('click', onAutoMeshClick);
  resetBtn?.addEventListener('click', onResetClick);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });

  // Bounded ResizeObserver (strictly guarded against feedback loops)
  let initializedLayout = false;
  const updateSize = () => {
    const rawW = containerEl.clientWidth || 1200;
    const rawH = containerEl.clientHeight || 440;
    const w = Math.max(320, Math.round(rawW));
    const h = Math.max(280, Math.min(560, Math.round(rawH)));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    hudPad = 22;

    if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2 && nextDpr === lastDpr) {
      return;
    }

    const prevW = width;
    const prevH = height;
    lastW = w;
    lastH = h;
    lastDpr = nextDpr;
    width = w;
    height = h;
    dpr = nextDpr;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    if (!initializedLayout) {
      initializedLayout = true;
      applyInitialLayout();
    } else {
      computeRadii();
      const sx = width / Math.max(1, prevW);
      const sy = height / Math.max(1, prevH);
      for (const g of gears) {
        [g.x, g.y] = clampToStage(g, g.x * sx, g.y * sy);
      }
    }
  };

  const ro = new ResizeObserver(updateSize);
  ro.observe(containerEl);
  updateSize();

  let isVisible = true;
  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.01 }
  );
  io.observe(containerEl);

  let disposed = false;
  let rafId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (!isVisible) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    elapsed += dt;

    // Smooth auto-mesh glide targets
    for (let i = 1; i < gears.length; i++) {
      const g = gears[i];
      if (g.targetX !== null && g.targetY !== null) {
        g.x += (g.targetX - g.x) * Math.min(1, dt * 9);
        g.y += (g.targetY - g.y) * Math.min(1, dt * 9);
        if (Math.hypot(g.targetX - g.x, g.targetY - g.y) < 0.6) {
          g.x = g.targetX;
          g.y = g.targetY;
          g.targetX = null;
          g.targetY = null;
        }
      }
    }

    const activeMeshes = solveKinematics(dt);
    updateHudTelemetry();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Precision Pegboard Grid Dots
    ctx.fillStyle = 'rgba(236, 238, 233, 0.09)';
    const gridStep = 32;
    for (let gx = 20; gx < width; gx += gridStep) {
      for (let gy = hudPad - 4; gy < height - 10; gy += gridStep) {
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }
    }

    // 2. Fixed Motor Mounting Plate
    drawMotorBracket(ctx, gears[0]);

    // 3. Magnetic Snap Pitch-Circle Guide
    if (snapPreviewPair) {
      const [iA, iB] = snapPreviewPair;
      const gB = gears[iB];
      const gA = gears[iA];
      ctx.beginPath();
      ctx.arc(gB.x, gB.y, gB.pitchR + gA.pitchR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.38)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. Render Toothed Timing Belts underneath gear teeth / wrapping inner pulley drums
    for (const belt of belts) {
      drawTimingBelt(ctx, belt);
    }

    // 5. Render All 6 Gears
    for (let i = 0; i < gears.length; i++) {
      drawGear(ctx, gears[i], i, elapsed);
    }

    // 6. Glowing Tooth-Mesh Engagement Contact Indicators
    for (const [iA, iB] of activeMeshes) {
      const gA = gears[iA];
      const gB = gears[iB];
      if (!gA.powered && !gB.powered) continue;
      const cx = gA.x + ((gB.x - gA.x) * gA.pitchR) / (gA.pitchR + gB.pitchR);
      const cy = gA.y + ((gB.y - gA.y) * gA.pitchR) / (gA.pitchR + gB.pitchR);
      ctx.beginPath();
      ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FF5A1F';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // 7. Spark Particles on Snap / Engagement
    for (let s = sparks.length - 1; s >= 0; s--) {
      const sp = sparks[s];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt * 2.2;
      if (sp.life <= 0) {
        sparks.splice(s, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.color;
      ctx.fillRect(sp.x - 2, sp.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    speedSlider?.removeEventListener('input', onSpeedInput);
    beltBtn?.removeEventListener('click', onBeltClick);
    autoMeshBtn?.removeEventListener('click', onAutoMeshClick);
    resetBtn?.removeEventListener('click', onResetClick);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    canvas.removeEventListener('touchmove', onTouchMove);
    ro.disconnect();
    io.disconnect();
  };
}
