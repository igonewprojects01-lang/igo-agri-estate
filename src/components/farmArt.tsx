import soft from '../assets/farm-soft.jpg';

/** The same farmland out of focus, for behind the planner's glass panels. A small still picture, so it costs nothing to show. */
export const SoftBackdrop = () => <img src={soft} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />;

/** Painted farmland behind the project cards on the home page. */
export function FarmBackdrop() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FC3D6" />
          <stop offset="0.45" stopColor="#E9E6C4" />
        </linearGradient>
        <radialGradient id="bd-sun">
          <stop offset="0" stopColor="#FFF3C4" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFF3C4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bd-h1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9DBB86" />
          <stop offset="1" stopColor="#7FA362" />
        </linearGradient>
        <linearGradient id="bd-h2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7BA152" />
          <stop offset="1" stopColor="#4F7A3A" />
        </linearGradient>
        <linearGradient id="bd-h3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5C8A3E" />
          <stop offset="1" stopColor="#2F5427" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#bd-sky)" />
      <ellipse cx="1180" cy="90" rx="620" ry="330" fill="url(#bd-sun)" />
      <path d="M0 330c200-110 360-80 560-30s380 10 560-50 340-20 480 40v610H0z" fill="url(#bd-h1)" />
      <path d="M0 470c260-120 520-40 800-60s560-110 800-20v510H0z" fill="url(#bd-h2)" />
      <g stroke="#A8C672" strokeWidth="10" opacity="0.5" fill="none">
        <path d="M900 415C840 560 700 760 560 900M1010 402C990 560 920 760 850 900M1120 385c10 170 10 360 10 515M1230 368c60 180 140 370 200 532" />
      </g>
      <path d="M0 640c220-90 420-10 660 10s520-90 940-30v280H0z" fill="url(#bd-h3)" />
      <g fill="#2E5326">
        {[[60, 600, 40], [120, 620, 30], [1480, 590, 46], [1550, 606, 36], [1390, 612, 28], [720, 640, 24], [760, 646, 32]].map(([x, y, r]) => (
          <circle key={`${x}`} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  );
}
