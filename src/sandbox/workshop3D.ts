import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';

import { getDefinition, getPitchRadius } from './catalog';
import { AnimHooks, MechanicalGeometryFactory } from './geometryFactory';
import { compute3DSnap, SnapCandidate } from './simulationEngine';
import type {
  LinkKind,
  MeshContact,
  PlacedComponent,
  SimulationTelemetry,
  TransmissionLink,
} from './types';

export type ManipulationTool = 'select' | 'translate' | 'rotate' | 'link';

export interface WorkshopCallbacks {
  onUserGesture: () => void;
  onSelectPart: (uid: string | null) => void;
  onRemovePart: (uid: string) => void;
  onPlaceNewPart: (defId: string, pos: { x: number; y: number; z: number }, rotY: number, snapped: boolean) => void;
  onPartMovedBegin: () => void;
  onPartMovedEnd: (uid: string, snapped: boolean) => void;
  onLinkPairClicked: (fromUid: string, toUid: string, kind: LinkKind) => void;
  onSparkBurst?: () => void;
  onInvalidAction: (reason: string) => void;
  onStatusHint: (msg: string) => void;
}

interface SparkParticle {
  alive: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

interface RenderedNode {
  uid: string;
  defId: string;
  group: THREE.Group;
  hooks: AnimHooks;
}

export class MechanicalWorkshop3D {
  private canvas: HTMLCanvasElement;
  private viewportEl: HTMLElement;
  private callbacks: WorkshopCallbacks;
  public factory = new MechanicalGeometryFactory();

  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private perspCam: THREE.PerspectiveCamera;
  private orthoCam: THREE.OrthographicCamera;
  private activeCam: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private isOrtho = false;

  private orbit!: OrbitControls;
  private gizmo!: TransformControls;
  private gizmoHelper!: THREE.Object3D;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private partsGroup = new THREE.Group();
  private linksGroup = new THREE.Group();
  private explodedGuidesGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private snapIndicatorRing: THREE.Mesh;

  // Pooled 3D Spark Particle System (high-RPM friction, gear jam grind & dynamo plasma arcs)
  private readonly MAX_SPARKS = 180;
  private sparks: SparkParticle[] = [];
  private sparkPositions: Float32Array;
  private sparkColors: Float32Array;
  private sparkGeo!: THREE.BufferGeometry;
  private sparkPoints!: THREE.Points;
  private sparkSoundCooldown = 0;

  private renderedNodes = new Map<string, RenderedNode>();
  private hoveredUid: string | null = null;
  public selectedUid: string | null = null;
  public currentTool: ManipulationTool = 'select';
  public pendingLinkKind: LinkKind = 'timing-belt';
  public pendingLinkFromUid: string | null = null;
  public placingDefId: string | null = null;
  public placingRotY = 0;
  public explodeAmount = 0;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private workPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

  // Direct raycast drag state
  private draggingUid: string | null = null;
  private dragStartRecorded = false;
  private dragOffset = new THREE.Vector3();
  private lastSnapState: SnapCandidate | null = null;

  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;
  public isVisible = true;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, viewportEl: HTMLElement, callbacks: WorkshopCallbacks) {
    this.canvas = canvas;
    this.viewportEl = viewportEl;
    this.callbacks = callbacks;

    this.perspCam = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 80);
    this.perspCam.position.set(0, 1.48, 6.25);

    this.orthoCam = new THREE.OrthographicCamera(-4, 4, 2.25, -2.25, 0.1, 80);
    this.orthoCam.position.copy(this.perspCam.position);
    this.activeCam = this.perspCam;

    this.sparkPositions = new Float32Array(this.MAX_SPARKS * 3);
    this.sparkColors = new Float32Array(this.MAX_SPARKS * 3);
    for (let i = 0; i < this.MAX_SPARKS; i++) {
      this.sparks.push({
        alive: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
        r: 1,
        g: 0.5,
        b: 0.15,
      });
      this.sparkPositions[i * 3 + 1] = -50;
    }

    this.snapIndicatorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.22, 36),
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );

    this.initRendererAndEnvironment();
  }

  private isMobile(): boolean {
    return window.innerWidth <= 768;
  }

  private initRendererAndEnvironment(): void {
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.isMobile(),
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const r = this.renderer;
    r.setClearColor(0x14171a, 1);
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile() ? 1.35 : 1.85));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.02;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.11);
    room.dispose();
    pmrem.dispose();

    this.scene.environment = this.envRT.texture;
    this.scene.background = new THREE.Color(0x15181c);
    this.scene.fog = new THREE.Fog(0x15181c, 11, 24);

    // Three-point studio industrial lighting with crisp shadow casting
    this.scene.add(new THREE.HemisphereLight(0xe2e6e5, 0x303438, 0.57));

    const keyLight = new THREE.DirectionalLight(0xf8f2e9, 2.0);
    keyLight.position.set(4.5, 6.8, 5.5);
    keyLight.castShadow = true;
    const mapRes = this.isMobile() ? 512 : 1024;
    keyLight.shadow.mapSize.set(mapRes, mapRes);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 4.2;
    keyLight.shadow.camera.bottom = -1.0;
    keyLight.shadow.bias = -0.0008;
    this.scene.add(keyLight);

    const rim = new THREE.DirectionalLight(0xe2e8ec, 0.76);
    rim.position.set(-5.5, 3.2, -3.5);
    this.scene.add(rim);

    const warmFill = new THREE.DirectionalLight(0xd9cebf, 0.42);
    warmFill.position.set(4.8, 1.2, -2.5);
    this.scene.add(warmFill);

    this.buildWorkshopEnvironment();

    this.scene.add(this.partsGroup);
    this.scene.add(this.linksGroup);
    this.scene.add(this.explodedGuidesGroup);
    this.scene.add(this.ghostGroup);
    this.scene.add(this.snapIndicatorRing);

    // 3D Spark Particle Points Layer (additive hot glow)
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColors, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.054,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.scene.add(this.sparkPoints);

    // Constrained Semi-3D (2.5D) OrbitControls: ZERO XY pan drift, smooth front-tilted inspection!
    this.orbit = new OrbitControls(this.activeCam, this.canvas);
    this.orbit.target.set(0, 1.15, 0);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.09;
    this.orbit.enablePan = false;
    this.orbit.enableRotate = true;
    this.orbit.minAzimuthAngle = -0.34;
    this.orbit.maxAzimuthAngle = 0.34;
    this.orbit.minPolarAngle = 1.24;
    this.orbit.maxPolarAngle = 1.62;
    this.orbit.minDistance = 3.2;
    this.orbit.maxDistance = 9.5;
    this.orbit.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: null as unknown as THREE.MOUSE,
    };
    this.orbit.update();

    // TransformControls XYZ Move / Rotate Gizmo
    this.gizmo = new TransformControls(this.activeCam, this.canvas);
    this.gizmo.setSize(0.72);
    this.gizmo.addEventListener('dragging-changed', (ev) => {
      const active = Boolean((ev as unknown as { value: boolean }).value);
      this.orbit.enabled = !active;
      if (active) {
        this.callbacks.onUserGesture();
        this.callbacks.onPartMovedBegin();
      } else if (this.selectedUid) {
        this.callbacks.onPartMovedEnd(this.selectedUid, false);
      }
    });
    this.gizmoHelper = this.gizmo.getHelper();
    this.gizmoHelper.visible = false;
    this.scene.add(this.gizmoHelper);

    this.attachPointerAndDropEvents();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.viewportEl);
    this.resize();

    this.io = new IntersectionObserver(
      (entries) => {
        this.isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    this.io.observe(this.viewportEl);
  }

  /** Builds the machined dark-graphite optical table, technical grid floor, and perforated mounting backplane */
  private buildWorkshopEnvironment(): void {
    const benchGroup = new THREE.Group();

    // Optical steel table slab at y = -0.05 (top surface at y = 0)
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x1b1f24,
      metalness: 0.72,
      roughness: 0.59,
      envMapIntensity: 0.75,
    });
    const tableSlab = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.12, 4.4), tableMat);
    tableSlab.position.set(0, -0.06, 0.1);
    tableSlab.receiveShadow = true;
    benchGroup.add(tableSlab);

    // Subtle technical metric floor grid
    const floorGrid = new THREE.GridHelper(11.4, 28, 0x3a4048, 0x24282d);
    floorGrid.position.set(0, 0.003, 0.1);
    floorGrid.material.transparent = true;
    floorGrid.material.opacity = 0.52;
    benchGroup.add(floorGrid);

    // Vertical dark-steel T-slot mounting backplane at z = -0.68 so elevated shafts look physically anchored!
    const backWallMat = new THREE.MeshStandardMaterial({
      color: 0x171a1e,
      metalness: 0.65,
      roughness: 0.67,
      envMapIntensity: 0.6,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.5, 0.08), backWallMat);
    backWall.position.set(0, 1.75, -0.74);
    backWall.receiveShadow = true;
    benchGroup.add(backWall);

    const wallGrid = new THREE.GridHelper(10.8, 36, 0x262b2e, 0x1c2025);
    wallGrid.rotation.x = Math.PI / 2;
    wallGrid.position.set(0, 1.75, -0.695);
    benchGroup.add(wallGrid);

    // Signal-orange datum trim bar along front bench edge + dual steel gantry columns
    const trimMat = this.factory.getMat('signal-orange');
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.018, 0.024), trimMat);
    trimBar.position.set(0, 0.005, 2.29);
    benchGroup.add(trimBar);

    const steelMat = this.factory.getMat('cast-graphite');
    for (const sx of [-5.45, 5.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.55, 0.18), steelMat);
      post.position.set(sx, 1.75, -0.68);
      benchGroup.add(post);
    }

    this.scene.add(benchGroup);
  }

  public resize(): void {
    if (!this.renderer) return;
    const w = Math.max(1, this.viewportEl.clientWidth);
    const h = Math.max(1, this.viewportEl.clientHeight);
    const aspect = w / h;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile() ? 1.35 : 1.85));
    this.renderer.setSize(w, h, false);

    // Fit the whole starter assembly in portrait viewports while keeping zoom usable.
    const minimumAspect = 1.4;
    const fit = Math.max(1, minimumAspect / aspect);
    this.perspCam.aspect = aspect;
    this.perspCam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(18)) * fit));
    this.perspCam.updateProjectionMatrix();

    const frustumH = 3.6 * fit;
    this.orthoCam.left = (-frustumH * aspect) / 2;
    this.orthoCam.right = (frustumH * aspect) / 2;
    this.orthoCam.top = frustumH / 2;
    this.orthoCam.bottom = -frustumH / 2;
    this.orthoCam.updateProjectionMatrix();
  }

  public setProjectionMode(ortho: boolean): void {
    if (this.isOrtho === ortho) return;
    this.isOrtho = ortho;
    const prevCam = this.activeCam;
    this.activeCam = ortho ? this.orthoCam : this.perspCam;
    this.activeCam.position.copy(prevCam.position);
    this.activeCam.quaternion.copy(prevCam.quaternion);
    this.orbit.object = this.activeCam;
    this.gizmo.camera = this.activeCam;
    this.orbit.update();
  }

  public resetCamera(): void {
    this.moveCamera(new THREE.Vector3(0, 1.48, 6.25), new THREE.Vector3(0, 1.15, 0));
  }

  private moveCamera(position: THREE.Vector3, target: THREE.Vector3): void {
    gsap.killTweensOf([this.activeCam.position, this.orbit.target]);
    if (this.reducedMotion.matches) {
      this.activeCam.position.copy(position);
      this.orbit.target.copy(target);
      this.orbit.update();
      return;
    }

    const duration = 0.48;
    const ease = 'expo.out';
    gsap.to(this.activeCam.position, { x: position.x, y: position.y, z: position.z, duration, ease });
    gsap.to(this.orbit.target, { x: target.x, y: target.y, z: target.z, duration, ease });
  }

  public spawnSparks(
    x: number,
    y: number,
    z: number,
    count: number,
    tone: 'orange' | 'hot' | 'blue' = 'orange',
    dirX = 0,
    dirY = 1
  ): void {
    if (this.reducedMotion.matches) return;
    let spawned = 0;
    for (let i = 0; i < this.MAX_SPARKS && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.alive) continue;
      s.alive = true;
      s.x = x + (Math.random() - 0.5) * 0.04;
      s.y = y + (Math.random() - 0.5) * 0.04;
      s.z = z + 0.06 + Math.random() * 0.05;
      const spd = 1.4 + Math.random() * 2.6;
      const spread = (Math.random() - 0.5) * 1.4;
      const baseA = Math.atan2(dirY, dirX) + spread;
      s.vx = Math.cos(baseA) * spd;
      s.vy = Math.sin(baseA) * spd + 0.65;
      s.vz = 0.45 + Math.random() * 1.15;
      s.maxLife = 0.22 + Math.random() * 0.28;
      s.life = s.maxLife;
      if (tone === 'blue') {
        s.r = 0.35;
        s.g = 0.72;
        s.b = 1.0;
      } else if (tone === 'hot') {
        s.r = 1.0;
        s.g = 0.92;
        s.b = 0.58;
      } else {
        s.r = 1.0;
        s.g = 0.42 + Math.random() * 0.35;
        s.b = 0.12;
      }
      spawned += 1;
    }
  }

  public focusComponent(part: PlacedComponent | undefined): void {
    if (!part) {
      this.resetCamera();
      return;
    }
    this.moveCamera(
      new THREE.Vector3(part.x + 0.65, part.y + 0.55, part.z + 3.1),
      new THREE.Vector3(part.x, part.y, part.z)
    );
  }

  public setTool(tool: ManipulationTool, parts: PlacedComponent[]): void {
    this.currentTool = tool;
    if (tool !== 'link') {
      this.pendingLinkFromUid = null;
    }
    if (tool === 'translate' || tool === 'rotate') {
      this.setPlacingPart(null);
      this.gizmo.setMode(tool);
      this.syncGizmoAttachment(parts);
    } else {
      this.gizmo.detach();
      this.gizmoHelper.visible = false;
    }
  }

  public setPlacingPart(defId: string | null): void {
    this.placingDefId = defId;
    this.placingRotY = 0;
    this.clearGroup(this.ghostGroup);
    this.snapIndicatorRing.material = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
    });

    if (!defId) return;

    const def = getDefinition(defId);
    const { group } = this.factory.buildComponentMesh(def);
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.material = new THREE.MeshStandardMaterial({
          color: 0x347cf0,
          metalness: 0.5,
          roughness: 0.3,
          transparent: true,
          opacity: 0.56,
        });
        m.castShadow = false;
      }
    });
    this.ghostGroup.add(group);
  }

  public rotatePlacementPreview(): void {
    this.placingRotY = (this.placingRotY + Math.PI / 2) % (Math.PI * 2);
    this.ghostGroup.rotation.y = this.placingRotY;
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      g.remove(g.children[0]);
    }
  }

  private updatePointerNdc(clientX: number, clientY: number): boolean {
    const r = this.canvas.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    this.pointerNdc.x = ((clientX - r.left) / r.width) * 2 - 1;
    this.pointerNdc.y = -(((clientY - r.top) / r.height) * 2 - 1);
    return true;
  }

  private projectToWorkplane(clientX: number, clientY: number, zPlane = 0): THREE.Vector3 | null {
    if (!this.updatePointerNdc(clientX, clientY)) return null;
    this.workPlane.constant = -zPlane;
    this.raycaster.setFromCamera(this.pointerNdc, this.activeCam);
    const out = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.workPlane, out);
    return hit ? out : null;
  }

  private pickComponentUid(clientX: number, clientY: number): string | null {
    if (!this.updatePointerNdc(clientX, clientY)) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.activeCam);
    const hits = this.raycaster.intersectObjects(this.partsGroup.children, true);
    for (const h of hits) {
      let cur: THREE.Object3D | null = h.object;
      while (cur && cur.parent !== this.partsGroup) {
        cur = cur.parent;
      }
      if (cur && typeof cur.userData.uid === 'string') {
        return cur.userData.uid;
      }
    }
    return null;
  }

  private currentPartsRef: PlacedComponent[] = [];

  private attachPointerAndDropEvents(): void {
    const c = this.canvas;

    // Right-click directly on any 3D component to unbolt & remove it (or cancel placement)
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.callbacks.onUserGesture();
      if (this.placingDefId) {
        this.setPlacingPart(null);
        this.callbacks.onStatusHint('Placement cancelled.');
        return;
      }
      const uid = this.pickComponentUid(e.clientX, e.clientY);
      if (uid) {
        const target = this.currentPartsRef.find((p) => p.uid === uid);
        if (target) {
          this.spawnSparks(target.x, target.y, target.z, 10, 'orange', 0, 1);
        }
        this.callbacks.onRemovePart(uid);
      }
    });

    // HTML5 Drag-and-Drop from Left Component Library straight onto the 3D workspace!
    c.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      if (this.placingDefId) {
        this.updateGhostAtClient(e.clientX, e.clientY, e.shiftKey);
      }
    });

    c.addEventListener('drop', (e) => {
      e.preventDefault();
      this.callbacks.onUserGesture();
      const defId = e.dataTransfer?.getData('text/plain') || this.placingDefId;
      if (!defId) return;
      const def = getDefinition(defId);
      if (def.linkToolKind) return;

      const hit = this.projectToWorkplane(e.clientX, e.clientY, 0);
      if (!hit) return;
      const snap = compute3DSnap(def, { x: hit.x, y: hit.y, z: 0 }, this.currentPartsRef, null, e.shiftKey);
      if (!snap.valid) {
        this.callbacks.onInvalidAction('Collision detected: move slightly further from existing gear hub.');
        return;
      }
      this.callbacks.onPlaceNewPart(
        defId,
        { x: snap.x, y: snap.y, z: snap.z },
        this.placingRotY,
        snap.snappedToUid !== null
      );
      this.setPlacingPart(null);
    });

    c.addEventListener('pointermove', (e) => {
      // 1. Live Blueprint Ghost placement preview
      if (this.placingDefId) {
        this.updateGhostAtClient(e.clientX, e.clientY, e.shiftKey);
        return;
      }

      // 2. Direct Raycast Component Dragging (in 'select' mode)
      if (this.draggingUid) {
        const part = this.currentPartsRef.find((p) => p.uid === this.draggingUid);
        if (!part) return;
        const hit = this.projectToWorkplane(e.clientX, e.clientY, part.z);
        if (!hit) return;

        if (!this.dragStartRecorded) {
          this.dragStartRecorded = true;
          this.callbacks.onPartMovedBegin();
        }

        const def = getDefinition(part.defId);
        const raw = {
          x: hit.x + this.dragOffset.x,
          y: hit.y + this.dragOffset.y,
          z: part.z,
        };
        const snap = compute3DSnap(def, raw, this.currentPartsRef, part.uid, e.shiftKey);
        this.lastSnapState = snap;

        if (snap.valid) {
          part.x = snap.x;
          part.y = snap.y;
          part.z = snap.z;
        }
        this.updateSnapIndicator(snap, getPitchRadius(def));
        return;
      }

      // 3. Hover highlighting
      if (!this.gizmo.dragging) {
        this.hoveredUid = this.pickComponentUid(e.clientX, e.clientY);
        c.style.cursor = this.hoveredUid ? 'pointer' : this.placingDefId ? 'crosshair' : 'grab';
      }
    });

    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.callbacks.onUserGesture();
      if (this.gizmo.dragging) return;

      // Mode A: Confirm Blueprint Ghost Placement on Click
      if (this.placingDefId) {
        const def = getDefinition(this.placingDefId);
        const hit = this.projectToWorkplane(e.clientX, e.clientY, 0);
        if (!hit) return;
        const snap = compute3DSnap(def, { x: hit.x, y: hit.y, z: 0 }, this.currentPartsRef, null, e.shiftKey);
        if (!snap.valid) {
          this.callbacks.onInvalidAction('Invalid overlap: adjust position until ring turns green or blue.');
          return;
        }
        this.callbacks.onPlaceNewPart(
          this.placingDefId,
          { x: snap.x, y: snap.y, z: snap.z },
          this.placingRotY,
          snap.snappedToUid !== null
        );
        if (!e.shiftKey) {
          this.setPlacingPart(null);
        }
        return;
      }

      const pickedUid = this.pickComponentUid(e.clientX, e.clientY);

      // Mode B: Belt / Roller Chain Linking between two components
      if (this.currentTool === 'link') {
        if (!pickedUid) {
          this.pendingLinkFromUid = null;
          this.callbacks.onStatusHint('Link cancelled. Click a gear, pulley, or sprocket to start belt/chain.');
          return;
        }
        const pickedPart = this.currentPartsRef.find((p) => p.uid === pickedUid);
        const pickedDef = pickedPart ? getDefinition(pickedPart.defId) : null;
        if (!pickedDef || pickedDef.teeth <= 0 || pickedDef.isBearingOrSupport) {
          this.callbacks.onInvalidAction('Select a rotating gear, pulley, flywheel, or sprocket for belt/chain links.');
          return;
        }
        if (!this.pendingLinkFromUid) {
          this.pendingLinkFromUid = pickedUid;
          this.selectedUid = pickedUid;
          this.callbacks.onSelectPart(pickedUid);
          this.callbacks.onStatusHint(`Origin locked (${pickedPart?.label}). Now click target pulley or sprocket.`);
        } else if (this.pendingLinkFromUid === pickedUid) {
          this.pendingLinkFromUid = null;
          this.callbacks.onStatusHint('Link origin cleared.');
        } else {
          this.callbacks.onLinkPairClicked(this.pendingLinkFromUid, pickedUid, this.pendingLinkKind);
          this.pendingLinkFromUid = null;
        }
        return;
      }

      // Mode C: Select & Direct Drag (or attach TransformControls gizmo)
      this.selectedUid = pickedUid;
      this.callbacks.onSelectPart(pickedUid);
      this.syncGizmoAttachment(this.currentPartsRef);

      if (pickedUid && this.currentTool === 'select') {
        const part = this.currentPartsRef.find((p) => p.uid === pickedUid);
        const hit = part ? this.projectToWorkplane(e.clientX, e.clientY, part.z) : null;
        if (part && hit) {
          this.draggingUid = pickedUid;
          this.dragStartRecorded = false;
          this.dragOffset.set(part.x - hit.x, part.y - hit.y, 0);
          this.orbit.enabled = false;
        }
      }
    });

    window.addEventListener('pointerup', () => {
      if (this.draggingUid) {
        const movedUid = this.draggingUid;
        const wasSnapped = Boolean(this.lastSnapState?.snappedToUid);
        this.draggingUid = null;
        this.orbit.enabled = true;
        (this.snapIndicatorRing.material as THREE.MeshBasicMaterial).opacity = 0;
        if (this.dragStartRecorded) {
          this.callbacks.onPartMovedEnd(movedUid, wasSnapped);
        }
        this.lastSnapState = null;
      }
    });
  }

  private updateGhostAtClient(clientX: number, clientY: number, shiftCoaxial: boolean): void {
    if (!this.placingDefId) return;
    const hit = this.projectToWorkplane(clientX, clientY, 0);
    if (!hit) return;
    const def = getDefinition(this.placingDefId);
    const snap = compute3DSnap(def, { x: hit.x, y: hit.y, z: 0 }, this.currentPartsRef, null, shiftCoaxial);

    this.ghostGroup.position.set(snap.x, snap.y, snap.z);
    this.ghostGroup.rotation.y = this.placingRotY;

    const ghostColor = !snap.valid ? 0xef4444 : snap.snappedToUid ? 0x22c55e : 0x347cf0;
    this.ghostGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh && m.material instanceof THREE.MeshStandardMaterial) {
        m.material.color.setHex(ghostColor);
      }
    });
    this.updateSnapIndicator(snap, getPitchRadius(def));

    if (snap.snappedToUid && snap.previewRatio !== null) {
      this.callbacks.onStatusHint(
        `SNAP READY (${snap.snapKind.toUpperCase()}) · Est. Ratio ${snap.previewRatio.toFixed(2)}× · Click to bolt`
      );
    }
  }

  private updateSnapIndicator(snap: SnapCandidate, radius: number): void {
    const mat = this.snapIndicatorRing.material as THREE.MeshBasicMaterial;
    if (!snap.valid) {
      mat.color.setHex(0xef4444);
      mat.opacity = 0.85;
    } else if (snap.snappedToUid) {
      mat.color.setHex(0x22c55e);
      mat.opacity = 0.88;
    } else {
      mat.opacity = 0;
      return;
    }
    this.snapIndicatorRing.position.set(snap.x, snap.y, snap.z + 0.14);
    const s = Math.max(0.7, radius / 0.2);
    this.snapIndicatorRing.scale.setScalar(s);
  }

  public syncGizmoAttachment(parts: PlacedComponent[]): void {
    if (this.currentTool !== 'translate' && this.currentTool !== 'rotate') {
      this.gizmo.detach();
      this.gizmoHelper.visible = false;
      return;
    }
    const node = this.selectedUid ? this.renderedNodes.get(this.selectedUid) : undefined;
    const part = this.selectedUid ? parts.find((p) => p.uid === this.selectedUid) : undefined;
    if (node && part) {
      this.gizmo.attach(node.group);
      this.gizmoHelper.visible = true;
    } else {
      this.gizmo.detach();
      this.gizmoHelper.visible = false;
    }
  }

  /**
   * Synchronizes Three.js 3D scene graph with simulation state, emits stress/jam/arc sparks, and renders one frame.
   */
  public renderSimulationFrame(
    parts: PlacedComponent[],
    links: TransmissionLink[],
    meshes: MeshContact[] = [],
    telemetry?: SimulationTelemetry,
    dt = 0.016
  ): void {
    if (!this.renderer || this.disposed) return;
    this.currentPartsRef = parts;

    // Emit realistic 3D sparks on overloaded/high-RPM gear meshes, jammed teeth, dynamo arcs & piston TDC!
    this.sparkSoundCooldown = Math.max(0, this.sparkSoundCooldown - dt);
    if (telemetry) {
      const byUid = new Map(parts.map((p) => [p.uid, p]));
      let emittedHotSpark = false;

      for (const m of meshes) {
        if (m.kind === 'coaxial') continue;
        const a = byUid.get(m.fromUid);
        const b = byUid.get(m.toUid);
        if (!a || !b) continue;

        const maxRpm = Math.max(Math.abs(a.rpm), Math.abs(b.rpm));
        const highStress =
          telemetry.hasJam ||
          (a.powered && b.powered && (maxRpm > 175 || telemetry.motorLoadPct >= 52 || m.ratio >= 1.8));

        if (!highStress) continue;

        // Exact 3D pitch-circle tooth contact point between gear A and gear B
        const rA = getPitchRadius(getDefinition(a.defId), false);
        const rB = getPitchRadius(getDefinition(b.defId), false);
        const frac = rA / Math.max(0.05, rA + rB);
        const cx = a.x + (b.x - a.x) * frac;
        const cy = a.y + (b.y - a.y) * frac;
        const cz = (a.z + b.z) * 0.5;
        // Tangent spray direction along tooth motion
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const sign = a.omega >= 0 ? 1 : -1;
        const tx = -dy * sign;
        const ty = dx * sign;

        if (telemetry.hasJam && Math.random() < 0.72) {
          this.spawnSparks(cx, cy, cz, 5, 'hot', tx, ty);
          emittedHotSpark = true;
        } else if (Math.random() < Math.min(0.45, (maxRpm - 140) / 420 + (telemetry.motorLoadPct / 240))) {
          this.spawnSparks(cx, cy, cz, 2, Math.random() < 0.35 ? 'hot' : 'orange', tx, ty);
          emittedHotSpark = true;
        }
      }

      // Electric blue plasma arcs on high-output Dynamos & Generators + orange ignition sparks on Pistons
      for (const p of parts) {
        if (!p.powered) continue;
        const def = getDefinition(p.defId);
        if (def.isGenerator && Math.abs(p.rpm) > 130 && Math.random() < 0.24) {
          this.spawnSparks(p.x, p.y, p.z + 0.08, 2, 'blue', Math.random() - 0.5, 0.8);
        } else if (p.ignitionFlash > 0.78) {
          this.spawnSparks(p.x, p.y + 0.65, p.z + 0.08, 4, 'orange', 0, 1.2);
        }
      }

      if (emittedHotSpark && this.sparkSoundCooldown <= 0) {
        this.sparkSoundCooldown = telemetry.hasJam ? 0.08 : 0.18;
        this.callbacks.onSparkBurst?.();
      }
    }

    // Update 3D spark particle physics (gravity + optical table bounce + hot fade)
    for (let i = 0; i < this.MAX_SPARKS; i++) {
      const s = this.sparks[i];
      if (!s.alive) {
        this.sparkPositions[i * 3 + 1] = -50;
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) {
        s.alive = false;
        this.sparkPositions[i * 3 + 1] = -50;
        continue;
      }
      s.vy -= 9.2 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.04) {
        s.y = 0.04;
        s.vy *= -0.42;
        s.vx *= 0.75;
      }
      const alpha = Math.max(0, s.life / s.maxLife);
      this.sparkPositions[i * 3] = s.x;
      this.sparkPositions[i * 3 + 1] = s.y;
      this.sparkPositions[i * 3 + 2] = s.z;
      this.sparkColors[i * 3] = s.r * alpha;
      this.sparkColors[i * 3 + 1] = s.g * alpha * alpha;
      this.sparkColors[i * 3 + 2] = s.b * alpha * alpha;
    }
    (this.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.sparkGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    // If user is actively dragging the TransformControls gizmo, copy 3D gizmo transform back into part state!
    if (this.gizmo.dragging && this.selectedUid) {
      const node = this.renderedNodes.get(this.selectedUid);
      const part = parts.find((p) => p.uid === this.selectedUid);
      if (node && part) {
        part.x = Math.max(-4.8, Math.min(4.8, node.group.position.x));
        part.y = Math.max(0.24, Math.min(3.2, node.group.position.y));
        part.z = Math.max(-1.3, Math.min(1.3, node.group.position.z));
        part.rotX = node.group.rotation.x;
        part.rotY = node.group.rotation.y;
        part.rotZ = node.group.rotation.z;
      }
    }

    // 1. Add / Remove 3D Component Meshes
    const activeUids = new Set(parts.map((p) => p.uid));
    for (const [uid, rNode] of this.renderedNodes.entries()) {
      if (!activeUids.has(uid)) {
        if (this.gizmo.object === rNode.group) {
          this.gizmo.detach();
          this.gizmoHelper.visible = false;
        }
        this.partsGroup.remove(rNode.group);
        this.renderedNodes.delete(uid);
      }
    }

    this.clearGroup(this.explodedGuidesGroup);

    for (const p of parts) {
      let rNode = this.renderedNodes.get(p.uid);
      if (!rNode || rNode.defId !== p.defId) {
        if (rNode) this.partsGroup.remove(rNode.group);
        const def = getDefinition(p.defId);
        const built = this.factory.buildComponentMesh(def);
        built.group.userData.uid = p.uid;
        this.partsGroup.add(built.group);
        rNode = { uid: p.uid, defId: p.defId, group: built.group, hooks: built.hooks };
        this.renderedNodes.set(p.uid, rNode);
      }

      const def = getDefinition(p.defId);

      // Exploded View axial offset (separates stage depths and Z layers cleanly for inspection!)
      const explodeZ =
        this.explodeAmount > 0.005
          ? (p.stageDepth * 0.34 - 0.35 + p.z * 1.45) * this.explodeAmount
          : 0;

      if (!(this.gizmo.dragging && this.selectedUid === p.uid)) {
        rNode.group.position.set(p.x, p.y, p.z + explodeZ);
        rNode.group.rotation.set(p.rotX, p.rotY, p.rotZ);
      }

      if (Math.abs(explodeZ) > 0.04) {
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(p.x, p.y, p.z),
          new THREE.Vector3(p.x, p.y, p.z + explodeZ),
        ]);
        const lineMat = new THREE.LineBasicMaterial({ color: 0xff4b1f, transparent: true, opacity: 0.55 });
        const guide = new THREE.Line(lineGeo, lineMat);
        this.explodedGuidesGroup.add(guide);
      }

      // Animate Rotor / Worm Screw / Planetary Carrier / Rack / 4-Stroke Piston & Valves!
      const h = rNode.hooks;
      if (h.rotor) {
        h.rotor.rotation.z = p.spinAngle;
      }
      if (h.secondaryRotor) {
        h.secondaryRotor.rotation.x = p.spinAngle;
      }

      if (h.planetCarrier && h.planetGears) {
        // Epicyclic planetary law: ω_carrier = ω_sun * (12 / (12 + 36)) = 0.25 * ω_sun
        // Offset each planet by half a tooth step (π / 12) so planet teeth nest cleanly inside the Sun's valleys
        const carrierAng = p.spinAngle * 0.25;
        h.planetCarrier.rotation.z = carrierAng;
        const halfPlanetTooth = Math.PI / 12;
        for (const pg of h.planetGears) {
          pg.rotation.z = halfPlanetTooth - p.spinAngle * 0.75;
        }
      }

      if (h.rackBar) {
        const pitchR = getPitchRadius(def);
        // Smooth bounded reciprocating rack slide driven by pinion rotation
        h.rackBar.position.x = Math.sin(p.spinAngle * 0.85) * pitchR * 1.15;
      }

      if (h.pistonHead && h.conRod && h.crankRadius && h.rodLength) {
        const r = h.crankRadius;
        const L = h.rodLength;
        // Crankpin sits at (-r * sin(θ), r * cos(θ)) when spinAngle rotates around +Z from +Y
        const theta = p.spinAngle;
        const pinX = -r * Math.sin(theta);
        const pinY = r * Math.cos(theta);
        const wristY = pinY + Math.sqrt(Math.max(0.02, L * L - pinX * pinX));

        h.pistonHead.position.y = wristY;
        h.conRod.position.y = wristY;
        h.conRod.rotation.z = Math.asin(Math.max(-0.95, Math.min(0.95, pinX / L)));

        // Second cylinder 180 deg out of phase on Inline-2 Engine Block
        if (h.pistonHead2 && h.conRod2) {
          const t2 = theta + Math.PI;
          const p2X = -r * Math.sin(t2);
          const p2Y = r * Math.cos(t2);
          const w2Y = p2Y + Math.sqrt(Math.max(0.02, L * L - p2X * p2X));
          h.pistonHead2.position.y = w2Y;
          h.conRod2.position.y = w2Y;
          h.conRod2.rotation.z = Math.asin(Math.max(-0.95, Math.min(0.95, p2X / L)));
        }
      }

      if (h.intakeValve && h.exhaustValve) {
        const baseValveY = def.id === 'eng-valves' ? 0.26 : (h.rodLength ?? 0.54) + 0.38;
        const phase = p.cyclePhase;
        const inLift = phase >= 0 && phase < Math.PI ? Math.sin(phase) * 0.055 : 0;
        const exLift = phase >= Math.PI * 3 && phase < Math.PI * 4 ? Math.sin(phase - Math.PI * 3) * 0.055 : 0;
        h.intakeValve.position.y = baseValveY - inLift;
        h.exhaustValve.position.y = baseValveY - exLift;
      }

      if (h.chamberGlowMat) {
        if (p.ignitionFlash > 0.05) {
          h.chamberGlowMat.color.setHex(0xff4b1f);
          h.chamberGlowMat.emissive.setHex(0xff4b1f);
          h.chamberGlowMat.emissiveIntensity = 0.3 + p.ignitionFlash * (this.reducedMotion.matches ? 0 : 0.85);
        } else if (p.strokeStage === 'INTAKE') {
          h.chamberGlowMat.color.setHex(0x347cf0);
          h.chamberGlowMat.emissive.setHex(0x347cf0);
          h.chamberGlowMat.emissiveIntensity = 0.35;
        } else if (p.strokeStage === 'COMPRESSION') {
          h.chamberGlowMat.color.setHex(0xe9eae7);
          h.chamberGlowMat.emissive.setHex(0x347cf0);
          h.chamberGlowMat.emissiveIntensity = 0.5;
        } else {
          h.chamberGlowMat.emissiveIntensity = 0.08;
        }
      }

      if (h.clutchCollar) {
        h.clutchCollar.position.z = p.clutchEngaged ? 0.05 : 0.14;
      }

      // Selection / Hover / Power Transmission Status Halos (Section 7 color codes!)
      if (h.selectionRing) {
        const sm = h.selectionRing.material as THREE.MeshBasicMaterial;
        const isSel = p.uid === this.selectedUid || p.uid === this.pendingLinkFromUid;
        const isHov = p.uid === this.hoveredUid;
        if (p.uid === this.pendingLinkFromUid) {
          sm.color.setHex(0x22c55e); // Green: ready to link
          sm.opacity = 0.92;
        } else if (isSel) {
          sm.color.setHex(0xff4b1f); // Orange: selected component
          sm.opacity = 0.92;
        } else if (isHov) {
          sm.color.setHex(0xe9eae7); // Subtle Titanium hover highlight
          sm.opacity = 0.45;
        } else {
          sm.opacity = 0;
        }
      }

      if (h.powerRing) {
        const pm = h.powerRing.material as THREE.MeshBasicMaterial;
        if (p.powered) {
          pm.color.setHex(0x347cf0); // Electric Blue: active power transmission
          pm.opacity = 0.78;
        } else {
          pm.opacity = 0;
        }
      }
    }

    // 2. Rebuild Dynamic 3D Belts & Roller Chains
    this.clearGroup(this.linksGroup);
    for (const link of links) {
      const a = parts.find((p) => p.uid === link.fromUid);
      const b = parts.find((p) => p.uid === link.toUid);
      if (!a || !b) continue;
      const defA = getDefinition(a.defId);
      const defB = getDefinition(b.defId);
      const expA = this.explodeAmount > 0.005 ? (a.stageDepth * 0.34 - 0.35 + a.z * 1.45) * this.explodeAmount : 0;
      const expB = this.explodeAmount > 0.005 ? (b.stageDepth * 0.34 - 0.35 + b.z * 1.45) * this.explodeAmount : 0;

      const meshLoop = this.factory.buildBeltOrChainGroup(
        new THREE.Vector3(a.x, a.y, a.z + expA),
        getPitchRadius(defA, false),
        new THREE.Vector3(b.x, b.y, b.z + expB),
        getPitchRadius(defB, false),
        link.kind,
        link.crossed,
        link.travelPhase,
        link.powered
      );
      this.linksGroup.add(meshLoop);
    }

    this.orbit.update();
    this.renderer.render(this.scene, this.activeCam);
  }

  public dispose(): void {
    this.disposed = true;
    this.ro?.disconnect();
    this.io?.disconnect();
    this.orbit?.dispose();
    this.gizmo?.dispose();
    this.sparkGeo?.dispose();
    if (this.sparkPoints?.material instanceof THREE.Material) {
      this.sparkPoints.material.dispose();
    }
    this.factory.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
  }
}
