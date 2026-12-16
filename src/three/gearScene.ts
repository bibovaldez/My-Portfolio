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

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x171a1d);

  const cards: Array<[number, number, number, [number, number, number]]> = [
    [14, 7, 0xe9eae7, [0, 9, 7]],
    [10, 8, 0xdfe6ed, [9, 2, -4]],
    [10, 8, 0x8b9397, [-9, -2, 5]],
    [12, 5, 0xd8dde4, [0, -8, 6]],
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

  const rt = pmrem.fromScene(envScene, 0.1);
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

  renderer.setClearColor(0x171a1d, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const envRT = createStudioEnv(renderer);
  scene.environment = envRT.texture;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 9.2);

  scene.add(new THREE.HemisphereLight(0xe5e8e6, 0x303438, 0.52));

  const keyLight = new THREE.DirectionalLight(0xf7f2ea, 2.05);
  keyLight.position.set(6, 8, 9);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xe3e9ed, 0.72);
  rimLight.position.set(8, -4, -6);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight(0xc2ccd3, 0.48);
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
      color: 0x171a1d,
      metalness: 0.58,
      roughness: 0.61,
      envMapIntensity: 0.8,
    })
  );

  // Anodized color and neutral metal faces
  const faceMats = {
    px: trackMat(new THREE.MeshStandardMaterial({ color: 0xff4b1f, metalness: 0.62, roughness: 0.46 })), // Signal Orange
    nx: trackMat(new THREE.MeshStandardMaterial({ color: 0x347cf0, metalness: 0.64, roughness: 0.45 })), // Electric Blue
    py: trackMat(new THREE.MeshStandardMaterial({ color: 0xe9eae7, metalness: 0.77, roughness: 0.43 })), // Brushed Titanium
    ny: trackMat(new THREE.MeshStandardMaterial({ color: 0x303438, metalness: 0.76, roughness: 0.53 })), // Machined Steel
    pz: trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5d9, metalness: 0.82, roughness: 0.42 })),   // Brushed Silver
    nz: trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2227, metalness: 0.68, roughness: 0.57 })), // Dark Graphite
  };

  // Cubie bodies and inset face tiles
  const SPACING = 1.04;
  const CORE_SIZE = 0.96;
  const STICKER_SIZE = 0.8;
  const STICKER_DEPTH = 0.035;

  const coreGeo = trackGeo(new THREE.BoxGeometry(CORE_SIZE, CORE_SIZE, CORE_SIZE));
  const stickerGeo = trackGeo(new THREE.BoxGeometry(STICKER_SIZE, STICKER_SIZE, STICKER_DEPTH));

  // Fixed inspection angle
  const cubeRoot = new THREE.Group();
  scene.add(cubeRoot);

  // Inner group holds all 27 cubies
  const cubieContainer = new THREE.Group();
  cubeRoot.add(cubieContainer);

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

  cubeRoot.rotation.set(0.44, -0.64, 0.04);

  const parent = canvas.parentElement ?? sectionEl;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let sizeChanged = true;
  let previousProgress = -1;
  let frameId = 0;

  function render() {
    frameId = 0;
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    if (!width || !height) return;

    if (sizeChanged) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      cubeRoot.scale.setScalar(Math.min(0.92, 0.84 * camera.aspect));
    }

    const rect = sectionEl.getBoundingClientRect();
    const travel = Math.max(1, rect.height - window.innerHeight);
    const scrollProgress = -rect.top / travel;
    const progress = reducedMotion.matches ? 1 : THREE.MathUtils.clamp((scrollProgress - 0.04) / 0.88, 0, 1);
    if (!sizeChanged && progress === previousProgress) return;

    applySolveProgress(progress);
    renderer.render(scene, camera);
    previousProgress = progress;
    sizeChanged = false;
  }

  const requestRender = () => {
    if (visible && !frameId) frameId = requestAnimationFrame(render);
  };
  const resize = () => {
    sizeChanged = true;
    requestRender();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(parent);
  resizeObserver.observe(sectionEl);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    requestRender();
  });
  intersectionObserver.observe(sectionEl);
  window.addEventListener('scroll', requestRender, { passive: true });
  window.addEventListener('resize', resize);
  canvas.addEventListener('webglcontextrestored', resize);
  reducedMotion.addEventListener('change', requestRender);

  return () => {
    cancelAnimationFrame(frameId);
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    window.removeEventListener('scroll', requestRender);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextrestored', resize);
    reducedMotion.removeEventListener('change', requestRender);
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    envRT.dispose();
    renderer.dispose();
  };
}
