/**
 * Interactive Mechanical Workshop Sandbox v2
 * - Expanded 590px workshop canvas + compact 6.8px tooth module so 16+ parts fit with generous breathing room
 * - Interactive Blueprint Ghost Placement Mode: pick from 7 creative mechanical parts (+8T, +12T, +16T, +20T, +20/10T Compound Multiplier, +Gas Piston, +Electric Dynamo), aim with live magnetic snap & RPM/Ratio preview, and click to bolt down!
 * - Compound 20T/10T Multiplier Gears: two concentric gear rings locked on one shaft so neighbors can mesh with EITHER the outer 20T ring or the inner 10T step-up ring!
 * - Placeable Crank-Driven Gas Piston Modules (cutaway cylinder, con-rod, TDC ignition flash, exhaust gas puffs, PSI pressure)
 * - Placeable Electric Power Dynamo Modules (spinning copper turbine coils, kW output bar, blue electric arc sparks)
 * - Radial Open-Angle Label Placement (automatically flips badges away from meshed neighbors — zero overlapping labels!)
 * - Right-click or drag to bottom-right Trash Zone to remove any added part
 */

type PartKind = 'motor' | 'spur' | 'bull' | 'pulley' | 'pinion' | 'compound' | 'piston' | 'dynamo';
type PalettePartId = 'pinion8' | 'spur12' | 'spur16' | 'bull20' | 'compound' | 'piston' | 'dynamo';

interface GearNode {
  id: string;
  label: string;
  teeth: number;
  /** Optional concentric inner gear teeth for compound step-up/step-down multiplier gears */
  innerTeeth?: number;
  color: string;
  hubColor: string;
  kind: PartKind;
  fixed: boolean;
  removable: boolean;
  x: number;
  y: number;
  targetX: number | null;
  targetY: number | null;
  pitchR: number;
  outerR: number;
  rootR: number;
  innerPitchR: number;
  innerOuterR: number;
  innerRootR: number;
  pulleyR: number;
  angle: number;
  omega: number;
  powered: boolean;
  ratioToMotor: number;
  prevSin: number;
  flash: number;
}

interface BeltLink {
  a: number;
  b: number;
  phase: number;
}

interface MeshConnection {
  from: number;
  to: number;
  fromTeeth: number;
  toTeeth: number;
  fromR: number;
  toR: number;
}

interface Particle {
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
const MAX_PARTS = 18;

const PART_SPECS: Record<
  PalettePartId,
  { label: string; teeth: number; innerTeeth?: number; color: string; kind: PartKind }
> = {
  pinion8: { label: 'PINION', teeth: 8, color: '#FF4B1F', kind: 'pinion' },
  spur12: { label: 'SPUR', teeth: 12, color: '#347CF0', kind: 'spur' },
  spur16: { label: 'DRIVE', teeth: 16, color: '#E9EAE7', kind: 'spur' },
  bull20: { label: 'BULL', teeth: 20, color: '#E9EAE7', kind: 'bull' },
  compound: { label: 'COMPOUND', teeth: 20, innerTeeth: 10, color: '#F59E0B', kind: 'compound' },
  piston: { label: 'PISTON', teeth: 12, color: '#FF4B1F', kind: 'piston' },
  dynamo: { label: 'DYNAMO', teeth: 10, color: '#38BDF8', kind: 'dynamo' },
};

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
  const beltBtn = document.getElementById('gear-belt-btn') as HTMLButtonElement | null;
  const autoMeshBtn = document.getElementById('gear-automesh-btn') as HTMLButtonElement | null;
  const resetBtn = document.getElementById('gear-reset-btn') as HTMLButtonElement | null;
  const modeHintEl = document.getElementById('gear-mode-hint');
  const partButtons = Array.from(
    containerEl.querySelectorAll<HTMLButtonElement>('.gear-part-btn[data-part]')
  );

  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'pan-y';

  let width = 1280;
  let height = 590;
  let lastW = 0;
  let lastH = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastDpr = 0;
  // Sweet-spot compact module: crisp readable teeth + room for 16+ components across 3 vertical tiers!
  let modulePx = 6.8;
  let hudPad = 104;

  let speedFactor = 1.0;
  let beltMode = false;
  let beltPendingIdx: number | null = null;
  let placingPart: PalettePartId | null = null;
  let ghostPos: { x: number; y: number; snappedTo: number; myR: number; otherR: number; myT: number; otherT: number } | null = null;
  let partSerial = 1;

  function makeNode(
    id: string,
    label: string,
    teeth: number,
    color: string,
    kind: PartKind,
    fixed = false,
    removable = true,
    innerTeeth?: number
  ): GearNode {
    return {
      id,
      label,
      teeth,
      innerTeeth,
      color,
      hubColor: '#171A1D',
      kind,
      fixed,
      removable,
      x: 0,
      y: 0,
      targetX: null,
      targetY: null,
      pitchR: 0,
      outerR: 0,
      rootR: 0,
      innerPitchR: 0,
      innerOuterR: 0,
      innerRootR: 0,
      pulleyR: 0,
      angle: 0,
      omega: 0,
      powered: fixed,
      ratioToMotor: fixed ? 1 : 0,
      prevSin: 0,
      flash: 0,
    };
  }

  function createStarterRig(): GearNode[] {
    return [
      makeNode('motor', 'AUTOMATION', 16, '#FF4B1F', 'motor', true, false),
      makeNode('web-dev', 'WEB DEV', 14, '#347CF0', 'pulley', false, false),
      makeNode('compound-1', 'MULTIPLIER', 20, '#F59E0B', 'compound', false, true, 10),
      makeNode('piston-1', 'GAS PISTON', 12, '#FF4B1F', 'piston', false, true),
      makeNode('dynamo-1', 'DYNAMO', 10, '#38BDF8', 'dynamo', false, true),
      makeNode('ghl-crm', 'GHL CRM', 12, '#347CF0', 'spur', false, true),
      makeNode('ai-agents', 'AI AGENTS', 8, '#E9EAE7', 'pinion', false, true),
    ];
  }

  let gears: GearNode[] = createStarterRig();
  let belts: BeltLink[] = [{ a: 1, b: 2, phase: 0 }];
  const particles: Particle[] = [];

  function computeNodeRadii(g: GearNode): void {
    g.pitchR = (g.teeth * modulePx) / 2;
    g.outerR = g.pitchR + 0.82 * modulePx;
    g.rootR = Math.max(12, g.pitchR - 1.0 * modulePx);
    if (g.innerTeeth) {
      g.innerPitchR = (g.innerTeeth * modulePx) / 2;
      g.innerOuterR = g.innerPitchR + 0.75 * modulePx;
      g.innerRootR = Math.max(10, g.innerPitchR - 0.9 * modulePx);
      g.pulleyR = g.innerPitchR * 0.82;
    } else {
      g.innerPitchR = 0;
      g.innerOuterR = 0;
      g.innerRootR = 0;
      g.pulleyR = g.pitchR * 0.68;
    }
  }

  function computeAllRadii(): void {
    const scaleByW = Math.min(1.06, Math.max(0.55, width / 1360));
    const scaleByH = Math.min(1.06, Math.max(0.55, height / 590));
    const s = Math.min(scaleByW, scaleByH);
    modulePx = 6.9 * s;
    for (const g of gears) computeNodeRadii(g);
  }

  function spawnParticles(x: number, y: number, color: string, count: number, isGas = false): void {
    for (let i = 0; i < count; i++) {
      const a = isGas ? -Math.PI / 2 + (Math.random() - 0.5) * 0.85 : Math.random() * Math.PI * 2;
      const spd = isGas ? 20 + Math.random() * 44 : 30 + Math.random() * 88;
      particles.push({
        x: x + (Math.random() - 0.5) * 6,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: isGas ? 3.5 + Math.random() * 5 : 2.1,
        life: 1.0,
        color,
      });
    }
  }

  /** Top clearance needed for tall modules (Piston cylinder extends above gear center) */
  function topHeadroom(g: GearNode): number {
    return g.kind === 'piston' ? g.outerR + 82 : g.outerR + 14;
  }

  function clampToStage(g: GearNode, nx: number, ny: number): [number, number] {
    const minX = g.outerR + 18;
    const maxX = Math.max(minX, width - g.outerR - 18);
    const minY = hudPad + topHeadroom(g);
    const maxY = Math.max(minY, height - g.outerR - 24);
    return [Math.max(minX, Math.min(maxX, nx)), Math.max(minY, Math.min(maxY, ny))];
  }

  /** Best meshing ring pair between gear A and gear B (supports Compound inner/outer rings!) */
  function bestRingPair(
    a: GearNode,
    b: GearNode,
    dist: number
  ): { rA: number; rB: number; tA: number; tB: number; diff: number } {
    const ringsA: Array<[number, number]> = [[a.pitchR, a.teeth]];
    if (a.innerTeeth && a.innerPitchR > 0) ringsA.push([a.innerPitchR, a.innerTeeth]);

    const ringsB: Array<[number, number]> = [[b.pitchR, b.teeth]];
    if (b.innerTeeth && b.innerPitchR > 0) ringsB.push([b.innerPitchR, b.innerTeeth]);

    let best = {
      rA: a.pitchR,
      rB: b.pitchR,
      tA: a.teeth,
      tB: b.teeth,
      diff: Math.abs(dist - (a.pitchR + b.pitchR)),
    };

    for (const [rA, tA] of ringsA) {
      for (const [rB, tB] of ringsB) {
        // If using an inner ring on A, ensure B's outer teeth don't collide with A's hub, and let B overlap A's outer deck cleanly!
        if (rA < a.pitchR && rB < b.pitchR) continue; // two inner rings can't reach each other on same plane
        const ideal = rA + rB;
        const diff = Math.abs(dist - ideal);
        if (diff < best.diff) {
          best = { rA, rB, tA, tB, diff };
        }
      }
    }
    return best;
  }

  function applyInitialLayout(): void {
    gears = createStarterRig();
    partSerial = 1;
    computeAllRadii();
    const usableH = Math.max(220, height - hudPad);

    // 0: Fixed 16T Motor on far-left with generous open pegboard to the right!
    gears[0].x = Math.max(gears[0].outerR + 34, width * 0.09);
    gears[0].y = hudPad + usableH * 0.54;

    // 1: WEB DEV 14T meshed directly to Motor 16T
    const d01 = gears[0].pitchR + gears[1].pitchR;
    gears[1].x = gears[0].x + Math.cos(-0.18) * d01;
    gears[1].y = gears[0].y + Math.sin(-0.18) * d01;

    // 2: COMPOUND 20T/10T Multiplier driven by Timing Belt in center-left!
    gears[2].x = gears[1].x + Math.max(135, width * 0.16);
    gears[2].y = hudPad + usableH * 0.52;

    // 3: GAS PISTON (12T) meshed straight onto Compound's inner 10T step-up ring (or outer 20T ring -> 2.0x overdrive piston!)
    const d23 = gears[2].pitchR + gears[3].pitchR;
    gears[3].x = gears[2].x + Math.cos(0.12) * d23;
    gears[3].y = Math.max(hudPad + topHeadroom(gears[3]), gears[2].y + Math.sin(0.12) * d23);
    // Re-sync exact pitch distance after headroom clamp
    const dy23 = gears[3].y - gears[2].y;
    gears[3].x = gears[2].x + Math.sqrt(Math.max(100, d23 * d23 - dy23 * dy23));

    // Remaining 3 parts neatly parked on the spacious right half of the pegboard ready to expand!
    gears[4].x = Math.min(width - 70, width * 0.72);
    gears[4].y = hudPad + usableH * 0.34;

    gears[5].x = Math.min(width - 70, width * 0.68);
    gears[5].y = hudPad + usableH * 0.74;

    gears[6].x = Math.min(width - 60, width * 0.84);
    gears[6].y = hudPad + usableH * 0.54;

    belts = [{ a: 1, b: 2, phase: 0 }];
  }

  function triggerAutoBuildRig(): void {
    computeAllRadii();
    const x0 = gears[0].x;
    const y0 = gears[0].y;

    // Auto-mesh every present gear into a clean left-to-right branching transmission!
    if (gears[1]) {
      const d = gears[0].pitchR + gears[1].pitchR;
      gears[1].targetX = x0 + Math.cos(-0.28) * d;
      gears[1].targetY = y0 + Math.sin(-0.28) * d;
    }

    let anchorX = (gears[1]?.targetX ?? x0) + Math.max(135, width * 0.15);
    let anchorY = y0 - 8;

    if (gears[2]) {
      gears[2].targetX = anchorX;
      gears[2].targetY = anchorY;
    }

    let prevIdx = gears[2] ? 2 : 0;
    for (let i = 3; i < gears.length; i++) {
      const prev = gears[prevIdx];
      const px = prev.targetX ?? prev.x;
      const py = prev.targetY ?? prev.y;
      const cur = gears[i];
      const d = prev.pitchR + cur.pitchR;
      const branchAngles = [0.18, -0.52, 0.65, -0.22, 0.45, -0.68];
      let chosenX = px + d;
      let chosenY = py;

      for (let k = 0; k < branchAngles.length; k++) {
        const ang = branchAngles[(i + k) % branchAngles.length];
        const cx = px + Math.cos(ang) * d;
        const cy = py + Math.sin(ang) * d;
        const [clampedX, clampedY] = clampToStage(cur, cx, cy);
        if (Math.hypot(clampedX - cx, clampedY - cy) < 3) {
          chosenX = cx;
          chosenY = cy;
          break;
        }
      }
      [cur.targetX, cur.targetY] = clampToStage(cur, chosenX, chosenY);
      prevIdx = i;
    }

    if (gears.length >= 3 && !belts.some((b) => (b.a === 1 && b.b === 2) || (b.a === 2 && b.b === 1))) {
      belts.push({ a: 1, b: 2, phase: 0 });
    }
    spawnParticles(anchorX, anchorY, '#FF4B1F', 16);
  }

  let snapPreview: { x: number; y: number; r: number } | null = null;

  function computeSnappedPosition(
    tempNode: GearNode,
    rawX: number,
    rawY: number,
    ignoreIdx: number
  ): { x: number; y: number; snappedIdx: number; myR: number; otherR: number; myT: number; otherT: number } {
    let [nx, ny] = clampToStage(tempNode, rawX, rawY);
    let bestDiff = Infinity;
    let snappedIdx = -1;
    let snapX = nx;
    let snapY = ny;
    let myR = tempNode.pitchR;
    let otherR = 0;
    let myT = tempNode.teeth;
    let otherT = 0;

    for (let j = 0; j < gears.length; j++) {
      if (j === ignoreIdx) continue;
      const other = gears[j];
      const dx = nx - other.x;
      const dy = ny - other.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const pair = bestRingPair(tempNode, other, dist);

      if (pair.diff < 22 && pair.diff < bestDiff) {
        bestDiff = pair.diff;
        const ideal = pair.rA + pair.rB;
        snapX = other.x + (dx / dist) * ideal;
        snapY = other.y + (dy / dist) * ideal;
        snappedIdx = j;
        myR = pair.rA;
        otherR = pair.rB;
        myT = pair.tA;
        otherT = pair.tB;
      }
    }

    if (snappedIdx !== -1) {
      nx = snapX;
      ny = snapY;
    }

    // Prevent overlap with non-compound outer bodies (allow compound inner-ring meshing!)
    for (let pass = 0; pass < 4; pass++) {
      for (let j = 0; j < gears.length; j++) {
        if (j === ignoreIdx) continue;
        const other = gears[j];
        const dx = nx - other.x;
        const dy = ny - other.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const pair = bestRingPair(tempNode, other, dist);
        const minAllowed = pair.rA + pair.rB - 0.6;
        if (dist < minAllowed) {
          nx = other.x + (dx / dist) * (pair.rA + pair.rB);
          ny = other.y + (dy / dist) * (pair.rA + pair.rB);
        }
      }
    }

    [nx, ny] = clampToStage(tempNode, nx, ny);
    return { x: nx, y: ny, snappedIdx, myR, otherR, myT, otherT };
  }

  /** Finds a clean, non-overlapping open slot when spawning directly (e.g. mobile tap) */
  function findOpenSlot(node: GearNode): [number, number] {
    const cx = width * 0.58;
    const cy = hudPad + (height - hudPad) * 0.54;
    for (let ring = 0; ring < 14; ring++) {
      const rad = ring * 34;
      const steps = Math.max(1, ring * 6);
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * Math.PI * 2;
        const [tx, ty] = clampToStage(node, cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.72);
        const collides = gears.some((g) => Math.hypot(tx - g.x, ty - g.y) < g.outerR + node.outerR + 10);
        if (!collides) return [tx, ty];
      }
    }
    return clampToStage(node, cx, cy);
  }

  function spawnPartAt(partId: PalettePartId, x?: number, y?: number): void {
    if (gears.length >= MAX_PARTS) {
      if (modeHintEl) modeHintEl.textContent = `Max ${MAX_PARTS} parts on board — right-click a part to remove`;
      return;
    }
    const spec = PART_SPECS[partId];
    const node = makeNode(
      `part-${partSerial}`,
      `${spec.label} #${partSerial}`,
      spec.teeth,
      spec.color,
      spec.kind,
      false,
      true,
      spec.innerTeeth
    );
    partSerial += 1;
    computeNodeRadii(node);

    if (x !== undefined && y !== undefined) {
      const placed = computeSnappedPosition(node, x, y, -1);
      node.x = placed.x;
      node.y = placed.y;
    } else {
      const [ox, oy] = findOpenSlot(node);
      node.x = ox;
      node.y = oy;
    }

    gears.push(node);
    spawnParticles(node.x, node.y, spec.color, 12);
  }

  function removeGearAt(idx: number): void {
    if (idx <= 0 || !gears[idx]?.removable) return;
    const removed = gears[idx];
    spawnParticles(removed.x, removed.y, '#FF4B1F', 10);
    gears.splice(idx, 1);
    // Clean & re-index belts
    belts = belts
      .filter((b) => b.a !== idx && b.b !== idx)
      .map((b) => ({
        a: b.a > idx ? b.a - 1 : b.a,
        b: b.b > idx ? b.b - 1 : b.b,
        phase: b.phase,
      }));
  }

  function setPlacementMode(nextPart: PalettePartId | null): void {
    placingPart = nextPart;
    ghostPos = null;
    if (nextPart) setBeltMode(false);
    partButtons.forEach((btn) => {
      btn.classList.toggle('is-placing', btn.dataset.part === nextPart);
    });
    if (modeHintEl) {
      modeHintEl.textContent = nextPart
        ? 'Click anywhere on pegboard to bolt part (Esc to cancel)'
        : 'Drag parts to mesh · Right-click added part to remove';
    }
  }

  // BFS Kinematics (supports Outer Spur, Compound 20/10T Inner Rings, Belts, Pistons & Dynamos!)
  function solveKinematics(dt: number): MeshConnection[] {
    for (let i = 0; i < gears.length; i++) {
      gears[i].powered = i === 0;
      gears[i].omega = i === 0 ? BASE_MOTOR_OMEGA * speedFactor : 0;
      gears[i].ratioToMotor = i === 0 ? 1 : 0;
    }

    const meshes: MeshConnection[] = [];
    const queue: number[] = [0];
    const MESH_TOL = Math.max(4.5, modulePx * 0.52);

    while (queue.length > 0) {
      const currIdx = queue.shift()!;
      const curr = gears[currIdx];

      for (let j = 0; j < gears.length; j++) {
        if (j === currIdx) continue;
        const next = gears[j];
        const dx = next.x - curr.x;
        const dy = next.y - curr.y;
        const dist = Math.hypot(dx, dy);
        const pair = bestRingPair(curr, next, dist);

        if (pair.diff <= MESH_TOL) {
          if (!meshes.some((m) => (m.from === currIdx && m.to === j) || (m.from === j && m.to === currIdx))) {
            meshes.push({
              from: currIdx,
              to: j,
              fromTeeth: pair.tA,
              toTeeth: pair.tB,
              fromR: pair.rA,
              toR: pair.rB,
            });
          }

          if (!next.powered) {
            next.powered = true;
            const stageRatio = pair.tA / pair.tB;
            next.omega = -curr.omega * stageRatio;
            next.ratioToMotor = curr.ratioToMotor * stageRatio;
            queue.push(j);

            const phi = Math.atan2(dy, dx);
            const stepCurr = (Math.PI * 2) / pair.tA;
            const stepNext = (Math.PI * 2) / pair.tB;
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
      g.flash = Math.max(0, g.flash - dt * 3.6);

      // Trigger TDC gas combustion puffs on powered Pistons & electric arc sparks on high-RPM Dynamos!
      const running = g.powered && Math.abs(g.omega) > 0.25;
      if (running && g.kind === 'piston') {
        const curSin = Math.sin(g.angle);
        if (g.prevSin > -0.92 && curSin <= -0.92) {
          g.flash = 1.0;
          spawnParticles(g.x + 24, g.y - g.outerR - 66, 'rgba(255, 138, 76, 0.82)', 5, true);
        }
        g.prevSin = curSin;
      } else if (running && g.kind === 'dynamo' && Math.random() < dt * 7) {
        spawnParticles(g.x + (Math.random() - 0.5) * 20, g.y - g.outerR - 10, '#38BDF8', 2, false);
      }
    }

    for (const belt of belts) {
      const gA = gears[belt.a];
      const gB = gears[belt.b];
      if (!gA || !gB) continue;
      const linearV = gA.powered
        ? gA.omega * VISUAL_RAD_SCALE * gA.pulleyR
        : gB.powered
          ? gB.omega * VISUAL_RAD_SCALE * gB.pulleyR
          : 0;
      belt.phase = (belt.phase + linearV * dt) % 2000;
    }

    return meshes;
  }

  function updateHudTelemetry(): void {
    const poweredGears = gears.filter((g) => g.powered);
    const motorRpm = Math.round(90 * speedFactor);
    const maxRatio = Math.max(1, ...poweredGears.map((g) => g.ratioToMotor));

    let totalPsi = 0;
    let totalWatts = 0;
    for (const g of poweredGears) {
      const rpm = Math.abs((g.omega * 60) / (Math.PI * 2));
      if (g.kind === 'piston') totalPsi += Math.min(240, Math.round(rpm * 0.82));
      if (g.kind === 'dynamo') totalWatts += Math.round(rpm * 3.4);
    }

    if (speedReadout) speedReadout.textContent = `${motorRpm} RPM`;
    if (telemetryEl) {
      const extras = [
        totalPsi > 0 ? `${totalPsi} PSI` : '',
        totalWatts > 0 ? `${totalWatts} W` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      telemetryEl.textContent = `POWERED ${poweredGears.length}/${gears.length} · PEAK ${maxRatio.toFixed(2)}:1${extras ? ` · ${extras}` : ''}`;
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
    const alpha = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)));

    const buildLoop = (off: number) => {
      c.beginPath();
      c.arc(g1.x, g1.y, r1 + off, theta + alpha, theta + Math.PI * 2 - alpha, false);
      c.arc(g2.x, g2.y, r2 + off, theta - alpha, theta + alpha, false);
      c.closePath();
    };

    const isPowered = (g1.powered || g2.powered) && Math.abs(speedFactor) > 0.01;
    c.save();
    buildLoop(2.5);
    c.lineWidth = 8.5;
    c.strokeStyle = '#18202B';
    c.stroke();

    buildLoop(6);
    c.lineWidth = 1.6;
    c.strokeStyle = isPowered ? '#FF4B1F' : 'rgba(236, 238, 233, 0.3)';
    c.stroke();

    buildLoop(0.5);
    c.lineWidth = 3.8;
    c.setLineDash([6, 8]);
    c.lineDashOffset = -belt.phase;
    c.strokeStyle = isPowered ? '#E9EAE7' : 'rgba(236, 238, 233, 0.38)';
    c.stroke();
    c.setLineDash([]);
    c.restore();

    if (isPowered) {
      const mx = (g1.x + g2.x) / 2;
      const my = (g1.y + g2.y) / 2 - 18;
      const ratio = (r1 / r2).toFixed(2);
      const txt = `BELT ${ratio}×`;
      c.save();
      c.font = '600 8.5px "JetBrains Mono", monospace';
      const tw = c.measureText(txt).width + 10;
      c.fillStyle = 'rgba(11, 15, 20, 0.9)';
      c.strokeStyle = 'rgba(59, 130, 246, 0.6)';
      c.lineWidth = 1;
      c.beginPath();
      c.roundRect(mx - tw / 2, my - 8, tw, 16, 4);
      c.fill();
      c.stroke();
      c.fillStyle = '#E9EAE7';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(txt, mx, my);
      c.restore();
    }
  }

  /** Draws the mounted Cutaway Gas Piston Cylinder right above any 'piston' gear! */
  function drawMountedPistonCylinder(c: CanvasRenderingContext2D, g: GearNode): void {
    const cylW = 38;
    const cylH = 68;
    const cylTop = -g.outerR - cylH - 8;
    const crankThrow = Math.min(13, g.rootR * 0.55);
    const pinX = Math.cos(g.angle) * crankThrow;
    const pinY = Math.sin(g.angle) * crankThrow;

    const strokeNorm = (Math.sin(g.angle) + 1) * 0.5; // 0 = TDC, 1 = BDC
    const pistonY = cylTop + 14 + strokeNorm * (cylH - 34);
    const compression = 1 - strokeNorm;
    const running = g.powered && Math.abs(g.omega) > 0.2;

    c.save();
    // Mounting struts connecting cylinder to gear axle block
    c.strokeStyle = 'rgba(236, 238, 233, 0.28)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-12, -g.outerR * 0.4);
    c.lineTo(-12, cylTop + cylH);
    c.moveTo(12, -g.outerR * 0.4);
    c.lineTo(12, cylTop + cylH);
    c.stroke();

    // Cutaway cylinder housing
    c.fillStyle = '#101620';
    c.strokeStyle = running ? '#FF4B1F' : 'rgba(236, 238, 233, 0.3)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.roundRect(-cylW / 2, cylTop, cylW, cylH, [8, 8, 3, 3]);
    c.fill();
    c.stroke();

    // Compressed Gas / Ignition Flash chamber
    const chamberH = Math.max(5, pistonY - (cylTop + 3));
    const gasAlpha = running ? 0.2 + compression * 0.42 + g.flash * 0.38 : 0.08;
    c.fillStyle = `rgba(255, 94, 38, ${gasAlpha})`;
    c.fillRect(-cylW / 2 + 3, cylTop + 3, cylW - 6, chamberH);

    // Exhaust manifold port
    c.fillStyle = '#1E2734';
    c.fillRect(cylW / 2, cylTop + 7, 10, 8);

    // Connecting rod (from rotating gear crank pin straight up to piston head!)
    c.beginPath();
    c.moveTo(pinX, pinY);
    c.lineTo(0, pistonY + 10);
    c.strokeStyle = '#D5DCE4';
    c.lineWidth = 4.2;
    c.lineCap = 'round';
    c.stroke();

    // Piston head + compression rings
    c.fillStyle = '#E9EAE7';
    c.strokeStyle = '#171A1D';
    c.lineWidth = 1.4;
    c.beginPath();
    c.roundRect(-cylW / 2 + 3, pistonY, cylW - 6, 15, 3);
    c.fill();
    c.stroke();

    c.strokeStyle = '#FF4B1F';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-cylW / 2 + 5, pistonY + 5);
    c.lineTo(cylW / 2 - 5, pistonY + 5);
    c.stroke();

    // PSI micro-readout above cylinder head
    const rpm = Math.abs((g.omega * 60) / (Math.PI * 2));
    const psi = running ? Math.min(240, Math.round(rpm * 0.82)) : 0;
    c.font = '600 8.5px "JetBrains Mono", monospace';
    c.fillStyle = running ? '#FF4B1F' : 'rgba(236, 238, 233, 0.55)';
    c.textAlign = 'center';
    c.fillText(`${psi} PSI`, 0, cylTop - 6);
    c.restore();
  }

  /** Draws the mounted Electric Power Dynamo Stator & Wattage Meter on any 'dynamo' gear! */
  function drawMountedDynamo(c: CanvasRenderingContext2D, g: GearNode): void {
    const rpm = Math.abs((g.omega * 60) / (Math.PI * 2));
    const watts = g.powered ? Math.round(rpm * 3.4) : 0;
    const level = Math.min(1, watts / 900);

    c.save();
    const boxW = 46;
    const boxH = 22;
    const boxY = -g.outerR - boxH - 8;

    c.fillStyle = '#0F1722';
    c.strokeStyle = watts > 0 ? '#38BDF8' : 'rgba(236, 238, 233, 0.25)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-boxW / 2, boxY, boxW, boxH, 6);
    c.fill();
    c.stroke();

    // Glowing LED Wattage progress bar
    c.fillStyle = 'rgba(56, 189, 248, 0.2)';
    c.fillRect(-boxW / 2 + 4, boxY + boxH - 7, boxW - 8, 3.5);
    c.fillStyle = '#38BDF8';
    c.fillRect(-boxW / 2 + 4, boxY + boxH - 7, (boxW - 8) * level, 3.5);

    c.font = '600 8px "JetBrains Mono", monospace';
    c.fillStyle = watts > 0 ? '#38BDF8' : 'rgba(236, 238, 233, 0.55)';
    c.textAlign = 'center';
    c.fillText(`${watts}W`, 0, boxY + 9);
    c.restore();
  }

  /** Picks the clearest open radial angle (Bottom, Top, Left, or Right) away from neighboring gears so labels NEVER collide! */
  function chooseOpenLabelAngle(idx: number): number {
    const g = gears[idx];
    // Candidate angles: Bottom (+pi/2), Top (-pi/2), Right (0), Left (pi)
    const candidates = g.kind === 'piston' || g.kind === 'dynamo'
      ? [Math.PI / 2, 0, Math.PI]
      : [Math.PI / 2, -Math.PI / 2, 0, Math.PI];

    let bestAngle = Math.PI / 2;
    let bestClearance = -Infinity;

    for (const cand of candidates) {
      const lx = g.x + Math.cos(cand) * (g.outerR + 14);
      const ly = g.y + Math.sin(cand) * (g.outerR + 14);
      if (ly < hudPad + 8 || ly > height - 8 || lx < 36 || lx > width - 36) continue;

      let minNeighborDist = Infinity;
      for (let j = 0; j < gears.length; j++) {
        if (j === idx) continue;
        const d = Math.hypot(lx - gears[j].x, ly - gears[j].y) - gears[j].outerR;
        if (d < minNeighborDist) minNeighborDist = d;
      }
      if (minNeighborDist > bestClearance) {
        bestClearance = minNeighborDist;
        bestAngle = cand;
      }
    }
    return bestAngle;
  }

  function drawMotorBracket(c: CanvasRenderingContext2D, motor: GearNode): void {
    const plateW = motor.outerR * 1.42;
    const plateH = motor.outerR * 2.45;
    c.save();
    c.translate(motor.x, motor.y);
    c.fillStyle = '#131A24';
    c.strokeStyle = 'rgba(255, 90, 31, 0.45)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-plateW / 2, -plateH / 2 - 6, plateW, plateH, 12);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(236, 238, 233, 0.72)';
    c.font = '600 8px "JetBrains Mono", monospace';
    c.textAlign = 'center';
    c.fillText('16T MOTOR', 0, -plateH / 2 + 7);
    c.restore();
  }

  function drawGear(c: CanvasRenderingContext2D, g: GearNode, idx: number, time: number, alpha = 1): void {
    const isDragged = draggingIdx === idx;
    const isHovered = hoveredIdx === idx;
    const isBeltSelected = beltMode && beltPendingIdx === idx;
    const hasBelt = belts.some((b) => b.a === idx || b.b === idx);

    c.save();
    c.globalAlpha = alpha;
    c.translate(g.x, g.y);

    if (!g.powered && !isDragged && alpha === 1) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + idx);
      c.beginPath();
      c.arc(0, 0, g.outerR + 5 + pulse * 2.5, 0, Math.PI * 2);
      c.strokeStyle = `rgba(236, 238, 233, ${0.1 + pulse * 0.12})`;
      c.setLineDash([4, 5]);
      c.lineWidth = 1.3;
      c.stroke();
      c.setLineDash([]);
    }

    if (isBeltSelected || (beltMode && isHovered)) {
      c.beginPath();
      c.arc(0, 0, g.outerR + 8, 0, Math.PI * 2);
      c.strokeStyle = '#FF4B1F';
      c.lineWidth = 2.2;
      c.stroke();
    }

    // Rotating Outer Gear Body
    c.save();
    c.rotate(g.angle);
    traceSpurGear(c, g.teeth, g.rootR, g.outerR, g.pitchR);
    const grad = c.createRadialGradient(-g.outerR * 0.25, -g.outerR * 0.25, 3, 0, 0, g.outerR);
    if (g.color === '#FF4B1F') {
      grad.addColorStop(0, '#FF7847');
      grad.addColorStop(1, '#DF430B');
    } else if (g.color === '#347CF0') {
      grad.addColorStop(0, '#60A5FA');
      grad.addColorStop(1, '#2563EB');
    } else if (g.color === '#F59E0B') {
      grad.addColorStop(0, '#FBBF24');
      grad.addColorStop(1, '#D97706');
    } else if (g.color === '#38BDF8') {
      grad.addColorStop(0, '#7DD3FC');
      grad.addColorStop(1, '#0284C7');
    } else {
      grad.addColorStop(0, '#F7F8F5');
      grad.addColorStop(1, '#CBD2DA');
    }
    c.fillStyle = grad;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = '#171A1D';
    c.stroke();

    if (g.kind === 'bull') {
      const cutRingR = g.rootR * 0.62;
      const cutR = g.rootR * 0.15;
      c.fillStyle = '#0C1118';
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        c.beginPath();
        c.arc(Math.cos(ka) * cutRingR, Math.sin(ka) * cutRingR, cutR, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Concentric Inner Step-Up Ring on Compound 20T/10T Multiplier Gears!
    if (g.innerTeeth && g.innerOuterR > 0) {
      traceSpurGear(c, g.innerTeeth, g.innerRootR, g.innerOuterR, g.innerPitchR);
      c.fillStyle = '#1E293B';
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = '#E9EAE7';
      c.stroke();
    } else if (g.kind === 'pulley' || hasBelt) {
      c.beginPath();
      c.arc(0, 0, g.pulleyR, 0, Math.PI * 2);
      c.fillStyle = 'rgba(11, 15, 20, 0.24)';
      c.fill();
      c.lineWidth = 1.8;
      c.strokeStyle = '#171A1D';
      c.stroke();
    }

    const hubR = Math.max(14, (g.innerRootR > 0 ? g.innerRootR : g.rootR) * 0.44);
    c.beginPath();
    c.arc(0, 0, hubR, 0, Math.PI * 2);
    c.fillStyle = g.hubColor;
    c.fill();
    c.lineWidth = 1.8;
    c.strokeStyle = g.powered ? '#FF4B1F' : 'rgba(236, 238, 233, 0.35)';
    c.stroke();

    c.beginPath();
    c.arc(hubR * 0.64, 0, 2.2, 0, Math.PI * 2);
    c.fillStyle = g.powered ? '#FF4B1F' : '#8892A0';
    c.fill();
    c.restore();

    // Mounted Piston Cylinder or Dynamo Stator
    if (g.kind === 'piston') drawMountedPistonCylinder(c, g);
    if (g.kind === 'dynamo') drawMountedDynamo(c, g);

    // Center Hub RPM Readout
    const rpm = Math.round(Math.abs((g.omega * 60) / (Math.PI * 2)));
    c.font = '600 8px "JetBrains Mono", monospace';
    c.fillStyle = g.powered && rpm > 0 ? '#FF4B1F' : 'rgba(236, 238, 233, 0.6)';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(g.fixed ? 'DRIVE' : rpm > 0 ? `${rpm}` : `${g.teeth}T`, 0, 0.5);

    // Smart Radial Open-Angle Label Badge (never covered by meshed neighbors!)
    if (alpha === 1) {
      const labelAng = idx >= 0 ? chooseOpenLabelAngle(idx) : Math.PI / 2;
      const dist = g.outerR + 13;
      const lx = Math.cos(labelAng) * dist;
      const ly = Math.sin(labelAng) * dist;

      const teethLabel = g.innerTeeth ? `${g.teeth}/${g.innerTeeth}T` : `${g.teeth}T`;
      const ratioStr = g.powered && g.ratioToMotor > 0 ? ` · ${g.ratioToMotor.toFixed(1)}×` : '';
      const pillText = width < 640 ? teethLabel : `${g.label} · ${teethLabel}${ratioStr}`;

      c.font = '700 10px "Antonio", sans-serif';
      const textW = Math.max(c.measureText(pillText).width + 12, 38);

      // Nudge horizontal anchor so left/right labels don't clip into gear teeth
      const drawX = Math.abs(Math.cos(labelAng)) > 0.7 ? lx + Math.sign(Math.cos(labelAng)) * (textW / 2 - 4) : lx;

      c.fillStyle = 'rgba(11, 15, 20, 0.92)';
      c.strokeStyle = isHovered ? '#38BDF8' : g.powered ? '#FF4B1F' : 'rgba(236, 238, 233, 0.24)';
      c.lineWidth = 1.1;
      c.beginPath();
      c.roundRect(drawX - textW / 2, ly - 8, textW, 16, 5);
      c.fill();
      c.stroke();

      c.fillStyle = '#E9EAE7';
      c.fillText(pillText, drawX, ly + 0.5);
    }

    c.restore();
  }

  // Pointer & Placement Interaction
  let draggingIdx: number | null = null;
  let hoveredIdx: number | null = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  function getLocalCoords(e: PointerEvent | MouseEvent): [number, number] {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function hitTestGear(px: number, py: number): number {
    for (let i = gears.length - 1; i >= 0; i--) {
      if (Math.hypot(px - gears[i].x, py - gears[i].y) <= gears[i].outerR + 6) return i;
    }
    return -1;
  }

  function isOverTrashZone(px: number, py: number): boolean {
    return px > width - 118 && py > height - 48;
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 2) return; // Right-click handled by contextmenu
    const [px, py] = getLocalCoords(e);

    // 1. Active Blueprint Placement Mode -> bolt the new part right at ghost position!
    if (placingPart) {
      spawnPartAt(placingPart, px, py);
      if (!e.shiftKey) setPlacementMode(null);
      return;
    }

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
          spawnParticles(gears[b].x, gears[b].y, '#347CF0', 12);
        }
        beltPendingIdx = null;
        setBeltMode(false);
      }
      return;
    }

    if (gears[hit].fixed) {
      speedFactor = -speedFactor || 1;
      if (speedSlider) speedSlider.value = String(Math.round(speedFactor * 100));
      spawnParticles(gears[0].x, gears[0].y, '#FF4B1F', 10);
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

    if (placingPart) {
      const spec = PART_SPECS[placingPart];
      const temp = makeNode('ghost', spec.label, spec.teeth, spec.color, spec.kind, false, true, spec.innerTeeth);
      computeNodeRadii(temp);
      const res = computeSnappedPosition(temp, px, py, -1);
      ghostPos = {
        x: res.x,
        y: res.y,
        snappedTo: res.snappedIdx,
        myR: res.myR,
        otherR: res.otherR,
        myT: res.myT,
        otherT: res.otherT,
      };
      canvas.style.cursor = 'copy';
      return;
    }

    if (draggingIdx !== null) {
      const g = gears[draggingIdx];
      if (g.removable && isOverTrashZone(px, py)) {
        g.x = px;
        g.y = py;
        snapPreview = null;
        return;
      }
      const prevSnap = snapPreview ? 1 : 0;
      const res = computeSnappedPosition(g, px + dragOffsetX, py + dragOffsetY, draggingIdx);
      g.x = res.x;
      g.y = res.y;
      if (res.snappedIdx !== -1) {
        const other = gears[res.snappedIdx];
        snapPreview = { x: other.x, y: other.y, r: res.myR + res.otherR };
        if (!prevSnap) {
          spawnParticles(
            g.x + ((other.x - g.x) * res.myR) / (res.myR + res.otherR),
            g.y + ((other.y - g.y) * res.myR) / (res.myR + res.otherR),
            '#FF4B1F',
            7
          );
        }
      } else {
        snapPreview = null;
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
      const [px, py] = getLocalCoords(e);
      const idx = draggingIdx;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      draggingIdx = null;
      snapPreview = null;
      if (gears[idx]?.removable && isOverTrashZone(px, py)) {
        removeGearAt(idx);
      }
      canvas.style.cursor = hoveredIdx !== -1 ? 'grab' : 'default';
    }
  };

  const onContextMenu = (e: MouseEvent) => {
    const [px, py] = getLocalCoords(e);
    if (placingPart) {
      e.preventDefault();
      setPlacementMode(null);
      return;
    }
    const hit = hitTestGear(px, py);
    if (hit > 0 && gears[hit]?.removable) {
      e.preventDefault();
      removeGearAt(hit);
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setPlacementMode(null);
      setBeltMode(false);
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (draggingIdx !== null && e.cancelable) e.preventDefault();
  };

  function setBeltMode(next: boolean): void {
    beltMode = next;
    if (!next) beltPendingIdx = null;
    if (next) setPlacementMode(null);
    if (beltBtn) {
      beltBtn.classList.toggle('is-active', beltMode);
      beltBtn.setAttribute('aria-pressed', beltMode ? 'true' : 'false');
      beltBtn.textContent = beltMode ? 'PICK 2 PARTS...' : '+ BELT LINK';
    }
  }

  const partBtnHandlers: Array<() => void> = [];
  partButtons.forEach((btn) => {
    const partId = btn.dataset.part as PalettePartId | undefined;
    if (!partId) return;
    const onClick = () => {
      // On touch/coarse devices, spawn straight onto an open pegboard slot immediately!
      if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        spawnPartAt(partId);
        return;
      }
      if (placingPart === partId) {
        // Second click on same button drops one into a smart open slot right away!
        spawnPartAt(partId);
        setPlacementMode(null);
      } else {
        setPlacementMode(partId);
      }
    };
    btn.addEventListener('click', onClick);
    partBtnHandlers.push(() => btn.removeEventListener('click', onClick));
  });

  const onSpeedInput = () => {
    if (speedSlider) speedFactor = Number(speedSlider.value) / 100;
  };
  const onBeltClick = () => setBeltMode(!beltMode);
  const onAutoMeshClick = () => {
    setBeltMode(false);
    setPlacementMode(null);
    triggerAutoBuildRig();
  };
  const onResetClick = () => {
    setBeltMode(false);
    setPlacementMode(null);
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
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('touchmove', onTouchMove, { passive: false });

  let initializedLayout = false;
  const updateSize = () => {
    const rawW = containerEl.clientWidth || 1280;
    const rawH = containerEl.clientHeight || 590;
    const w = Math.max(320, Math.round(rawW));
    const h = Math.max(340, Math.min(640, Math.round(rawH)));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    const hudEl = containerEl.querySelector<HTMLElement>('.gear-sandbox-hud');
    hudPad = hudEl ? hudEl.offsetHeight + 20 : 104;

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
      computeAllRadii();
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

    // 1. Precision Pegboard Grid Dots (tighter 26px grid for finer workshop feel)
    ctx.fillStyle = 'rgba(236, 238, 233, 0.08)';
    for (let gx = 20; gx < width; gx += 26) {
      for (let gy = hudPad; gy < height - 10; gy += 26) {
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }
    }

    // 2. Drag-to-Remove Trash Zone (lights up when dragging a removable part)
    if (draggingIdx !== null && gears[draggingIdx]?.removable) {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.roundRect(width - 114, height - 42, 102, 32, 8);
      cText(ctx, 'DROP TO REMOVE', width - 63, height - 25, '#FCA5A5');
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }

    drawMotorBracket(ctx, gears[0]);

    if (snapPreview) {
      ctx.beginPath();
      ctx.arc(snapPreview.x, snapPreview.y, snapPreview.r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.42)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const belt of belts) drawTimingBelt(ctx, belt);
    for (let i = 0; i < gears.length; i++) drawGear(ctx, gears[i], i, elapsed);

    // Active Tooth-Mesh Contact Sparks & Compact Ratio Tags
    for (const m of activeMeshes) {
      const gA = gears[m.from];
      const gB = gears[m.to];
      if (!gA || !gB || (!gA.powered && !gB.powered)) continue;
      const cx = gA.x + ((gB.x - gA.x) * m.fromR) / (m.fromR + m.toR);
      const cy = gA.y + ((gB.y - gA.y) * m.fromR) / (m.fromR + m.toR);

      ctx.beginPath();
      ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#FF4B1F';
      ctx.fill();

      const ratioTxt = `${m.fromTeeth}:${m.toTeeth}`;
      ctx.font = '600 8px "JetBrains Mono", monospace';
      const rw = ctx.measureText(ratioTxt).width + 8;
      ctx.fillStyle = 'rgba(11, 15, 20, 0.9)';
      ctx.beginPath();
      ctx.roundRect(cx - rw / 2, cy - 16, rw, 13, 3.5);
      ctx.fill();
      ctx.fillStyle = '#FF4B1F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ratioTxt, cx, cy - 9.5);
    }

    // Blueprint Ghost Preview while placing a new part!
    if (placingPart && ghostPos) {
      const spec = PART_SPECS[placingPart];
      const ghost = makeNode('ghost', spec.label, spec.teeth, spec.color, spec.kind, false, true, spec.innerTeeth);
      computeNodeRadii(ghost);
      ghost.x = ghostPos.x;
      ghost.y = ghostPos.y;

      if (ghostPos.snappedTo !== -1) {
        const target = gears[ghostPos.snappedTo];
        ctx.beginPath();
        ctx.arc(target.x, target.y, ghostPos.myR + ghostPos.otherR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);

        const previewRpm = Math.round(
          Math.abs(((target.omega * (ghostPos.otherT / ghostPos.myT)) * 60) / (Math.PI * 2))
        );
        const snapTag = `SNAP ${ghostPos.otherT}:${ghostPos.myT}${target.powered ? ` → ${previewRpm} RPM` : ''}`;
        ctx.font = '600 9px "JetBrains Mono", monospace';
        const sw = ctx.measureText(snapTag).width + 14;
        ctx.fillStyle = 'rgba(11, 15, 20, 0.95)';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(ghost.x - sw / 2, ghost.y + ghost.outerR + 8, sw, 18, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(snapTag, ghost.x, ghost.y + ghost.outerR + 17);
      }

      drawGear(ctx, ghost, -1, elapsed, 0.62);
    }

    // Particles
    for (let s = particles.length - 1; s >= 0; s--) {
      const p = particles[s];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.9;
      if (p.life <= 0) {
        particles.splice(s, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (1.25 - p.life * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  function cText(c: CanvasRenderingContext2D, txt: string, x: number, y: number, color: string): void {
    c.save();
    c.font = '600 8.5px "JetBrains Mono", monospace';
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(txt, x, y);
    c.restore();
  }

  rafId = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    partBtnHandlers.forEach((fn) => fn());
    speedSlider?.removeEventListener('input', onSpeedInput);
    beltBtn?.removeEventListener('click', onBeltClick);
    autoMeshBtn?.removeEventListener('click', onAutoMeshClick);
    resetBtn?.removeEventListener('click', onResetClick);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('keydown', onKeyDown);
    canvas.removeEventListener('touchmove', onTouchMove);
    ro.disconnect();
    io.disconnect();
  };
}
