import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface ViewportSlot {
  id: string;
  el: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rootGroup: THREE.Group;
  isCorner: boolean;
  loaded: boolean;
  fadeIn: number;
  hovered: boolean;
  pressed: boolean;
  hoverAmt: number;
  pressAmt: number;
  localMouseX: number;
  localMouseY: number;
  update: (t: number, dt: number, slot: ViewportSlot) => void;
}

/**
 * Normalizes any loaded GLB scene so its largest bounding dimension equals `targetSize`
 * and its geometric center sits cleanly at `(0, 0, 0)`.
 */
function normalizeModelScale(model: THREE.Object3D, targetSize: number): THREE.Group {
  const wrapper = new THREE.Group();
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const scale = targetSize / maxDim;

  model.scale.multiplyScalar(scale);
  model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);
  wrapper.add(model);
  return wrapper;
}

function configureStudioLighting(
  scene: THREE.Scene,
  envTexture: THREE.Texture,
  mode: 'centerpiece' | 'product'
): void {
  scene.environment = envTexture;

  if (mode === 'centerpiece') {
    // Low-key dark horological studio lighting so foreground JOHN REY typography stays dominant
    scene.add(new THREE.AmbientLight(0xd8dde4, 0.32));
    const key = new THREE.DirectionalLight(0xf3f5f8, 1.35);
    key.position.set(3.5, 5.0, 4.5);
    scene.add(key);

    const coolRim = new THREE.DirectionalLight(0x347cf0, 0.72);
    coolRim.position.set(-4.5, 2.5, 2.5);
    scene.add(coolRim);

    const warmEdge = new THREE.DirectionalLight(0xff4b1f, 0.52);
    warmEdge.position.set(4.0, -3.5, 2.0);
    scene.add(warmEdge);
  } else {
    // Crisp high-end industrial product photography three-point rig
    scene.add(new THREE.HemisphereLight(0xf2f4f7, 0x171a1d, 0.78));
    const key = new THREE.DirectionalLight(0xfffaf5, 2.35);
    key.position.set(4.2, 6.2, 6.5);
    scene.add(key);

    const steelRim = new THREE.DirectionalLight(0xdbe6f6, 1.45);
    steelRim.position.set(-5.0, 3.2, -3.5);
    scene.add(steelRim);

    const signalAccent = new THREE.DirectionalLight(0xff4b1f, 0.85);
    signalAccent.position.set(4.5, -4.0, 2.5);
    scene.add(signalAccent);
  }
}

/**
 * Renders 5 authentic, real-world manufactured 3D engineering product GLB models
 * across ONE shared scissored WebGLRenderer (zero multi-context overhead):
 *  - Centerpiece (#hero-watch-3d): Swiss Skeleton Mechanical Watch Calibre Movement (watch-movement.glb)
 *  - Upper-Left  (#sticker-tl-3d): 150mm Stainless Digital Vernier Caliper (digital-caliper.glb)
 *  - Upper-Right (#sticker-tr-3d): Official Universal Robots UR5e 6-DOF Cobot Arm (ur5e-cobot.glb)
 *  - Lower-Left  (#sticker-bl-3d): 1U 24-Port Managed Enterprise Network Switch (enterprise-switch.glb)
 *  - Lower-Right (#sticker-br-3d): Poly Haven CC0 Photogrammetry Industrial PCB Board (industrial-pcb.glb)
 */
export function initHeroCorner3D(
  canvas: HTMLCanvasElement,
  heroFrameEl: HTMLElement
): () => void {
  const watchEl = document.getElementById('hero-watch-3d');
  const tlEl = document.getElementById('sticker-tl-3d');
  const trEl = document.getElementById('sticker-tr-3d');
  const blEl = document.getElementById('sticker-bl-3d');
  const brEl = document.getElementById('sticker-br-3d');

  if (!watchEl && !tlEl && !trEl && !blEl && !brEl) {
    return () => {};
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return () => {};
  }

  const isCompactMobile = () => window.innerWidth <= 768;

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompactMobile() ? 1.35 : 1.85));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  pmrem.dispose();

  const loader = new GLTFLoader();
  const loadedDisposables: Array<{ dispose: () => void }> = [];
  let disposed = false;

  const trackLoadedScene = (root: THREE.Object3D, envIntensity: number) => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry) loadedDisposables.push(mesh.geometry);
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          loadedDisposables.push(m);
          const std = m as THREE.MeshStandardMaterial;
          if ('envMapIntensity' in std) {
            std.envMapIntensity = envIntensity;
          }
          if (std.map) loadedDisposables.push(std.map);
          if (std.normalMap) loadedDisposables.push(std.normalMap);
          if (std.roughnessMap) loadedDisposables.push(std.roughnessMap);
          if (std.metalnessMap) loadedDisposables.push(std.metalnessMap);
        });
      }
    });
  };

  // Global smoothed cursor parallax across the Hero frame
  let globalMouseX = 0;
  let globalMouseY = 0;
  let smoothGlobalX = 0;
  let smoothGlobalY = 0;

  const onHeroMove = (e: PointerEvent) => {
    const r = heroFrameEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    globalMouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
    globalMouseY = -(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const onHeroLeave = () => {
    globalMouseX = 0;
    globalMouseY = 0;
  };
  heroFrameEl.addEventListener('pointermove', onHeroMove, { passive: true });
  heroFrameEl.addEventListener('pointerleave', onHeroLeave, { passive: true });

  const slots: ViewportSlot[] = [];

  // =========================================================================
  // OBJECT 1 — BACKGROUND CENTERPIECE: LUXURY MECHANICAL WATCH MOVEMENT
  // =========================================================================
  let barrelNode: THREE.Object3D | null = null;
  let centerNode: THREE.Object3D | null = null;
  let thirdNode: THREE.Object3D | null = null;
  let fourthNode: THREE.Object3D | null = null;
  let balanceNode: THREE.Object3D | null = null;

  if (watchEl) {
    const sceneWatch = new THREE.Scene();
    configureStudioLighting(sceneWatch, envRT.texture, 'centerpiece');
    const camWatch = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
    camWatch.position.set(0, 0, 4.15);

    const rootWatch = new THREE.Group();
    sceneWatch.add(rootWatch);

    const watchSlot: ViewportSlot = {
      id: 'watch',
      el: watchEl,
      scene: sceneWatch,
      camera: camWatch,
      rootGroup: rootWatch,
      isCorner: false,
      loaded: false,
      fadeIn: 0,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, slot) => {
        // Align subtly with the diagonal oversized watch case & respond to gentle cursor parallax
        rootWatch.rotation.z = -0.72;
        rootWatch.rotation.x = -0.16 - smoothGlobalY * 0.08;
        rootWatch.rotation.y = 0.14 + smoothGlobalX * 0.10;
        rootWatch.scale.setScalar(0.94 + slot.fadeIn * 0.06);

        // True horological gear-train kinematics + 4 Hz (28,800 vph) oscillating balance wheel
        if (barrelNode) barrelNode.rotation.z = -t * 0.12;
        if (centerNode) centerNode.rotation.z = t * 0.22;
        if (thirdNode) thirdNode.rotation.z = -t * 0.42;
        if (fourthNode) fourthNode.rotation.z = t * 0.78;
        if (balanceNode) balanceNode.rotation.z = Math.sin(t * Math.PI * 4.0) * 0.68;
      },
    };
    slots.push(watchSlot);

    loader.load('/models/watch-movement.glb', (gltf) => {
      if (disposed) return;
      trackLoadedScene(gltf.scene, 0.85);
      barrelNode = gltf.scene.getObjectByName('BarrelWheel') ?? null;
      centerNode = gltf.scene.getObjectByName('CenterWheel') ?? null;
      thirdNode = gltf.scene.getObjectByName('ThirdWheel') ?? null;
      fourthNode = gltf.scene.getObjectByName('FourthWheel') ?? null;
      balanceNode = gltf.scene.getObjectByName('BalanceWheel') ?? null;

      const fitted = normalizeModelScale(gltf.scene, 2.15);
      rootWatch.add(fitted);
      watchSlot.loaded = true;
    });
  }

  // =========================================================================
  // 4 CORNER REAL-WORLD ENGINEERING PRODUCTS (LOADED ON DESKTOP / TABLET > 768px)
  // =========================================================================
  let cornersLoadedStarted = false;

  // Object 5 (Upper-Left): 150mm Stainless Digital Vernier Caliper
  let caliperSliderNode: THREE.Object3D | null = null;
  let caliperBaseX = -0.26;

  if (tlEl) {
    const s = new THREE.Scene();
    configureStudioLighting(s, envRT.texture, 'product');
    const c = new THREE.PerspectiveCamera(33, 1, 0.1, 40);
    c.position.set(0, 0, 4.2);
    const g = new THREE.Group();
    s.add(g);

    slots.push({
      id: 'caliper',
      el: tlEl,
      scene: s,
      camera: c,
      rootGroup: g,
      isCorner: true,
      loaded: false,
      fadeIn: 0,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        g.rotation.z = -0.32;
        g.rotation.x = 0.16 - v.localMouseY * 0.24 - smoothGlobalY * 0.05;
        g.rotation.y = 0.26 + Math.sin(t * 0.42) * 0.08 + v.localMouseX * 0.28 + smoothGlobalX * 0.06;
        g.scale.setScalar((0.92 + v.fadeIn * 0.08) * (1 + v.hoverAmt * 0.05));
        if (caliperSliderNode) {
          // Subtle precision jaw measurement sweep (widens slightly on hover)
          caliperSliderNode.position.x =
            caliperBaseX + Math.sin(t * 0.85) * 0.045 + v.hoverAmt * 0.08;
        }
      },
    });
  }

  // Object 2 (Upper-Right): Official Universal Robots UR5e 6-DOF Industrial Cobot Arm
  let urJoint1: THREE.Object3D | null = null;
  let urJoint2: THREE.Object3D | null = null;
  let urJoint3: THREE.Object3D | null = null;
  let urJoint5: THREE.Object3D | null = null;
  let urJ1Base = 0;
  let urJ2Base = 0;
  let urJ3Base = 0;
  let urJ5Base = 0;

  if (trEl) {
    const s = new THREE.Scene();
    configureStudioLighting(s, envRT.texture, 'product');
    const c = new THREE.PerspectiveCamera(33, 1, 0.1, 40);
    c.position.set(0, 0.05, 4.25);
    const g = new THREE.Group();
    s.add(g);

    slots.push({
      id: 'ur5e',
      el: trEl,
      scene: s,
      camera: c,
      rootGroup: g,
      isCorner: true,
      loaded: false,
      fadeIn: 0,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        g.rotation.x = 0.12 - v.localMouseY * 0.22 - smoothGlobalY * 0.05;
        g.rotation.y = -0.55 + Math.sin(t * 0.35) * 0.12 + v.localMouseX * 0.32 + smoothGlobalX * 0.06;
        g.scale.setScalar((0.92 + v.fadeIn * 0.08) * (1 + v.hoverAmt * 0.05));
        // Controlled collaborative-robot joint articulation
        if (urJoint1) urJoint1.rotation.z = urJ1Base + Math.sin(t * 0.55) * 0.16;
        if (urJoint2) urJoint2.rotation.z = urJ2Base + Math.cos(t * 0.48) * 0.07;
        if (urJoint3) urJoint3.rotation.z = urJ3Base - Math.cos(t * 0.48) * 0.09;
        if (urJoint5) urJoint5.rotation.z = urJ5Base + Math.sin(t * 0.8) * 0.14;
      },
    });
  }

  // Object 3 (Lower-Left): 1U 24-Port Managed Enterprise Network Switch
  if (blEl) {
    const s = new THREE.Scene();
    configureStudioLighting(s, envRT.texture, 'product');
    const c = new THREE.PerspectiveCamera(33, 1, 0.1, 40);
    c.position.set(0, 0, 4.2);
    const g = new THREE.Group();
    s.add(g);

    slots.push({
      id: 'switch',
      el: blEl,
      scene: s,
      camera: c,
      rootGroup: g,
      isCorner: true,
      loaded: false,
      fadeIn: 0,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        // 3/4 rackmount product angle revealing the 24 RJ45 ports, SFP+ cages & rack ears
        g.rotation.x = 0.32 - v.localMouseY * 0.22 + v.hoverAmt * 0.05 - v.pressAmt * 0.04;
        g.rotation.y = 0.34 + Math.sin(t * 0.38) * 0.08 + v.localMouseX * 0.28 + smoothGlobalX * 0.05;
        g.rotation.z = -0.06;
        g.scale.setScalar((0.92 + v.fadeIn * 0.08) * (1 + v.hoverAmt * 0.05 - v.pressAmt * 0.03));
      },
    });
  }

  // Object 4 (Lower-Right): Poly Haven CC0 Photogrammetry Industrial PCB Control Board
  if (brEl) {
    const s = new THREE.Scene();
    configureStudioLighting(s, envRT.texture, 'product');
    const c = new THREE.PerspectiveCamera(33, 1, 0.1, 40);
    c.position.set(0, 0, 4.15);
    const g = new THREE.Group();
    s.add(g);

    slots.push({
      id: 'pcb',
      el: brEl,
      scene: s,
      camera: c,
      rootGroup: g,
      isCorner: true,
      loaded: false,
      fadeIn: 0,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        // Angled PCB product presentation showing real traces, ICs, capacitors & solder points
        g.rotation.x = 0.88 - v.localMouseY * 0.24 + v.hoverAmt * 0.06;
        g.rotation.y = -0.34 + Math.sin(t * 0.40) * 0.11 + v.localMouseX * 0.28 + smoothGlobalX * 0.05;
        g.rotation.z = 0.14;
        g.scale.setScalar((0.92 + v.fadeIn * 0.08) * (1 + v.hoverAmt * 0.06 - v.pressAmt * 0.03));
      },
    });
  }

  function loadCornerModelsIfNeeded(): void {
    if (cornersLoadedStarted || isCompactMobile()) return;
    cornersLoadedStarted = true;

    const caliperSlot = slots.find((s) => s.id === 'caliper');
    if (caliperSlot) {
      loader.load('/models/digital-caliper.glb', (gltf) => {
        if (disposed) return;
        trackLoadedScene(gltf.scene, 1.25);
        caliperSliderNode = gltf.scene.getObjectByName('CaliperSlider') ?? null;
        if (caliperSliderNode) caliperBaseX = caliperSliderNode.position.x;
        caliperSlot.rootGroup.add(normalizeModelScale(gltf.scene, 2.22));
        caliperSlot.loaded = true;
      });
    }

    const urSlot = slots.find((s) => s.id === 'ur5e');
    if (urSlot) {
      loader.load('/models/ur5e-cobot.glb', (gltf) => {
        if (disposed) return;
        trackLoadedScene(gltf.scene, 1.25);
        urJoint1 = gltf.scene.getObjectByName('Joint1_Shoulder') ?? null;
        urJoint2 = gltf.scene.getObjectByName('Joint2_UpperArm') ?? null;
        urJoint3 = gltf.scene.getObjectByName('Joint3_Forearm') ?? null;
        urJoint5 = gltf.scene.getObjectByName('Joint5_Wrist2') ?? null;
        if (urJoint1) urJ1Base = urJoint1.rotation.z;
        if (urJoint2) urJ2Base = urJoint2.rotation.z;
        if (urJoint3) urJ3Base = urJoint3.rotation.z;
        if (urJoint5) urJ5Base = urJoint5.rotation.z;
        urSlot.rootGroup.add(normalizeModelScale(gltf.scene, 2.25));
        urSlot.loaded = true;
      });
    }

    const switchSlot = slots.find((s) => s.id === 'switch');
    if (switchSlot) {
      loader.load('/models/enterprise-switch.glb', (gltf) => {
        if (disposed) return;
        trackLoadedScene(gltf.scene, 1.3);
        switchSlot.rootGroup.add(normalizeModelScale(gltf.scene, 2.28));
        switchSlot.loaded = true;
      });
    }

    const pcbSlot = slots.find((s) => s.id === 'pcb');
    if (pcbSlot) {
      loader.load('/models/industrial-pcb.glb', (gltf) => {
        if (disposed) return;
        trackLoadedScene(gltf.scene, 1.2);
        pcbSlot.rootGroup.add(normalizeModelScale(gltf.scene, 2.12));
        pcbSlot.loaded = true;
      });
    }
  }

  loadCornerModelsIfNeeded();

  // Pointer hover / press listeners on the 4 corner slots
  const cleanups: Array<() => void> = [
    () => {
      heroFrameEl.removeEventListener('pointermove', onHeroMove);
      heroFrameEl.removeEventListener('pointerleave', onHeroLeave);
    },
  ];

  slots
    .filter((s) => s.isCorner)
    .forEach((v) => {
      const parentTrigger = v.el.closest<HTMLElement>('.hero-sticker') ?? v.el;

      const onEnter = () => {
        v.hovered = true;
      };
      const onLeave = () => {
        v.hovered = false;
        v.pressed = false;
        v.localMouseX = 0;
        v.localMouseY = 0;
      };
      const onMove = (e: PointerEvent) => {
        const r = parentTrigger.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        v.localMouseX = ((e.clientX - r.left) / r.width) * 2 - 1;
        v.localMouseY = -(((e.clientY - r.top) / r.height) * 2 - 1);
      };
      const onDown = () => {
        v.pressed = true;
      };
      const onUp = () => {
        v.pressed = false;
      };

      parentTrigger.addEventListener('pointerenter', onEnter);
      parentTrigger.addEventListener('pointerleave', onLeave);
      parentTrigger.addEventListener('pointermove', onMove, { passive: true });
      parentTrigger.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp, { passive: true });

      cleanups.push(() => {
        parentTrigger.removeEventListener('pointerenter', onEnter);
        parentTrigger.removeEventListener('pointerleave', onLeave);
        parentTrigger.removeEventListener('pointermove', onMove);
        parentTrigger.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
      });
    });

  const resize = () => {
    const w = Math.max(1, heroFrameEl.clientWidth);
    const h = Math.max(1, heroFrameEl.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompactMobile() ? 1.35 : 1.85));
    renderer.setSize(w, h, false);
    loadCornerModelsIfNeeded();
  };

  const ro = new ResizeObserver(resize);
  ro.observe(heroFrameEl);
  resize();

  let isVisible = true;
  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.01 }
  );
  io.observe(heroFrameEl);

  let rafId = 0;
  let elapsed = 0;
  let lastTime = performance.now();
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderFrame = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderFrame);
    if (!isVisible) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (!reducedMotion()) {
      elapsed += dt;
    }

    smoothGlobalX += (globalMouseX - smoothGlobalX) * 0.06;
    smoothGlobalY += (globalMouseY - smoothGlobalY) * 0.06;

    const canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.width <= 0 || canvasRect.height <= 0) return;

    renderer.setScissor(0, 0, canvasRect.width, canvasRect.height);
    renderer.clear();

    const mobile = isCompactMobile();

    for (const v of slots) {
      if (!v.loaded) continue;
      if (mobile && v.isCorner) continue;

      v.fadeIn = Math.min(1, v.fadeIn + dt * 2.4);
      v.hoverAmt += ((v.hovered ? 1 : 0) - v.hoverAmt) * 0.14;
      v.pressAmt += ((v.pressed ? 1 : 0) - v.pressAmt) * 0.25;

      v.update(elapsed, dt, v);

      const rect = v.el.getBoundingClientRect();
      if (
        rect.bottom < canvasRect.top ||
        rect.top > canvasRect.bottom ||
        rect.right < canvasRect.left ||
        rect.left > canvasRect.right ||
        rect.width <= 2 ||
        rect.height <= 2
      ) {
        continue;
      }

      const left = rect.left - canvasRect.left;
      const bottom = canvasRect.bottom - rect.bottom;
      const width = rect.width;
      const height = rect.height;

      v.camera.aspect = width / height;
      v.camera.updateProjectionMatrix();

      renderer.setViewport(left, bottom, width, height);
      renderer.setScissor(left, bottom, width, height);
      renderer.render(v.scene, v.camera);
    }
  };

  rafId = requestAnimationFrame(renderFrame);

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    cleanups.forEach((fn) => fn());
    ro.disconnect();
    io.disconnect();
    loadedDisposables.forEach((d) => d.dispose());
    envRT.dispose();
    renderer.dispose();
  };
}
