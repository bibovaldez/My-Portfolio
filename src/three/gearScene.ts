import * as THREE from 'three';

interface CubieEntry {
  mesh: THREE.Group;
  /** Logical integer grid position in {-1, 0, 1}^3 when solved */
  ix: number;
  iy: number;
  iz: number;
}

interface SliceMove {
  axis: 'x' | 'y' | 'z';
  layer: -1 | 0 | 1;
  /** +1 = +90deg, -1 = -90deg (direction to UNDO scramble -> SOLVE) */
  dir: 1 | -1;
}

function createStudioEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0f14);

  const cards: Array<[number, number, number, [number, number, number]]> = [
    [14, 7, 0xffffff, [0, 9, 7]],
    [10, 8, 0xff6b35, [9, 2, -4]],
    [10, 8, 0x3b82f6, [-9, -2, 5]],
    [12, 5, 0xe2e8f0, [0, -8, 6]],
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

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * 3D Photorealistic Matte-Carbon & Machined-Metal Rubik's Cube for #services:
 * Starts scrambled at the top of #services and physically solves itself
 * slice-by-slice across 6 authentic 90-degree face rotations as the user scrolls down!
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
  renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const envRT = createStudioEnv(renderer);
  scene.environment = envRT.texture;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 9.2);

  scene.add(new THREE.HemisphereLight(0xf1f5ff, 0x0b0f14, 0.95));

  const keyLight = new THREE.DirectionalLight(0xfff9f2, 2.7);
  keyLight.position.set(6, 8, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xff5a1f, 2.2);
  rimLight.position.set(8, -4, -6);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0x3b82f6, 1.7);
  fillLight.position.set(-7, 3, 5);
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

  // Matte-carbon cubie body
  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x11161e,
      metalness: 0.45,
      roughness: 0.38,
      envMapIntensity: 1.1,
    })
  );

  // Cohesive industrial-masculine sticker palette (6 faces)
  const faceMats = {
    px: trackMat(new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.32, roughness: 0.24 })), // Forged Orange
    nx: trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, metalness: 0.38, roughness: 0.24 })), // Steel Blue
    py: trackMat(new THREE.MeshStandardMaterial({ color: 0xeceee9, metalness: 0.45, roughness: 0.22 })), // Machined Titanium
    ny: trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.42, roughness: 0.26 })), // Precision Amber
    pz: trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d7e0, metalness: 0.78, roughness: 0.2 })),  // Brushed Silver
    nz: trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.28 })), // Dark Slate Steel
  };

  // Rounded-bevel cubie core + recessed glossy sticker tiles
  const SPACING = 1.04;
  const CORE_SIZE = 0.96;
  const STICKER_SIZE = 0.8;
  const STICKER_DEPTH = 0.035;

  const coreGeo = trackGeo(new THREE.BoxGeometry(CORE_SIZE, CORE_SIZE, CORE_SIZE));
  const stickerGeo = trackGeo(new THREE.BoxGeometry(STICKER_SIZE, STICKER_SIZE, STICKER_DEPTH));

  // Outer group handles overall 3D presentation angle & cursor parallax
  const cubeRoot = new THREE.Group();
  scene.add(cubeRoot);

  // Inner group holds all 27 cubies
  const cubieContainer = new THREE.Group();
  cubeRoot.add(cubieContainer);

  // Temporary pivot used to cleanly rotate a 9-cubie slice
  const slicePivot = new THREE.Group();
  cubieContainer.add(slicePivot);

  const cubies: CubieEntry[] = [];

  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const g = new THREE.Group();
        const core = new THREE.Mesh(coreGeo, bodyMat);
        g.add(core);

        const offset = CORE_SIZE / 2 + STICKER_DEPTH / 2 - 0.004;

        if (x === 1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.px);
          s.position.x = offset;
          s.rotation.y = Math.PI / 2;
          g.add(s);
        }
        if (x === -1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.nx);
          s.position.x = -offset;
          s.rotation.y = -Math.PI / 2;
          g.add(s);
        }
        if (y === 1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.py);
          s.position.y = offset;
          s.rotation.x = -Math.PI / 2;
          g.add(s);
        }
        if (y === -1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.ny);
          s.position.y = -offset;
          s.rotation.x = Math.PI / 2;
          g.add(s);
        }
        if (z === 1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.pz);
          s.position.z = offset;
          g.add(s);
        }
        if (z === -1) {
          const s = new THREE.Mesh(stickerGeo, faceMats.nz);
          s.position.z = -offset;
          s.rotation.y = Math.PI;
          g.add(s);
        }

        g.position.set(x * SPACING, y * SPACING, z * SPACING);
        cubieContainer.add(g);
        cubies.push({ mesh: g, ix: x, iy: y, iz: z });
      }
    }
  }

  // 6 authentic solve moves (applied in reverse to scramble at t=0, then solved 0 -> 1 on scroll!)
  const SOLVE_MOVES: SliceMove[] = [
    { axis: 'y', layer: 1, dir: 1 },
    { axis: 'x', layer: 1, dir: -1 },
    { axis: 'z', layer: 1, dir: 1 },
    { axis: 'x', layer: -1, dir: 1 },
    { axis: 'y', layer: -1, dir: -1 },
    { axis: 'z', layer: -1, dir: -1 },
  ];

  // Precompute exact solved -> scrambled cubie transforms for each move boundary (0..6)
  // State 6 = solved; State 0 = scrambled (6 moves away from solved).
  // Working backwards from solved guarantees 100% exact deterministic scroll scrubbing in BOTH directions!
  interface CubieTransform {
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
    grid: [number, number, number];
  }

  const states: CubieTransform[][] = new Array(SOLVE_MOVES.length + 1);

  // State N (solved)
  states[SOLVE_MOVES.length] = cubies.map((c) => ({
    pos: new THREE.Vector3(c.ix * SPACING, c.iy * SPACING, c.iz * SPACING),
    quat: new THREE.Quaternion(),
    grid: [c.ix, c.iy, c.iz],
  }));

  const axisVec = (axis: 'x' | 'y' | 'z'): THREE.Vector3 =>
    axis === 'x' ? new THREE.Vector3(1, 0, 0) : axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);

  // Walk backward from Solved (N) -> Scrambled (0) by applying inverse of each solve move
  for (let m = SOLVE_MOVES.length - 1; m >= 0; m--) {
    const move = SOLVE_MOVES[m];
    const nextState = states[m + 1];
    const invAngle = -move.dir * (Math.PI / 2);
    const rotQ = new THREE.Quaternion().setFromAxisAngle(axisVec(move.axis), invAngle);

    states[m] = nextState.map((ct) => {
      const layerCoord = move.axis === 'x' ? ct.grid[0] : move.axis === 'y' ? ct.grid[1] : ct.grid[2];
      if (layerCoord !== move.layer) {
        return {
          pos: ct.pos.clone(),
          quat: ct.quat.clone(),
          grid: [ct.grid[0], ct.grid[1], ct.grid[2]],
        };
      }
      const newPos = ct.pos.clone().applyQuaternion(rotQ);
      const newQuat = rotQ.clone().multiply(ct.quat);
      const gx = Math.round(newPos.x / SPACING);
      const gy = Math.round(newPos.y / SPACING);
      const gz = Math.round(newPos.z / SPACING);
      return {
        pos: new THREE.Vector3(gx * SPACING, gy * SPACING, gz * SPACING),
        quat: newQuat,
        grid: [gx, gy, gz],
      };
    });
  }

  const tempQ = new THREE.Quaternion();
  const tempV = new THREE.Vector3();

  /** Apply exact interpolated solve progress p in [0, 1] across the 6 moves */
  function applySolveProgress(p: number): void {
    const total = SOLVE_MOVES.length;
    const clamped = Math.max(0, Math.min(1, p));
    const scaled = clamped * total;
    const moveIdx = Math.min(total - 1, Math.floor(scaled));
    const localT = smoothstep(clamped >= 1 ? 1 : scaled - moveIdx);

    const baseState = states[moveIdx];
    const move = SOLVE_MOVES[moveIdx];
    const angle = move.dir * (Math.PI / 2) * localT;
    tempQ.setFromAxisAngle(axisVec(move.axis), angle);

    for (let i = 0; i < cubies.length; i++) {
      const ct = baseState[i];
      const layerCoord = move.axis === 'x' ? ct.grid[0] : move.axis === 'y' ? ct.grid[1] : ct.grid[2];

      if (layerCoord === move.layer) {
        tempV.copy(ct.pos).applyQuaternion(tempQ);
        cubies[i].mesh.position.copy(tempV);
        cubies[i].mesh.quaternion.copy(tempQ).multiply(ct.quat);
      } else {
        cubies[i].mesh.position.copy(ct.pos);
        cubies[i].mesh.quaternion.copy(ct.quat);
      }
    }
  }

  // Start slightly scrambled at initial pose
  applySolveProgress(0);
  cubeRoot.rotation.set(0.46, -0.62, 0.08);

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
    const scale = w < 640 ? 0.62 : w < 1024 ? 0.78 : 0.92;
    cubeRoot.scale.setScalar(scale);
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
      smoothScroll += (rawScroll - smoothScroll) * 0.1;

      smoothPointerX += (targetPointerX - smoothPointerX) * 0.06;
      smoothPointerY += (targetPointerY - smoothPointerY) * 0.06;

      // Solve the Rubik's Cube smoothly between 5% and 92% of #services scroll!
      const solveP = Math.max(0, Math.min(1, (smoothScroll - 0.04) / 0.88));
      applySolveProgress(solveP);

      // Gentle 3D presentation orbit + cursor tilt so all 3 visible faces catch studio light
      cubeRoot.rotation.y = -0.62 + elapsed * 0.24 + smoothScroll * Math.PI * 1.2 + smoothPointerX * 0.35;
      cubeRoot.rotation.x = 0.44 + Math.sin(elapsed * 0.45) * 0.1 + smoothPointerY * 0.25;
      cubeRoot.position.y = Math.sin(elapsed * 1.0) * 0.12;
    }

    renderer.render(scene, camera);
  };

  if (reducedMotion) {
    applySolveProgress(1); // Show solved state cleanly if reduced motion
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
