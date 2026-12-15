import { getDefinition } from './catalog';
import type {
  AudioBusSettings,
  PlacedComponent,
  SimulationTelemetry,
  SoundProfile,
  TransmissionLink,
} from './types';

export type InteractionSoundKind =
  | 'pickup'
  | 'place'
  | 'connect-gear'
  | 'connect-belt'
  | 'connect-chain'
  | 'remove'
  | 'select'
  | 'invalid'
  | 'success'
  | 'motor-start'
  | 'motor-stop'
  | 'spark';

interface ContinuousVoice {
  key: string;
  profile: SoundProfile;
  osc1: OscillatorNode;
  osc2?: OscillatorNode;
  noiseSrc?: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  detuneFactor: number;
  lastSeenFrame: number;
}

/**
 * Dedicated Multi-Bus Synchronized Mechanical Audio Engine (Web Audio API).
 * - Strictly respects browser autoplay rules (never creates/plays audio until explicit user gesture).
 * - Pools continuous voices (zero runaway audio nodes!) and schedules discrete tooth-passage & 4-stroke Foley.
 */
export class MechanicalAudioEngine {
  public settings: AudioBusSettings = {
    enabled: true,
    muted: false,
    quality: 'high',
    masterVolume: 0.72,
    mechanicalVolume: 0.78,
    motorVolume: 0.7,
    engineVolume: 0.82,
    interactionVolume: 0.8,
    ambientVolume: 0.25,
  };

  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private mechBus: GainNode | null = null;
  private motorBus: GainNode | null = null;
  private engineBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private ambientNode: AudioBufferSourceNode | null = null;

  private voices = new Map<string, ContinuousVoice>();
  private toothStepTracker = new Map<string, number>();
  private linkStepTracker = new Map<string, number>();
  private frameCounter = 0;
  private impulseBudgetThisFrame = 0;
  private unlocked = false;
  private viewportAudible = true;

  /** Unlocks Web Audio on the first explicit user click/drag inside the sandbox */
  public unlockFromUserGesture(): void {
    if (!this.settings.enabled || this.settings.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
    this.applyBusVolumes();
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Slightly warm pink-ish mechanical noise floor
      last = last * 0.62 + white * 0.38;
      data[i] = last;
    }
    return buf;
  }

  private setupGraph(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.noiseBuffer = this.createNoiseBuffer(ctx);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.14;

    this.masterGain = ctx.createGain();
    this.mechBus = ctx.createGain();
    this.motorBus = ctx.createGain();
    this.engineBus = ctx.createGain();
    this.uiBus = ctx.createGain();
    this.ambientBus = ctx.createGain();

    this.mechBus.connect(this.masterGain);
    this.motorBus.connect(this.masterGain);
    this.engineBus.connect(this.masterGain);
    this.uiBus.connect(this.masterGain);
    this.ambientBus.connect(this.masterGain);

    this.masterGain.connect(limiter);
    limiter.connect(ctx.destination);

    // Subtle low-level workshop room ventilation ambience (controlled by ambientVolume slider)
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = this.noiseBuffer;
    ambSrc.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass';
    ambFilter.frequency.value = 185;
    const ambTrim = ctx.createGain();
    ambTrim.gain.value = 0.045;
    ambSrc.connect(ambFilter);
    ambFilter.connect(ambTrim);
    ambTrim.connect(this.ambientBus);
    ambSrc.start();
    this.ambientNode = ambSrc;

    this.applyBusVolumes();
  }

  public applyBusVolumes(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const activeMaster =
      this.settings.enabled && !this.settings.muted && this.viewportAudible
        ? this.settings.masterVolume
        : 0;
    this.masterGain.gain.setTargetAtTime(activeMaster, now, 0.045);
    this.mechBus?.gain.setTargetAtTime(this.settings.mechanicalVolume, now, 0.03);
    this.motorBus?.gain.setTargetAtTime(this.settings.motorVolume, now, 0.03);
    this.engineBus?.gain.setTargetAtTime(this.settings.engineVolume, now, 0.03);
    this.uiBus?.gain.setTargetAtTime(this.settings.interactionVolume, now, 0.03);
    this.ambientBus?.gain.setTargetAtTime(this.settings.ambientVolume, now, 0.05);
  }

  /** Smoothly mutes all mechanical & ambient audio when the 3D sandbox scrolls off-screen or tab is hidden */
  public setViewportAudible(audible: boolean): void {
    if (this.viewportAudible === audible) return;
    this.viewportAudible = audible;
    if (!this.ctx || !this.unlocked) return;

    if (!audible) {
      this.applyBusVolumes();
      Array.from(this.voices.keys()).forEach((k) => this.releaseVoice(k));
    } else if (this.settings.enabled && !this.settings.muted) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.applyBusVolumes();
    }
  }

  public updateSettings(patch: Partial<AudioBusSettings>): void {
    Object.assign(this.settings, patch);
    if (this.settings.enabled && !this.settings.muted && !this.ctx) {
      this.unlockFromUserGesture();
    }
    this.applyBusVolumes();
  }

  private hashDetune(uid: string): number {
    let h = 2166136261;
    for (let i = 0; i < uid.length; i++) {
      h ^= uid.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 0.96 + ((h >>> 0) % 80) / 1000; // 0.96 .. 1.04 subtle per-component variation
  }

  /** Fires a short micro-percussive tooth / chain / valve click synchronized to mechanical rotation */
  private fireMechanicalTick(
    freqHz: number,
    q: number,
    durationSec: number,
    amp: number,
    bus: GainNode | null,
    metallicTone = 0
  ): void {
    if (!this.ctx || !this.noiseBuffer || !bus || !this.unlocked) return;
    if (!this.settings.enabled || this.settings.muted) return;
    if (this.impulseBudgetThisFrame <= 0) return;
    this.impulseBudgetThisFrame -= 1;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const startOffset = Math.random() * 1.4;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(Math.max(120, Math.min(7500, freqHz)), now);
    bp.Q.setValueAtTime(q, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(bp);
    bp.connect(env);
    env.connect(bus);

    src.start(now, startOffset, durationSec + 0.01);
    src.stop(now + durationSec + 0.015);

    if (metallicTone > 0.01) {
      const ping = ctx.createOscillator();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(freqHz * 0.72, now);
      ping.frequency.exponentialRampToValueAtTime(freqHz * 0.42, now + durationSec);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(amp * metallicTone, now);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      ping.connect(pg);
      pg.connect(bus);
      ping.start(now);
      ping.stop(now + durationSec + 0.01);
    }
  }

  /** Synchronized 4-stroke Power ignition & exhaust acoustic pulse */
  public triggerCombustionPulse(rpm: number): void {
    if (!this.ctx || !this.engineBus || !this.unlocked) return;
    if (!this.settings.enabled || this.settings.muted) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const speedFactor = Math.min(2.2, Math.max(0.6, rpm / 120));

    // Low cylinder combustion thump
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(115 * speedFactor, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.095);

    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    thump.connect(tg);
    tg.connect(this.engineBus);
    thump.start(now);
    thump.stop(now + 0.12);

    // Exhaust gas puff + overhead valve tappet tick
    this.fireMechanicalTick(360 * speedFactor, 2.2, 0.075, 0.14, this.engineBus, 0.1);
    this.fireMechanicalTick(3400, 6.5, 0.018, 0.07, this.engineBus, 0.25);
  }

  private getOrCreateVoice(key: string, profile: SoundProfile, uid: string): ContinuousVoice | null {
    if (!this.ctx) return null;
    const existing = this.voices.get(key);
    if (existing) {
      existing.lastSeenFrame = this.frameCounter;
      return existing;
    }

    const maxVoices = this.settings.quality === 'high' ? 12 : 6;
    if (this.voices.size >= maxVoices) return null;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const detuneFactor = this.hashDetune(uid);

    const osc1 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);

    let osc2: OscillatorNode | undefined;
    let noiseSrc: AudioBufferSourceNode | undefined;
    let targetBus = this.mechBus;

    if (profile.startsWith('motor-') || profile === 'dynamo') {
      targetBus = this.motorBus;
      osc1.type = profile === 'motor-dc' ? 'sawtooth' : profile === 'motor-servo' ? 'triangle' : 'sine';
      osc2 = ctx.createOscillator();
      osc2.type = profile === 'motor-industrial' ? 'sawtooth' : 'sine';
      osc2.connect(filter);
      osc2.start(now);
      filter.type = 'lowpass';
      filter.frequency.value = 420;
    } else if (profile === 'engine-turbo') {
      targetBus = this.engineBus;
      osc1.type = 'sine';
      filter.type = 'bandpass';
      filter.Q.value = 4.5;
      if (this.noiseBuffer) {
        noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        noiseSrc.loop = true;
        noiseSrc.connect(filter);
        noiseSrc.start(now);
      }
    } else if (profile.startsWith('belt-') || profile === 'flywheel' || profile === 'support-bearing') {
      targetBus = this.mechBus;
      osc1.type = 'sine';
      filter.type = 'bandpass';
      filter.Q.value = 2.4;
      if (this.noiseBuffer) {
        noiseSrc = ctx.createBufferSource();
        noiseSrc.buffer = this.noiseBuffer;
        noiseSrc.loop = true;
        noiseSrc.connect(filter);
        noiseSrc.start(now);
      }
    } else {
      // High-speed continuous gear mesh harmonic hum
      targetBus = this.mechBus;
      osc1.type = profile === 'gear-worm' ? 'sine' : 'triangle';
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
    }

    osc1.connect(filter);
    filter.connect(gain);
    if (targetBus) gain.connect(targetBus);
    osc1.start(now);

    const voice: ContinuousVoice = {
      key,
      profile,
      osc1,
      osc2,
      noiseSrc,
      filter,
      gain,
      detuneFactor,
      lastSeenFrame: this.frameCounter,
    };
    this.voices.set(key, voice);
    return voice;
  }

  private releaseVoice(key: string): void {
    const v = this.voices.get(key);
    if (!v || !this.ctx) return;
    this.voices.delete(key);
    const now = this.ctx.currentTime;
    try {
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setTargetAtTime(0.0001, now, 0.04);
      window.setTimeout(() => {
        try {
          v.osc1.stop();
          v.osc2?.stop();
          v.noiseSrc?.stop();
          v.gain.disconnect();
        } catch {
          // Ignore already stopped nodes
        }
      }, 180);
    } catch {
      // Ignore cleanup race
    }
  }

  /**
   * Called every animation frame to synchronize mechanical sound layers & tooth impulses
   * directly to actual simulated RPM, tooth counts, belt linear speed, and motor load.
   */
  public syncFromSimulation(
    parts: PlacedComponent[],
    links: TransmissionLink[],
    telemetry: SimulationTelemetry
  ): void {
    if (!this.ctx || !this.unlocked || !this.settings.enabled || this.settings.muted || !this.viewportAudible) {
      if (this.voices.size > 0) {
        Array.from(this.voices.keys()).forEach((k) => this.releaseVoice(k));
      }
      return;
    }

    this.frameCounter += 1;
    this.impulseBudgetThisFrame = this.settings.quality === 'high' ? 4 : 2;
    const now = this.ctx.currentTime;
    const loadBoost = 1 + (telemetry.motorLoadPct / 100) * 0.45;

    // 1. Update Component Voices & Tooth-Passage Impulses
    for (const p of parts) {
      const absRpm = Math.abs(p.rpm);
      if (!p.powered || absRpm < 1.0) continue;

      const def = getDefinition(p.defId);
      const profile = def.soundProfile;

      // Stationary structural brackets/plates/modules never emit continuous operating noise
      if (profile === 'support-static' || profile === 'elec-static') continue;

      // A) Motors & Generators continuous pitch + load strain
      if (profile.startsWith('motor-') || profile === 'dynamo') {
        const v = this.getOrCreateVoice(`part:${p.uid}`, profile, p.uid);
        if (v) {
          const baseHz =
            profile === 'motor-dc'
              ? 145
              : profile === 'motor-servo'
                ? 220
                : profile === 'motor-industrial'
                  ? 58
                  : profile === 'dynamo'
                    ? 165
                    : 82; // AC motor
          const pitchHz = baseHz * (0.55 + absRpm / 130) * v.detuneFactor;
          v.osc1.frequency.setTargetAtTime(pitchHz, now, 0.05);
          if (v.osc2) {
            v.osc2.frequency.setTargetAtTime(pitchHz * (profile === 'motor-ac' ? 2.0 : 1.5), now, 0.05);
          }
          v.filter.frequency.setTargetAtTime(Math.min(2600, pitchHz * 3.4 * loadBoost), now, 0.06);
          const vol = Math.min(0.11, (0.028 + (absRpm / 350) * 0.045) * loadBoost);
          v.gain.gain.setTargetAtTime(vol, now, 0.06);
        }
        continue;
      }

      // B) Turbocharger speed-linked compressor whistle
      if (profile === 'engine-turbo') {
        const v = this.getOrCreateVoice(`part:${p.uid}`, profile, p.uid);
        if (v) {
          const whistleHz = Math.min(3600, 680 + absRpm * 7.5) * v.detuneFactor;
          v.osc1.frequency.setTargetAtTime(whistleHz, now, 0.05);
          v.filter.frequency.setTargetAtTime(whistleHz, now, 0.05);
          v.gain.gain.setTargetAtTime(Math.min(0.075, 0.015 + (absRpm / 300) * 0.05), now, 0.06);
        }
        continue;
      }

      // C) Bearings, Flywheels & Idler Pulleys smooth rotational friction
      if (profile === 'support-bearing' || profile === 'flywheel' || profile === 'pulley-idler') {
        const v = this.getOrCreateVoice(`part:${p.uid}`, profile, p.uid);
        if (v) {
          const humHz = (profile === 'flywheel' ? 95 : 420) * (0.6 + absRpm / 180) * v.detuneFactor;
          v.osc1.frequency.setTargetAtTime(humHz * 0.5, now, 0.06);
          v.filter.frequency.setTargetAtTime(humHz, now, 0.06);
          v.gain.gain.setTargetAtTime(Math.min(0.038, (absRpm / 400) * 0.03), now, 0.08);
        }
        continue;
      }

      // D) Gears (Pinion, Spur, Bull, Compound, Bevel, Worm, Planetary, Rack)
      // Only gears actively connected to at least 1 neighbor produce tooth-engagement Foley!
      if (p.connectedUids.length > 0 && def.teeth > 0) {
        const teeth = Math.max(4, def.teeth);
        const stepAngle = (Math.PI * 2) / teeth;
        const currentToothIdx = Math.floor(Math.abs(p.spinAngle) / stepAngle);
        const prevToothIdx = this.toothStepTracker.get(p.uid) ?? currentToothIdx;

        if (currentToothIdx !== prevToothIdx) {
          this.toothStepTracker.set(p.uid, currentToothIdx);

          // Distinct spectral profile per gear class (Section 12A)
          let tickHz = 1450;
          let tickQ = 5.0;
          let tickDur = 0.022;
          let tickAmp = 0.038;
          let metallic = 0.22;

          switch (profile) {
            case 'gear-pinion':
              tickHz = 2850;
              tickQ = 7.0;
              tickDur = 0.014;
              tickAmp = 0.034;
              metallic = 0.32;
              break;
            case 'gear-bull':
              tickHz = 540;
              tickQ = 3.6;
              tickDur = 0.036;
              tickAmp = 0.052;
              metallic = 0.28;
              break;
            case 'gear-compound':
              tickHz = 1750;
              tickQ = 5.5;
              tickDur = 0.024;
              tickAmp = 0.044;
              metallic = 0.3;
              break;
            case 'gear-bevel':
              tickHz = 1980;
              tickQ = 6.2;
              tickDur = 0.02;
              tickAmp = 0.042;
              metallic = 0.35;
              break;
            case 'gear-planetary':
              tickHz = 2250;
              tickQ = 6.0;
              tickDur = 0.018;
              tickAmp = 0.04;
              metallic = 0.34;
              break;
            case 'gear-rack':
              tickHz = 1120;
              tickQ = 3.2;
              tickDur = 0.032;
              tickAmp = 0.045;
              metallic = 0.18;
              break;
            case 'gear-worm':
              tickHz = 680;
              tickQ = 2.8;
              tickDur = 0.04;
              tickAmp = 0.032;
              metallic = 0.15;
              break;
            default:
              tickHz = 1480;
          }

          const pitchScale = (0.82 + Math.min(1.1, absRpm / 220)) * this.hashDetune(p.uid);
          this.fireMechanicalTick(
            tickHz * pitchScale,
            tickQ,
            tickDur,
            Math.min(0.08, tickAmp * loadBoost),
            this.mechBus,
            metallic
          );
        }

        // At higher tooth-pass frequencies (or Worm gear sliding), blend a subtle pitched mesh resonance
        const toothPassHz = (absRpm / 60) * teeth;
        if (toothPassHz > 24 || profile === 'gear-worm' || profile === 'gear-planetary') {
          const v = this.getOrCreateVoice(`gear:${p.uid}`, profile, p.uid);
          if (v) {
            const meshHz = Math.max(110, Math.min(1800, toothPassHz * 4.2)) * v.detuneFactor;
            v.osc1.frequency.setTargetAtTime(meshHz * 0.5, now, 0.06);
            v.filter.frequency.setTargetAtTime(meshHz, now, 0.06);
            v.gain.gain.setTargetAtTime(Math.min(0.032, (toothPassHz / 160) * 0.025 * loadBoost), now, 0.08);
          }
        }
      }
    }

    // 2. Belt & Roller Chain Dynamic Foley
    for (const l of links) {
      if (!l.powered || Math.abs(l.linearSpeed) < 0.04) continue;
      const spd = Math.abs(l.linearSpeed);

      if (l.kind === 'chain') {
        const step = Math.floor(Math.abs(l.travelPhase) / 0.085);
        const prev = this.linkStepTracker.get(l.id) ?? step;
        if (step !== prev) {
          this.linkStepTracker.set(l.id, step);
          this.fireMechanicalTick(3200 + spd * 180, 6.8, 0.015, 0.042, this.mechBus, 0.35);
        }
      } else {
        const profile: SoundProfile =
          l.kind === 'timing-belt' ? 'belt-timing' : l.kind === 'v-belt' ? 'belt-v' : 'belt-flat';
        const v = this.getOrCreateVoice(`link:${l.id}`, profile, l.id);
        if (v) {
          const centerHz = (l.kind === 'timing-belt' ? 620 : 380) * (0.7 + spd * 0.45);
          v.osc1.frequency.setTargetAtTime(centerHz * 0.25, now, 0.06);
          v.filter.frequency.setTargetAtTime(Math.min(2200, centerHz), now, 0.06);
          v.gain.gain.setTargetAtTime(Math.min(0.036, 0.01 + spd * 0.015), now, 0.08);
        }
      }
    }

    // 3. Garbage-collect any voice that didn't update this frame (stopped/disconnected/removed)
    for (const [key, voice] of this.voices.entries()) {
      if (voice.lastSeenFrame !== this.frameCounter) {
        this.releaseVoice(key);
      }
    }
  }

  /** Distinct one-shot interaction Foley sounds (Section 12F) */
  public playInteraction(kind: InteractionSoundKind): void {
    if (!this.ctx || !this.uiBus || !this.unlocked) return;
    if (!this.settings.enabled || this.settings.muted) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    const tone = (
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      dur: number,
      amp: number,
      delay = 0
    ) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(fStart, now + delay);
      o.frequency.exponentialRampToValueAtTime(Math.max(25, fEnd), now + delay + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(amp, now + delay + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      o.connect(g);
      g.connect(this.uiBus!);
      o.start(now + delay);
      o.stop(now + delay + dur + 0.015);
    };

    this.impulseBudgetThisFrame = Math.max(this.impulseBudgetThisFrame, 2);

    switch (kind) {
      case 'pickup':
        tone('triangle', 920, 1280, 0.045, 0.08);
        break;
      case 'place':
        tone('sine', 190, 68, 0.085, 0.18);
        this.fireMechanicalTick(1650, 4.2, 0.035, 0.09, this.uiBus, 0.3);
        break;
      case 'connect-gear':
        tone('triangle', 1420, 960, 0.04, 0.11);
        tone('triangle', 1960, 1520, 0.05, 0.12, 0.028);
        break;
      case 'connect-belt':
        tone('sine', 240, 390, 0.075, 0.12);
        this.fireMechanicalTick(520, 2.4, 0.05, 0.07, this.uiBus, 0);
        break;
      case 'connect-chain':
        this.fireMechanicalTick(3100, 7.0, 0.022, 0.11, this.uiBus, 0.4);
        this.fireMechanicalTick(3600, 7.0, 0.025, 0.12, this.uiBus, 0.4);
        break;
      case 'remove':
        tone('sawtooth', 420, 165, 0.07, 0.07);
        break;
      case 'select':
        tone('sine', 1650, 1250, 0.022, 0.055);
        break;
      case 'invalid':
        tone('sawtooth', 155, 110, 0.11, 0.09);
        break;
      case 'success':
        tone('triangle', 587.33, 587.33, 0.11, 0.1);
        tone('triangle', 880, 880, 0.16, 0.12, 0.08);
        break;
      case 'motor-start':
        tone('sine', 95, 290, 0.18, 0.12);
        break;
      case 'motor-stop':
        tone('sine', 260, 65, 0.22, 0.11);
        break;
      case 'spark':
        this.fireMechanicalTick(4200 + Math.random() * 2200, 6.5, 0.024, 0.075, this.mechBus, 0.35);
        break;
    }
  }

  public dispose(): void {
    Array.from(this.voices.keys()).forEach((k) => this.releaseVoice(k));
    try {
      this.ambientNode?.stop();
    } catch {
      // Ignore
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
