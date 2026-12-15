import { getDefinition, getPitchRadius } from './catalog';
import type {
  EngineeringChallenge,
  PlacedComponent,
  SandboxAchievement,
  SandboxSnapshot,
  TransmissionLink,
} from './types';

export const ENGINEERING_CHALLENGES: EngineeringChallenge[] = [
  {
    id: 'ch-01',
    code: 'CHALLENGE 01',
    title: 'Build a 5:1 Gear Reduction',
    objective: 'Achieve a 0.20× speed reduction (5:1 torque multiplication) from motor to driven output.',
    requiredHint: 'Mesh an 8T Pinion into a 40T Spur Gear (8 / 40 = 0.20×) or chain two reduction stages while running.',
    evaluate: (parts, _links, _meshes, tel) => {
      if (!tel.isRunning) {
        return { completed: false, progressPct: 20, statusText: 'Start motor to test reduction ratio' };
      }
      const hasFiveToOne = parts.some(
        (p) => p.powered && p.stageDepth >= 1 && Math.abs(p.ratioToSource - 0.2) <= 0.035
      );
      if (hasFiveToOne) {
        return { completed: true, progressPct: 100, statusText: '5.00:1 Reduction Verified!' };
      }
      const closest = parts
        .filter((p) => p.powered && p.stageDepth >= 1)
        .reduce((best, p) => Math.min(best, Math.abs(p.ratioToSource - 0.2)), 1);
      const pct = Math.max(15, Math.min(92, Math.round((1 - Math.min(1, closest)) * 95)));
      return {
        completed: false,
        progressPct: pct,
        statusText: `Current ratio ${tel.currentRatio.toFixed(2)}× (target 0.20× / 5:1)`,
      };
    },
  },
  {
    id: 'ch-02',
    code: 'CHALLENGE 02',
    title: 'Transfer Power to Two Separate Shafts',
    objective: 'Drive at least 3 distinct shaft axes simultaneously (1 Motor + 2 Separate Driven Shafts).',
    requiredHint: 'Branch two gears or pulleys off your drive train and power them at the same time.',
    evaluate: (_parts, _links, _meshes, tel) => {
      const branches = tel.poweredShaftBranches;
      const pct = Math.min(100, Math.round((branches / 3) * 100));
      return {
        completed: tel.isRunning && branches >= 3,
        progressPct: pct,
        statusText: `${branches} / 3 distinct shaft axes powered`,
      };
    },
  },
  {
    id: 'ch-03',
    code: 'CHALLENGE 03',
    title: 'Build a Working Belt Transmission',
    objective: 'Transmit live motor power across at least one synchronous Timing, V-Belt, or Flat Belt span.',
    requiredHint: 'Select + Timing Belt, + V-Belt, or + Flat Belt and click two pulleys or gears.',
    evaluate: (_parts, _links, _meshes, tel) => {
      const done = tel.isRunning && tel.activeBeltsCount >= 1;
      return {
        completed: done,
        progressPct: done ? 100 : tel.activeBeltsCount > 0 ? 75 : 20,
        statusText: done ? 'Active belt transmission verified!' : 'Connect & power a belt between two parts',
      };
    },
  },
  {
    id: 'ch-04',
    code: 'CHALLENGE 04',
    title: 'Achieve 250+ Output RPM Overdrive',
    objective: 'Step up speed so at least one driven output component spins at 250 RPM or faster.',
    requiredHint: 'Drive a small 8T Pinion from a larger 20T–40T gear or raise Motor RPM.',
    evaluate: (parts, _links, _meshes, tel) => {
      const maxDrivenRpm = parts
        .filter((p) => p.powered && p.stageDepth >= 1)
        .reduce((m, p) => Math.max(m, Math.abs(p.rpm)), 0);
      const pct = Math.min(100, Math.round((maxDrivenRpm / 250) * 100));
      return {
        completed: tel.isRunning && maxDrivenRpm >= 250,
        progressPct: pct,
        statusText: `Peak driven speed: ${Math.round(maxDrivenRpm)} / 250 RPM`,
      };
    },
  },
  {
    id: 'ch-05',
    code: 'CHALLENGE 05',
    title: 'Build a Functioning Crankshaft & Piston',
    objective: 'Power a 4-Stroke Gas Piston Rig or Inline-2 Engine Block to generate at least 95 PSI.',
    requiredHint: 'Mesh a Gas Piston Rig or Engine Block into your powered gear or chain train.',
    evaluate: (_parts, _links, _meshes, tel) => {
      const done = tel.isRunning && tel.activePistonsCount >= 1 && tel.psiPressure >= 95;
      const pct = Math.min(100, Math.round((tel.psiPressure / 95) * 100));
      return {
        completed: done,
        progressPct: done ? 100 : pct,
        statusText: `${tel.psiPressure} / 95 PSI combustion pressure`,
      };
    },
  },
  {
    id: 'ch-06',
    code: 'CHALLENGE 06',
    title: 'Construct a Planetary Gearbox',
    objective: 'Integrate and power an Epicyclic Planetary Gear Set inside an active drivetrain.',
    requiredHint: 'Add Planetary Gear Set (Category A) and mesh its 36T outer ring or coaxial sun shaft to power.',
    evaluate: (_parts, _links, _meshes, tel) => {
      const done = tel.isRunning && tel.activePlanetaryCount >= 1;
      return {
        completed: done,
        progressPct: done ? 100 : 15,
        statusText: done ? 'Epicyclic planetary stage running!' : 'Place and power a Planetary Gear Set',
      };
    },
  },
  {
    id: 'ch-07',
    code: 'CHALLENGE 07',
    title: 'Create a 3-Stage Powertrain & Harvester',
    objective: 'Build a transmission with ≥ 3 stages generating at least 180 W from a Dynamo or Generator.',
    requiredHint: 'Chain 3+ gear/belt/chain stages into a Copper-Coil Dynamo or 3-Phase Generator.',
    evaluate: (_parts, _links, _meshes, tel) => {
      const stagePct = Math.min(50, Math.round((tel.stagesCount / 3) * 50));
      const wattPct = Math.min(50, Math.round((tel.generatedWatts / 180) * 50));
      const done = tel.isRunning && tel.stagesCount >= 3 && tel.generatedWatts >= 180;
      return {
        completed: done,
        progressPct: done ? 100 : stagePct + wattPct,
        statusText: `Stages: ${tel.stagesCount}/3 · Harvested: ${tel.generatedWatts}/180 W`,
      };
    },
  },
];

export const SANDBOX_ACHIEVEMENTS: SandboxAchievement[] = [
  {
    id: 'ach-first-mesh',
    title: 'First Gear Connection',
    detail: 'Synchronized two meshing gears in 3D space.',
    check: (_parts, _links, meshes) => meshes.some((m) => m.kind === 'external' || m.kind === 'internal'),
  },
  {
    id: 'ach-gear-train',
    title: 'First Working Gear Train',
    detail: 'Powered a multi-stage mechanical transmission (2+ stages).',
    check: (_parts, _links, _meshes, tel) => tel.isRunning && tel.stagesCount >= 2,
  },
  {
    id: 'ach-power-harvest',
    title: 'Power Transferred',
    detail: 'Generated live electrical wattage through a rotary Dynamo or Generator.',
    check: (_parts, _links, _meshes, tel) => tel.isRunning && tel.generatedWatts >= 100,
  },
  {
    id: 'ach-perfect-ratio',
    title: 'Perfect 5:1 Ratio',
    detail: 'Engineered an exact 5:1 reduction stage.',
    check: (parts, _links, _meshes, tel) =>
      tel.isRunning && parts.some((p) => p.powered && Math.abs(p.ratioToSource - 0.2) <= 0.03),
  },
  {
    id: 'ach-belt-master',
    title: 'Belt & Chain Master',
    detail: 'Operated both a flexible belt drive and a steel roller chain simultaneously.',
    check: (_parts, _links, _meshes, tel) =>
      tel.isRunning && tel.activeBeltsCount >= 1 && tel.activeChainsCount >= 1,
  },
  {
    id: 'ach-engine-builder',
    title: 'Engine Builder',
    detail: 'Pressurized a 4-stroke combustion piston assembly above 120 PSI.',
    check: (_parts, _links, _meshes, tel) =>
      tel.isRunning && tel.activePistonsCount >= 1 && tel.psiPressure >= 120,
  },
  {
    id: 'ach-planetary',
    title: 'Planetary Engineer',
    detail: 'Operated a powered epicyclic planetary gear train.',
    check: (_parts, _links, _meshes, tel) => tel.isRunning && tel.activePlanetaryCount >= 1,
  },
];

/** Deep-clones placed parts & links for clean 25-step Undo / Redo history */
export class UndoRedoHistory {
  private undoStack: SandboxSnapshot[] = [];
  private redoStack: SandboxSnapshot[] = [];
  private readonly maxDepth = 25;

  public cloneState(parts: PlacedComponent[], links: TransmissionLink[]): SandboxSnapshot {
    return {
      parts: parts.map((p) => ({ ...p, connectedUids: [...p.connectedUids] })),
      links: links.map((l) => ({ ...l })),
    };
  }

  public record(parts: PlacedComponent[], links: TransmissionLink[]): void {
    this.undoStack.push(this.cloneState(parts, links));
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public undo(currentParts: PlacedComponent[], currentLinks: TransmissionLink[]): SandboxSnapshot | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(this.cloneState(currentParts, currentLinks));
    return prev;
  }

  public redo(currentParts: PlacedComponent[], currentLinks: TransmissionLink[]): SandboxSnapshot | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(this.cloneState(currentParts, currentLinks));
    return next;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }
}

function makePart(
  uid: string,
  defId: string,
  label: string,
  x: number,
  y: number,
  z = 0
): PlacedComponent {
  return {
    uid,
    defId,
    label,
    x,
    y,
    z,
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
    spawnAnim: 0,
  };
}

/**
 * Default working 3D Starter Assembly loaded when visitors scroll to the sandbox:
 * DC Motor (16T) -> 12T Spur -> Timing Belt -> 24/12T Compound -> 4-Stroke Gas Piston Rig + Copper Dynamo!
 */
export function buildStarterAssembly(): { parts: PlacedComponent[]; links: TransmissionLink[] } {
  const dMotor = getDefinition('elec-dc-motor');
  const dSpur12 = getDefinition('gear-spur-12');
  const dComp = getDefinition('gear-compound-24-12');
  const dPiston = getDefinition('eng-gas-piston');
  const dDynamo = getDefinition('elec-dynamo');
  const dBearing = getDefinition('sup-bearing');

  const x0 = -2.35;
  const y0 = 1.12;

  // Stage 1: 12T Spur meshed directly to 16T DC Motor at +12 deg
  const dist01 = getPitchRadius(dMotor) + getPitchRadius(dSpur12);
  const x1 = x0 + Math.cos(0.18) * dist01;
  const y1 = y0 + Math.sin(0.18) * dist01;

  // Stage 2: 24/12T Compound driven via Synchronous Timing Belt across the workbench
  const x2 = 0.05;
  const y2 = 1.15;

  // Stage 3A: 4-Stroke Gas Piston Rig meshed to Compound's 24T outer ring (up-right)
  const dist23 = getPitchRadius(dComp, false) + getPitchRadius(dPiston, false);
  const x3 = x2 + Math.cos(-0.12) * dist23;
  const y3 = y2 + Math.sin(-0.12) * dist23;

  // Stage 3B: Copper-Coil Dynamo meshed to Gas Piston's 16T crank gear on the right
  const dist34 = getPitchRadius(dPiston, false) + getPitchRadius(dDynamo, false);
  const x4 = x3 + Math.cos(0.15) * dist34;
  const y4 = y3 + Math.sin(0.15) * dist34;

  const parts: PlacedComponent[] = [
    makePart('starter-motor', 'elec-dc-motor', '24V DC MOTOR', x0, y0, 0),
    makePart('starter-spur', 'gear-spur-12', '12T SPUR', x1, y1, 0),
    makePart('starter-bearing', 'sup-bearing', 'PILLOW BEARING', x1, y1, -(dSpur12.thickness + dBearing.thickness) * 0.52),
    makePart('starter-compound', 'gear-compound-24-12', '24/12T COMPOUND', x2, y2, 0),
    makePart('starter-piston', 'eng-gas-piston', '4-STROKE PISTON', x3, y3, 0),
    makePart('starter-dynamo', 'elec-dynamo', 'DC DYNAMO', x4, y4, 0),
  ];
  parts.forEach((p) => {
    p.spawnAnim = 1;
  });

  const links: TransmissionLink[] = [
    {
      id: 'link-starter-1',
      kind: 'timing-belt',
      fromUid: 'starter-spur',
      toUid: 'starter-compound',
      crossed: false,
      travelPhase: 0,
      linearSpeed: 0,
      powered: true,
      ratio: 1,
    },
  ];

  return { parts, links };
}

/**
 * Upgraded AUTO-BUILD RIG: Complete 10-Component Multi-Branch Industrial Powertrain
 * (Industrial Motor -> 12T Pinion -> 24/12T Compound + Flywheel -> Timing Belt -> 18T Sprocket
 *  -> Roller Chain -> 4-Stroke Gas Piston + Turbocharger + 3-Phase Generator + Planetary Set!)
 */
export function buildAutoRigBlueprint(): { parts: PlacedComponent[]; links: TransmissionLink[] } {
  const dMot = getDefinition('elec-industrial-motor'); // 20T
  const dPin = getDefinition('gear-spur-12');          // 12T
  const dComp = getDefinition('gear-compound-24-12');  // 24T / 12T
  const dFly = getDefinition('tx-flywheel');
  const dSpr1 = getDefinition('tx-sprocket-18');       // 18T
  const dPist = getDefinition('eng-gas-piston');       // 16T
  const dGen = getDefinition('elec-generator');        // 16T
  const dTurbo = getDefinition('eng-turbocharger');    // 10T
  const dPlan = getDefinition('gear-planetary-set');   // 36T
  const dBear = getDefinition('sup-bearing');

  const x0 = -3.15;
  const y0 = 1.15;

  // 1: 12T Spur meshed to 20T Industrial Motor (1.67x step-up!)
  const r01 = getPitchRadius(dMot) + getPitchRadius(dPin);
  const x1 = x0 + Math.cos(0.22) * r01;
  const y1 = y0 + Math.sin(0.22) * r01;

  // 2: Planetary Set meshed below Industrial Motor
  const r0P = getPitchRadius(dMot) + getPitchRadius(dPlan);
  const yP = Math.max(0.75, y0 + Math.sin(-0.48) * r0P);
  // Adjust xP to keep exact center distance r0P after clamping yP
  const xPExact = x0 + Math.sqrt(Math.max(0.1, r0P * r0P - (yP - y0) * (yP - y0)));

  // 3: 24/12T Compound driven via Timing Belt + coaxial Heavy Flywheel behind it
  const x2 = -0.65;
  const y2 = 1.28;

  // 4: 18T Sprocket meshed directly to Compound's 24T ring
  const r23 = getPitchRadius(dComp, false) + getPitchRadius(dSpr1);
  const x3 = x2 + r23;
  const y3 = y2;

  // 5: 4-Stroke Gas Piston Rig driven via Steel Roller Chain across to right bay!
  const x4 = 1.85;
  const y4 = 1.12;

  // 6: 3-Phase Synchronous Generator meshed right of Gas Piston
  const r45 = getPitchRadius(dPist) + getPitchRadius(dGen);
  const x5 = x4 + r45;
  const y5 = y4;

  // 7: Centrifugal Turbocharger meshed below-right of Generator (16:10 high-RPM boost!)
  const r56 = getPitchRadius(dGen) + getPitchRadius(dTurbo);
  const x6 = x5 + Math.cos(-0.42) * r56;
  const y6 = y5 + Math.sin(-0.42) * r56;

  const parts: PlacedComponent[] = [
    makePart('auto-motor', 'elec-industrial-motor', '1.5kW IND. MOTOR', x0, y0, 0),
    makePart('auto-spur12', 'gear-spur-12', '12T STEP-UP', x1, y1, 0),
    makePart('auto-planetary', 'gear-planetary-set', 'PLANETARY 4:1', xPExact, yP, 0),
    makePart('auto-compound', 'gear-compound-24-12', '24/12T COMPOUND', x2, y2, 0),
    makePart('auto-flywheel', 'tx-flywheel', 'INERTIA FLYWHEEL', x2, y2, -(dComp.thickness + dFly.thickness) * 0.52),
    makePart('auto-sprocket', 'tx-sprocket-18', '18T SPROCKET', x3, y3, 0),
    makePart('auto-bearing', 'sup-bearing', 'PILLOW BEARING', x3, y3, -(dSpr1.thickness + dBear.thickness) * 0.52),
    makePart('auto-piston', 'eng-gas-piston', '4-STROKE PISTON', x4, y4, 0),
    makePart('auto-generator', 'elec-generator', '3-PHASE GEN 1.2kW', x5, y5, 0),
    makePart('auto-turbo', 'eng-turbocharger', 'TURBOCHARGER', x6, y6, 0),
  ];

  const links: TransmissionLink[] = [
    {
      id: 'auto-belt-1',
      kind: 'timing-belt',
      fromUid: 'auto-spur12',
      toUid: 'auto-compound',
      crossed: false,
      travelPhase: 0,
      linearSpeed: 0,
      powered: true,
      ratio: 1,
    },
    {
      id: 'auto-chain-1',
      kind: 'chain',
      fromUid: 'auto-sprocket',
      toUid: 'auto-piston',
      crossed: false,
      travelPhase: 0,
      linearSpeed: 0,
      powered: true,
      ratio: 1,
    },
  ];

  return { parts, links };
}
