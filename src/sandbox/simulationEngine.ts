import { getDefinition, getPitchRadius, STD_MODULE } from './catalog';
import type {
  ComponentDefinition,
  MeshContact,
  PlacedComponent,
  SimulationTelemetry,
  TransmissionLink,
} from './types';

export interface SnapCandidate {
  x: number;
  y: number;
  z: number;
  valid: boolean;
  snappedToUid: string | null;
  snapKind: 'none' | 'external' | 'internal' | 'coaxial' | 'worm' | 'collision';
  previewRatio: number | null;
}

function shortestAngleDiff(current: number, target: number, period: number): number {
  return (((target - current) % period) + period * 1.5) % period - period * 0.5;
}

export interface RingMatch {
  kind: 'external' | 'internal' | 'worm';
  rA: number;
  rB: number;
  tA: number;
  tB: number;
  idealDist: number;
  diff: number;
  sameDirection: boolean;
}

/**
 * Evaluates the best mechanical tooth engagement between two components A and B in 3D space.
 */
export function evaluateGearPair(
  defA: ComponentDefinition,
  posA: { x: number; y: number; z: number },
  defB: ComponentDefinition,
  posB: { x: number; y: number; z: number }
): RingMatch | null {
  if (defA.teeth <= 0 || defB.teeth <= 0) return null;
  if (defA.isBearingOrSupport || defB.isBearingOrSupport) return null;

  // Axial Z alignment check: planar gears must overlap in axial Z plane to mesh teeth!
  const zOverlapLimit = (defA.thickness + defB.thickness) * 0.58;
  if (Math.abs(posA.z - posB.z) > zOverlapLimit) return null;

  const distXY = Math.hypot(posB.x - posA.x, posB.y - posA.y);

  // Case 1: Worm Screw meshing with Worm Wheel or Spur Gear (24:1 high reduction)
  if (defA.gearStyle === 'worm' && defB.gearStyle !== 'worm') {
    const rWorm = 0.14;
    const rWheel = getPitchRadius(defB, false);
    const ideal = rWorm + rWheel;
    return {
      kind: 'worm',
      rA: rWorm,
      rB: rWheel,
      tA: 1,
      tB: defB.teeth,
      idealDist: ideal,
      diff: Math.abs(distXY - ideal),
      sameDirection: false,
    };
  }
  if (defB.gearStyle === 'worm' && defA.gearStyle !== 'worm') {
    const rWheel = getPitchRadius(defA, false);
    const rWorm = 0.14;
    const ideal = rWheel + rWorm;
    return {
      kind: 'worm',
      rA: rWheel,
      rB: rWorm,
      tA: defA.teeth,
      tB: 1,
      idealDist: ideal,
      diff: Math.abs(distXY - ideal),
      sameDirection: false,
    };
  }

  // Case 2: Internal Ring Gear meshing with smaller internal pinion (SAME direction rotation!)
  if (defA.gearStyle === 'internal-ring' && defB.gearStyle !== 'internal-ring' && defB.teeth <= defA.teeth - 6) {
    const rRing = getPitchRadius(defA, false);
    const rPin = getPitchRadius(defB, false);
    const ideal = rRing - rPin;
    return {
      kind: 'internal',
      rA: rRing,
      rB: rPin,
      tA: defA.teeth,
      tB: defB.teeth,
      idealDist: ideal,
      diff: Math.abs(distXY - ideal),
      sameDirection: true,
    };
  }
  if (defB.gearStyle === 'internal-ring' && defA.gearStyle !== 'internal-ring' && defA.teeth <= defB.teeth - 6) {
    const rPin = getPitchRadius(defA, false);
    const rRing = getPitchRadius(defB, false);
    const ideal = rRing - rPin;
    return {
      kind: 'internal',
      rA: rPin,
      rB: rRing,
      tA: defA.teeth,
      tB: defB.teeth,
      idealDist: ideal,
      diff: Math.abs(distXY - ideal),
      sameDirection: true,
    };
  }

  // Case 3: Standard External / Compound Dual-Ring / Helical / Bevel / Planetary / Sprocket Mesh
  const ringsA: Array<[number, number]> = [[getPitchRadius(defA, false), defA.teeth]];
  if (defA.innerTeeth && defA.gearStyle === 'compound') {
    ringsA.push([getPitchRadius(defA, true), defA.innerTeeth]);
  }

  const ringsB: Array<[number, number]> = [[getPitchRadius(defB, false), defB.teeth]];
  if (defB.innerTeeth && defB.gearStyle === 'compound') {
    ringsB.push([getPitchRadius(defB, true), defB.innerTeeth]);
  }

  let best: RingMatch | null = null;
  for (const [rA, tA] of ringsA) {
    for (const [rB, tB] of ringsB) {
      // Two inner compound steps cannot reach each other on the same Z plane without outer rims colliding
      if (rA < getPitchRadius(defA, false) && rB < getPitchRadius(defB, false)) continue;
      const ideal = rA + rB;
      const diff = Math.abs(distXY - ideal);
      if (!best || diff < best.diff - 1e-4) {
        best = {
          kind: 'external',
          rA,
          rB,
          tA,
          tB,
          idealDist: ideal,
          diff,
          sameDirection: false,
        };
      }
    }
  }
  return best;
}

/**
 * Computes magnetic 3D snapping (Pitch-Circle Gear Snap + Coaxial Z-Shaft Stacking + Collision Guard)
 */
export function compute3DSnap(
  movingDef: ComponentDefinition,
  rawPos: { x: number; y: number; z: number },
  parts: PlacedComponent[],
  ignoreUid: string | null,
  preferCoaxial = false
): SnapCandidate {
  const x = Math.max(-4.6, Math.min(4.6, rawPos.x));
  const y = Math.max(0.28, Math.min(3.1, rawPos.y));
  let z = Math.max(-1.2, Math.min(1.2, rawPos.z));

  const COAXIAL_R = 0.16;
  const PITCH_SNAP_TOL = 0.14;

  // 1. Check Coaxial Shaft Alignment (stacking gears/bearings/couplings/pulleys onto an existing shaft!)
  if (preferCoaxial || movingDef.isBearingOrSupport || movingDef.id.includes('pulley') || movingDef.id === 'tx-flywheel') {
    for (const other of parts) {
      if (other.uid === ignoreUid) continue;
      const dXY = Math.hypot(x - other.x, y - other.y);
      if (dXY <= COAXIAL_R) {
        const oDef = getDefinition(other.defId);
        const zStep = (oDef.thickness + movingDef.thickness) * 0.52;
        // Pick front (+zStep) or back (-zStep) whichever isn't occupied
        let targetZ = other.z + (z >= other.z ? zStep : -zStep);
        while (
          parts.some(
            (p) =>
              p.uid !== ignoreUid &&
              Math.hypot(p.x - other.x, p.y - other.y) < 0.08 &&
              Math.abs(p.z - targetZ) < 0.11
          )
        ) {
          targetZ += z >= other.z ? 0.18 : -0.18;
        }
        return {
          x: other.x,
          y: other.y,
          z: Math.max(-1.2, Math.min(1.2, targetZ)),
          valid: true,
          snappedToUid: other.uid,
          snapKind: 'coaxial',
          previewRatio: other.ratioToSource > 0 ? other.ratioToSource : 1,
        };
      }
    }
  }

  // 2. Check Magnetic Pitch-Circle Tooth Meshing (External, Compound Inner/Outer, Internal Ring, Worm)
  let bestSnap: SnapCandidate | null = null;
  let bestDiff = PITCH_SNAP_TOL;

  for (const other of parts) {
    if (other.uid === ignoreUid) continue;
    const oDef = getDefinition(other.defId);

    // Also allow coaxial snap when cursor moves right over center bore of any gear!
    const dCenter = Math.hypot(x - other.x, y - other.y);
    if (dCenter < 0.11 && (movingDef.teeth > 0 || movingDef.isBearingOrSupport)) {
      const zStep = (oDef.thickness + movingDef.thickness) * 0.54;
      const targetZ = other.z + zStep;
      if (
        !parts.some(
          (p) =>
            p.uid !== ignoreUid &&
            Math.hypot(p.x - other.x, p.y - other.y) < 0.08 &&
            Math.abs(p.z - targetZ) < 0.11
        )
      ) {
        return {
          x: other.x,
          y: other.y,
          z: targetZ,
          valid: true,
          snappedToUid: other.uid,
          snapKind: 'coaxial',
          previewRatio: other.ratioToSource || 1,
        };
      }
    }

    // Align Z temporarily to other.z if close in Z so user can snap effortlessly on same plane
    const testZ = Math.abs(z - other.z) < 0.24 ? other.z : z;
    const match = evaluateGearPair(oDef, other, movingDef, { x, y, z: testZ });
    if (match && match.diff < bestDiff) {
      bestDiff = match.diff;
      const dx = x - other.x;
      const dy = y - other.y;
      const len = Math.hypot(dx, dy) || 1e-4;
      const sx = other.x + (dx / len) * match.idealDist;
      const sy = Math.max(0.26, other.y + (dy / len) * match.idealDist);
      const stageRatio = match.tA / Math.max(1, match.tB);
      bestSnap = {
        x: sx,
        y: sy,
        z: testZ,
        valid: true,
        snappedToUid: other.uid,
        snapKind: match.kind,
        previewRatio: (other.ratioToSource > 0 ? other.ratioToSource : 1) * stageRatio,
      };
    }
  }

  const candidate = bestSnap ?? {
    x,
    y,
    z,
    valid: true,
    snappedToUid: null,
    snapKind: 'none',
    previewRatio: null,
  };

  // 3. Collision validation: flag red invalid state if overlapping another gear's body too deeply on same Z plane
  if (movingDef.teeth > 0 && !movingDef.isBearingOrSupport) {
    for (const other of parts) {
      if (other.uid === ignoreUid) continue;
      const oDef = getDefinition(other.defId);
      if (oDef.teeth <= 0 || oDef.isBearingOrSupport) continue;
      if (Math.abs(candidate.z - other.z) > (movingDef.thickness + oDef.thickness) * 0.5) continue;

      const d = Math.hypot(candidate.x - other.x, candidate.y - other.y);
      if (d < 0.04) {
        candidate.valid = false;
        candidate.snapKind = 'collision';
        break;
      }
      const match = evaluateGearPair(oDef, other, movingDef, candidate);
      if (match && match.kind === 'external' && d < match.idealDist - STD_MODULE * 0.65) {
        candidate.valid = false;
        candidate.snapKind = 'collision';
        break;
      }
    }
  }

  return candidate;
}

export class MechanicalSimulationEngine {
  public isRunning = true;
  public targetMotorRpm = 120;
  private smoothedMotorRpm = 120;
  public onCombustionPulse?: (part: PlacedComponent, rpm: number) => void;

  public step(
    parts: PlacedComponent[],
    links: TransmissionLink[],
    dt: number
  ): { meshes: MeshContact[]; telemetry: SimulationTelemetry } {
    // 1. Reset instantaneous power graph
    let totalConnectedInertia = 0.35;
    let totalReflectedDragNm = 0.25;
    let ratedMotorCapacityW = 0;

    const byUid = new Map<string, PlacedComponent>();
    for (const p of parts) {
      byUid.set(p.uid, p);
      p.powered = false;
      p.omega = 0;
      p.rpm = 0;
      p.ratioToSource = 0;
      p.stageDepth = 0;
      p.sourceMotorUid = null;
      p.connectedUids = [];
      p.spawnAnim = Math.min(1, p.spawnAnim + dt * 4.5);
      p.ignitionFlash = Math.max(0, p.ignitionFlash - dt * 4.2);
    }

    const motors = parts.filter((p) => getDefinition(p.defId).isMotor);
    for (const m of motors) {
      const mDef = getDefinition(m.defId);
      ratedMotorCapacityW += mDef.ratedWatts ?? 500;
      totalConnectedInertia += mDef.inertiaKgM2;
    }

    // First dry-pass or previous load inertia estimate for smooth inertial motor acceleration/deceleration
    const desiredRpm = this.isRunning && motors.length > 0 ? this.targetMotorRpm : 0;
    const accelRate = Math.max(1.2, 5.2 / Math.max(0.4, Math.min(3.8, totalConnectedInertia)));
    this.smoothedMotorRpm += (desiredRpm - this.smoothedMotorRpm) * Math.min(1, dt * accelRate);
    if (Math.abs(this.smoothedMotorRpm) < 0.25 && desiredRpm === 0) {
      this.smoothedMotorRpm = 0;
    }

    const meshes: MeshContact[] = [];
    const seenPairs = new Set<string>();
    const addContact = (c: MeshContact) => {
      const key = c.fromUid < c.toUid ? `${c.fromUid}|${c.toUid}|${c.kind}` : `${c.toUid}|${c.fromUid}|${c.kind}`;
      if (!seenPairs.has(key)) {
        seenPairs.add(key);
        meshes.push(c);
      }
      const a = byUid.get(c.fromUid);
      const b = byUid.get(c.toUid);
      if (a && !a.connectedUids.includes(c.toUid)) a.connectedUids.push(c.toUid);
      if (b && !b.connectedUids.includes(c.fromUid)) b.connectedUids.push(c.fromUid);
    };

    const MESH_TOL = STD_MODULE * 0.62;
    let hasJam = false;

    // Seed BFS queue with all active electric prime movers (stay powered while coasting down smoothly!)
    interface DrivenEdge {
      parent: PlacedComponent;
      child: PlacedComponent;
      kind: 'coaxial' | 'external' | 'internal' | 'worm' | 'link';
      tParent: number;
      tChild: number;
    }
    const drivenOrder: DrivenEdge[] = [];
    const parentOf = new Map<string, string>();
    const visitedEdgePairs = new Set<string>();

    const queue: PlacedComponent[] = [];
    for (const m of motors) {
      m.powered = Math.abs(this.smoothedMotorRpm) > 0.25;
      m.rpm = this.smoothedMotorRpm;
      m.omega = (m.rpm * Math.PI * 2) / 60;
      m.ratioToSource = 1.0;
      m.stageDepth = 0;
      m.sourceMotorUid = m.uid;
      queue.push(m);
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currDef = getDefinition(curr.defId);

      // Disengaged clutch stops transmitting torque downstream!
      if (currDef.id === 'tx-clutch' && !curr.clutchEngaged) {
        continue;
      }

      // A) Coaxial Z-Shaft Propagation (gears, pulleys, flywheels, bearings, shafts on same X,Y centerline)
      for (const next of parts) {
        if (next.uid === curr.uid) continue;
        const nextDef = getDefinition(next.defId);
        if (nextDef.id === 'tx-clutch' && !next.clutchEngaged) continue;

        const dXY = Math.hypot(next.x - curr.x, next.y - curr.y);
        const dZ = Math.abs(next.z - curr.z);
        if (dXY < 0.09 && dZ < 0.65) {
          addContact({
            fromUid: curr.uid,
            toUid: next.uid,
            kind: 'coaxial',
            fromTeeth: currDef.teeth || 1,
            toTeeth: nextDef.teeth || 1,
            ratio: 1,
          });
          if (!next.powered && curr.powered) {
            next.powered = true;
            next.omega = curr.omega;
            next.rpm = curr.rpm;
            next.ratioToSource = curr.ratioToSource;
            next.stageDepth = curr.stageDepth;
            next.sourceMotorUid = curr.sourceMotorUid;
            parentOf.set(next.uid, curr.uid);
            drivenOrder.push({
              parent: curr,
              child: next,
              kind: 'coaxial',
              tParent: 1,
              tChild: 1,
            });
            queue.push(next);
          }
        }
      }

      // B) Direct Tooth-Mesh Propagation (External, Compound, Internal Ring, Bevel, Worm)
      for (const next of parts) {
        if (next.uid === curr.uid) continue;
        const nextDef = getDefinition(next.defId);
        if (nextDef.id === 'tx-clutch' && !next.clutchEngaged) continue;

        const match = evaluateGearPair(currDef, curr, nextDef, next);
        if (match && match.diff <= MESH_TOL) {
          const stageRatio = match.tA / Math.max(1, match.tB);
          addContact({
            fromUid: curr.uid,
            toUid: next.uid,
            kind: match.kind,
            fromTeeth: match.tA,
            toTeeth: match.tB,
            ratio: stageRatio,
          });

          const pairKey = curr.uid < next.uid ? `${curr.uid}|${next.uid}` : `${next.uid}|${curr.uid}`;
          const expectedOmega = (match.sameDirection ? 1 : -1) * curr.omega * stageRatio;

          if (!next.powered && curr.powered) {
            next.powered = true;
            next.omega = expectedOmega;
            next.rpm = (expectedOmega * 60) / (Math.PI * 2);
            next.ratioToSource = curr.ratioToSource * stageRatio;
            next.stageDepth = curr.stageDepth + 1;
            next.sourceMotorUid = curr.sourceMotorUid;
            parentOf.set(next.uid, curr.uid);
            visitedEdgePairs.add(pairKey);
            drivenOrder.push({
              parent: curr,
              child: next,
              kind: match.kind,
              tParent: match.tA,
              tChild: match.tB,
            });
            queue.push(next);
          } else if (
            next.powered &&
            curr.powered &&
            !visitedEdgePairs.has(pairKey) &&
            parentOf.get(curr.uid) !== next.uid &&
            parentOf.get(next.uid) !== curr.uid
          ) {
            visitedEdgePairs.add(pairKey);
            // Only flag a true mechanical jam when a closed multi-gear loop (e.g. triangle A-B-C-A)
            // forces opposite rotation directions on the same gear!
            const oppositeDirConflict = Math.sign(next.omega) !== Math.sign(expectedOmega);
            if (oppositeDirConflict && Math.abs(next.omega) > 0.5 && Math.abs(expectedOmega) > 0.5) {
              hasJam = true;
            }
          }
        }
      }

      // C) Belt & Roller Chain Propagation
      for (const link of links) {
        const partnerUid =
          link.fromUid === curr.uid ? link.toUid : link.toUid === curr.uid ? link.fromUid : null;
        if (!partnerUid) continue;
        const partner = byUid.get(partnerUid);
        if (!partner) continue;
        const partnerDef = getDefinition(partner.defId);

        if (!curr.connectedUids.includes(partnerUid)) curr.connectedUids.push(partnerUid);
        if (!partner.connectedUids.includes(curr.uid)) partner.connectedUids.push(curr.uid);

        const rCurr = getPitchRadius(currDef, false);
        const rPartner = getPitchRadius(partnerDef, false);
        const stageRatio =
          link.kind === 'chain' && currDef.teeth > 0 && partnerDef.teeth > 0
            ? currDef.teeth / partnerDef.teeth
            : rCurr / Math.max(0.05, rPartner);
        const dirSign = link.crossed && link.kind !== 'chain' ? -1 : 1;

        link.ratio = stageRatio;
        if (!partner.powered && curr.powered) {
          partner.powered = true;
          partner.omega = dirSign * curr.omega * stageRatio;
          partner.rpm = (partner.omega * 60) / (Math.PI * 2);
          partner.ratioToSource = curr.ratioToSource * stageRatio;
          partner.stageDepth = curr.stageDepth + 1;
          partner.sourceMotorUid = curr.sourceMotorUid;
          drivenOrder.push({
            parent: curr,
            child: partner,
            kind: 'link',
            tParent: currDef.teeth || 1,
            tChild: partnerDef.teeth || 1,
          });
          queue.push(partner);
        }
      }
    }

    // 2. Compute Reflected Mechanical Load Droop & Apply Integration Step
    for (const p of parts) {
      if (!p.powered) continue;
      const def = getDefinition(p.defId);
      totalReflectedDragNm += def.dragTorqueNm * Math.max(0.25, p.ratioToSource);
      totalConnectedInertia += def.inertiaKgM2 * p.ratioToSource * p.ratioToSource;
    }

    const loadCapacityNm = Math.max(6, (ratedMotorCapacityW || 500) / 45);
    const motorLoadPct = this.isRunning && motors.length > 0
      ? Math.min(100, Math.round((totalReflectedDragNm / loadCapacityNm) * 100))
      : 0;
    const droopFactor = hasJam ? 0 : 1 - Math.min(0.26, (motorLoadPct / 100) * 0.22);

    // Visual angular velocity scale so teeth are legible at 60-300 RPM without stroboscopic aliasing
    const VISUAL_OMEGA_SCALE = 0.26;

    let peakRatio = 0;
    let currentRatio = 1;
    let outputRpm = 0;
    let maxStage = 0;
    let psiPressure = 0;
    let generatedWatts = 0;
    let activePistonsCount = 0;
    let activePlanetaryCount = 0;
    const distinctShaftCenters = new Set<string>();

    for (const p of parts) {
      if (p.powered) {
        p.omega *= droopFactor;
        p.rpm *= droopFactor;
        // Integrate spin angle first for all components (motors & belt/chain-driven nodes)
        p.spinAngle += p.omega * VISUAL_OMEGA_SCALE * dt;
      }
    }

    // Topological phase-lock pass: mathematically lock every meshed & coaxial gear tooth-in-valley
    // with ZERO counter-fighting, ZERO jitter, and exact forward/reverse derivative!
    const phaseBlend = Math.min(1, dt * 18);
    for (const edge of drivenOrder) {
      const { parent, child, kind, tParent, tChild } = edge;
      if (!parent.powered || !child.powered) continue;

      if (kind === 'coaxial') {
        child.spinAngle = parent.spinAngle;
      } else if (kind === 'external' && tParent > 1 && tChild > 1) {
        const phi = Math.atan2(child.y - parent.y, child.x - parent.x);
        const stepP = (Math.PI * 2) / tParent;
        const stepC = (Math.PI * 2) / tChild;
        // Derivative d(exactChild)/d(parent.spinAngle) = -stepC / stepP = -(tParent / tChild)
        const exactChild = phi + Math.PI + (0.5 - (parent.spinAngle - phi) / stepP) * stepC;
        const err = shortestAngleDiff(child.spinAngle, exactChild, stepC);
        child.spinAngle += err * phaseBlend;
      } else if (kind === 'internal' && tParent > 1 && tChild > 1) {
        const phi = Math.atan2(child.y - parent.y, child.x - parent.x);
        const stepP = (Math.PI * 2) / tParent;
        const stepC = (Math.PI * 2) / tChild;
        // Internal ring meshes in SAME direction: d(exactChild)/d(parent.spinAngle) = +(tParent / tChild)
        const exactChild = phi + ((parent.spinAngle - phi) / stepP) * stepC;
        const err = shortestAngleDiff(child.spinAngle, exactChild, stepC);
        child.spinAngle += err * phaseBlend;
      }
    }

    for (const p of parts) {
      const def = getDefinition(p.defId);
      if (p.powered) {
        const keyCenter = `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
        distinctShaftCenters.add(keyCenter);

        if (p.ratioToSource > peakRatio) {
          peakRatio = p.ratioToSource;
        }
        if (p.stageDepth >= maxStage && !def.isMotor) {
          maxStage = p.stageDepth;
          currentRatio = p.ratioToSource;
          outputRpm = Math.abs(p.rpm);
        }

        if (def.gearStyle === 'planetary') {
          activePlanetaryCount += 1;
        }

        // 4-Stroke Engine Cycle (0..4π = 720 degrees crank rotation)
        if (
          def.id === 'eng-gas-piston' ||
          def.id === 'eng-block' ||
          def.id === 'eng-cylinder' ||
          def.id === 'eng-combustion-chamber'
        ) {
          activePistonsCount += 1;
          const prevPhase = p.cyclePhase;
          const deltaPhase = Math.abs(p.omega) * VISUAL_OMEGA_SCALE * dt;
          p.cyclePhase = (prevPhase + deltaPhase) % (Math.PI * 4);

          if (p.cyclePhase < Math.PI) p.strokeStage = 'INTAKE';
          else if (p.cyclePhase < Math.PI * 2) p.strokeStage = 'COMPRESSION';
          else if (p.cyclePhase < Math.PI * 3) p.strokeStage = 'POWER';
          else p.strokeStage = 'EXHAUST';

          // Detect crossing Compression -> Power TDC (2π)!
          if (prevPhase < Math.PI * 2 && prevPhase + deltaPhase >= Math.PI * 2) {
            p.ignitionFlash = 1.0;
            this.onCombustionPulse?.(p, Math.abs(p.rpm));
          }

          const cylMult = def.id === 'eng-block' ? 1.8 : 1.0;
          psiPressure += Math.min(340, Math.abs(p.rpm) * 0.92 * cylMult);
        }

        if (def.id === 'eng-turbocharger') {
          psiPressure += Math.min(110, Math.abs(p.rpm) * 0.35);
        }

        if (def.isGenerator) {
          const cap = def.ratedWatts ?? 600;
          generatedWatts += Math.min(cap * 1.15, Math.abs(p.rpm) * (cap / 210));
        }
      } else {
        p.strokeStage = undefined;
      }
    }

    // Advance belt & chain surface phase aligned with fromUid pulley surface velocity
    let activeBeltsCount = 0;
    let activeChainsCount = 0;
    for (const l of links) {
      const a = byUid.get(l.fromUid);
      const b = byUid.get(l.toUid);
      l.powered = Boolean(a?.powered && b?.powered) && !hasJam;
      if (l.powered && a) {
        const rFrom = getPitchRadius(getDefinition(a.defId), false);
        l.linearSpeed = a.omega * rFrom;
        l.travelPhase += l.linearSpeed * VISUAL_OMEGA_SCALE * dt;
        if (l.kind === 'chain') activeChainsCount += 1;
        else activeBeltsCount += 1;
      } else {
        l.linearSpeed = 0;
      }
    }

    const actualMotorRpm = motors.length > 0 && this.isRunning ? this.smoothedMotorRpm * droopFactor : 0;
    if (peakRatio === 0 && motors.length > 0 && this.isRunning) {
      peakRatio = 1;
      outputRpm = Math.abs(actualMotorRpm);
    }

    const mechPowerW =
      this.isRunning && Math.abs(actualMotorRpm) > 0.5
        ? Math.round(
            Math.min(
              (ratedMotorCapacityW || 600) * 1.15,
              45 + Math.abs(actualMotorRpm) * 1.4 + totalReflectedDragNm * 28 + generatedWatts * 0.85
            )
          )
        : 0;

    const outOmega = Math.max(0.35, (outputRpm * Math.PI * 2) / 60);
    const estimatedTorqueNm =
      mechPowerW > 0 ? Number(((mechPowerW * 0.88) / outOmega).toFixed(1)) : 0;

    const poweredCount = parts.filter((p) => p.powered).length;

    return {
      meshes,
      telemetry: {
        isRunning: this.isRunning && motors.length > 0 && !hasJam,
        targetMotorRpm: this.targetMotorRpm,
        actualMotorRpm: Math.round(actualMotorRpm),
        outputRpm: Math.round(outputRpm),
        poweredCount,
        totalCount: parts.length,
        currentRatio: Number(currentRatio.toFixed(2)),
        peakRatio: Number(peakRatio.toFixed(2)),
        stagesCount: maxStage,
        psiPressure: Math.round(psiPressure),
        motorWatts: mechPowerW,
        generatedWatts: Math.round(generatedWatts),
        motorLoadPct,
        estimatedTorqueNm,
        hasJam,
        activeBeltsCount,
        activeChainsCount,
        activePistonsCount,
        activePlanetaryCount,
        poweredShaftBranches: distinctShaftCenters.size,
      },
    };
  }
}
