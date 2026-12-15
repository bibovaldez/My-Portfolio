import '../styles/sandbox.css';

/**
 * Progressive Lazy-Loader for the 3D Mechanical Engineering Sandbox.
 * Keeps the landing page initial load crisp and responsive, mounting the full 60-part
 * Three.js + Web Audio mechanical engineering laboratory as the visitor approaches the footer.
 */
export function initFooterPlayground(
  _canvas: HTMLCanvasElement,
  stageEl: HTMLElement
): () => void {
  let cleanupSandbox: (() => void) | null = null;
  let mounted = false;
  let disposed = false;

  const mountNow = () => {
    if (mounted || disposed) return;
    mounted = true;
    void import('../sandbox/sandboxController').then((mod) => {
      if (disposed) return;
      cleanupSandbox = mod.initMechanicalSandbox3D(stageEl);
    });
  };

  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        mountNow();
      }
    },
    { rootMargin: '550px 0px' }
  );
  io.observe(stageEl);

  return () => {
    disposed = true;
    io.disconnect();
    cleanupSandbox?.();
  };
}
