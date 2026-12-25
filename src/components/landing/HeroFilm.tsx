import { useEffect, useRef, useState } from 'react';
import { whenStill } from '../../utils/still';

const base = `${import.meta.env.BASE_URL}media/`;

function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const read = () => setOn(m.matches);
    read();
    m.addEventListener('change', read);
    return () => m.removeEventListener('change', read);
  }, [query]);
  return on;
}

/** The visitor asked the browser to save data */
const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/**
 * The estate, filmed from this app's own 3D model as a loop without a visible join.
 * Playing a film costs a computer almost nothing, so the page scrolls freely over it.
 */
export function HeroFilm({ hold }: { hold: boolean }) {
  const phone = useMedia('(max-width: 767px)');
  const wide = useMedia('(min-width: 1024px)');
  const calm = useMedia('(prefers-reduced-motion: reduce)');
  const still = calm || savesData();
  const name = phone ? 'estate-phone' : wide ? 'estate' : 'estate-tablet';
  const video = useRef<HTMLVideoElement>(null);
  const [seen, setSeen] = useState(true);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting));
    io.observe(v);
    return () => io.disconnect();
  }, [name]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (!seen || hold || still) return v.pause();
    return whenStill(() => void v.play().catch(() => undefined));
  }, [name, seen, hold, still]);

  return (
    <video
      key={name}
      ref={video}
      src={still ? undefined : `${base}${name}.mp4`}
      poster={`${base}${name}.jpg`}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      className="h-full w-full object-cover md:object-[50%_40%] lg:object-[78%_60%] xl:object-[50%_60%]"
      aria-label="Film of the IGO Agri Estate with goat, sea bass and mud crab units on its plots"
      data-testid="hero-film"
    />
  );
}
