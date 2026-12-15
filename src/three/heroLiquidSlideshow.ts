import * as THREE from 'three';
import gsap from 'gsap';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexCurrent;
  uniform sampler2D uTexNext;
  uniform vec2 uRes;
  uniform vec2 uTexResCurrent;
  uniform vec2 uTexResNext;
  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uHoverStrength;
  uniform float uDirection;

  varying vec2 vUv;

  // Aspect-correct "object-fit: cover" UV mapping
  vec2 coverUv(vec2 uv, vec2 planeRes, vec2 texRes) {
    float planeAspect = planeRes.x / max(planeRes.y, 1.0);
    float texAspect = texRes.x / max(texRes.y, 1.0);
    vec2 ratio = vec2(
      min(planeAspect / texAspect, 1.0),
      min(texAspect / planeAspect, 1.0)
    );
    return vec2(
      uv.x * ratio.x + (1.0 - ratio.x) * 0.5,
      uv.y * ratio.y + (1.0 - ratio.y) * 0.5
    );
  }

  // Smooth procedural fluid wave field (zero external displacement texture required)
  vec2 fluidField(vec2 p, float t) {
    float n1 = sin(p.x * 5.2 + t * 1.4) * cos(p.y * 4.6 - t * 1.1);
    float n2 = sin((p.x + p.y) * 8.5 - t * 1.8) * 0.5;
    float n3 = cos((p.x - p.y) * 11.0 + t * 1.3) * 0.28;
    float waveX = n1 + n2;
    float waveY = cos(p.y * 5.4 + t * 1.2) * sin(p.x * 4.8 + t * 1.5) + n3;
    return vec2(waveX, waveY);
  }

  void main() {
    vec2 uv = vUv;

    // 1. Controlled micro-optical parallax across active studio backdrop
    vec2 aspectVec = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    float distToMouse = length((uv - uMouse) * aspectVec);
    float mouseRipple = exp(-distToMouse * 8.5) * sin(distToMouse * 28.0 - uTime * 4.2) * 0.0055 * uHoverStrength;
    vec2 parallaxShift = (uMouse - vec2(0.5)) * -0.012;
    vec2 cursorOffset = normalize((uv - uMouse) + vec2(0.0001)) * mouseRipple + parallaxShift;

    // 2. Refined liquid studio crossfade between current and next slide
    float p = clamp(uProgress, 0.0, 1.0);
    float bell = sin(p * 3.14159265);
    vec2 flow = fluidField(uv * 1.1, uTime * 0.65 + uDirection * 1.2);

    float liquidMask = smoothstep(
      0.0,
      1.0,
      p * 1.28 - (uv.x * 0.14 * uDirection + (1.0 - uv.y) * 0.1) + (flow.x * 0.045 * bell)
    );

    vec2 dispCurrent = flow * (0.036 * liquidMask * bell) + cursorOffset;
    vec2 dispNext = -flow * (0.036 * (1.0 - liquidMask) * bell) + cursorOffset;

    vec2 uvCur = clamp(coverUv(uv + dispCurrent, uRes, uTexResCurrent), 0.004, 0.996);
    vec2 uvNxt = clamp(coverUv(uv + dispNext, uRes, uTexResNext), 0.004, 0.996);

    // Zero RGB fringing at rest; ultra-subtle optical glass dispersion only mid-transition
    float chroma = 0.0018 * bell;
    vec3 colCur = vec3(
      texture2D(uTexCurrent, clamp(uvCur + vec2(chroma, 0.0), 0.004, 0.996)).r,
      texture2D(uTexCurrent, uvCur).g,
      texture2D(uTexCurrent, clamp(uvCur - vec2(chroma, 0.0), 0.004, 0.996)).b
    );

    vec3 colNxt = vec3(
      texture2D(uTexNext, clamp(uvNxt + vec2(chroma, 0.0), 0.004, 0.996)).r,
      texture2D(uTexNext, uvNxt).g,
      texture2D(uTexNext, clamp(uvNxt - vec2(chroma, 0.0), 0.004, 0.996)).b
    );

    vec3 finalCol = mix(colCur, colNxt, liquidMask);

    // Low-contrast dark-graphite studio grading (#171A1D floor) so foreground typography never competes
    float luma = dot(finalCol, vec3(0.299, 0.587, 0.114));
    vec3 mutedCol = mix(vec3(luma), finalCol, 0.62);
    vec3 graphiteFloor = vec3(0.090, 0.102, 0.114);
    finalCol = mix(graphiteFloor, pow(mutedCol, vec3(1.06)), 0.72);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export interface LiquidSlideshowController {
  goToSlide: (index: number) => void;
  dispose: () => void;
}

export function initHeroLiquidSlideshow(
  canvas: HTMLCanvasElement,
  heroEl: HTMLElement,
  imageUrls: string[]
): LiquidSlideshowController {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch {
    return { goToSlide: () => {}, dispose: () => {} };
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Fallback 1x1 dark graphite (#171A1D) texture while real photos decode
  const fallbackData = new Uint8Array([23, 26, 29, 255]);
  const fallbackTex = new THREE.DataTexture(fallbackData, 1, 1);
  fallbackTex.needsUpdate = true;

  const textures: THREE.Texture[] = imageUrls.map(() => fallbackTex);
  const texResolutions: THREE.Vector2[] = imageUrls.map(() => new THREE.Vector2(1920, 1080));

  const loader = new THREE.TextureLoader();
  let disposed = false;

  const uniforms = {
    uTexCurrent: { value: fallbackTex as THREE.Texture },
    uTexNext: { value: fallbackTex as THREE.Texture },
    uRes: { value: new THREE.Vector2(1440, 900) },
    uTexResCurrent: { value: new THREE.Vector2(1920, 1080) },
    uTexResNext: { value: new THREE.Vector2(1920, 1080) },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uHoverStrength: { value: 0 },
    uDirection: { value: 1 },
  };

  imageUrls.forEach((url, idx) => {
    loader.load(url, (tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      textures[idx] = tex;
      const img = tex.image as { width?: number; height?: number } | undefined;
      if (img?.width && img?.height) {
        texResolutions[idx].set(img.width, img.height);
      }
      if (idx === currentIndex) {
        uniforms.uTexCurrent.value = tex;
        uniforms.uTexResCurrent.value.copy(texResolutions[idx]);
      }
      if (idx === targetIndex) {
        uniforms.uTexNext.value = tex;
        uniforms.uTexResNext.value.copy(texResolutions[idx]);
      }
    });
  });

  const planeGeo = new THREE.PlaneGeometry(2, 2);
  const shaderMat = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

  const quad = new THREE.Mesh(planeGeo, shaderMat);
  scene.add(quad);

  let currentIndex = 0;
  let targetIndex = 0;
  let transitionTween: gsap.core.Tween | null = null;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function goToSlide(rawIdx: number): void {
    const nextIdx = ((rawIdx % imageUrls.length) + imageUrls.length) % imageUrls.length;
    if (nextIdx === targetIndex && uniforms.uProgress.value === 0) return;

    // Interruptible transition: if already mid-wave (> 0.5), snap current to previous target
    if (transitionTween) {
      transitionTween.kill();
      if (uniforms.uProgress.value >= 0.5) {
        currentIndex = targetIndex;
      }
    }

    targetIndex = nextIdx;
    uniforms.uDirection.value = nextIdx >= currentIndex ? 1 : -1;
    uniforms.uTexCurrent.value = textures[currentIndex];
    uniforms.uTexResCurrent.value.copy(texResolutions[currentIndex]);
    uniforms.uTexNext.value = textures[targetIndex];
    uniforms.uTexResNext.value.copy(texResolutions[targetIndex]);

    if (reducedMotion()) {
      currentIndex = targetIndex;
      uniforms.uTexCurrent.value = textures[currentIndex];
      uniforms.uTexResCurrent.value.copy(texResolutions[currentIndex]);
      uniforms.uProgress.value = 0;
      renderer.render(scene, camera);
      return;
    }

    uniforms.uProgress.value = 0;
    transitionTween = gsap.to(uniforms.uProgress, {
      value: 1,
      duration: 0.92,
      ease: 'power3.out',
      onComplete: () => {
        currentIndex = targetIndex;
        uniforms.uTexCurrent.value = textures[currentIndex];
        uniforms.uTexResCurrent.value.copy(texResolutions[currentIndex]);
        uniforms.uProgress.value = 0;
        transitionTween = null;
      },
    });
  }

  let targetMouseX = 0.5;
  let targetMouseY = 0.5;
  let targetHoverStrength = 0;

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    targetMouseX = (e.clientX - rect.left) / rect.width;
    targetMouseY = 1.0 - (e.clientY - rect.top) / rect.height;
    targetHoverStrength = 1.0;
  };

  const onPointerLeave = () => {
    targetHoverStrength = 0;
  };

  heroEl.addEventListener('pointermove', onPointerMove, { passive: true });
  heroEl.addEventListener('pointerleave', onPointerLeave, { passive: true });

  const resize = () => {
    const parent = canvas.parentElement ?? heroEl;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    uniforms.uRes.value.set(w, h);
    renderer.render(scene, camera);
  };

  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement ?? heroEl);
  resize();

  let isVisible = true;
  const io = new IntersectionObserver(
    (entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.01 }
  );
  io.observe(heroEl);

  let rafId = 0;
  let lastTime = performance.now();

  const tick = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(tick);
    if (!isVisible) {
      lastTime = now;
      return;
    }

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (!reducedMotion()) {
      uniforms.uTime.value += dt;
      uniforms.uMouse.value.x += (targetMouseX - uniforms.uMouse.value.x) * 0.08;
      uniforms.uMouse.value.y += (targetMouseY - uniforms.uMouse.value.y) * 0.08;
      uniforms.uHoverStrength.value += (targetHoverStrength - uniforms.uHoverStrength.value) * 0.07;
      // Gradually decay cursor ripple when mouse stops moving
      targetHoverStrength *= 0.96;
    }

    renderer.render(scene, camera);
  };

  rafId = requestAnimationFrame(tick);

  return {
    goToSlide,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      transitionTween?.kill();
      heroEl.removeEventListener('pointermove', onPointerMove);
      heroEl.removeEventListener('pointerleave', onPointerLeave);
      ro.disconnect();
      io.disconnect();
      textures.forEach((t) => {
        if (t !== fallbackTex) t.dispose();
      });
      fallbackTex.dispose();
      planeGeo.dispose();
      shaderMat.dispose();
      renderer.dispose();
    },
  };
}
