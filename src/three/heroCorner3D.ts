import * as THREE from 'three';

interface CornerView {
  el: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  hovered: boolean;
  pressed: boolean;
  hoverAmt: number;
  pressAmt: number;
  localMouseX: number;
  localMouseY: number;
  update: (t: number, dt: number, view: CornerView) => void;
}

function createStudioEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0f14);

  const cards: Array<[number, number, number, [number, number, number]]> = [
    [12, 6, 0xffffff, [0, 8, 6]],
    [9, 7, 0xff6b35, [8, 2, -3]],
    [9, 7, 0x3b82f6, [-8, -2, 4]],
    [10, 5, 0xd8e3f2, [0, -7, 5]],
  ];

  const disposables: Array<{ dispose: () => void }> = [];
  for (const [w, h, color, pos] of cards) {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    disposables.push(g, m);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  disposables.forEach((d) => d.dispose());
  pmrem.dispose();
  return rt;
}

function createChamferedSquareShape(size: number, bevel: number): THREE.Shape {
  const h = size / 2;
  const b = Math.min(bevel, h * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-h + b, -h);
  s.lineTo(h - b, -h);
  s.lineTo(h, -h + b);
  s.lineTo(h, h - b);
  s.lineTo(h - b, h);
  s.lineTo(-h + b, h);
  s.lineTo(-h, h - b);
  s.lineTo(-h, -h + b);
  s.closePath();
  return s;
}

function createLightningBoltShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0.12, 0.95);
  s.lineTo(-0.56, 0.05);
  s.lineTo(-0.08, 0.05);
  s.lineTo(-0.24, -0.95);
  s.lineTo(0.56, 0.02);
  s.lineTo(0.08, 0.02);
  s.closePath();
  return s;
}

/**
 * Renders 4 distinct, tactile 3D objects inside the 4 corner Hero slots using
 * ONE shared scissored WebGLRenderer (zero multi-context overhead):
 *  - TL (#sticker-tl): 3D Titanium Torus-Knot / Orbital AI Core
 *  - TR (#sticker-tr): 3D Steel-Blue Geodesic Globe + Tilted Equatorial Ring ("PH · GLOBAL REMOTE")
 *  - BL (#sticker-bl): 3D Tactile Mechanical Keyboard Switch / Keycap ("SELECTED WORK ↓")
 *  - BR (#sticker-br): 3D Anodized Forged-Orange Power Bolt & Hex Reactor ("HIRE ME")
 */
export function initHeroCorner3D(
  canvas: HTMLCanvasElement,
  heroFrameEl: HTMLElement
): () => void {
  const tlEl = document.getElementById('sticker-tl-3d');
  const trEl = document.getElementById('sticker-tr-3d');
  const blEl = document.getElementById('sticker-bl-3d');
  const brEl = document.getElementById('sticker-br-3d');

  if (!tlEl || !trEl || !blEl || !brEl) {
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

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);

  const envRT = createStudioEnv(renderer);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6eaf0,
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: 1.45,
    })
  );

  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x151b24,
      metalness: 0.82,
      roughness: 0.34,
      envMapIntensity: 1.15,
    })
  );

  const orangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      metalness: 0.68,
      roughness: 0.24,
      emissive: new THREE.Color(0xff3d00),
      emissiveIntensity: 0.14,
      envMapIntensity: 1.35,
    })
  );

  const blueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.78,
      roughness: 0.22,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 0.14,
      envMapIntensity: 1.35,
    })
  );

  const blueWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      wireframe: true,
      transparent: true,
      opacity: 0.75,
    })
  );

  function addStudioLights(s: THREE.Scene): void {
    s.environment = envRT.texture;
    s.add(new THREE.HemisphereLight(0xf1f5ff, 0x0b0f14, 0.95));
    const key = new THREE.DirectionalLight(0xfff8f0, 2.6);
    key.position.set(4, 6, 7);
    s.add(key);
    const rim = new THREE.DirectionalLight(0xff5a1f, 2.2);
    rim.position.set(5, -4, -4);
    s.add(rim);
    const fill = new THREE.DirectionalLight(0x3b82f6, 1.6);
    fill.position.set(-5, 2, 4);
    s.add(fill);
  }

  // =========================================================================
  // 1. TOP-LEFT: 3D Brushed-Titanium Torus-Knot & Orange Gyro Core
  // =========================================================================
  const sceneTL = new THREE.Scene();
  addStudioLights(sceneTL);
  const camTL = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camTL.position.set(0, 0, 4.4);

  const tlGroup = new THREE.Group();
  const knotMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusKnotGeometry(0.66, 0.19, 96, 20, 2, 3)),
    titaniumMat
  );
  const tlInnerSphere = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.38, 0)),
    orangeMat
  );
  const tlRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.16, 0.045, 16, 64)),
    orangeMat
  );
  tlGroup.add(knotMesh, tlInnerSphere, tlRing);
  sceneTL.add(tlGroup);

  // =========================================================================
  // 2. TOP-RIGHT: 3D Geodesic Global Remote Sphere + Orbital Ping Satellite
  // =========================================================================
  const sceneTR = new THREE.Scene();
  addStudioLights(sceneTR);
  const camTR = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camTR.position.set(0, 0, 4.4);

  const trGroup = new THREE.Group();
  const globeCore = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.82, 1)),
    carbonMat
  );
  const globeWire = new THREE.Mesh(
    trackGeo(new THREE.IcosahedronGeometry(0.85, 1)),
    blueWireMat
  );
  const equatorRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.18, 0.045, 16, 64)),
    blueMat
  );
  equatorRing.rotation.x = Math.PI * 0.36;
  equatorRing.rotation.y = -0.25;

  const pingDot = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.13, 16, 16)),
    orangeMat
  );
  trGroup.add(globeCore, globeWire, equatorRing, pingDot);
  sceneTR.add(trGroup);

  // =========================================================================
  // 3. BOTTOM-LEFT ("SELECTED WORK ↓"): 3D Mechanical Keyboard Keycap Switch
  // =========================================================================
  const sceneBL = new THREE.Scene();
  addStudioLights(sceneBL);
  const camBL = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camBL.position.set(0, 0, 4.5);

  const blGroup = new THREE.Group();
  // Dark carbon mechanical switch base housing
  const switchBaseGeo = trackGeo(
    new THREE.ExtrudeGeometry(createChamferedSquareShape(1.9, 0.28), {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 3,
    })
  );
  switchBaseGeo.center();
  const switchBase = new THREE.Mesh(switchBaseGeo, carbonMat);
  switchBase.position.z = -0.32;

  // Glowing forged-orange MX switch stem
  const switchStem = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.95, 0.95, 0.32)),
    orangeMat
  );
  switchStem.position.z = -0.06;

  // Brushed-titanium sculpted 3D keycap top (physically depresses on hover/click!)
  const keycapGroup = new THREE.Group();
  const keycapGeo = trackGeo(
    new THREE.ExtrudeGeometry(createChamferedSquareShape(1.56, 0.24), {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.08,
      bevelSegments: 4,
    })
  );
  keycapGeo.center();
  const keycapTop = new THREE.Mesh(keycapGeo, titaniumMat);
  keycapTop.position.z = 0.22;

  // Orange inlaid down-arrow chevron on the 3D keycap face
  const arrowStem = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.56, 0.08)),
    orangeMat
  );
  arrowStem.position.set(0, 0.06, 0.48);
  const arrowHeadL = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.36, 0.08)),
    orangeMat
  );
  arrowHeadL.position.set(-0.11, -0.15, 0.48);
  arrowHeadL.rotation.z = -Math.PI / 4;
  const arrowHeadR = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.14, 0.36, 0.08)),
    orangeMat
  );
  arrowHeadR.position.set(0.11, -0.15, 0.48);
  arrowHeadR.rotation.z = Math.PI / 4;

  keycapGroup.add(keycapTop, arrowStem, arrowHeadL, arrowHeadR);
  blGroup.add(switchBase, switchStem, keycapGroup);
  blGroup.rotation.set(-0.34, 0.32, -0.08);
  sceneBL.add(blGroup);

  // =========================================================================
  // 4. BOTTOM-RIGHT ("HIRE ME"): 3D Forged-Orange Power Bolt & Hex Reactor
  // =========================================================================
  const sceneBR = new THREE.Scene();
  addStudioLights(sceneBR);
  const camBR = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
  camBR.position.set(0, 0, 4.5);

  const brGroup = new THREE.Group();
  // Machined 6-sided titanium hex bezel
  const hexBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.12, 0.11, 16, 6)),
    titaniumMat
  );
  hexBezel.rotation.z = Math.PI / 6;

  const darkBacking = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 0.22, 6)),
    carbonMat
  );
  darkBacking.rotation.x = Math.PI / 2;
  darkBacking.rotation.y = Math.PI / 6;
  darkBacking.position.z = -0.14;

  // Extruded 3D Forged-Orange Lightning / Launch Bolt
  const boltGeo = trackGeo(
    new THREE.ExtrudeGeometry(createLightningBoltShape(), {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    })
  );
  boltGeo.center();
  const boltMesh = new THREE.Mesh(boltGeo, orangeMat);
  boltMesh.position.z = 0.1;

  brGroup.add(darkBacking, hexBezel, boltMesh);
  brGroup.rotation.set(-0.18, -0.28, 0);
  sceneBR.add(brGroup);

  // =========================================================================
  // INTERACTIVE VIEW REGISTRY
  // =========================================================================
  const views: CornerView[] = [
    {
      el: tlEl,
      scene: sceneTL,
      camera: camTL,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        knotMesh.rotation.x = t * 0.55 + v.localMouseY * 0.4;
        knotMesh.rotation.y = t * 0.75 + v.localMouseX * 0.4;
        tlInnerSphere.rotation.y = -t * 1.1;
        tlRing.rotation.x = Math.PI * 0.25 + Math.sin(t * 0.8) * 0.2;
        tlRing.rotation.y = t * 0.4;
        tlGroup.scale.setScalar(1 + v.hoverAmt * 0.08);
      },
    },
    {
      el: trEl,
      scene: sceneTR,
      camera: camTR,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        globeCore.rotation.y = t * 0.38;
        globeWire.rotation.y = t * 0.38;
        const orbitA = t * 1.4;
        pingDot.position.set(
          Math.cos(orbitA) * 1.18,
          Math.sin(orbitA) * 0.52,
          Math.sin(orbitA) * 0.95
        );
        trGroup.rotation.y = v.localMouseX * 0.45;
        trGroup.rotation.x = -v.localMouseY * 0.35;
        trGroup.scale.setScalar(1 + v.hoverAmt * 0.08);
      },
    },
    {
      el: blEl,
      scene: sceneBL,
      camera: camBL,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        // Tactile 3D mechanical keycap depression on hover & active click!
        const depress = v.hoverAmt * 0.12 + v.pressAmt * 0.22;
        keycapGroup.position.z = -depress;
        blGroup.rotation.x = -0.34 + Math.sin(t * 1.3) * 0.05 - v.localMouseY * 0.32 + v.hoverAmt * 0.12;
        blGroup.rotation.y = 0.32 + Math.cos(t * 1.1) * 0.06 + v.localMouseX * 0.36;
        blGroup.scale.setScalar(1 + v.hoverAmt * 0.07);
      },
    },
    {
      el: brEl,
      scene: sceneBR,
      camera: camBR,
      hovered: false,
      pressed: false,
      hoverAmt: 0,
      pressAmt: 0,
      localMouseX: 0,
      localMouseY: 0,
      update: (t, _dt, v) => {
        boltMesh.rotation.y = Math.sin(t * 1.8) * 0.22 + v.hoverAmt * 0.35;
        boltMesh.position.z = 0.1 + v.hoverAmt * 0.16 - v.pressAmt * 0.12;
        hexBezel.rotation.z = Math.PI / 6 + t * (0.25 + v.hoverAmt * 0.9);
        brGroup.rotation.x = -0.18 - v.localMouseY * 0.36;
        brGroup.rotation.y = -0.28 + v.localMouseX * 0.42;
        brGroup.scale.setScalar(1 + v.hoverAmt * 0.09 - v.pressAmt * 0.04);
      },
    },
  ];

  // Attach interactive pointer listeners to each corner badge wrapper
  const cleanups: Array<() => void> = [];
  views.forEach((v) => {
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
    renderer.setSize(w, h, false);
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

  let disposed = false;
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

    const canvasRect = canvas.getBoundingClientRect();
    if (canvasRect.width <= 0 || canvasRect.height <= 0) return;

    renderer.setScissor(0, 0, canvasRect.width, canvasRect.height);
    renderer.clear();

    for (const v of views) {
      const targetH = v.hovered ? 1 : 0;
      const targetP = v.pressed ? 1 : 0;
      v.hoverAmt += (targetH - v.hoverAmt) * 0.16;
      v.pressAmt += (targetP - v.pressAmt) * 0.28;

      v.update(elapsed, dt, v);

      const rect = v.el.getBoundingClientRect();
      if (
        rect.bottom < canvasRect.top ||
        rect.top > canvasRect.bottom ||
        rect.right < canvasRect.left ||
        rect.left > canvasRect.right ||
        rect.width <= 0 ||
        rect.height <= 0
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
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    envRT.dispose();
    renderer.dispose();
  };
}
