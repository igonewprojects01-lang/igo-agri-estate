let last = -Infinity;
window.addEventListener('scroll', () => (last = performance.now()), { capture: true, passive: true });

/**
 * Starting a film or a 3D model keeps the graphics card busy for a moment. This waits until nothing has
 * scrolled for `ms`, so that moment never falls into a scroll. Returns a function that calls it off.
 */
export function whenStill(job: () => void, ms = 160) {
  let timer = 0;
  const look = () => {
    const wait = last + ms - performance.now();
    if (wait <= 0) job();
    else timer = window.setTimeout(look, wait);
  };
  look();
  return () => window.clearTimeout(timer);
}
