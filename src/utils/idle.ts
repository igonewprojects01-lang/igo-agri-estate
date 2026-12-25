/** Runs small jobs one at a time while the page has nothing better to do. Returns a function that cancels the rest. */
export function whenIdle(jobs: (() => unknown)[]) {
  const queue = [...jobs];
  let live = true;
  const soon = (f: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(f, { timeout: 5000 }) : setTimeout(f, 300));
  const next = () => {
    if (!live || !queue.length) return;
    soon(async () => {
      if (!live) return;
      try {
        await queue.shift()!();
      } catch {
        /* it will be tried again when it is really needed */
      }
      next();
    });
  };
  next();
  return () => {
    live = false;
  };
}
