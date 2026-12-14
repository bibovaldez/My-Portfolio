/**
 * Interactive Mechanical Workshop Sandbox (Gears, Ratios, Timing Belts, Spawner & Crank-Driven Piston/Gas)
 * - Fixed motorized 16T master drive gear ("AUTOMATION") with live RPM & Reverse/Overdrive slider
 * - Draggable gears of varied tooth counts (8T, 10T, 12T, 14T, 16T, 20T) + "+ ADD GEAR" spawner (up to 10 gears!)
 * - Exact magnetic pitch-circle snapping + involute tooth-in-valley phase locking + live Gear Ratio callouts (e.g. 1.40:1)
 * - Dynamic outer-tangent Toothed Timing Belts + "+ BELT LINK" tool
 * - Crank-driven Reciprocating Piston, Cutaway Gas Combustion Chamber, Exhaust Gas Puffs & Live PSI Pressure Gauge
 */

interface GearNode {
  id: string;
  label: string;
  teeth: number;
  color: string;
  hubColor: string;
  style: 'motor' | 'bull' | 'pulley' | 'spur' | 'pinion';
  fixed: boolean;
  isCrank?: boolean;
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  pitchR: number;
  outerR: number;
  rootR: number;
  pulleyR: number;
  angle: number;
  omega: number;
  powered: boolean;
  ratioToMotor: number;
}

interface BeltLink {
  a: number;
  b: number;
  phase: number;
}

interface GasParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  color: string;
}

const BASE_MOTOR_OMEGA = (90 * Math.PI * 2) / 60;
const VISUAL_RAD_SCALE = 0.22;

function shortestAngleDiff(current: number, target: number, period: number): number {
  return (((target - current) % period) + period * 1.5) % period - period * 0.5;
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

  const speedSlider = document.getElementById('gear-speed-slider') as HTMLInputElement | null;
  const speedReadout = document.getElementById('gear-speed-readout');
  const telemetryEl = document.getElementById('gear-telemetry');
  const statusDot = document.getElementById('gear-status-dot');
  const teethSelect = document.getElementById('gear-teeth-select') as HTMLSelectElement | null;
  const addGearBtn = document.getElementById('gear-add-btn') as HTMLButtonElement | null;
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
  let modulePx = 9.2;
  let hudPad = 78;

  let speedFactor = 1.0;
  let beltMode = false;
  let beltPendingIdx: number | null = null;
  let customCounter = 1;

  function createBaseGears(): GearNode[] {
    return [
      {
        id: 'automation',
        label: 'AUTOMATION',
        teeth: 16,
        color: '#FF5A1F',
        hubColor: '#0B0F14',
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
        ratioToMotor: 1,
      },
      {
        id: 'web-dev',
        label: 'WEB DEV',
        teeth: 14,
        color: '#3B82F6',
        hubColor: '#0B0F14',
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
        ratioToMotor: 0,
      },
      {
        id: 'systems',
        label: 'CRANK · PISTON',
        teeth: 10,
        color: '#ECEEE9',
        hubColor: '#161E29',
        style: 'pulley',
        fixed: false,
        isCrank: true,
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
        ratioToMotor: 0,
      },
      {
        id: 'azure-ops',
        label: 'AZURE OPS',
        teeth: 20,
        color: '#ECEEE9',
        hubColor: '#0B0F14',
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
        ratioToMotor: 0,
      },
      {
        id: 'ghl-crm',
        label: 'GHL CRM',
        teeth: 12,
        color: '#3B82F6',
        hubColor: '#0B0F14',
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
        ratioToMotor: 0,
      },
      {
        id: 'ai-agents',
        label: 'AI AGENTS',
        teeth: 8,
        color: '#FF5A1F',
        hubColor: '#0B0F14',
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
        ratioToMotor: 0,
      },
    ];
  }

  let gears: GearNode[] = createBaseGears();
  let belts: BeltLink[] = [{ a: 1, b: 2, phase: 0 }];
  const gasParticles: GasParticle[] = [];
  let prevCrankSin = 0;
  let combustionFlash = 0;

  function computeRadii(): void {
    const scaleByW = Math.min(1.04, Math.max(0.48, width / 1320));
    const scaleByH = Math.min(1.04, Math.max(0.48, height / 440));
    const s = Math.min(scaleByW, scaleByH);
    modulePx = 9.6 * s;

    for (const g of gears) {
      g.pitchR = (g.teeth * modulePx) / 2;
      g.outerR = g.pitchR + 0.85 * modulePx;
      g.rootR = Math.max(13, g.pitchR - 1.05 * modulePx);
      g.pulleyR = g.pitchR * 0.66;
    }
  }

  function spawnParticles(x: number, y: number, color: string, count: number, isGas = false): void {
    for (let i = 0; i < count; i++) {
      const a = isGas ? -Math.PI / 2 + (Math.random() - 0.5) * 0.8 : Math.random() * Math.PI * 2;
      const spd = isGas ? 24 + Math.random() * 48 : 35 + Math.random() * 95;
      gasParticles.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: isGas ? 4 + Math.random() * 6 : 2.2,
        life: 1.0,
        color,
      });
    }
  }

  function applyInitialLayout(): void {
    gears = createBaseGears();
    customCounter = 1;
    computeRadii();
    const usableH = Math.max(180, height - hudPad);
    const pistonZoneW = width < 700 ? 0 : 170;
    const playW = width - pistonZoneW;

    // 0: Fixed 16T Motor on left
    gears[0].x = Math.max(gears[0].outerR + 24, playW * 0.13);
    gears[0].y = hudPad + usableH * 0.56;

    // 1: WEB DEV 14T meshed directly to Motor 16T
    const d01 = gears[0].pitchR + gears[1].pitchR;
    gears[1].x = gears[0].x + Math.cos(-0.14) * d01;
    gears[1].y = gears[0].y + Math.sin(-0.14) * d01;

    // 2: CRANK PISTON 10T pulley driven by Timing Belt (drives the Piston & Gas Cylinder!)
    gears[2].x = Math.min(playW - gears[2].outerR - 20, gears[1].x + Math.max(140, playW * 0.26));
    gears[2].y = hudPad + usableH * 0.56;

    // Loose gears ready to drag & mesh
    gears[3].x = Math.min(playW - gears[3].outerR - 18, playW * 0.78);
    gears[3].y = hudPad + usableH * 0.62;

    gears[4].x = Math.min(playW - gears[4].outerR - 18, playW * 0.48);
    gears[4].y = hudPad + usableH * 0.28;

    gears[5].x = Math.min(playW - gears[5].outerR - 18, playW * 0.92);
    gears[5].y = hudPad + usableH * 0.3;

    belts = [{ a: 1, b: 2, phase: 0 }];
  }

  function triggerAutoMeshAll(): void {
    computeRadii();
    const pistonZoneW = width < 700 ? 0 : 170;
    const playW = width - pistonZoneW;
    const x0 = gears[0].x;
    const y0 = gears[0].y;

    const d01 = gears[0].pitchR + gears[1].pitchR;
    const x1 = x0 + Math.cos(-0.22) * d01;
    const y1 = y0 + Math.sin(-0.22) * d01;

    const d04 = gears[0].pitchR + gears[4].pitchR;
    const x4 = x0 + Math.cos(0.56) * d04;
    const y4 = y0 + Math.sin(0.56) * d04;

    const x2 = Math.min(playW * 0.56, x1 + Math.max(145, playW * 0.22));
    const y2 = y0;

    const d23 = gears[2].pitchR + gears[3].pitchR;
    const x3 = Math.min(playW - gears[3].outerR - 16, x2 + Math.cos(0.14) * d23);
    const y3 = y2 + Math.sin(0.14) * d23;

    const d35 = gears[3].pitchR + gears[5].pitchR;
    const x5 = Math.min(playW - gears[5].outerR - 14, x3 + Math.cos(-0.42) * d35);
    const y5 = y3 + Math.sin(-0.42) * d35;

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
    spawnParticles(x3, y3, '#FF5A1F', 14);
  }

  function addCustomGear(): void {
    if (gears.length >= 10) return;
    const teeth = Number(teethSelect?.value ?? 12);
    const palette: Array<{ color: string; style: GearNode['style'] }> = [
      { color: '#FF5A1F', style: teeth <= 8 ? 'pinion' : 'spur' },
      { color: '#3B82F6', style: 'pulley' },
      { color: '#ECEEE9', style: teeth >= 18 ? 'bull' : 'spur' },
    ];
    const pick = palette[customCounter % palette.length];
    const newGear: GearNode = {
      id: `custom-${customCounter}`,
      label: `STAGE ${customCounter}`,
      teeth,
      color: pick.color,
      hubColor: '#0B0F14',
      style: pick.style,
      fixed: false,
      x: Math.min(width - 180, width * 0.5 + (Math.random() - 0.5) * 140),
      y: hudPad + 80 + Math.random() * Math.max(60, height - hudPad - 150),
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: false,
      ratioToMotor: 0,
    };
    customCounter += 1;
    gears.push(newGear);
    computeRadii();
    resolvePlacement(gears.length - 1, newGear.x, newGear.y);
    spawnParticles(newGear.x, newGear.y, '#3B82F6', 12);
  }

  let draggingIdx: number | null = null;
  let hoveredIdx: number | null = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;
  let snapPreviewPair: [number, number] | null = null;

  function clampToStage(g: GearNode, nx: number, ny: number): [number, number] {
    const rightReserve = width < 700 ? 12 : 176;
    const minX = g.outerR + 14;
    const maxX = Math.max(minX, width - rightReserve - g.outerR);
    const minY = hudPad + g.outerR;
    const maxY = Math.max(minY, height - g.outerR - 22);
    return [Math.max(minX, Math.min(maxX, nx)), Math.max(minY, Math.min(maxY, ny))];
  }

  function resolvePlacement(idx: number, rawX: number, rawY: number): void {
    const g = gears[idx];
    let [nx, ny] = clampToStage(g, rawX, rawY);
    snapPreviewPair = null;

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

  function solveKinematics(dt: number): Array<[number, number]> {
    for (let i = 0; i < gears.length; i++) {
      gears[i].powered = i === 0;
      gears[i].omega = i === 0 ? BASE_MOTOR_OMEGA * speedFactor : 0;
      gears[i].ratioToMotor = i === 0 ? 1 : 0;
    }

    const activeMeshPairs: Array<[number, number]> = [];
    const queue: number[] = [0];
    const MESH_TOL = Math.max(4.5, modulePx * 0.48);

    while (queue.length > 0) {
      const currIdx = queue.shift()!;
      const curr = gears[currIdx];

      for (let j = 0; j < gears.length; j++) {
        if (j === currIdx) continue;
        const next = gears[j];
        const dx = next.x - curr.x;
        const dy = next.y - curr.y;
        const dist = Math.hypot(dx, dy);
        const ideal = curr.pitchR + next.pitchR;

        if (Math.abs(dist - ideal) <= MESH_TOL) {
          if (currIdx < j || !activeMeshPairs.some(([a, b]) => a === j && b === currIdx)) {
            activeMeshPairs.push([currIdx, j]);
          }
          if (!next.powered) {
            next.powered = true;
            const stageRatio = curr.teeth / next.teeth;
            next.omega = -curr.omega * stageRatio;
            next.ratioToMotor = curr.ratioToMotor * stageRatio;
            queue.push(j);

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

      for (const belt of belts) {
        const partnerIdx = belt.a === currIdx ? belt.b : belt.b === currIdx ? belt.a : -1;
        if (partnerIdx === -1) continue;
        const partner = gears[partnerIdx];
        if (!partner.powered) {
          partner.powered = true;
          const beltRatio = curr.pulleyR / partner.pulleyR;
          partner.omega = curr.omega * beltRatio;
          partner.ratioToMotor = curr.ratioToMotor * beltRatio;
          queue.push(partnerIdx);
        }
      }
    }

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
    const poweredGears = gears.filter((g) => g.powered);
    const motorRpm = Math.round(90 * speedFactor);
    const maxRatio = Math.max(1, ...poweredGears.map((g) => g.ratioToMotor));
    const crankGear = gears[2];
    const crankRpm = crankGear ? Math.round(Math.abs((crankGear.omega * 60) / (Math.PI * 2))) : 0;
    const psi = Math.min(240, Math.round(crankRpm * 0.85));

    if (speedReadout) {
      speedReadout.textContent = `${motorRpm} RPM`;
    }
    if (telemetryEl) {
      telemetryEl.textContent = `POWERED ${poweredGears.length}/${gears.length} · RATIO ${maxRatio.toFixed(2)}:1 · ${psi} PSI`;
    }
    if (statusDot) {
      statusDot.classList.toggle('is-full', poweredGears.length === gears.length && Math.abs(motorRpm) > 0);
    }
  }

  function drawTimingBelt(c: CanvasRenderingContext2D, belt: BeltLink): void {
    const g1 = gears[belt.a];
    const g2 = gears[belt.b];
    if (!g1 || !g2) return;
    const r1 = g1.pulleyR;
    const r2 = g2.pulleyR;
    const dx = g2.x - g1.x;
    const dy = g2.y - g1.y;
    const d = Math.hypot(dx, dy);
    if (d <= Math.abs(r1 - r2) + 2) return;

    const theta = Math.atan2(dy, dx);
    const cosA = Math.max(-1, Math.min(1, (r1 - r2) / d));
    const alpha = Math.acos(cosA);

    const buildLoop = (off: number) => {
      c.beginPath();
      c.arc(g1.x, g1.y, r1 + off, theta + alpha, theta + Math.PI * 2 - alpha, false);
      c.arc(g2.x, g2.y, r2 + off, theta - alpha, theta + alpha, false);
      c.closePath();
    };

    const isPowered = (g1.powered || g2.powered) && Math.abs(speedFactor) > 0.01;
    c.save();
    buildLoop(3);
    c.lineWidth = 10;
    c.strokeStyle = '#18202B';
    c.stroke();

    buildLoop(7);
    c.lineWidth = 1.8;
    c.strokeStyle = isPowered ? '#FF5A1F' : 'rgba(236, 238, 233, 0.32)';
    c.stroke();

    buildLoop(0.5);
    c.lineWidth = 4.5;
    c.setLineDash([7, 9]);
    c.lineDashOffset = -belt.phase;
    c.strokeStyle = isPowered ? '#ECEEE9' : 'rgba(236, 238, 233, 0.38)';
    c.stroke();
    c.setLineDash([]);
    c.restore();

    // Belt Ratio Pill at midpoint
    if (isPowered) {
      const mx = (g1.x + g2.x) / 2;
      const my = (g1.y + g2.y) / 2 - 22;
      const ratio = (g1.teeth / g2.teeth).toFixed(2);
      const txt = `BELT ${g1.teeth}:${g2.teeth} (${ratio}×)`;
      c.save();
      c.font = '600 9px "JetBrains Mono", monospace';
      const tw = c.measureText(txt).width + 12;
      c.fillStyle = 'rgba(11, 15, 20, 0.9)';
      c.strokeStyle = 'rgba(59, 130, 246, 0.65)';
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(mx - tw / 2, my - 9, tw, 18, 5);
      c.fill();
      c.stroke();
      c.fillStyle = '#ECEEE9';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(txt, mx, my);
      c.restore();
    }
  }

  /** Draws the Crank-Driven Reciprocating Piston, Gas Combustion Chamber & Live Analog PSI Gauge on the right! */
  function drawPistonAndGasRig(c: CanvasRenderingContext2D, dt: number): void {
    if (width < 700) return; // Keep compact phones uncluttered
    const crankGear = gears[2];
    if (!crankGear) return;

    const rigX = width - 92;
    const cylTop = hudPad + 22;
    const cylW = 54;
    const cylH = 122;
    const crankPinR = Math.min(26, crankGear.rootR * 0.68);
    const crankAngle = crankGear.angle;

    // Detect Top Dead Center (TDC) ignition stroke -> trigger combustion flash + exhaust gas puffs!
    const curSin = Math.sin(crankAngle);
    const isRunning = crankGear.powered && Math.abs(crankGear.omega) > 0.2;
    if (isRunning && prevCrankSin > -0.92 && curSin <= -0.92) {
      combustionFlash = 1.0;
      spawnParticles(rigX + cylW / 2 + 12, cylTop + 16, 'rgba(255, 138, 76, 0.8)', 6, true);
    }
    prevCrankSin = curSin;
    combustionFlash = Math.max(0, combustionFlash - dt * 3.8);

    // Piston stroke position inside cylinder (0 = TDC top, 1 = BDC bottom)
    const strokeNorm = (curSin + 1) * 0.5;
    const pistonY = cylTop + 26 + strokeNorm * (cylH - 58);

    // Crank flywheel disc right underneath the cylinder (mechanically synced to Crank Gear!)
    const flyY = cylTop + cylH + 62;
    const flyR = 32;
    const pinX = rigX + Math.cos(crankAngle) * (flyR * 0.68);
    const pinY = flyY + Math.sin(crankAngle) * (flyR * 0.68);

    c.save();

    // Subtle drive shaft conduit line linking Crank Gear to Piston Crank Flywheel
    c.beginPath();
    c.moveTo(crankGear.x, crankGear.y);
    c.lineTo(rigX, flyY);
    c.strokeStyle = isRunning ? 'rgba(255, 90, 31, 0.35)' : 'rgba(236, 238, 233, 0.12)';
    c.setLineDash([5, 5]);
    c.lineWidth = 2;
    c.stroke();
    c.setLineDash([]);

    // 1. Cutaway Glass Cylinder Housing
    c.fillStyle = '#111720';
    c.strokeStyle = isRunning ? 'rgba(255, 90, 31, 0.6)' : 'rgba(236, 238, 233, 0.22)';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(rigX - cylW / 2, cylTop, cylW, cylH, [10, 10, 4, 4]);
    c.fill();
    c.stroke();

    // 2. Compressed Gas / Combustion Chamber Glow above piston head
    const chamberH = Math.max(8, pistonY - (cylTop + 4));
    const compression = 1 - strokeNorm;
    const gasAlpha = isRunning ? 0.18 + compression * 0.38 + combustionFlash * 0.44 : 0.08;
    const gasGrad = c.createLinearGradient(rigX, cylTop + 4, rigX, pistonY);
    gasGrad.addColorStop(0, `rgba(255, 90, 31, ${gasAlpha})`);
    gasGrad.addColorStop(1, `rgba(59, 130, 246, ${gasAlpha * 0.55})`);
    c.fillStyle = gasGrad;
    c.fillRect(rigX - cylW / 2 + 3, cylTop + 4, cylW - 6, chamberH);

    // Exhaust manifold pipe on upper right
    c.fillStyle = '#1E2734';
    c.strokeStyle = 'rgba(236, 238, 233, 0.28)';
    c.lineWidth = 1.5;
    c.fillRect(rigX + cylW / 2, cylTop + 10, 16, 12);
    c.strokeRect(rigX + cylW / 2, cylTop + 10, 16, 12);

    // 3. Crank Flywheel Disc
    c.beginPath();
    c.arc(rigX, flyY, flyR, 0, Math.PI * 2);
    c.fillStyle = '#1A222E';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = isRunning ? '#ECEEE9' : 'rgba(236, 238, 233, 0.3)';
    c.stroke();

    // 4. Machined Connecting Rod (crank pin -> piston wrist pin)
    c.beginPath();
    c.moveTo(pinX, pinY);
    c.lineTo(rigX, pistonY + 14);
    c.strokeStyle = '#CFD5DC';
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.stroke();
    c.strokeStyle = '#0B0F14';
    c.lineWidth = 1.2;
    c.stroke();

    // 5. Aluminum Piston Head with dual compression rings
    c.fillStyle = '#ECEEE9';
    c.strokeStyle = '#0B0F14';
    c.lineWidth = 1.8;
    c.beginPath();
    c.roundRect(rigX - cylW / 2 + 4, pistonY, cylW - 8, 24, 4);
    c.fill();
    c.stroke();

    // Piston rings
    c.strokeStyle = '#FF5A1F';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(rigX - cylW / 2 + 6, pistonY + 6);
    c.lineTo(rigX + cylW / 2 - 6, pistonY + 6);
    c.moveTo(rigX - cylW / 2 + 6, pistonY + 11);
    c.lineTo(rigX + cylW / 2 - 6, pistonY + 11);
    c.stroke();

    // Crank pin bolt
    c.beginPath();
    c.arc(pinX, pinY, 5, 0, Math.PI * 2);
    c.fillStyle = '#FF5A1F';
    c.fill();
    c.strokeStyle = '#0B0F14';
    c.lineWidth = 1.5;
    c.stroke();

    // 6. Live Analog PSI Pressure Gauge below flywheel
    const gaugeY = Math.min(height - 34, flyY + 68);
    const gaugeR = 24;
    const crankRpm = Math.abs((crankGear.omega * 60) / (Math.PI * 2));
    const psiRatio = Math.min(1, (crankRpm * 0.85 + compression * 28 * (isRunning ? 1 : 0)) / 240);

    c.beginPath();
    c.arc(rigX, gaugeY, gaugeR, 0, Math.PI * 2);
    c.fillStyle = '#0E131B';
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = 'rgba(236, 238, 233, 0.35)';
    c.stroke();

    // Gauge arc & needle
    const startA = Math.PI * 0.8;
    const endA = Math.PI * 2.2;
    const needleA = startA + psiRatio * (endA - startA);
    c.beginPath();
    c.arc(rigX, gaugeY, gaugeR - 5, startA, needleA);
    c.strokeStyle = '#FF5A1F';
    c.lineWidth = 3;
    c.stroke();

    c.beginPath();
    c.moveTo(rigX, gaugeY);
    c.lineTo(rigX + Math.cos(needleA) * (gaugeR - 6), gaugeY + Math.sin(needleA) * (gaugeR - 6));
    c.strokeStyle = '#ECEEE9';
    c.lineWidth = 2;
    c.stroke();

    c.fillStyle = 'rgba(236, 238, 233, 0.78)';
    c.font = '600 8px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('GAS · PSI', rigX, gaugeY + 14);
    c.fillText('PISTON RIG', rigX, cylTop - 8);

    // Keep unused crankPinR referenced cleanly
    void crankPinR;
    c.restore();
  }

  function drawMotorBracket(c: CanvasRenderingContext2D, motor: GearNode): void {
    const plateW = motor.outerR * 1.3;
    const plateH = motor.outerR * 2.1;
    c.save();
    c.translate(motor.x, motor.y);
    c.fillStyle = '#141B24';
    c.strokeStyle = 'rgba(255, 90, 31, 0.45)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-plateW / 2, -plateH / 2, plateW, plateH, 12);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(236, 238, 233, 0.6)';
    c.font = '600 8.5px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('DRIVE MOTOR', 0, -plateH / 2 + 12);
    c.restore();
  }

  function drawGear(c: CanvasRenderingContext2D, g: GearNode, idx: number, time: number): void {
    const isDragged = draggingIdx === idx;
    const isHovered = hoveredIdx === idx;
    const isBeltSelected = beltMode && beltPendingIdx === idx;
    const hasBelt = belts.some((b) => b.a === idx || b.b === idx);

    c.save();
    c.translate(g.x, g.y);

    if (!g.powered && !isDragged) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + idx);
      c.beginPath();
      c.arc(0, 0, g.outerR + 6 + pulse * 3, 0, Math.PI * 2);
      c.strokeStyle = `rgba(236, 238, 233, ${0.12 + pulse * 0.14})`;
      c.setLineDash([5, 6]);
      c.lineWidth = 1.5;
      c.stroke();
      c.setLineDash([]);
    }

    if (isBeltSelected || (beltMode && isHovered)) {
      c.beginPath();
      c.arc(0, 0, g.outerR + 9, 0, Math.PI * 2);
      c.strokeStyle = '#FF5A1F';
      c.lineWidth = 2.5;
      c.stroke();
    }

    c.save();
    c.rotate(g.angle);
    traceSpurGear(c, g.teeth, g.rootR, g.outerR, g.pitchR);
    const grad = c.createRadialGradient(-g.outerR * 0.25, -g.outerR * 0.25, 4, 0, 0, g.outerR);
    if (g.color === '#FF5A1F') {
      grad.addColorStop(0, '#FF7847');
      grad.addColorStop(1, '#E0440C');
    } else if (g.color === '#3B82F6') {
      grad.addColorStop(0, '#60A5FA');
      grad.addColorStop(1, '#2563EB');
    } else {
      grad.addColorStop(0, '#F7F8F5');
      grad.addColorStop(1, '#CFD5DC');
    }
    c.fillStyle = grad;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#0B0F14';
    c.stroke();

    if (g.style === 'bull') {
      const cutRingR = g.rootR * 0.62;
      const cutR = g.rootR * 0.15;
      c.fillStyle = '#0D1219';
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        c.beginPath();
        c.arc(Math.cos(ka) * cutRingR, Math.sin(ka) * cutRingR, cutR, 0, Math.PI * 2);
        c.fill();
      }
    }

    if (g.style === 'pulley' || hasBelt) {
      c.beginPath();
      c.arc(0, 0, g.pulleyR, 0, Math.PI * 2);
      c.fillStyle = 'rgba(11, 15, 20, 0.24)';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#0B0F14';
      c.stroke();
    }

    const hubR = Math.max(16, g.rootR * 0.4);
    c.beginPath();
    c.arc(0, 0, hubR, 0, Math.PI * 2);
    c.fillStyle = g.hubColor;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = g.powered ? '#FF5A1F' : 'rgba(236, 238, 233, 0.35)';
    c.stroke();

    c.beginPath();
    c.arc(hubR * 0.64, 0, 2.6, 0, Math.PI * 2);
    c.fillStyle = g.powered ? '#FF5A1F' : '#8892A0';
    c.fill();
    c.restore();

    // Upright non-overlapping label below outer gear perimeter + center RPM readout
    const rpm = Math.round(Math.abs((g.omega * 60) / (Math.PI * 2)));
    const ratioStr = g.powered && g.ratioToMotor > 0 ? ` · ${g.ratioToMotor.toFixed(1)}×` : '';
    const pillText = width < 640 ? `${g.teeth}T` : `${g.label} · ${g.teeth}T${ratioStr}`;
    c.font = '700 10.5px "Antonio", sans-serif';
    const textW = Math.max(c.measureText(pillText).width + 14, 42);

    const badgeY = g.outerR + 12;
    c.fillStyle = 'rgba(11, 15, 20, 0.92)';
    c.strokeStyle = g.powered ? '#FF5A1F' : 'rgba(236, 238, 233, 0.25)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.roundRect(-textW / 2, badgeY - 9, textW, 18, 6);
    c.fill();
    c.stroke();

    c.fillStyle = '#ECEEE9';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(pillText, 0, badgeY);

    c.font = '600 8.5px "JetBrains Mono", monospace';
    c.fillStyle = g.powered && rpm > 0 ? '#FF5A1F' : 'rgba(236, 238, 233, 0.58)';
    c.fillText(g.fixed ? 'DRIVE' : rpm > 0 ? `${rpm}` : 'DRAG', 0, 0.5);

    c.restore();
  }

  function getLocalCoords(e: PointerEvent): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function hitTestGear(px: number, py: number): number {
    for (let i = gears.length - 1; i >= 0; i--) {
      if (Math.hypot(px - gears[i].x, py - gears[i].y) <= gears[i].outerR + 6) return i;
    }
    return -1;
  }

  const onPointerDown = (e: PointerEvent) => {
    const [px, py] = getLocalCoords(e);
    const hit = hitTestGear(px, py);
    if (hit === -1) return;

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
        if (existingIdx !== -1) belts.splice(existingIdx, 1);
        else {
          belts.push({ a, b, phase: 0 });
          spawnParticles(gears[b].x, gears[b].y, '#3B82F6', 12);
        }
        beltPendingIdx = null;
        setBeltMode(false);
      }
      return;
    }

    if (gears[hit].fixed) {
      speedFactor = -speedFactor || 1;
      if (speedSlider) speedSlider.value = String(Math.round(speedFactor * 100));
      spawnParticles(gears[0].x, gears[0].y, '#FF5A1F', 10);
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
        spawnParticles(cx, cy, '#FF5A1F', 8);
      }
      return;
    }

    hoveredIdx = hitTestGear(px, py);
    canvas.style.cursor = beltMode
      ? hoveredIdx !== -1
        ? 'crosshair'
        : 'default'
      : hoveredIdx === 0
        ? 'pointer'
        : hoveredIdx !== -1
          ? 'grab'
          : 'default';
  };

  const onPointerUp = (e: PointerEvent) => {
    if (draggingIdx !== null) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      draggingIdx = null;
      snapPreviewPair = null;
      canvas.style.cursor = hoveredIdx !== -1 ? 'grab' : 'default';
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (draggingIdx !== null && e.cancelable) e.preventDefault();
  };

  function setBeltMode(next: boolean): void {
    beltMode = next;
    if (!next) beltPendingIdx = null;
    if (beltBtn) {
      beltBtn.classList.toggle('is-active', beltMode);
      beltBtn.setAttribute('aria-pressed', beltMode ? 'true' : 'false');
      beltBtn.textContent = beltMode ? 'PICK 2 GEARS...' : '+ BELT LINK';
    }
  }

  const onSpeedInput = () => {
    if (speedSlider) speedFactor = Number(speedSlider.value) / 100;
  };
  const onAddClick = () => addCustomGear();
  const onBeltClick = () => setBeltMode(!beltMode);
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
  addGearBtn?.addEventListener('click', onAddClick);
  beltBtn?.addEventListener('click', onBeltClick);
  autoMeshBtn?.addEventListener('click', onAutoMeshClick);
  resetBtn?.addEventListener('click', onResetClick);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });

  let initializedLayout = false;
  const updateSize = () => {
    const rawW = containerEl.clientWidth || 1200;
    const rawH = containerEl.clientHeight || 440;
    const w = Math.max(320, Math.round(rawW));
    const h = Math.max(280, Math.min(540, Math.round(rawH)));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const hudEl = containerEl.querySelector<HTMLElement>('.gear-sandbox-hud');
    hudPad = hudEl ? hudEl.offsetHeight + 22 : 78;

    if (Math.abs(w - lastW) < 2 && Math.abs(h - lastH) < 2 && nextDpr === lastDpr) return;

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

    // Pegboard dots
    ctx.fillStyle = 'rgba(236, 238, 233, 0.08)';
    for (let gx = 20; gx < width; gx += 32) {
      for (let gy = hudPad; gy < height - 10; gy += 32) {
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }
    }

    drawMotorBracket(ctx, gears[0]);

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

    for (const belt of belts) drawTimingBelt(ctx, belt);
    for (let i = 0; i < gears.length; i++) drawGear(ctx, gears[i], i, elapsed);

    // Mesh engagement sparks & tooth ratio callouts
    for (const [iA, iB] of activeMeshes) {
      const gA = gears[iA];
      const gB = gears[iB];
      if (!gA.powered && !gB.powered) continue;
      const cx = gA.x + ((gB.x - gA.x) * gA.pitchR) / (gA.pitchR + gB.pitchR);
      const cy = gA.y + ((gB.y - gA.y) * gA.pitchR) / (gA.pitchR + gB.pitchR);
      ctx.beginPath();
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FF5A1F';
      ctx.fill();

      const ratioTxt = `${gA.teeth}:${gB.teeth}`;
      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      const rw = ctx.measureText(ratioTxt).width + 10;
      ctx.fillStyle = 'rgba(11, 15, 20, 0.88)';
      ctx.beginPath();
      ctx.roundRect(cx - rw / 2, cy - 20, rw, 15, 4);
      ctx.fill();
      ctx.fillStyle = '#FF5A1F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ratioTxt, cx, cy - 12.5);
    }

    // Crank-driven Piston, Gas Combustion Chamber & Live Analog PSI Gauge!
    drawPistonAndGasRig(ctx, dt);

    // Exhaust gas & snap spark particles
    for (let s = gasParticles.length - 1; s >= 0; s--) {
      const p = gasParticles[s];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.9;
      if (p.life <= 0) {
        gasParticles.splice(s, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.3 - p.life * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  rafId = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    speedSlider?.removeEventListener('input', onSpeedInput);
    addGearBtn?.removeEventListener('click', onAddClick);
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
