import type { ModelKey } from '../types';

/** Small animated farm scenes and the painted backdrop. Motion is CSS only and stops under reduced motion. */

function Goat({ x, y, s = 1, coat = '#F6F1E6', spot = '#8B5A3C', delay = 0 }: { x: number; y: number; s?: number; coat?: string; spot?: string; delay?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse cx="0" cy="19" rx="17" ry="2.4" fill="#2A3526" opacity="0.18" />
      <g stroke="#6B4A33" strokeWidth="2.6" strokeLinecap="round">
        <path d="M-9 7v11M-5 8v10M6 8v10M10 7v11" />
      </g>
      <path d="M-14 1c0-6 6-8 14-8s13 3 13 8-4 8-13 8-14-2-14-8z" fill={coat} />
      <path d="M-6-6c5-1 9 0 9 4s-6 6-10 3-4-6 1-7z" fill={spot} opacity="0.85" />
      <path d="M-14-1c-3-1-4-3-4-5" stroke={coat} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <g className="art-nod" style={{ transformOrigin: '10px -2px', animationDelay: `${delay}s` }}>
        <path d="M8-3l5-9 7 1c4 1 6 3 6 5s-3 3-6 3l-3 6z" fill={coat} />
        <path d="M14-12c-1-5-4-7-7-7M17-12c0-5-2-8-5-9" stroke="#7A6A55" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M13-10c-4 0-6 1-7 3 3 1 6 0 8-1z" fill={spot} />
        <circle cx="19" cy="-8" r="1.1" fill="#2A2119" />
        <path d="M21-2l1 4" stroke={spot} strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </g>
  );
}

export function GoatScene() {
  return (
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="gs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BFDDE8" />
          <stop offset="1" stopColor="#F3EBCB" />
        </linearGradient>
      </defs>
      <rect width="160" height="120" fill="url(#gs-sky)" />
      <circle cx="130" cy="24" r="10" fill="#FFE9A8" />
      <path d="M0 62c30-14 60-12 90-4s50 6 70-4v66H0z" fill="#A9C27A" />
      {/* raised shed */}
      <path d="M22 66h72v14H22z" fill="#EFE5D0" />
      <path d="M22 66h72v5H22z" fill="#5E4A38" opacity="0.55" />
      <path d="M14 66L58 40l44 26z" fill="#B4513F" />
      <path d="M58 40l44 26H58z" fill="#97402F" />
      <path d="M26 80v10M42 80v10M58 80v10M74 80v10M90 80v10" stroke="#7A5C40" strokeWidth="3" />
      <path d="M0 88c40-8 110-6 160 0v32H0z" fill="#7FA251" />
      <Goat x={50} y={92} s={0.95} />
      <Goat x={108} y={86} s={0.8} coat="#7A5238" spot="#F1E6D4" delay={1.2} />
      <Goat x={136} y={100} s={0.62} coat="#EFE7D8" spot="#2E2722" delay={0.6} />
    </svg>
  );
}

function Fish({ y, s, d, delay, flip }: { y: number; s: number; d: number; delay: number; flip?: boolean }) {
  return (
    <g className={flip ? 'art-swim-back' : 'art-swim'} style={{ animationDuration: `${d}s`, animationDelay: `${delay}s` }}>
      <g transform={`translate(0 ${y}) scale(${flip ? -s : s} ${s})`}>
        <path d="M-18 0l-9-7v14z" fill="#9FB6BF" />
        <path d="M-20 0c6-9 24-11 36 0-12 11-30 9-36 0z" fill="#D9E4E7" />
        <path d="M-16-2c8-6 20-7 30 1-10-3-20-3-30-1z" fill="#6E8E99" />
        <path d="M-2-6l6-5 4 6z" fill="#86A1AA" />
        <circle cx="10" cy="-1.4" r="1.4" fill="#15262C" />
      </g>
    </g>
  );
}

export function SeabassScene() {
  return (
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="sb-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6CC3CF" />
          <stop offset="1" stopColor="#0F5D75" />
        </linearGradient>
      </defs>
      <rect width="160" height="120" fill="#DDEBE6" />
      <rect y="22" width="160" height="98" fill="url(#sb-water)" />
      <path d="M0 22q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0v6H0z" fill="#EAF7F6" opacity="0.7" />
      <path d="M20 22l22 98h-22L0 60V22zM70 22l34 98H82L52 22z" fill="#fff" opacity="0.09" />
      <Fish y={52} s={1.05} d={13} delay={-3} />
      <Fish y={78} s={0.8} d={17} delay={-9} flip />
      <Fish y={98} s={0.95} d={15} delay={-6} />
      {[28, 74, 128].map((x, i) => (
        <g key={x} fill="none" stroke="#EAF7F6" strokeWidth="1.2">
          {[0, 1, 2].map((k) => (
            <circle key={k} className="art-bubble" cx={x + (k % 2) * 5} cy="116" r={2 + (k % 2)} style={{ animationDelay: `${-(i * 0.9 + k * 1.3)}s` }} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function CrabScene() {
  return (
    <svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMax slice" className="h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="cr-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CFE6E4" />
          <stop offset="1" stopColor="#7DB4B4" />
        </linearGradient>
      </defs>
      <rect width="160" height="120" fill="url(#cr-wall)" />
      {/* vertical box racks */}
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <g key={`${r}${c}`} transform={`translate(${6 + c * 38} ${6 + r * 27})`}>
            <rect width="34" height="22" rx="3" fill="#2C7F92" opacity="0.6" />
            <rect y="8" width="34" height="14" rx="3" fill="#8FD5DA" opacity="0.5" />
            <path d="M4 3h26" stroke="#fff" strokeWidth="1.4" opacity="0.6" />
          </g>
        )),
      )}
      <path d="M0 92h160v28H0z" fill="#D9C39A" />
      <g className="art-scuttle">
        <g transform="translate(80 88)">
          <ellipse cx="0" cy="19" rx="34" ry="4" fill="#4A3520" opacity="0.25" />
          <g stroke="#7A3B1B" strokeWidth="3.4" strokeLinecap="round" fill="none">
            <path d="M-20 6l-12 3-5 8M-19 10l-9 5-3 6M20 6l12 3 5 8M19 10l9 5 3 6" />
          </g>
          <path d="M-25 2C-22-12 22-12 25 2c1 10-11 15-25 15S-26 12-25 2z" fill="#B5651D" />
          <path d="M-20-1C-14-10 14-10 20-1c-12-4-28-4-40 0z" fill="#D98A3F" />
          <path d="M-7-9v-6M7-9v-6" stroke="#7A3B1B" strokeWidth="2" />
          <circle cx="-7" cy="-16" r="2.6" fill="#241A12" />
          <circle cx="7" cy="-16" r="2.6" fill="#241A12" />
          <g fill="#C4742A" stroke="#7A3B1B" strokeWidth="1">
            <path className="art-claw" style={{ transformOrigin: '-24px 0px' }} d="M-23-1c-8-2-14-8-14-15 0-5 5-9 9-8-3 3-3 6 0 8 2-3 5-4 7-3 0 8-1 12-2 18z" />
            <path className="art-claw" style={{ transformOrigin: '24px 0px', animationDelay: '-1s' }} d="M23-1c8-2 14-8 14-15 0-5-5-9-9-8 3 3 3 6 0 8-2-3-5-4-7-3 0 8 1 12 2 18z" />
          </g>
        </g>
      </g>
    </svg>
  );
}

export function ProjectScene({ model }: { model: ModelKey }) {
  if (model === 'goat') return <GoatScene />;
  if (model === 'crab') return <CrabScene />;
  return <SeabassScene />;
}

/** Painted farmland behind the glass panels. Still on purpose: blurring moving art stalls phones. */
export function FarmBackdrop() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id="bd-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8FC3D6" />
          <stop offset="0.45" stopColor="#E9E6C4" />
        </linearGradient>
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
      <circle cx="1240" cy="150" r="70" fill="#FFF1B8" />
      <path d="M0 330c200-110 360-80 560-30s380 10 560-50 340-20 480 40v610H0z" fill="url(#bd-h1)" />
      <path d="M0 470c260-120 520-40 800-60s560-110 800-20v510H0z" fill="url(#bd-h2)" />
      <g stroke="#A8C672" strokeWidth="10" opacity="0.5" fill="none">
        <path d="M900 415C840 560 700 760 560 900M1010 402C990 560 920 760 850 900M1120 385c10 170 10 360 10 515M1230 368c60 180 140 370 200 532" />
      </g>
      <path d="M0 640c220-90 420-10 660 10s520-90 940-30v280H0z" fill="url(#bd-h3)" />
      <path d="M260 640c130 10 240 10 300 30 40 60-60 100-190 96S120 730 130 690c6-30 60-54 130-50z" fill="#79BFC9" />
      <path d="M170 690c60-24 190-30 300-14" stroke="#D8F0EE" strokeWidth="6" fill="none" opacity="0.7" />
      <g fill="#2E5326">
        {[[60, 600, 40], [120, 620, 30], [1480, 590, 46], [1550, 606, 36], [1390, 612, 28], [720, 640, 24], [760, 646, 32]].map(([x, y, r]) => (
          <circle key={`${x}`} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  );
}
