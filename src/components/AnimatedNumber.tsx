import { animate } from 'framer-motion';
import { useLayoutEffect, useRef } from 'react';

/** A number that runs to its new value. The digits are written straight into the page, so nothing else is worked out per frame. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);

  useLayoutEffect(() => {
    const write = (v: number) => {
      shown.current = v;
      if (el.current) el.current.textContent = format(v);
    };
    if (shown.current === value) return write(value);
    const run = animate(shown.current, value, { duration: 0.6, ease: [0.22, 1, 0.36, 1], onUpdate: write });
    // The exact final value, even if animation frames are held back (background tab).
    const settle = setTimeout(() => write(value), 650);
    return () => {
      run.stop();
      clearTimeout(settle);
    };
  }, [value, format]);

  return <span ref={el} className={`num ${className ?? ''}`} />;
}
