export type ComponentCategory =
  | 'gears'
  | 'transmission'
  | 'engine'
  | 'electrical'
  | 'structural';

export type GearStyle =
  | 'pinion'
  | 'spur'
  | 'bull'
  | 'compound'
  | 'bevel'
  | 'worm'
  | 'worm-wheel'
  | 'internal-ring'
  | 'planetary'
  | 'rack-pinion'
  | 'helical'
  | 'double-helical';

export type LinkKind = 'timing-belt' | 'v-belt' | 'flat-belt' | 'chain';

export type MaterialPreset =
  | 'brushed-titanium'
  | 'hardened-steel'
  | 'cast-graphite'
  | 'phosphor-bronze'
  | 'signal-orange'
  | 'electric-blue'
  | 'copper-winding'
  | 'aluminum-alloy';

export type SoundProfile =
  | 'gear-pinion'
  | 'gear-spur'
  | 'gear-bull'
  | 'gear-compound'
  | 'gear-bevel'
  | 'gear-worm'
  | 'gear-planetary'
  | 'gear-rack'
  | 'motor-dc'
  | 'motor-ac'
  | 'motor-servo'
  | 'motor-industrial'
  | 'dynamo'
  | 'belt-timing'
  | 'belt-v'
  | 'belt-flat'
  | 'chain-drive'
  | 'pulley-idler'
  | 'flywheel'
  | 'engine-piston'
  | 'engine-crank'
  | 'engine-cam'
  | 'engine-valves'
  | 'engine-exhaust'
  | 'engine-turbo'
  | 'support-bearing'
  | 'support-shaft'
  | 'support-clutch'
  | 'support-coupling'
  | 'support-static'
  | 'elec-static';

export interface ComponentDefinition {
  id: string;
  name: string;
  shortName: string;
  category: ComponentCategory;
  subType: string;
  gearStyle?: GearStyle;
  /** If defined, clicking this catalog item activates interactive Belt / Chain linking between two components */
  linkToolKind?: LinkKind;
  teeth: number;
  innerTeeth?: number;
  /** Metric module scale in 3D world units (standard m = 0.055 so pitchR = teeth * 0.0275) */
  moduleM: number;
  thickness: number;
  boreRadius: number;
  dimensionsLabel: string;
  materialLabel: string;
  materialPreset: MaterialPreset;
  soundProfile: SoundProfile;
  isMotor?: boolean;
  isGenerator?: boolean;
  isBearingOrSupport?: boolean;
  canAcceptBelt?: boolean;
  canAcceptChain?: boolean;
  /** Mechanical drag / load torque in N·m (simulated) */
  dragTorqueNm: number;
  /** Rated motor output or generator capacity in Watts */
  ratedWatts?: number;
  /** Rotational inertia multiplier for smooth motor spin-up / coast-down */
  inertiaKgM2: number;
  description: string;
}

export interface PlacedComponent {
  uid: string;
  defId: string;
  label: string;
  /** 3D position on the workbench (X = horizontal, Y = vertical height above bench, Z = axial shaft depth) */
  x: number;
  y: number;
  z: number;
  /** Orientation offset around Y/X for 90-deg bevel / worm / rack mounts (radians) */
  rotX: number;
  rotY: number;
  rotZ: number;
  /** Current shaft spin angle (radians) */
  spinAngle: number;
  /** Secondary animated phase (e.g. 4-stroke 0..4π crank phase, rack travel, planet orbit) */
  cyclePhase: number;
  /** Angular velocity (rad/s) computed by kinematic solver */
  omega: number;
  /** Signed RPM computed by kinematic solver */
  rpm: number;
  /** Unsigned transmission ratio relative to driving motor (outputRPM / motorRPM) */
  ratioToSource: number;
  /** Stage depth from driving prime mover (0 = motor, 1 = stage 1, etc.) */
  stageDepth: number;
  powered: boolean;
  /** Source motor uid powering this component, if any */
  sourceMotorUid: string | null;
  /** Connected neighbor uids for inspection */
  connectedUids: string[];
  /** For clutches: whether engaged (true) or disengaged (false) */
  clutchEngaged: boolean;
  /** Four-stroke stage label when component is an engine assembly */
  strokeStage?: 'INTAKE' | 'COMPRESSION' | 'POWER' | 'EXHAUST';
  /** Instantaneous flash intensity (0..1) on combustion ignition */
  ignitionFlash: number;
  /** Animated assembly drop-in progress (0..1) */
  spawnAnim: number;
}

export interface TransmissionLink {
  id: string;
  kind: LinkKind;
  fromUid: string;
  toUid: string;
  /** Crossed belt reverses direction (-1), open belt / chain preserves direction (+1) */
  crossed: boolean;
  /** Animated surface / chain link travel phase */
  travelPhase: number;
  /** Linear belt/chain surface speed (m/s) */
  linearSpeed: number;
  powered: boolean;
  ratio: number;
}

export interface MeshContact {
  fromUid: string;
  toUid: string;
  kind: 'external' | 'internal' | 'coaxial' | 'bevel' | 'worm' | 'rack';
  fromTeeth: number;
  toTeeth: number;
  ratio: number;
}

export interface SimulationTelemetry {
  isRunning: boolean;
  targetMotorRpm: number;
  actualMotorRpm: number;
  outputRpm: number;
  poweredCount: number;
  totalCount: number;
  currentRatio: number;
  peakRatio: number;
  stagesCount: number;
  psiPressure: number;
  motorWatts: number;
  generatedWatts: number;
  motorLoadPct: number;
  estimatedTorqueNm: number;
  hasJam: boolean;
  activeBeltsCount: number;
  activeChainsCount: number;
  activePistonsCount: number;
  activePlanetaryCount: number;
  poweredShaftBranches: number;
}

export interface AudioBusSettings {
  enabled: boolean;
  muted: boolean;
  quality: 'high' | 'eco';
  masterVolume: number;
  mechanicalVolume: number;
  motorVolume: number;
  engineVolume: number;
  interactionVolume: number;
  ambientVolume: number;
}

export interface EngineeringChallenge {
  id: string;
  code: string;
  title: string;
  objective: string;
  requiredHint: string;
  evaluate: (
    parts: PlacedComponent[],
    links: TransmissionLink[],
    meshes: MeshContact[],
    telemetry: SimulationTelemetry
  ) => { completed: boolean; progressPct: number; statusText: string };
}

export interface SandboxAchievement {
  id: string;
  title: string;
  detail: string;
  check: (
    parts: PlacedComponent[],
    links: TransmissionLink[],
    meshes: MeshContact[],
    telemetry: SimulationTelemetry
  ) => boolean;
}

export interface SandboxSnapshot {
  parts: PlacedComponent[];
  links: TransmissionLink[];
}
