import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const MODEL_SLOTS = [
  { id: 'hero-watch-3d', file: 'watch-movement', pose: [-0.16, 0.14, -0.72], size: 2.02 },
  { id: 'sticker-tl-3d', file: 'digital-caliper', pose: [0.19, 0.28, -0.21], size: 2.58 },
  { id: 'sticker-tr-3d', file: 'ur5e-cobot', pose: [0.12, -0.55, 0], size: 2.25 },
  { id: 'sticker-bl-3d', file: 'enterprise-switch', pose: [0.32, 0.34, -0.06], size: 2.66 },
  { id: 'sticker-br-3d', file: 'industrial-pcb', pose: [0.88, -0.34, 0.14], size: 2.18 },
] as const;

function fitModel(model: THREE.Object3D, size: number): THREE.Group {
  const bounds = new THREE.Box3().setFromObject(model);
  const dimensions = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = size / Math.max(dimensions.x, dimensions.y, dimensions.z, 0.0001);
  const mount = new THREE.Group();
  mount.scale.setScalar(scale);
  mount.position.copy(center.multiplyScalar(-scale));
  mount.add(model);
  return mount;
}

export function initHeroCorner3D(canvas: HTMLCanvasElement, frame: HTMLElement): () => void {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return () => {};
  }

  renderer.setClearColor(0x171a1d, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setScissorTest(true);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.1);
  room.dispose();
  pmrem.dispose();

  const slots = MODEL_SLOTS.flatMap((spec, index) => {
    const element = document.getElementById(spec.id);
    if (!element) return [];

    const scene = new THREE.Scene();
    const centerpiece = index === 0;
    scene.environment = environment.texture;
    scene.environmentIntensity = centerpiece ? 0.19 : 0.82;

    const key = new THREE.DirectionalLight(0xf6f1e9, centerpiece ? 0.35 : 1.85);
    key.position.set(4.2, 6.2, 6.5);
    const rim = new THREE.DirectionalLight(0xdce4e9, centerpiece ? 0.12 : 0.84);
    rim.position.set(-5, 3.2, -3.5);
    scene.add(key, rim, new THREE.HemisphereLight(0xe1e5e4, 0x303438, centerpiece ? 0.12 : 0.46));

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    const root = new THREE.Group();
    const [x, y, z] = spec.pose;
    root.rotation.set(x, y, z);
    scene.add(root);
    return [{ spec, element, scene, camera, root }];
  });

  let frameId = 0;
  let disposed = false;
  const resources = new Set<{ dispose: () => void }>();
  const render = () => {
    frameId = 0;
    const canvasBounds = canvas.getBoundingClientRect();
    if (!canvasBounds.width || !canvasBounds.height) return;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(canvasBounds.width, canvasBounds.height, false);
    renderer.setScissor(0, 0, canvasBounds.width, canvasBounds.height);
    renderer.clear();

    for (const { scene, camera, element, root } of slots) {
      if (!root.children.length) continue;
      const bounds = element.getBoundingClientRect();
      if (!bounds.width || !bounds.height) continue;

      const left = bounds.left - canvasBounds.left;
      const bottom = canvasBounds.bottom - bounds.bottom;
      camera.aspect = bounds.width / bounds.height;
      camera.position.z = 4.2 / Math.min(1, camera.aspect);
      camera.updateProjectionMatrix();

      renderer.setScissor(left, bottom, bounds.width, bounds.height);
      renderer.setViewport(left, bottom, bounds.width, bounds.height);
      renderer.render(scene, camera);
    }
  };

  const requestRender = () => {
    if (!frameId && !disposed) frameId = requestAnimationFrame(render);
  };
  const observer = new ResizeObserver(requestRender);
  observer.observe(frame);
  slots.forEach(({ element }) => observer.observe(element));

  const loader = new GLTFLoader();
  for (const { spec, root } of slots) {
    loader.load(`/models/${spec.file}.glb`, ({ scene }) => {
      const modelResources = new Set<{ dispose: () => void }>();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        modelResources.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          modelResources.add(material);
          if (material instanceof THREE.MeshStandardMaterial && !material.roughnessMap) {
            // Keep the scanned textures, and soften mirror highlights on untextured parts.
            material.roughness = Math.max(material.roughness, material.metalness > 0.55 ? 0.35 : 0.42);
          }
          for (const property of Object.values(material)) {
            if (property instanceof THREE.Texture) modelResources.add(property);
          }
        }
      });
      if (disposed) {
        modelResources.forEach((resource) => resource.dispose());
        return;
      }
      modelResources.forEach((resource) => resources.add(resource));
      root.add(fitModel(scene, spec.size));
      requestRender();
    });
  }

  window.addEventListener('resize', requestRender);
  canvas.addEventListener('webglcontextrestored', requestRender);

  return () => {
    disposed = true;
    cancelAnimationFrame(frameId);
    observer.disconnect();
    window.removeEventListener('resize', requestRender);
    canvas.removeEventListener('webglcontextrestored', requestRender);
    resources.forEach((resource) => resource.dispose());
    environment.dispose();
    renderer.dispose();
  };
}
