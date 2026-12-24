import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { FILM_CHAPTERS, media } from '../../data/filmData';
import { useEstateStore, type Lang } from '../../store/useEstateStore';

export interface FilmHandle {
  playFrom: (unitId?: string) => void;
}

const LANGS: [Lang, string][] = [
  ['en', 'English'],
  ['ta', 'தமிழ்'],
];

/** The narrated film. It follows the page language, and can be switched on its own. */
export const FilmSection = forwardRef<FilmHandle>(function FilmSection(_, ref) {
  const lang = useEstateStore((s) => s.lang);
  const [voice, setVoice] = useState<Lang>(lang);
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const section = useRef<HTMLElement>(null);
  /** Position and state to restore once a newly chosen film has loaded */
  const resume = useRef<{ t: number; play: boolean } | null>(null);
  const t = (en: string, ta: string) => (lang === 'ta' ? ta : en);

  const seek = (sec: number) => {
    const v = video.current;
    if (!v) return;
    if (v.readyState >= 1) v.currentTime = sec;
    else {
      resume.current = { t: sec, play: true };
      v.load();
    }
    void v.play().catch(() => undefined);
  };

  const switchVoice = (next: Lang) => {
    if (next === voice) return;
    const v = video.current;
    if (v && v.currentTime > 0) {
      // The films have different lengths: stay in the same chapter.
      const ch = [...FILM_CHAPTERS].reverse().find((c) => c.at[voice] <= v.currentTime + 0.5);
      resume.current = { t: ch ? ch.at[next] : 0, play: !v.paused };
    }
    setFailed(false);
    setVoice(next);
  };

  useEffect(() => switchVoice(lang), [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    playFrom: (id) => {
      section.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      seek(id ? (FILM_CHAPTERS.find((c) => c.id === id)?.at[voice] ?? 0) : 0);
    },
  }));

  const active = now > 0 ? [...FILM_CHAPTERS].reverse().find((c) => c.at[voice] <= now + 0.5)?.id : undefined;

  return (
    <section ref={section} id="film" className="scroll-mt-16 bg-forest-950 px-4 py-16 text-ivory sm:px-6 md:py-24">
      <div className="mx-auto max-w-[1240px]">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-[640px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('See the whole estate from the air.', 'முழுப் பண்ணையையும் வானிலிருந்து பாருங்கள்.')}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-ivory/70">
              {t('What each unit does, how they support one another, and what they are estimated to earn. About four minutes.', 'ஒவ்வொரு பகுதியும் என்ன செய்கிறது, எவ்வளவு வருமானம் தரும் என்பதை நான்கு நிமிடங்களில் பாருங்கள்.')}
            </p>
          </div>
          <div className="seg bg-white/[0.08]" role="group" aria-label={t('Film language', 'படத்தின் மொழி')}>
            {LANGS.map(([l, label]) => (
              <button key={l} lang={l} onClick={() => switchVoice(l)} aria-pressed={voice === l} data-testid={`film-${l}`} className={`min-h-[44px] rounded-lg px-4 text-sm font-semibold transition ${voice === l ? 'bg-gold-400 text-forest-950' : 'text-ivory/75 hover:text-ivory'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-8 aspect-video overflow-hidden rounded-2xl bg-black">
          <video
            ref={video}
            key={voice}
            className="h-full w-full"
            src={media(`film-${voice}.mp4`)}
            poster={media('film.jpg')}
            controls
            playsInline
            preload="none"
            data-testid="film-video"
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              const r = resume.current;
              resume.current = null;
              if (!r) return;
              e.currentTarget.currentTime = r.t;
              if (r.play) void e.currentTarget.play().catch(() => undefined);
            }}
            onError={() => setFailed(true)}
          />
          {failed && <div className="absolute inset-0 grid place-items-center bg-forest-950/90 p-6 text-center text-ivory/80">{t('The film could not load. Check your connection and reload the page.', 'படம் ஏற்றப்படவில்லை. இணைய இணைப்பைச் சரிபார்த்து, பக்கத்தை மீண்டும் திறக்கவும்.')}</div>}
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label={t('Jump to a unit', 'ஒரு பகுதிக்குச் செல்ல')}>
          {FILM_CHAPTERS.map((c) => (
            <button key={c.id} onClick={() => seek(c.at[voice])} className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full px-4 text-sm font-medium transition ${active === c.id ? 'bg-gold-400 text-forest-950' : 'bg-white/[0.08] text-ivory/80 hover:bg-white/[0.16]'}`}>
              {c.name[lang]}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
});
