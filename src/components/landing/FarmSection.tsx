import { useEffect, useRef, useState } from 'react';
import { FARM_UNITS, WALKTHROUGH_URL, inLakh, media, type FarmUnit } from '../../data/filmData';
import { useEstateStore } from '../../store/useEstateStore';

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function UnitCard({ u, wide, onWatch }: { u: FarmUnit; wide: boolean; onWatch: () => void }) {
  const lang = useEstateStore((s) => s.lang);
  const t = (en: string, ta: string) => (lang === 'ta' ? ta : en);
  return (
    <article className={`flex flex-col overflow-hidden rounded-2xl bg-white ${wide ? 'lg:col-span-3 lg:grid lg:grid-cols-[1.1fr_1fr]' : ''}`} data-testid={`unit-${u.id}`}>
      <img src={media(`${u.id}.jpg`)} alt="" loading="lazy" width={1000} height={562} className={`aspect-video w-full object-cover ${wide ? 'lg:h-full' : ''}`} />
      <div className={`flex flex-1 flex-col p-5 ${wide ? 'lg:justify-center lg:p-10' : ''}`}>
        <h3 className="font-display text-xl font-bold leading-snug">{u.name[lang]}</h3>
        <p className="mt-2 text-[15px] leading-relaxed text-forest-900/75">{u.what[lang]}</p>
        <div className={wide ? '' : 'mt-auto'}>
          {u.figures && (
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-forest-900/10 pt-4">
              <div>
                <dt className="text-[13px] text-forest-900/60">{t('Sales a year', 'ஆண்டு விற்பனை')}</dt>
                <dd className="num text-[17px] font-semibold">{inLakh(u.figures.sales, lang)}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-forest-900/60">{t('Profit a year', 'ஆண்டு லாபம்')}</dt>
                <dd className="num text-[17px] font-bold text-forest-700">{inLakh(u.figures.profit, lang)}</dd>
              </div>
              <div className="col-span-2 text-[13px] text-forest-900/60">{u.figures.basis[lang]}</div>
            </dl>
          )}
          <button onClick={onWatch} className="-ml-2 mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm font-semibold text-forest-700 hover:bg-forest-900/5">
            <PlayIcon /> {t('See it in the film', 'படத்தில் பார்க்க')}
          </button>
        </div>
      </div>
    </article>
  );
}

/** Full-window realistic 3D estate. Loaded only when opened: it is heavier than the rest of the page. */
function Walkthrough({ onClose }: { onClose: () => void }) {
  const lang = useEstateStore((s) => s.lang);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-forest-950" role="dialog" aria-modal="true" aria-label="3D walkthrough" data-testid="walkthrough">
      <div className="flex items-center justify-between gap-3 px-4 py-2 text-ivory">
        <span className="font-display text-lg font-bold">{lang === 'ta' ? 'பண்ணையின் 3D காட்சி' : 'Walk through the estate'}</span>
        <button ref={close} onClick={onClose} className="btn-ghost min-h-[44px]" data-testid="walkthrough-close">
          {lang === 'ta' ? 'மூடு' : 'Close'}
        </button>
      </div>
      <iframe src={WALKTHROUGH_URL} title="IGO Agri Estate 3D walkthrough" className="min-h-0 w-full flex-1 border-0" allow="fullscreen" />
    </div>
  );
}

export function FarmSection({ onWatch }: { onWatch: (unitId: string) => void }) {
  const lang = useEstateStore((s) => s.lang);
  const [walk, setWalk] = useState(false);
  const t = (en: string, ta: string) => (lang === 'ta' ? ta : en);
  return (
    <>
      <section id="farm" className="scroll-mt-16 bg-[#E9E4D6] px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[680px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('Seven units that feed one another.', 'ஒன்றுக்கொன்று துணை நிற்கும் ஏழு பிரிவுகள்.')}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-forest-900/75">
              {t('A model estate with everything built. On your own plot, you choose what to build.', 'முழுமையாகக் கட்டப்பட்ட மாதிரிப் பண்ணை இது. உங்கள் மனையில் எதை அமைப்பது என்பதை நீங்களே தேர்வு செய்யலாம்.')}
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FARM_UNITS.map((u) => (
              <UnitCard key={u.id} u={u} wide={u.id === 'fodder'} onWatch={() => onWatch(u.id)} />
            ))}
          </div>
          <p className="mt-5 max-w-[75ch] text-[14px] text-forest-900/70">
            {t('Sales and profit are IGO project estimates for the size shown. Actual results depend on market price and management.', 'விற்பனை, லாபம் ஆகியவை குறிப்பிட்ட அளவுக்கான IGO திட்ட மதிப்பீடுகள். உண்மையான வருமானம் சந்தை விலையையும் நிர்வாகத்தையும் பொறுத்தது.')}
          </p>
        </div>
      </section>

      <section className="relative isolate overflow-hidden bg-forest-950 px-4 py-20 text-ivory sm:px-6 md:py-32">
        <img src={media('hero.jpg')} alt="" loading="lazy" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest-950/90 via-forest-950/60 to-forest-950/10" />
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[520px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('Walk through it yourself.', 'நீங்களே உள்ளே சென்று பாருங்கள்.')}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-ivory/85">
              {t('Fly over the realistic 3D estate, step inside the sheds and change the time of day. Best on a computer or a recent phone.', '3D பண்ணைக்கு மேலே பறந்து, கொட்டகைகளுக்குள் சென்று பாருங்கள். கணினியிலோ புதிய கைபேசியிலோ சிறப்பாக இயங்கும்.')}
            </p>
            <button onClick={() => setWalk(true)} className="btn-gold mt-6 min-h-[48px] px-6 text-base" data-testid="open-walkthrough">
              {t('Open the 3D estate', '3D பண்ணையைத் திற')}
            </button>
          </div>
        </div>
      </section>
      {walk && <Walkthrough onClose={() => setWalk(false)} />}
    </>
  );
}
