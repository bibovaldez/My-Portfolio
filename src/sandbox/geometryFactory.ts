import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getPitchRadius } from './catalog';
import type { ComponentDefinition, LinkKind, MaterialPreset } from './types';

export interface AnimHooks {
  rotor?: THREE.Object3D;
  secondaryRotor?: THREE.Object3D;
  planetCarrier?: THREE.Object3D;
  planetGears?: THREE.Object3D[];
  rackBar?: THREE.Object3D;
  pistonHead?: THREE.Object3D;
  pistonHead2?: THREE.Object3D;
  conRod?: THREE.Object3D;
  conRod2?: THREE.Object3D;
  crankRadius?: number;
  rodLength?: number;
  intakeValve?: THREE.Object3D;
  exhaustValve?: THREE.Object3D;
  chamberGlowMat?: THREE.MeshStandardMaterial;
  clutchCollar?: THREE.Object3D;
  chargeBar?: THREE.Object3D;
  selectionRing?: THREE.Mesh;
  powerRing?: THREE.Mesh;
}

/**
 * Shared PBR Material Library & Geometry Cache so 30+ 3D components share GPU buffers cleanly.
 */
export class MechanicalGeometryFactory {
  private materials = new Map<string, THREE.MeshStandardMaterial>();
  private gearGeoCache = new Map<string, THREE.BufferGeometry>();
  private gltfLoader = new GLTFLoader();
  private pcbTemplate: THREE.Group | null = null;
  private pcbLoading = false;
  private pcbWaiters: Array<(tpl: THREE.Group) => void> = [];
  private disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    this.initMaterials();
  }

  private regMat(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial(params);
    this.materials.set(key, m);
    this.disposables.push(m);
    return m;
  }

  private initMaterials(): void {
    this.regMat('brushed-titanium', {
      color: 0xd8dce0,
      metalness: 0.9,
      roughness: 0.24,
      envMapIntensity: 1.25,
    });
    this.regMat('hardened-steel', {
      color: 0x9aa2ac,
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.2,
    });
    this.regMat('cast-graphite', {
      color: 0x262b31,
      metalness: 0.78,
      roughness: 0.42,
      envMapIntensity: 1.0,
    });
    this.regMat('phosphor-bronze', {
      color: 0xc59b63,
      metalness: 0.88,
      roughness: 0.26,
      envMapIntensity: 1.2,
    });
    this.regMat('signal-orange', {
      color: 0xff4b1f,
      metalness: 0.58,
      roughness: 0.28,
      envMapIntensity: 1.15,
    });
    this.regMat('electric-blue', {
      color: 0x347cf0,
      metalness: 0.68,
      roughness: 0.26,
      envMapIntensity: 1.2,
    });
    this.regMat('copper-winding', {
      color: 0xd47448,
      metalness: 0.92,
      roughness: 0.22,
      envMapIntensity: 1.3,
    });
    this.regMat('aluminum-alloy', {
      color: 0xc2c8cf,
      metalness: 0.86,
      roughness: 0.3,
      envMapIntensity: 1.15,
    });
    this.regMat('dark-rubber', {
      color: 0x191c20,
      metalness: 0.12,
      roughness: 0.78,
    });
    this.regMat('chrome-ball', {
      color: 0xf0f3f7,
      metalness: 0.98,
      roughness: 0.09,
      envMapIntensity: 1.45,
    });
    this.regMat('glass-cutaway', {
      color: 0x9ab4d8,
      metalness: 0.15,
      roughness: 0.12,
      transparent: true,
      opacity: 0.28,
    });
  }

  public getMat(key: MaterialPreset | string): THREE.MeshStandardMaterial {
    return this.materials.get(key) ?? this.materials.get('brushed-titanium')!;
  }

  /**
   * Builds an authentic 2D involute gear THREE.Shape with center bore, keyway, and optional lightening holes.
   */
  private createInvoluteGearShape(
    teeth: number,
    moduleM: number,
    boreR: number,
    lighteningHoles = 0
  ): THREE.Shape {
    const pitchR = (teeth * moduleM) / 2;
    const outerR = pitchR + 0.9 * moduleM;
    const rootR = Math.max(boreR + 0.025, pitchR - 1.1 * moduleM);
    const step = (Math.PI * 2) / teeth;

    const shape = new THREE.Shape();
    for (let i = 0; i < teeth; i++) {
      const c = i * step;
      const pts: Array<[number, number]> = [
        [c - step * 0.5, rootR],
        [c - step * 0.33, rootR],
        [c - step * 0.23, pitchR],
        [c - step * 0.13, outerR],
        [c + step * 0.13, outerR],
        [c + step * 0.23, pitchR],
        [c + step * 0.33, rootR],
      ];
      for (let p = 0; p < pts.length; p++) {
        const [ang, rad] = pts[p];
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0 && p === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      }
    }
    shape.closePath();

    // Keyed center shaft bore
    const safeBore = Math.min(boreR, rootR * 0.62);
    if (safeBore > 0.015) {
      const hole = new THREE.Path();
      const segs = 28;
      const kwHalf = 0.14;
      for (let s = 0; s <= segs; s++) {
        const a = (s / segs) * Math.PI * 2;
        const r = Math.abs(a - Math.PI * 0.5) < kwHalf ? safeBore * 1.18 : safeBore;
        const hx = Math.cos(a) * r;
        const hy = Math.sin(a) * r;
        if (s === 0) hole.moveTo(hx, hy);
        else hole.lineTo(hx, hy);
      }
      shape.holes.push(hole);
    }

    // Radial lightening holes for large bull / reduction gears
    if (lighteningHoles > 0 && rootR > safeBore * 2.35) {
      const orbitR = (rootR + safeBore * 1.25) * 0.5;
      const holeR = Math.min((rootR - safeBore * 1.35) * 0.3, orbitR * 0.34);
      if (holeR > 0.024) {
        for (let h = 0; h < lighteningHoles; h++) {
          const ha = (h / lighteningHoles) * Math.PI * 2;
          const hp = new THREE.Path();
          hp.absarc(Math.cos(ha) * orbitR, Math.sin(ha) * orbitR, holeR, 0, Math.PI * 2, true);
          shape.holes.push(hp);
        }
      }
    }

    return shape;
  }

  private createInternalRingShape(teeth: number, moduleM: number): THREE.Shape {
    const pitchR = (teeth * moduleM) / 2;
    const innerTipR = pitchR - 0.82 * moduleM;
    const innerRootR = pitchR + 1.0 * moduleM;
    const outerHousingR = innerRootR + moduleM * 1.5;

    const outer = new THREE.Shape();
    outer.absarc(0, 0, outerHousingR, 0, Math.PI * 2, false);

    // Bolt flange tabs around outer ring
    const step = (Math.PI * 2) / teeth;
    const innerHole = new THREE.Path();
    for (let i = 0; i < teeth; i++) {
      // Clockwise winding for Path hole
      const c = -i * step;
      const pts: Array<[number, number]> = [
        [c + step * 0.5, innerRootR],
        [c + step * 0.32, innerRootR],
        [c + step * 0.22, pitchR],
        [c + step * 0.12, innerTipR],
        [c - step * 0.12, innerTipR],
        [c - step * 0.22, pitchR],
        [c - step * 0.32, innerRootR],
      ];
      for (let p = 0; p < pts.length; p++) {
        const [ang, rad] = pts[p];
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0 && p === 0) innerHole.moveTo(px, py);
        else innerHole.lineTo(px, py);
      }
    }
    innerHole.closePath();
    outer.holes.push(innerHole);
    return outer;
  }

  public getExtrudedGearGeometry(
    teeth: number,
    moduleM: number,
    thickness: number,
    boreR: number,
    holes = 0,
    helicalTwistRad = 0
  ): THREE.BufferGeometry {
    const key = `gear:${teeth}:${moduleM.toFixed(3)}:${thickness.toFixed(3)}:${boreR.toFixed(3)}:${holes}:${helicalTwistRad.toFixed(2)}`;
    const cached = this.gearGeoCache.get(key);
    if (cached) return cached;

    const shape = this.createInvoluteGearShape(teeth, moduleM, boreR, holes);
    const steps = Math.abs(helicalTwistRad) > 0.01 ? 5 : 1;
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      steps,
      bevelEnabled: true,
      bevelThickness: Math.min(0.014, thickness * 0.1),
      bevelSize: Math.min(0.012, moduleM * 0.2),
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.center();

    if (Math.abs(helicalTwistRad) > 0.01) {
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const frac = z / Math.max(thickness, 0.01);
        const a = frac * helicalTwistRad;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        pos.setXY(i, x * ca - y * sa, x * sa + y * ca);
      }
      geo.computeVertexNormals();
    }

    this.gearGeoCache.set(key, geo);
    this.disposables.push(geo);
    return geo;
  }

  private getInternalRingGeometry(teeth: number, moduleM: number, thickness: number): THREE.BufferGeometry {
    const key = `iring:${teeth}:${moduleM.toFixed(3)}:${thickness.toFixed(3)}`;
    const cached = this.gearGeoCache.get(key);
    if (cached) return cached;
    const shape = this.createInternalRingShape(teeth, moduleM);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: thickness,
      steps: 1,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    geo.center();
    this.gearGeoCache.set(key, geo);
    this.disposables.push(geo);
    return geo;
  }

  private addHubAndShaftStub(parent: THREE.Object3D, boreR: number, thickness: number, matHub: THREE.Material): void {
    const bossGeo = this.cachedCyl(boreR * 1.48, boreR * 1.48, thickness * 1.24, 24);
    const boss = new THREE.Mesh(bossGeo, matHub);
    boss.rotation.x = Math.PI / 2;
    boss.castShadow = true;
    parent.add(boss);

    const pinGeo = this.cachedCyl(boreR * 0.92, boreR * 0.92, thickness * 1.56, 20);
    const pin = new THREE.Mesh(pinGeo, this.getMat('hardened-steel'));
    pin.rotation.x = Math.PI / 2;
    parent.add(pin);
  }

  private cachedCyl(rt: number, rb: number, h: number, segs = 24): THREE.BufferGeometry {
    const key = `cyl:${rt.toFixed(3)}:${rb.toFixed(3)}:${h.toFixed(3)}:${segs}`;
    let g = this.gearGeoCache.get(key);
    if (!g) {
      g = new THREE.CylinderGeometry(rt, rb, h, segs);
      this.gearGeoCache.set(key, g);
      this.disposables.push(g);
    }
    return g;
  }

  private cachedBox(x: number, y: number, z: number): THREE.BufferGeometry {
    const key = `box:${x.toFixed(3)}:${y.toFixed(3)}:${z.toFixed(3)}`;
    let g = this.gearGeoCache.get(key);
    if (!g) {
      g = new THREE.BoxGeometry(x, y, z);
      this.gearGeoCache.set(key, g);
      this.disposables.push(g);
    }
    return g;
  }

  private cachedTorus(r: number, tube: number, rs = 10, ts = 36): THREE.BufferGeometry {
    const key = `tor:${r.toFixed(3)}:${tube.toFixed(3)}:${rs}:${ts}`;
    let g = this.gearGeoCache.get(key);
    if (!g) {
      g = new THREE.TorusGeometry(r, tube, rs, ts);
      this.gearGeoCache.set(key, g);
      this.disposables.push(g);
    }
    return g;
  }

  private ensurePcbLoaded(cb: (tpl: THREE.Group) => void): void {
    if (typeof window === 'undefined') return;
    if (this.pcbTemplate) {
      cb(this.pcbTemplate);
      return;
    }
    this.pcbWaiters.push(cb);
    if (this.pcbLoading) return;
    this.pcbLoading = true;
    try {
      this.gltfLoader.load(
      '/models/industrial-pcb.glb',
      (gltf) => {
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const s = 0.68 / Math.max(size.x, size.y, size.z, 0.01);
        gltf.scene.scale.multiplyScalar(s);
        gltf.scene.position.set(-center.x * s, -center.y * s, -center.z * s);
        const wrap = new THREE.Group();
        wrap.add(gltf.scene);
        this.pcbTemplate = wrap;
        this.pcbWaiters.splice(0).forEach((fn) => fn(wrap));
      },
      undefined,
      () => {
        this.pcbLoading = false;
      }
      );
    } catch {
      this.pcbLoading = false;
    }
  }

  /**
   * Builds a complete, authentic 3D Three.js Group for any of the 56 placeable mechanical catalog items.
   */
  public buildComponentMesh(def: ComponentDefinition): { group: THREE.Group; hooks: AnimHooks } {
    const root = new THREE.Group();
    const rotor = new THREE.Group();
    root.add(rotor);
    const hooks: AnimHooks = { rotor };

    const mainMat = this.getMat(def.materialPreset);
    const darkMat = this.getMat('cast-graphite');
    const steelMat = this.getMat('hardened-steel');
    const tiMat = this.getMat('brushed-titanium');
    const orangeMat = this.getMat('signal-orange');
    const blueMat = this.getMat('electric-blue');

    const pitchR = getPitchRadius(def);
    const ringRadius = Math.max(0.18, def.teeth > 0 ? pitchR + 0.04 : 0.34);

    // Subtle CAD status halo rings (Selection Orange / Snap Green / Power Flow Blue)
    const selRing = new THREE.Mesh(
      this.cachedTorus(ringRadius + 0.035, 0.011, 8, 44),
      new THREE.MeshBasicMaterial({ color: 0xff4b1f, transparent: true, opacity: 0 })
    );
    this.disposables.push(selRing.material as THREE.Material);
    selRing.position.z = -def.thickness * 0.48;
    root.add(selRing);
    hooks.selectionRing = selRing;

    const pwrRing = new THREE.Mesh(
      this.cachedTorus(ringRadius * 0.56, 0.008, 8, 36),
      new THREE.MeshBasicMaterial({ color: 0x347cf0, transparent: true, opacity: 0 })
    );
    this.disposables.push(pwrRing.material as THREE.Material);
    pwrRing.position.z = def.thickness * 0.56;
    root.add(pwrRing);
    hooks.powerRing = pwrRing;

    // =========================================================================
    // 1. MOTORS & GENERATORS (DC, AC, SERVO, INDUSTRIAL, DYNAMO, GENERATOR)
    // =========================================================================
    if (def.isMotor || def.isGenerator) {
      const bodyR = Math.max(0.22, pitchR * 0.92);
      const bodyLen = def.id === 'elec-industrial-motor' ? 0.56 : 0.44;
      const housingZ = -def.thickness * 0.5 - bodyLen * 0.5 - 0.02;

      if (def.id === 'elec-servo-motor') {
        const box = new THREE.Mesh(this.cachedBox(bodyR * 1.75, bodyR * 1.75, bodyLen), darkMat);
        box.position.z = housingZ;
        box.castShadow = true;
        root.add(box);
        const flange = new THREE.Mesh(this.cachedBox(bodyR * 1.9, bodyR * 1.9, 0.04), tiMat);
        flange.position.z = -def.thickness * 0.55;
        root.add(flange);
      } else {
        const stator = new THREE.Mesh(this.cachedCyl(bodyR, bodyR, bodyLen, 28), def.isGenerator ? steelMat : darkMat);
        stator.rotation.x = Math.PI / 2;
        stator.position.z = housingZ;
        stator.castShadow = true;
        root.add(stator);

        // Cooling fins around AC / Industrial / Generator stators
        const finCount = 10;
        for (let f = 0; f < finCount; f++) {
          const fa = (f / finCount) * Math.PI * 2;
          const fin = new THREE.Mesh(this.cachedBox(0.022, bodyR * 0.3, bodyLen * 0.82), mainMat);
          fin.position.set(Math.cos(fa) * bodyR, Math.sin(fa) * bodyR, housingZ);
          fin.rotation.z = fa - Math.PI / 2;
          root.add(fin);
        }

        // Top electrical terminal junction box + mounting feet
        const jbox = new THREE.Mesh(this.cachedBox(bodyR * 0.72, 0.09, bodyLen * 0.42), mainMat);
        jbox.position.set(0, bodyR + 0.035, housingZ);
        root.add(jbox);

        const foot = new THREE.Mesh(this.cachedBox(bodyR * 2.1, 0.045, bodyLen * 0.78), darkMat);
        foot.position.set(0, -bodyR - 0.01, housingZ);
        root.add(foot);
      }

      // Exposed copper coil rotor on Dynamos & Generators
      if (def.isGenerator) {
        const coil = new THREE.Mesh(
          this.cachedCyl(bodyR * 0.68, bodyR * 0.68, 0.12, 20),
          this.getMat('copper-winding')
        );
        coil.rotation.x = Math.PI / 2;
        coil.position.z = -def.thickness * 0.36;
        rotor.add(coil);
      }

      // Front drive gear on rotor shaft
      const gearMesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, def.thickness * 0.68, def.boreRadius, def.teeth >= 20 ? 5 : 0),
        mainMat
      );
      gearMesh.castShadow = true;
      gearMesh.receiveShadow = true;
      rotor.add(gearMesh);
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness * 0.75, darkMat);
      return { group: root, hooks };
    }

    // =========================================================================
    // 2. 4-STROKE ENGINE COMPONENTS
    // =========================================================================
    if (def.category === 'engine') {
      if (def.id === 'eng-gas-piston' || def.id === 'eng-block' || def.id === 'eng-cylinder' || def.id === 'eng-combustion-chamber') {
        const twin = def.id === 'eng-block';
        const crankGear = new THREE.Mesh(
          this.getExtrudedGearGeometry(def.teeth, def.moduleM, 0.13, def.boreRadius, 4),
          steelMat
        );
        crankGear.castShadow = true;
        rotor.add(crankGear);

        const crankR = pitchR * 0.52;
        const rodL = 0.54;
        hooks.crankRadius = crankR;
        hooks.rodLength = rodL;

        // Crankpin eccentric throw
        const crankPin = new THREE.Mesh(this.cachedCyl(0.032, 0.032, 0.18, 14), orangeMat);
        crankPin.rotation.x = Math.PI / 2;
        crankPin.position.set(0, crankR, 0.05);
        rotor.add(crankPin);

        const buildCylinderStack = (xOff: number, isSecond: boolean) => {
          const cylY = rodL + 0.14;
          // Cutaway glass & finned aluminum cylinder sleeve
          const sleeve = new THREE.Mesh(this.cachedCyl(0.18, 0.18, 0.44, 24), this.getMat('glass-cutaway'));
          sleeve.position.set(xOff, cylY, 0.04);
          root.add(sleeve);

          for (let f = 0; f < 5; f++) {
            const finRing = new THREE.Mesh(this.cachedTorus(0.19, 0.014, 8, 28), darkMat);
            finRing.rotation.x = Math.PI / 2;
            finRing.position.set(xOff, cylY - 0.14 + f * 0.07, 0.04);
            root.add(finRing);
          }

          // Cylinder head cap + combustion glow chamber + spark plug
          const headCap = new THREE.Mesh(this.cachedBox(0.4, 0.08, 0.28), tiMat);
          headCap.position.set(xOff, cylY + 0.25, 0.04);
          root.add(headCap);

          if (!isSecond) {
            const glowMat = new THREE.MeshStandardMaterial({
              color: 0xff4b1f,
              emissive: new THREE.Color(0xff4b1f),
              emissiveIntensity: 0.05,
              transparent: true,
              opacity: 0.45,
            });
            this.disposables.push(glowMat);
            const chamber = new THREE.Mesh(this.cachedCyl(0.155, 0.155, 0.09, 20), glowMat);
            chamber.position.set(xOff, cylY + 0.16, 0.04);
            root.add(chamber);
            hooks.chamberGlowMat = glowMat;

            // Mini overhead intake & exhaust poppet valves
            const vIn = new THREE.Mesh(this.cachedCyl(0.036, 0.012, 0.13, 14), blueMat);
            vIn.position.set(xOff - 0.07, cylY + 0.24, 0.04);
            root.add(vIn);
            hooks.intakeValve = vIn;

            const vEx = new THREE.Mesh(this.cachedCyl(0.036, 0.012, 0.13, 14), orangeMat);
            vEx.position.set(xOff + 0.07, cylY + 0.24, 0.04);
            root.add(vEx);
            hooks.exhaustValve = vEx;
          }

          // Reciprocating Piston Crown + Compression Rings
          const pistonGroup = new THREE.Group();
          const crown = new THREE.Mesh(this.cachedCyl(0.155, 0.155, 0.14, 24), tiMat);
          crown.castShadow = true;
          const ring1 = new THREE.Mesh(this.cachedTorus(0.158, 0.008, 6, 24), orangeMat);
          ring1.rotation.x = Math.PI / 2;
          ring1.position.y = 0.038;
          pistonGroup.add(crown, ring1);
          pistonGroup.position.set(xOff, rodL + crankR, 0.04);
          root.add(pistonGroup);

          // Articulating I-Beam Connecting Rod pivoted at wrist pin
          const rodPivot = new THREE.Group();
          const rodBeam = new THREE.Mesh(this.cachedBox(0.046, rodL, 0.042), steelMat);
          rodBeam.position.y = -rodL * 0.5;
          rodPivot.add(rodBeam);
          rodPivot.position.set(xOff, rodL + crankR, 0.04);
          root.add(rodPivot);

          if (!isSecond) {
            hooks.pistonHead = pistonGroup;
            hooks.conRod = rodPivot;
          } else {
            hooks.pistonHead2 = pistonGroup;
            hooks.conRod2 = rodPivot;
          }
        };

        if (twin) {
          buildCylinderStack(-0.18, false);
          buildCylinderStack(0.18, true);
        } else {
          buildCylinderStack(0, false);
        }
        return { group: root, hooks };
      }

      if (def.id === 'eng-turbocharger') {
        // Centrifugal snail volute + 12-blade spinning titanium compressor impeller + rear 10T drive pinion
        const rearGear = new THREE.Mesh(
          this.getExtrudedGearGeometry(def.teeth, def.moduleM, 0.11, def.boreRadius),
          steelMat
        );
        rearGear.position.z = -0.08;
        rotor.add(rearGear);

        const volute = new THREE.Mesh(this.cachedTorus(0.24, 0.085, 14, 32), this.getMat('aluminum-alloy'));
        volute.castShadow = true;
        root.add(volute);

        const discharge = new THREE.Mesh(this.cachedCyl(0.072, 0.072, 0.28, 16), this.getMat('aluminum-alloy'));
        discharge.position.set(0.24, 0.16, 0);
        root.add(discharge);

        const impeller = new THREE.Group();
        const nose = new THREE.Mesh(this.cachedCyl(0.015, 0.07, 0.12, 16), tiMat);
        nose.rotation.x = Math.PI / 2;
        nose.position.z = 0.05;
        impeller.add(nose);
        for (let b = 0; b < 12; b++) {
          const ba = (b / 12) * Math.PI * 2;
          const blade = new THREE.Mesh(this.cachedBox(0.17, 0.014, 0.07), blueMat);
          blade.position.set(Math.cos(ba) * 0.09, Math.sin(ba) * 0.09, 0.03);
          blade.rotation.z = ba + 0.35;
          blade.rotation.y = 0.4;
          impeller.add(blade);
        }
        rotor.add(impeller);
        return { group: root, hooks };
      }

      if (def.id === 'eng-camshaft') {
        const gear = new THREE.Mesh(
          this.getExtrudedGearGeometry(def.teeth, def.moduleM, 0.12, def.boreRadius, 4),
          steelMat
        );
        rotor.add(gear);
        const camShaft = new THREE.Mesh(this.cachedCyl(0.055, 0.055, 0.46, 18), steelMat);
        camShaft.rotation.x = Math.PI / 2;
        camShaft.position.z = -0.18;
        rotor.add(camShaft);

        for (let l = 0; l < 2; l++) {
          const lobe = new THREE.Mesh(this.cachedBox(0.15, 0.24, 0.065), orangeMat);
          lobe.position.set(0, l === 0 ? 0.055 : -0.055, -0.12 - l * 0.16);
          lobe.rotation.z = l * (Math.PI * 0.5);
          rotor.add(lobe);
        }
        return { group: root, hooks };
      }

      if (def.id === 'eng-valves') {
        const gear = new THREE.Mesh(
          this.getExtrudedGearGeometry(def.teeth, def.moduleM, 0.11, def.boreRadius),
          steelMat
        );
        rotor.add(gear);

        const guide = new THREE.Mesh(this.cachedBox(0.42, 0.09, 0.18), darkMat);
        guide.position.y = 0.26;
        root.add(guide);

        const makeValve = (vx: number, mat: THREE.Material) => {
          const vg = new THREE.Group();
          const stem = new THREE.Mesh(this.cachedCyl(0.018, 0.018, 0.28, 12), tiMat);
          const head = new THREE.Mesh(this.cachedCyl(0.075, 0.022, 0.04, 18), mat);
          head.position.y = -0.14;
          const spring = new THREE.Mesh(this.cachedTorus(0.042, 0.01, 8, 20), steelMat);
          spring.rotation.x = Math.PI / 2;
          spring.position.y = 0.05;
          vg.add(stem, head, spring);
          vg.position.set(vx, 0.26, 0.04);
          root.add(vg);
          return vg;
        };
        hooks.intakeValve = makeValve(-0.11, blueMat);
        hooks.exhaustValve = makeValve(0.11, orangeMat);
        return { group: root, hooks };
      }

      if (def.id === 'eng-exhaust-pipe') {
        const flange = new THREE.Mesh(this.cachedBox(0.44, 0.14, 0.04), steelMat);
        root.add(flange);
        const runner1 = new THREE.Mesh(this.cachedTorus(0.18, 0.045, 12, 24), this.getMat('phosphor-bronze'));
        runner1.position.set(-0.08, 0.14, 0.06);
        const runner2 = new THREE.Mesh(this.cachedTorus(0.18, 0.045, 12, 24), this.getMat('phosphor-bronze'));
        runner2.position.set(0.08, 0.14, 0.06);
        root.add(runner1, runner2);
        return { group: root, hooks };
      }
    }

    // =========================================================================
    // 3. SPECIALIZED GEARS (COMPOUND, BEVEL, WORM, INTERNAL RING, PLANETARY, RACK, HELICAL)
    // =========================================================================
    if (def.gearStyle === 'compound' && def.innerTeeth) {
      const outerMesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, def.thickness * 0.48, def.boreRadius, 6),
        def.id === 'tx-gearbox' ? steelMat : tiMat
      );
      outerMesh.position.z = -def.thickness * 0.24;
      outerMesh.castShadow = true;

      const innerMesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.innerTeeth, def.moduleM, def.thickness * 0.52, def.boreRadius, 0),
        mainMat
      );
      innerMesh.position.z = def.thickness * 0.26;
      innerMesh.castShadow = true;

      rotor.add(outerMesh, innerMesh);
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness, darkMat);

      if (def.id === 'tx-gearbox') {
        const frame = new THREE.Mesh(this.cachedBox(pitchR * 2.15, pitchR * 2.15, 0.06), darkMat);
        frame.position.z = -def.thickness * 0.54;
        root.add(frame);
      }
      return { group: root, hooks };
    }

    if (def.gearStyle === 'bevel') {
      // Conical 45-degree bevel crown + tapered bevel teeth
      const cone = new THREE.Mesh(
        this.cachedCyl(pitchR * 0.68, pitchR * 1.04, def.thickness * 0.85, Math.max(24, def.teeth * 2)),
        mainMat
      );
      cone.rotation.x = Math.PI / 2;
      cone.castShadow = true;
      rotor.add(cone);

      const step = (Math.PI * 2) / def.teeth;
      for (let i = 0; i < def.teeth; i++) {
        const a = i * step;
        const tooth = new THREE.Mesh(
          this.cachedBox(def.moduleM * 1.4, def.moduleM * 0.65, def.thickness * 0.78),
          mainMat
        );
        const rMid = pitchR * 0.88;
        tooth.position.set(Math.cos(a) * rMid, Math.sin(a) * rMid, 0.01);
        tooth.rotation.z = a;
        tooth.rotation.y = -0.52;
        rotor.add(tooth);
      }
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness, darkMat);
      return { group: root, hooks };
    }

    if (def.gearStyle === 'worm') {
      // Horizontal lead screw shaft + continuous helical thread turns
      const wormAxis = new THREE.Group();
      const core = new THREE.Mesh(this.cachedCyl(0.11, 0.11, 0.72, 24), steelMat);
      core.rotation.z = Math.PI / 2;
      core.castShadow = true;
      wormAxis.add(core);

      const turns = 7;
      const segsPerTurn = 14;
      const total = turns * segsPerTurn;
      for (let s = 0; s < total; s++) {
        const frac = s / total;
        const ang = frac * turns * Math.PI * 2;
        const x = (frac - 0.5) * 0.56;
        const threadSeg = new THREE.Mesh(this.cachedBox(0.028, 0.065, 0.04), this.getMat('phosphor-bronze'));
        threadSeg.position.set(x, Math.cos(ang) * 0.135, Math.sin(ang) * 0.135);
        threadSeg.rotation.x = ang;
        wormAxis.add(threadSeg);
      }
      // Rotate rotor around local X for worm screw spin; map spinAngle onto secondary hook!
      root.remove(rotor);
      root.add(wormAxis);
      hooks.secondaryRotor = wormAxis;
      hooks.rotor = undefined;
      return { group: root, hooks };
    }

    if (def.gearStyle === 'internal-ring') {
      const ringMesh = new THREE.Mesh(
        this.getInternalRingGeometry(def.teeth, def.moduleM, def.thickness),
        mainMat
      );
      ringMesh.castShadow = true;
      rotor.add(ringMesh);
      return { group: root, hooks };
    }

    if (def.gearStyle === 'planetary') {
      // Fixed/Outer 36T Internal Ring + Central 12T Sun (rotor) + 3 Orbiting 12T Planets on Carrier!
      const outerRing = new THREE.Mesh(
        this.getInternalRingGeometry(36, def.moduleM, def.thickness * 0.72),
        darkMat
      );
      outerRing.castShadow = true;
      root.add(outerRing);

      const sunMesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(12, def.moduleM, def.thickness * 0.85, 0.065, 0),
        orangeMat
      );
      rotor.add(sunMesh);
      this.addHubAndShaftStub(rotor, 0.065, def.thickness, darkMat);

      const carrier = new THREE.Group();
      const orbitR = ((12 + 12) * def.moduleM) / 2; // Sun pitchR + Planet pitchR
      const carrierRing = new THREE.Mesh(this.cachedTorus(orbitR, 0.022, 8, 36), tiMat);
      carrierRing.position.z = def.thickness * 0.44;
      carrier.add(carrierRing);

      const planets: THREE.Object3D[] = [];
      const planetGeo = this.getExtrudedGearGeometry(12, def.moduleM, def.thickness * 0.76, 0.05, 0);
      for (let p = 0; p < 3; p++) {
        const pa = (p / 3) * Math.PI * 2;
        const pPivot = new THREE.Group();
        pPivot.position.set(Math.cos(pa) * orbitR, Math.sin(pa) * orbitR, 0);
        const pMesh = new THREE.Mesh(planetGeo, blueMat);
        pPivot.add(pMesh);
        const pin = new THREE.Mesh(this.cachedCyl(0.042, 0.042, def.thickness * 1.05, 14), steelMat);
        pin.rotation.x = Math.PI / 2;
        pPivot.add(pin);
        carrier.add(pPivot);
        planets.push(pMesh);
      }
      root.add(carrier);
      hooks.planetCarrier = carrier;
      hooks.planetGears = planets;
      return { group: root, hooks };
    }

    if (def.gearStyle === 'rack-pinion') {
      // 12T Pinion on rotor + sliding linear toothed rack bar directly underneath at y = -(pitchR + 0.06)
      const pinion = new THREE.Mesh(
        this.getExtrudedGearGeometry(12, def.moduleM, def.thickness * 0.78, def.boreRadius, 0),
        orangeMat
      );
      pinion.castShadow = true;
      rotor.add(pinion);
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness * 0.85, darkMat);

      const guideRail = new THREE.Mesh(this.cachedBox(1.56, 0.055, def.thickness * 1.05), darkMat);
      guideRail.position.set(0, -pitchR - 0.135, 0);
      root.add(guideRail);

      const rackGroup = new THREE.Group();
      const bar = new THREE.Mesh(this.cachedBox(1.32, 0.09, def.thickness * 0.76), tiMat);
      bar.position.y = -pitchR - 0.075;
      rackGroup.add(bar);

      const pitchLin = Math.PI * def.moduleM;
      const toothCount = 7;
      for (let k = -toothCount; k <= toothCount; k++) {
        const tMesh = new THREE.Mesh(
          this.cachedBox(def.moduleM * 1.15, def.moduleM * 1.5, def.thickness * 0.74),
          tiMat
        );
        tMesh.position.set(k * pitchLin, -pitchR - 0.012, 0);
        rackGroup.add(tMesh);
      }
      root.add(rackGroup);
      hooks.rackBar = rackGroup;
      return { group: root, hooks };
    }

    if (def.gearStyle === 'helical') {
      const mesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, def.thickness, def.boreRadius, 4, 0.24),
        mainMat
      );
      mesh.castShadow = true;
      rotor.add(mesh);
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness, darkMat);
      return { group: root, hooks };
    }

    if (def.gearStyle === 'double-helical') {
      const halfT = def.thickness * 0.48;
      const front = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, halfT, def.boreRadius, 5, 0.22),
        mainMat
      );
      front.position.z = halfT * 0.51;
      const back = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, halfT, def.boreRadius, 5, -0.22),
        mainMat
      );
      back.position.z = -halfT * 0.51;
      front.castShadow = true;
      back.castShadow = true;
      rotor.add(front, back);
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness, darkMat);
      return { group: root, hooks };
    }

    // =========================================================================
    // 4. PULLEYS, FLYWHEEL, CLUTCH, COUPLINGS
    // =========================================================================
    if (def.id === 'tx-drive-pulley' || def.id === 'tx-idler-pulley' || def.id === 'tx-flywheel') {
      const r = pitchR;
      const core = new THREE.Mesh(this.cachedCyl(r * 0.86, r * 0.86, def.thickness * 0.86, 36), mainMat);
      core.rotation.x = Math.PI / 2;
      core.castShadow = true;
      const fl1 = new THREE.Mesh(this.cachedCyl(r * 1.03, r * 1.03, 0.025, 36), tiMat);
      fl1.rotation.x = Math.PI / 2;
      fl1.position.z = def.thickness * 0.44;
      const fl2 = fl1.clone();
      fl2.position.z = -def.thickness * 0.44;
      rotor.add(core, fl1, fl2);

      if (def.id === 'tx-flywheel') {
        const heavyRim = new THREE.Mesh(this.cachedTorus(r * 0.94, 0.072, 14, 40), darkMat);
        rotor.add(heavyRim);
        for (let s = 0; s < 4; s++) {
          const spoke = new THREE.Mesh(this.cachedBox(r * 1.75, 0.06, 0.06), steelMat);
          spoke.rotation.z = (s / 4) * Math.PI;
          rotor.add(spoke);
        }
      }
      this.addHubAndShaftStub(rotor, def.boreRadius || 0.065, def.thickness, darkMat);
      return { group: root, hooks };
    }

    if (def.id === 'tx-clutch') {
      const baseGear = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, def.thickness * 0.55, def.boreRadius, 4),
        steelMat
      );
      baseGear.position.z = -def.thickness * 0.18;
      rotor.add(baseGear);

      const collar = new THREE.Group();
      const disc = new THREE.Mesh(this.cachedCyl(pitchR * 0.72, pitchR * 0.72, 0.08, 24), orangeMat);
      disc.rotation.x = Math.PI / 2;
      collar.add(disc);
      for (let d = 0; d < 4; d++) {
        const da = (d / 4) * Math.PI * 2;
        const dog = new THREE.Mesh(this.cachedBox(0.07, 0.07, 0.06), tiMat);
        dog.position.set(Math.cos(da) * pitchR * 0.48, Math.sin(da) * pitchR * 0.48, -0.04);
        collar.add(dog);
      }
      collar.position.z = 0.06;
      rotor.add(collar);
      hooks.clutchCollar = collar;
      this.addHubAndShaftStub(rotor, def.boreRadius, def.thickness, darkMat);
      return { group: root, hooks };
    }

    // =========================================================================
    // 5. STANDARD SPUR / PINION / BULL / SPROCKET GEARS
    // =========================================================================
    if (def.teeth > 0 && (def.category === 'gears' || def.id === 'tx-sprocket-18' || def.id === 'eng-crankshaft' || def.id === 'eng-conrod')) {
      const holes = def.teeth >= 24 ? 6 : def.teeth >= 20 ? 5 : 0;
      const gMesh = new THREE.Mesh(
        this.getExtrudedGearGeometry(def.teeth, def.moduleM, def.thickness, def.boreRadius, holes),
        mainMat
      );
      gMesh.castShadow = true;
      gMesh.receiveShadow = true;
      rotor.add(gMesh);
      this.addHubAndShaftStub(rotor, def.boreRadius || 0.06, def.thickness, darkMat);

      if (def.id === 'eng-crankshaft') {
        const web = new THREE.Mesh(this.cachedBox(pitchR * 1.1, pitchR * 1.6, 0.07), darkMat);
        web.position.set(0, -pitchR * 0.25, 0.11);
        rotor.add(web);
      }
      return { group: root, hooks };
    }

    // =========================================================================
    // 6. ELECTRICAL MODULES (BATTERY, PHOTOGRAMMETRY PCB, PSU, VFD CONTROLLER)
    // =========================================================================
    if (def.id === 'elec-control-module') {
      const tray = new THREE.Mesh(this.cachedBox(0.76, 0.56, 0.05), darkMat);
      tray.position.z = -0.04;
      tray.castShadow = true;
      root.add(tray);

      // Progressive GLB injection from authentic Poly Haven CC0 photogrammetry PCB
      this.ensurePcbLoaded((tpl) => {
        const clone = tpl.clone(true);
        clone.rotation.x = Math.PI / 2;
        clone.position.z = 0.02;
        root.add(clone);
      });
      return { group: root, hooks };
    }

    if (def.category === 'electrical') {
      const casing = new THREE.Mesh(this.cachedBox(0.66, 0.46, 0.24), mainMat);
      casing.castShadow = true;
      root.add(casing);
      const bezel = new THREE.Mesh(this.cachedBox(0.54, 0.12, 0.02), darkMat);
      bezel.position.set(0, 0.08, 0.125);
      root.add(bezel);
      const bar = new THREE.Mesh(this.cachedBox(0.46, 0.05, 0.024), blueMat);
      bar.position.set(0, 0.08, 0.128);
      root.add(bar);
      hooks.chargeBar = bar;

      // Copper busbar terminals
      const tPos = new THREE.Mesh(this.cachedCyl(0.032, 0.032, 0.09, 14), orangeMat);
      tPos.position.set(-0.2, 0.26, 0);
      const tNeg = new THREE.Mesh(this.cachedCyl(0.032, 0.032, 0.09, 14), blueMat);
      tNeg.position.set(0.2, 0.26, 0);
      root.add(tPos, tNeg);
      return { group: root, hooks };
    }

    // =========================================================================
    // 7. SUPPORTING HARDWARE (SHAFT, BALL BEARING, COUPLINGS, PLATES, BRACKETS, BOLTS)
    // =========================================================================
    if (def.id === 'sup-bearing') {
      // Cast pillow-block housing + stationary outer race + spinning inner race & 8 chrome steel balls!
      const block = new THREE.Mesh(this.cachedBox(0.68, 0.14, 0.18), darkMat);
      block.position.y = -0.24;
      block.castShadow = true;
      const arch = new THREE.Mesh(this.cachedTorus(0.24, 0.055, 12, 32), darkMat);
      root.add(block, arch);

      const innerRace = new THREE.Mesh(this.cachedTorus(0.11, 0.028, 10, 24), steelMat);
      rotor.add(innerRace);
      const ballMat = this.getMat('chrome-ball');
      const ballGeo = new THREE.SphereGeometry(0.033, 12, 12);
      this.disposables.push(ballGeo);
      for (let b = 0; b < 8; b++) {
        const ba = (b / 8) * Math.PI * 2;
        const ball = new THREE.Mesh(ballGeo, ballMat);
        ball.position.set(Math.cos(ba) * 0.175, Math.sin(ba) * 0.175, 0);
        rotor.add(ball);
      }
      return { group: root, hooks };
    }

    if (def.id === 'sup-shaft' || def.id === 'sup-spacer' || def.id === 'sup-bushing') {
      const rad = def.id === 'sup-shaft' ? 0.072 : 0.125;
      const cyl = new THREE.Mesh(this.cachedCyl(rad, rad, def.thickness * 1.7, 24), mainMat);
      cyl.rotation.x = Math.PI / 2;
      cyl.castShadow = true;
      const keySpline = new THREE.Mesh(this.cachedBox(0.028, 0.032, def.thickness * 1.65), orangeMat);
      keySpline.position.y = rad;
      rotor.add(cyl, keySpline);
      return { group: root, hooks };
    }

    if (def.id === 'tx-flex-coupling' || def.id === 'sup-coupling') {
      const h1 = new THREE.Mesh(this.cachedCyl(0.16, 0.16, 0.11, 24), mainMat);
      h1.rotation.x = Math.PI / 2;
      h1.position.z = -0.09;
      const h2 = h1.clone();
      h2.position.z = 0.09;
      const spider = new THREE.Mesh(
        this.cachedCyl(0.165, 0.165, 0.065, 6),
        def.id === 'tx-flex-coupling' ? orangeMat : steelMat
      );
      spider.rotation.x = Math.PI / 2;
      rotor.add(h1, h2, spider);
      return { group: root, hooks };
    }

    if (def.id === 'sup-bolt' || def.id === 'sup-nut' || def.id === 'sup-washer') {
      const hexR = def.id === 'sup-washer' ? 0.17 : 0.14;
      const head = new THREE.Mesh(
        this.cachedCyl(hexR, hexR, def.thickness, def.id === 'sup-washer' ? 28 : 6),
        mainMat
      );
      head.rotation.x = Math.PI / 2;
      head.castShadow = true;
      rotor.add(head);
      if (def.id === 'sup-bolt') {
        const shank = new THREE.Mesh(this.cachedCyl(0.068, 0.068, 0.34, 18), steelMat);
        shank.rotation.x = Math.PI / 2;
        shank.position.z = -0.2;
        rotor.add(shank);
      }
      return { group: root, hooks };
    }

    if (def.id === 'sup-bracket') {
      const base = new THREE.Mesh(this.cachedBox(0.56, 0.07, 0.34), mainMat);
      base.position.y = -0.22;
      const wall = new THREE.Mesh(this.cachedBox(0.07, 0.52, 0.34), mainMat);
      wall.position.set(-0.245, 0.02, 0);
      const gusset = new THREE.Mesh(this.cachedBox(0.28, 0.28, 0.045), darkMat);
      gusset.position.set(-0.1, -0.08, 0);
      gusset.rotation.z = Math.PI / 4;
      root.add(base, wall, gusset);
      return { group: root, hooks };
    }

    if (def.id === 'sup-support-frame' || def.id === 'sup-gearbox-housing') {
      const w = 1.15;
      const h = 0.78;
      const d = def.thickness;
      const postL = new THREE.Mesh(this.cachedBox(0.09, h, d), mainMat);
      postL.position.x = -w * 0.5;
      const postR = postL.clone();
      postR.position.x = w * 0.5;
      const topBeam = new THREE.Mesh(this.cachedBox(w + 0.09, 0.09, d), mainMat);
      topBeam.position.y = h * 0.5;
      const botBeam = topBeam.clone();
      botBeam.position.y = -h * 0.5;
      root.add(postL, postR, topBeam, botBeam);
      return { group: root, hooks };
    }

    // Default machined T-slot mounting plate
    const plate = new THREE.Mesh(this.cachedBox(1.18, 0.78, def.thickness), darkMat);
    plate.position.z = -0.14;
    plate.receiveShadow = true;
    root.add(plate);
    for (const sy of [-0.22, 0, 0.22]) {
      const slot = new THREE.Mesh(this.cachedBox(1.06, 0.035, def.thickness + 0.01), tiMat);
      slot.position.set(0, sy, -0.14);
      root.add(slot);
    }
    return { group: root, hooks };
  }

  /**
   * Builds or updates a 3D Belt or Roller Chain loop between two 3D points (x1,y1,z1) and (x2,y2,z2)
   * with animated chevrons / metallic roller chain links advancing along the exact perimeter!
   */
  public buildBeltOrChainGroup(
    p1: THREE.Vector3,
    r1: number,
    p2: THREE.Vector3,
    r2: number,
    kind: LinkKind,
    crossed: boolean,
    travelPhase: number,
    powered: boolean
  ): THREE.Group {
    const group = new THREE.Group();
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.05) return group;

    const zMid = (p1.z + p2.z) * 0.5;
    const baseAng = Math.atan2(dy, dx);
    const bandWidth = kind === 'flat-belt' ? 0.11 : kind === 'timing-belt' ? 0.085 : 0.062;
    const bandThick = kind === 'chain' ? 0.022 : 0.026;

    // Sample closed loop path around both pulleys/sprockets
    const pts: THREE.Vector2[] = [];
    if (!crossed && dist > Math.abs(r1 - r2) + 0.02) {
      const alpha = Math.acos(Math.max(-0.98, Math.min(0.98, (r1 - r2) / dist)));
      const arcSegs = 14;
      // Arc around pulley 1 from (baseAng + alpha) through (baseAng + 2π - alpha)
      for (let i = 0; i <= arcSegs; i++) {
        const a = baseAng + alpha + (i / arcSegs) * (Math.PI * 2 - 2 * alpha);
        pts.push(new THREE.Vector2(p1.x + Math.cos(a) * r1, p1.y + Math.sin(a) * r1));
      }
      // Arc around pulley 2 from (baseAng - alpha) through (baseAng + alpha)
      for (let i = 0; i <= arcSegs; i++) {
        const a = baseAng - alpha + (i / arcSegs) * (2 * alpha);
        pts.push(new THREE.Vector2(p2.x + Math.cos(a) * r2, p2.y + Math.sin(a) * r2));
      }
    } else {
      // Crossed figure-8 belt path!
      const sumR = Math.min(dist * 0.92, r1 + r2);
      const beta = Math.acos(Math.max(-0.98, Math.min(0.98, sumR / dist)));
      const arcSegs = 14;
      for (let i = 0; i <= arcSegs; i++) {
        const a = baseAng + beta + (i / arcSegs) * (Math.PI * 2 - 2 * beta);
        pts.push(new THREE.Vector2(p1.x + Math.cos(a) * r1, p1.y + Math.sin(a) * r1));
      }
      for (let i = 0; i <= arcSegs; i++) {
        const a = baseAng + Math.PI + beta - (i / arcSegs) * (Math.PI * 2 - 2 * beta);
        pts.push(new THREE.Vector2(p2.x + Math.cos(a) * r2, p2.y + Math.sin(a) * r2));
      }
    }

    if (pts.length < 4) return group;

    // Close loop and compute cumulative arc-length table for animated teeth / chain rollers
    pts.push(pts[0].clone());
    const cumLen: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      cumLen.push(cumLen[i - 1] + pts[i].distanceTo(pts[i - 1]));
    }
    const totalPerim = cumLen[cumLen.length - 1];
    if (totalPerim < 0.1) return group;

    const bandMat =
      kind === 'chain'
        ? this.getMat('hardened-steel')
        : kind === 'flat-belt'
          ? this.getMat('phosphor-bronze')
          : this.getMat('dark-rubber');

    // Build continuous 3D ribbon segments along loop
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const segLen = a.distanceTo(b);
      if (segLen < 1e-4) continue;
      const seg = new THREE.Mesh(this.cachedBox(segLen + 0.008, bandThick, bandWidth), bandMat);
      seg.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, zMid);
      seg.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      group.add(seg);
    }

    // Animated moving markers: chain rollers / synchronous belt teeth!
    const pitchSpacing = kind === 'chain' ? 0.085 : 0.12;
    const markerCount = Math.min(64, Math.max(8, Math.floor(totalPerim / pitchSpacing)));
    const markerGeo =
      kind === 'chain'
        ? this.cachedCyl(0.022, 0.022, bandWidth * 1.18, 10)
        : this.cachedBox(0.028, bandThick * 1.45, bandWidth * 0.92);
    const markerMat = powered
      ? kind === 'chain'
        ? this.getMat('brushed-titanium')
        : this.getMat('signal-orange')
      : this.getMat('hardened-steel');

    const inst = new THREE.InstancedMesh(markerGeo, markerMat, markerCount);
    const dummy = new THREE.Object3D();
    const wrappedOffset = ((travelPhase % totalPerim) + totalPerim) % totalPerim;

    for (let m = 0; m < markerCount; m++) {
      const s = ((m / markerCount) * totalPerim + wrappedOffset) % totalPerim;
      // Binary/linear lookup along cumLen
      let segIdx = 0;
      while (segIdx < cumLen.length - 2 && cumLen[segIdx + 1] < s) segIdx++;
      const l0 = cumLen[segIdx];
      const l1 = cumLen[segIdx + 1];
      const t = (s - l0) / Math.max(1e-5, l1 - l0);
      const pa = pts[segIdx];
      const pb = pts[segIdx + 1];
      const mx = pa.x + (pb.x - pa.x) * t;
      const my = pa.y + (pb.y - pa.y) * t;
      const tang = Math.atan2(pb.y - pa.y, pb.x - pa.x);

      dummy.position.set(mx, my, zMid);
      if (kind === 'chain') {
        dummy.rotation.set(Math.PI / 2, 0, 0);
      } else {
        dummy.rotation.set(0, 0, tang);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(m, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    return group;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.gearGeoCache.clear();
    this.materials.clear();
  }
}
