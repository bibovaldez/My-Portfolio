import * as THREE from 'three';

function createChamferedBlockGeometry(size: number, bevel: number, depth: number): THREE.ExtrudeGeometry {
  const h = size / 2;
  const b = Math.min(bevel, h * 0.4);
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

  const hole = new THREE.Path();
  hole.absarc(0, 0, size * 0.24, 0, Math.PI * 2, true);
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 4,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0f14);

  const disposables: Array<{ dispose: () => void }> = [];
  const cards: Array<[number, number, number, [number, number, number]]> = [
    [14, 7, 0xffffff, [0, 9, 6]],
    [10, 8, 0xff6b35, [9, 2, -4]],
    [10, 8, 0x3b82f6, [-9, -2, 5]],
    [12, 5, 0xd8e3f2, [0, -8, 5]],
  ];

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

/**
 * 3D Modular Isometric Automation Reactor for #services:
 * Replaces flat spur gears with a sculptural 3-tier chamfered titanium command core,
 * glowing forged-orange octahedron reactor, intersecting steel-blue & titanium gimbals,
 * and 4 orbiting modular workflow nodes driven by scroll progress + cursor parallax.
 */
export function initGearScene(canvas: HTMLCanvasElement, sectionEl: HTMLElement): () => void {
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
  renderer.toneMappingExposure = 1.22;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const envRT = createStudioEnvironment(renderer);
  scene.environment = envRT.texture;

  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0, 8.2);

  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x0b0f14, 0.85));

  const keyLight = new THREE.DirectionalLight(0xfff7ee, 2.7);
  keyLight.position.set(6, 8, 8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff5a1f, 2.5);
  rimLight.position.set(7, -4, -6);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x3b82f6, 1.8);
  fillLight.position.set(-7, -2, 5);
  scene.add(fillLight);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0e5ec,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 1.45,
    })
  );

  const orangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      metalness: 0.72,
      roughness: 0.25,
      emissive: new THREE.Color(0xff3d00),
      emissiveIntensity: 0.16,
      envMapIntensity: 1.3,
    })
  );

  const steelBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.82,
      roughness: 0.22,
      emissive: new THREE.Color(0x1d4ed8),
      emissiveIntensity: 0.12,
      envMapIntensity: 1.35,
    })
  );

  const darkCarbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161d27,
      metalness: 0.88,
      roughness: 0.34,
      envMapIntensity: 1.15,
    })
  );

  const assembly = new THREE.Group();
  scene.add(assembly);

  // 1. Central 3-Layer Intersecting Chamfered Titanium Frame Cage
  const cageGroup = new THREE.Group();
  const frameGeo = trackGeo(createChamferedBlockGeometry(1.85, 0.34, 0.28));

  const frameXY = new THREE.Mesh(frameGeo, titaniumMat);
  const frameXZ = new THREE.Mesh(frameGeo, darkCarbonMat);
  frameXZ.rotation.x = Math.PI / 2;
  const frameYZ = new THREE.Mesh(frameGeo, titaniumMat);
  frameYZ.rotation.y = Math.PI / 2;

  // Glowing forged-orange inner octahedron reactor crystal
  const coreCrystal = new THREE.Mesh(
    trackGeo(new THREE.OctahedronGeometry(0.58, 0)),
    orangeMat
  );

  cageGroup.add(frameXY, frameXZ, frameYZ, coreCrystal);
  assembly.add(cageGroup);

  // 2. Dual Precision Gimbal Rings
  const outerRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.25, 0.065, 20, 96)),
    titaniumMat
  );
  outerRing.rotation.x = Math.PI * 0.28;
  assembly.add(outerRing);

  const innerRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.78, 0.05, 18, 84)),
    steelBlueMat
  );
  innerRing.rotation.y = Math.PI * 0.32;
  assembly.add(innerRing);

  // 3. Four Orbiting Isometric Workflow Modules
  const satGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.42));
  const satMats = [orangeMat, steelBlueMat, titaniumMat, orangeMat];
  const satellites: THREE.Mesh[] = satMats.map((m) => {
    const mesh = new THREE.Mesh(satGeo, m);
    assembly.add(mesh);
    return mesh;
  });

  assembly.rotation.set(0.32, -0.38, 0.08);

  let targetPointerX = 0;
  let targetPointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let smoothScroll = 0;
  let isVisible = true;
  let disposed = false;
  let rafId = 0;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onPointerMove = (e: PointerEvent) => {
    if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
    targetPointerX = (e.clientX / window.innerWidth) * 2 - 1;
    targetPointerY = (e.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const resize = () => {
    const parent = canvas.parentElement ?? sectionEl;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const scale = w < 640 ? 0.72 : w < 1024 ? 0.88 : 1.05;
    assembly.scale.setScalar(scale);
    camera.updateProjectionMatrix();
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement ?? sectionEl);
  resize();

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.01 }
  );
  io.observe(sectionEl);

  let elapsed = 0;
  let lastTime = performance.now();

  const renderFrame = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(renderFrame);
    if (!isVisible) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!reducedMotion) {
      elapsed += dt;

      const rect = sectionEl.getBoundingClientRect();
      const totalScroll = Math.max(1, rect.height - window.innerHeight);
      const rawScroll = Math.max(0, Math.min(1, -rect.top / totalScroll));
      smoothScroll += (rawScroll - smoothScroll) * 0.08;

      smoothPointerX += (targetPointerX - smoothPointerX) * 0.06;
      smoothPointerY += (targetPointerY - smoothPointerY) * 0.06;

      const spin = elapsed * 0.32 + smoothScroll * Math.PI * 2.4;
      cageGroup.rotation.y = spin;
      cageGroup.rotation.x = elapsed * 0.18 + smoothScroll * Math.PI * 0.9;
      coreCrystal.rotation.y = -spin * 1.6;
      coreCrystal.scale.setScalar(1 + Math.sin(elapsed * 2.4) * 0.06);

      outerRing.rotation.z = spin * 0.65;
      outerRing.rotation.x = Math.PI * 0.28 + Math.sin(elapsed * 0.5) * 0.18;

      innerRing.rotation.z = -spin * 0.85;
      innerRing.rotation.y = Math.PI * 0.32 + Math.cos(elapsed * 0.6) * 0.2;

      // Expand & orbit the 4 modular cubes as the user scrolls through Services
      const orbitRadius = 2.55 + Math.sin(smoothScroll * Math.PI) * 0.35;
      satellites.forEach((sat, idx) => {
        const a = elapsed * 0.48 + (idx * Math.PI) / 2 + smoothScroll * Math.PI * 1.5;
        sat.position.set(
          Math.cos(a) * orbitRadius,
          Math.sin(a * 1.5) * 0.75,
          Math.sin(a) * (orbitRadius * 0.65)
        );
        sat.rotation.set(a * 1.1, a * 0.8, 0);
      });

      assembly.rotation.y = -0.35 + smoothPointerX * 0.28;
      assembly.rotation.x = 0.28 + smoothPointerY * 0.22;
    }

    renderer.render(scene, camera);
  };

  if (reducedMotion) {
    renderer.render(scene, camera);
  } else {
    rafId = requestAnimationFrame(renderFrame);
  }

  return () => {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('pointermove', onPointerMove);
    ro.disconnect();
    io.disconnect();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    envRT.dispose();
    renderer.dispose();
  };
}
