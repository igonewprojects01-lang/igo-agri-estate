import { animate } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const [display, setDisplay] = useState(value);
  const prev = useRef(value);

  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    const controls = animate(from, value, { duration: 0.6, ease: [0.22, 1, 0.36, 1], onUpdate: setDisplay });
    // Guarantee the exact final value even if animation frames are throttled (background tab).
    const settle = setTimeout(() => setDisplay(value), 650);
    return () => {
      controls.stop();
      clearTimeout(settle);
      setDisplay(value);
    };
  }, [value]);

  return <span className={`num ${className ?? ''}`}>{format(display)}</span>;
}
