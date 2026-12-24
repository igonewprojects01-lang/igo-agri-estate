import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ESTATE_PLOTS, ESTATE_TOTAL_CENTS, ESTATE_TOTAL_SQFT, GST_PCT, RATE_PER_SQFT, RATE_WITH_GST, plotCommercials } from '../../data/estatePlan';
import { SHARE_MODELS } from '../../data/projectsData';
import { projectMetrics } from '../../engine/finance';
import { useEstateStore } from '../../store/useEstateStore';
import type { Plot, Project, ViewMode } from '../../types';
import { formatINR, formatNum } from '../../utils/format';
import { WHATSAPP_DISPLAY, whatsappUrl } from '../../data/contact';
import { media } from '../../data/filmData';
import { FarmSection } from './FarmSection';
import { FilmSection, type FilmHandle } from './FilmSection';
import { categoryName, monthsText, projectName } from './tamil';

/** Silent aerial loop behind the title. Visitors who ask for less motion or less data get the still. */
function HeroFilm() {
  const [play] = useState(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches && !conn?.saveData;
  });
  const [phone] = useState(() => window.innerWidth < 768);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    // React does not write the muted attribute, which phones need before they allow autoplay.
    if (ref.current) {
      ref.current.muted = true;
      void ref.current.play().catch(() => undefined);
    }
  }, []);
  const cls = 'h-full w-full object-cover';
  if (!play) return <img src={media('hero.jpg')} alt="" className={cls} />;
  return <video ref={ref} className={cls} src={media(phone ? 'hero-phone.mp4' : 'hero.mp4')} poster={media('hero.jpg')} autoPlay muted loop playsInline aria-hidden data-testid="hero-film" />;
}

/** Plot outline as an SVG path, fitted into a w×h box (north up). */
function plotPath(poly: [number, number][], w: number, h: number, pad = 6) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (y1 - y0));
  const ox = (w - (x1 - x0) * s) / 2;
  const oy = (h - (y1 - y0) * s) / 2;
  return poly.map(([x, y], i) => `${i ? 'L' : 'M'}${(ox + (x - x0) * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`).join('') + 'Z';
}

/** Whole estate, every plot in place. */
function EstateMini({ active }: { active?: string }) {
  const all = ESTATE_PLOTS.flatMap((p) => p.polygon ?? []);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = 320;
  const H = 150;
  const s = Math.min((W - 12) / (x1 - x0), (H - 12) / (y1 - y0));
  const ox = (W - (x1 - x0) * s) / 2;
  const oy = (H - (y1 - y0) * s) / 2;
  const pt = (x: number, y: number) => `${(ox + (x - x0) * s).toFixed(1)},${(oy + (y1 - y) * s).toFixed(1)}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" aria-hidden>
      {ESTATE_PLOTS.map((p) => {
        const poly = p.polygon ?? [];
        const c = poly.reduce((a, [x, y]) => [a[0] + x / poly.length, a[1] + y / poly.length], [0, 0]);
        const [cx, cy] = pt(c[0], c[1]).split(',').map(Number);
        return (
          <g key={p.id}>
            <polygon points={poly.map(([x, y]) => pt(x, y)).join(' ')} fill={p.color} fillOpacity={active && active !== p.id ? 0.35 : 0.9} stroke="#F6F2E8" strokeWidth={1.4} />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#161D14">
              {p.number}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

const CAT_ORDER = ['Polyhouse', 'Open Cultivation', 'Livestock & Units', 'Aquaculture'];

const STEPS: { title: [string, string]; text: [string, string]; icon: ReactNode }[] = [
  {
    title: ['Choose your plot', 'மனையைத் தேர்ந்தெடுங்கள்'],
    text: ['Seven surveyed plots from 22 to 36 cents. Each one is drawn to its real boundary, with 12% kept for the farm road, borewell line and utilities.', '22 முதல் 36 சென்ட் வரை ஏழு மனைகள். ஒவ்வொன்றும் உண்மையான எல்லைப்படி வரையப்பட்டுள்ளது. சாலை, ஆழ்துளைக் கிணறு போன்ற வசதிகளுக்கு 12% ஒதுக்கப்பட்டுள்ளது.'],
    icon: <path d="M4 7l5-3 6 3 5-3v13l-5 3-6-3-5 3zM9 4v13M15 7v13" />,
  },
  {
    title: ['Add projects that fit', 'பொருந்தும் திட்டங்களைச் சேருங்கள்'],
    text: ['Pick from IGO projects with ROI documents. The planner places each unit on the plot and stops you when the land is full.', 'IGO திட்டங்களிலிருந்து தேர்ந்தெடுங்கள். ஒவ்வொன்றும் மனையில் எங்கே அமையும் என்று காட்டப்படும். இடம் நிரம்பினால் தெரிவிக்கப்படும்.'],
    icon: null,
  },
  {
    title: ['Take home the proposal', 'திட்ட அறிக்கையைப் பெறுங்கள்'],
    text: ['See land cost, project cost, payback and 5-year wealth for your choice, then download the investor proposal PDF.', 'நிலச் செலவு, திட்டச் செலவு, முதலீடு திரும்பும் காலம், 5 ஆண்டு மதிப்பு ஆகியவற்றைப் பார்த்து, PDF அறிக்கையைப் பதிவிறக்குங்கள்.'],
    icon: <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
  },
];

const SHARE_TA: Record<string, [string, string]> = {
  self: ['100% சொந்த நிர்வாகம்', 'பண்ணையை நீங்களே நடத்தி, முழு லாபத்தையும் பெறுகிறீர்கள்.'],
  igo80: ['IGO நிர்வாகம் 80/20', 'IGO பண்ணையை நடத்துகிறது. நிகர லாபத்தில் 20% IGO-வின் நிர்வாகப் பங்கு.'],
  igo70: ['IGO நிர்வாகம் 70/30', 'விற்பனை, திரும்பக் கொள்முதல் உட்பட முழுச் சேவை. 30% IGO-வுக்கு.'],
};

export function Landing() {
  const projects = useEstateStore((s) => s.projects);
  const setPage = useEstateStore((s) => s.setPage);
  const setPlot = useEstateStore((s) => s.setPlot);
  const setView = useEstateStore((s) => s.setView);
  const setPresenting = useEstateStore((s) => s.setPresenting);
  const plans = useEstateStore((s) => s.plans);
  const lang = useEstateStore((s) => s.lang);
  const setLang = useEstateStore((s) => s.setLang);
  const film = useRef<FilmHandle>(null);
  const t = (en: string, ta: string) => (lang === 'ta' ? ta : en);
  const scroller = useRef<HTMLDivElement>(null);

  const open = (plotId?: string, view: ViewMode = 'plan') => {
    if (plotId) setPlot(plotId);
    setView(view);
    setPage('app');
  };
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const cats = useMemo(() => {
    const groups = new Map<string, { p: Project; roi: number; payback: number | null; profit: number }[]>();
    for (const p of projects) {
      const m = projectMetrics(p, 'base', 'self');
      const list = groups.get(p.category) ?? [];
      list.push({ p, roi: m.roiPct, payback: m.paybackMonths, profit: m.avgInvestor });
      groups.set(p.category, list);
    }
    return [...groups.entries()]
      .sort((a, b) => (CAT_ORDER.indexOf(a[0]) + 99) % 99 - ((CAT_ORDER.indexOf(b[0]) + 99) % 99))
      .map(([name, list]) => ({ name, count: list.length, top: list.sort((a, b) => b.roi - a.roi).slice(0, 4) }));
  }, [projects]);
  const maxRoi = Math.max(...cats.flatMap((c) => c.top.map((t) => t.roi)), 1);

  const plotId = useEstateStore((s) => s.plotId);
  const selections = useEstateStore((s) => s.selections);
  const planned = (p: Plot) => Object.values((p.id === plotId ? selections : plans[p.id]?.selections) ?? {}).reduce((a, b) => a + b, 0);

  const stats = [
    { v: String(ESTATE_PLOTS.length), l: t('registered plots', 'பதிவு செய்யப்பட்ட மனைகள்') },
    { v: String(ESTATE_TOTAL_CENTS), l: t('cents in all', 'மொத்த சென்ட்') },
    { v: formatNum(ESTATE_TOTAL_SQFT), l: t('sq.ft. of farmland', 'சதுர அடி விவசாய நிலம்') },
    { v: `₹${RATE_WITH_GST.toFixed(2)}`, l: t(`per sq.ft. incl. ${GST_PCT}% GST`, `சதுர அடிக்கு, ${GST_PCT}% GST உட்பட`) },
    { v: String(projects.length), l: t('projects to choose from', 'தேர்வு செய்யத் திட்டங்கள்') },
  ];

  const enquiry = whatsappUrl(t('Hello IGO, I would like to know more about the IGO Agri Estate.', 'வணக்கம் IGO, IGO அக்ரி எஸ்டேட் பற்றி மேலும் அறிய விரும்புகிறேன்.'));

  return (
    <div ref={scroller} className="h-full overflow-y-auto overflow-x-clip bg-ivory text-forest-950" data-testid="landing" lang={lang}>
      {/* ── nav ── */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-forest-950/85 text-ivory backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1240px] items-center gap-4 px-4 py-3 sm:px-6">
          <button onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })} className="flex items-center gap-3" aria-label="Back to top">
            <span className="h-10 w-[100px] overflow-hidden rounded-lg bg-white ring-2 ring-gold-500/70">
              <img src={`${import.meta.env.BASE_URL}igo-logo.jpeg`} alt="IGO Group logo" className="h-full w-full object-cover" style={{ objectPosition: '50% 52%' }} />
            </span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block font-display text-lg font-bold">
                IGO <span className="text-gold-400">Agri Estate</span>
              </span>
              <span className="block text-xs text-ivory/60">IGO Agri Techfarms</span>
            </span>
          </button>
          <nav className="ml-auto hidden items-center gap-1 md:flex">
            {[
              ['film', t('Film', 'படம்')],
              ['farm', t('The farm', 'பண்ணை')],
              ['plots', t('Plots', 'மனைகள்')],
              ['projects', t('Projects', 'திட்டங்கள்')],
              ['models', t('Ownership', 'உரிமை')],
            ].map(([id, l]) => (
              <button key={id} onClick={() => jump(id)} className="rounded-lg px-3 py-2 text-sm text-ivory/75 transition hover:bg-white/5 hover:text-ivory">
                {l}
              </button>
            ))}
          </nav>
          <button onClick={() => setLang(lang === 'ta' ? 'en' : 'ta')} lang={lang === 'ta' ? 'en' : 'ta'} className="btn-ghost ml-auto min-h-[44px] md:ml-2" data-testid="lang-toggle">
            {lang === 'ta' ? 'English' : 'தமிழ்'}
          </button>
          <button onClick={() => open()} className="btn-gold min-h-[44px] max-sm:hidden" data-testid="open-configurator">
            {t('Plan your plot', 'மனையைத் திட்டமிடுங்கள்')} <Arrow />
          </button>
        </div>
      </header>

      {/* ── hero ── */}
      <section className="relative isolate overflow-hidden bg-forest-950 text-ivory">
        <div className="absolute inset-x-0 top-0 -z-10 h-[56svh] bg-forest-900 md:inset-0 md:h-auto">
          <HeroFilm />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-forest-950 to-transparent md:hidden" />
        </div>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(22,29,20,0.92)_0%,rgba(22,29,20,0.72)_38%,rgba(22,29,20,0.12)_70%,rgba(22,29,20,0)_100%)] max-md:bg-[linear-gradient(180deg,rgba(22,29,20,0.15)_0%,rgba(22,29,20,0.85)_55%,rgba(22,29,20,0.95)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-forest-950 to-transparent" />

        <div className="mx-auto flex min-h-[calc(100svh-66px)] max-w-[1240px] flex-col justify-end px-4 pb-8 pt-[38vh] sm:px-6 md:justify-center md:pt-16">
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: 'easeOut' }} className="max-w-[560px]">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-gold-500/40 bg-forest-950/50 px-3 py-1 text-sm text-gold-300">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" /> {t('7 plots · registered in your name', '7 மனைகள் · உங்கள் பெயரில் பதிவு')}
            </p>
            <h1 className="font-display text-[clamp(34px,5vw,54px)] font-bold leading-[1.12] [text-wrap:pretty]">{t('Farmland you own, with a working farm on it.', 'உங்கள் சொந்த நிலம். அதில் இயங்கும் ஒரு பண்ணை.')}</h1>
            <p className="mt-5 max-w-[52ch] text-[17px] leading-relaxed text-ivory/80">
              {t('Choose a plot in the IGO Agri Estate, add projects from IGO’s ROI-backed list, and see the layout, cost and returns before you invest. IGO can build and run the farm for you.', 'IGO அக்ரி எஸ்டேட்டில் ஒரு மனையைத் தேர்ந்தெடுத்து, திட்டங்களைச் சேர்த்து, முதலீடு செய்யும் முன்பே வரைபடம், செலவு, வருமானம் ஆகியவற்றைப் பாருங்கள். பண்ணையைக் கட்டி நடத்தித் தரவும் IGO தயார்.')}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
                {t('Plan your plot', 'மனையைத் திட்டமிடுங்கள்')} <Arrow />
              </button>
              <button onClick={() => film.current?.playFrom()} className="btn-ghost min-h-[48px] px-5 text-base" data-testid="watch-film">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5v14l11-7z" />
                </svg>
                {t('Watch the film', 'படத்தைப் பாருங்கள்')}
              </button>
            </div>
          </motion.div>

          <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((s, i) => (
              <div key={s.l} className={`bg-forest-950/80 px-4 py-4 backdrop-blur ${i === 4 ? 'col-span-2 sm:col-span-1' : ''}`}>
                <div className="num font-display text-[26px] font-bold leading-none text-gold-300">{s.v}</div>
                <div className="mt-1.5 text-[13px] text-ivory/65">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <FilmSection ref={film} />
      <FarmSection onWatch={(id) => film.current?.playFrom(id)} />

      {/* ── plots ── */}
      <section id="plots" className="scroll-mt-20 px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-[620px]">
              <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('Seven plots, each drawn to its surveyed shape.', 'ஏழு மனைகள், அளந்த வடிவத்திலேயே.')}</h2>
              <p className="mt-3 text-[16px] leading-relaxed text-forest-900/70">
                {t(`Land is priced at ₹${RATE_PER_SQFT} per sq.ft. plus ${GST_PCT}% GST, as in the Agri Estate quotation. Every plot starts as bare land, ready for the projects you choose.`, `நிலத்தின் விலை சதுர அடிக்கு ₹${RATE_PER_SQFT}, அதனுடன் ${GST_PCT}% GST. ஒவ்வொரு மனையும் காலி நிலமாகத் தொடங்குகிறது. திட்டங்களை நீங்கள் தேர்வு செய்யலாம்.`)}
              </p>
            </div>
            <button onClick={() => open(undefined, 'plan')} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-forest-900/15 bg-white px-4 text-sm font-semibold text-forest-900 transition hover:border-forest-900/30">
              {t('See the master plan', 'முழு வரைபடத்தைப் பாருங்கள்')} <Arrow />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ESTATE_PLOTS.map((p, i) => {
              const c = plotCommercials(p);
              const n = planned(p);
              return (
                <motion.button
                  key={p.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-40px' }}
                  transition={{ duration: 0.45, delay: i * 0.04 }}
                  onClick={() => open(p.id, '3d')}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-forest-900/10 bg-white text-left shadow-[0_1px_0_rgba(22,29,20,0.04),0_12px_30px_-18px_rgba(22,29,20,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-18px_rgba(22,29,20,0.45)]"
                  data-testid={`landing-plot-${p.id}`}
                >
                  <div className="relative h-[150px] bg-[#EEF0E6]">
                    <svg viewBox="0 0 300 150" className="h-full w-full" aria-hidden>
                      <path d={plotPath(p.polygon ?? [], 300, 150, 18)} fill={p.color} fillOpacity="0.85" stroke="#2A3526" strokeWidth="1.6" />
                    </svg>
                    <span className="absolute left-3 top-3 rounded-full bg-forest-950 px-2.5 py-1 text-xs font-semibold text-ivory">{t('Plot', 'மனை')} {p.number}</span>
                    {n > 0 && <span className="absolute right-3 top-3 rounded-full bg-gold-400 px-2.5 py-1 text-xs font-semibold text-forest-950">{t(`${n} unit${n > 1 ? 's' : ''} planned`, `${n} அலகுகள்`)}</span>}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl font-bold">{p.cents} {t('cents', 'சென்ட்')}</span>
                      <span className="num text-sm text-forest-900/60">{formatNum(p.sqft ?? 0)} {t('sq.ft.', 'ச.அடி')}</span>
                    </div>
                    <div className="num mt-1 text-[15px] font-semibold text-forest-700">{formatINR(c.total)}</div>
                    <div className="text-[13px] text-forest-900/55">{t('land incl. GST', 'நில விலை, GST உட்பட')}</div>
                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-forest-900 group-hover:text-forest-700">
                      {t('Plan this plot', 'இந்த மனையைத் திட்டமிட')} <Arrow />
                    </span>
                  </div>
                </motion.button>
              );
            })}
            <button
              onClick={() => open(undefined, 'estate3d')}
              className="flex flex-col overflow-hidden rounded-2xl bg-forest-900 text-left text-ivory shadow-[0_12px_30px_-18px_rgba(22,29,20,0.6)] transition hover:-translate-y-0.5"
            >
              <div className="h-[150px] bg-forest-950/60 p-2">
                <EstateMini />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <span className="font-display text-2xl font-bold">{t('The whole estate', 'முழு எஸ்டேட்')}</span>
                <span className="mt-1 text-[14px] text-ivory/70">{t('Internal roads, the entrance arch and the shared borewell, in 3D.', 'உள் சாலைகள், நுழைவாயில், பொது ஆழ்துளைக் கிணறு ஆகியவை 3D-யில்.')}</span>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gold-300">
                  {t('Explore in 3D', '3D-யில் பாருங்கள்')} <Arrow />
                </span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* ── projects ── */}
      <section id="projects" className="scroll-mt-20 bg-forest-900 px-4 py-16 text-ivory sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[680px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t(`${projects.length} farm projects, costed by IGO.`, `IGO மதிப்பிட்ட ${projects.length} பண்ணைத் திட்டங்கள்.`)}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-ivory/70">
              {t('The highest returns in each group are shown below, as average yearly profit on project cost over five years. Costs and profits are estimates from IGO’s project list and ROI documents.', 'ஒவ்வொரு பிரிவிலும் அதிக வருமானம் தரும் திட்டங்கள் கீழே. ஐந்து ஆண்டுகளில், திட்டச் செலவின் மீதான சராசரி ஆண்டு லாபம் காட்டப்பட்டுள்ளது. இவை IGO ஆவணங்களில் உள்ள மதிப்பீடுகள்.')}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
            {cats.map((c) => (
              <div key={c.name} className="rounded-2xl border border-white/10 bg-forest-950/40 p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-display text-xl font-bold">{categoryName(c.name, lang)}</h3>
                  <span className="text-sm text-ivory/55">{c.count} {t('projects', 'திட்டங்கள்')}</span>
                </div>
                <ul className="mt-4 space-y-3">
                  {c.top.map(({ p, roi, payback }) => (
                    <li key={p.id}>
                      <div className="flex items-baseline justify-between gap-3 text-[15px]">
                        <span className="truncate font-medium">{projectName(p.id, p.name, lang)}</span>
                        <span className="num shrink-0 font-semibold text-gold-300">{Math.round(roi)}% {t('/ yr', '/ ஆண்டு')}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-300"
                          initial={{ width: 0 }}
                          whileInView={{ width: `${Math.max(4, (roi / maxRoi) * 100)}%` }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                        />
                      </div>
                      <div className="num mt-1 text-[13px] text-ivory/55">
                        {t('Cost', 'செலவு')} {formatINR(p.cost)}
                        {p.exGst ? t(' excl. GST', ' (GST தனி)') : ''} · {t('payback', 'முதலீடு திரும்ப')} {monthsText(payback, lang)}
                        {p.areaModule ? t(' · per 5-cent module', ' · 5 சென்ட்டுக்கு') : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-8">
            <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
              {t(`Browse all ${projects.length} projects`, `அனைத்து ${projects.length} திட்டங்களையும் பாருங்கள்`)} <Arrow />
            </button>
          </div>
        </div>
      </section>

      {/* ── how it works ── */}
      <section id="how" className="scroll-mt-20 px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <h2 className="max-w-[620px] font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('From bare land to a proposal in three steps.', 'காலி நிலத்திலிருந்து திட்ட அறிக்கை வரை, மூன்றே படிகள்.')}</h2>
          <div className="relative mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="absolute left-[16%] right-[16%] top-8 hidden h-px bg-gradient-to-r from-gold-500/0 via-gold-500/60 to-gold-500/0 md:block" />
            {STEPS.map((s, i) => (
              <div key={s.title[0]} className="relative rounded-2xl border border-forest-900/10 bg-white p-6">
                <span className="grid h-16 w-16 place-items-center rounded-2xl bg-forest-900 text-gold-300 shadow-[0_10px_24px_-12px_rgba(22,29,20,0.7)]">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {i === 1 ? (
                      <>
                        <rect x="3" y="3" width="8" height="8" rx="1.5" />
                        <rect x="13" y="3" width="8" height="8" rx="1.5" />
                        <rect x="3" y="13" width="8" height="8" rx="1.5" />
                        <path d="M17 14v6M14 17h6" />
                      </>
                    ) : (
                      s.icon
                    )}
                  </svg>
                </span>
                <h3 className="mt-5 font-display text-xl font-bold">{t(...s.title)}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-forest-900/70">{t(...s.text)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ownership models ── */}
      <section id="models" className="scroll-mt-20 bg-[#E9E4D6] px-4 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1240px]">
          <div className="max-w-[640px]">
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('Run it yourself, or let IGO run it.', 'நீங்களே நடத்தலாம், அல்லது IGO நடத்தித் தரும்.')}</h2>
            <p className="mt-3 text-[16px] leading-relaxed text-forest-900/70">{t('The land stays registered in your name under every model. Only the share of net profit changes.', 'எந்த முறையிலும் நிலம் உங்கள் பெயரிலேயே இருக்கும். நிகர லாபப் பங்கு மட்டுமே மாறும்.')}</p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {Object.entries(SHARE_MODELS).map(([id, m], i) => (
              <div key={m.label} className={`rounded-2xl p-6 ${i === 1 ? 'bg-forest-900 text-ivory' : 'border border-forest-900/10 bg-white'}`}>
                <div className={`text-sm font-semibold ${i === 1 ? 'text-gold-300' : 'text-forest-700'}`}>{t(m.label, SHARE_TA[id][0])}</div>
                <div className="mt-3 flex items-baseline gap-2">
                  <span className="num font-display text-[44px] font-bold leading-none">{m.investorPct}%</span>
                  <span className={i === 1 ? 'text-ivory/60' : 'text-forest-900/55'}>{t('of net profit to you', 'நிகர லாபம் உங்களுக்கு')}</span>
                </div>
                <div className={`mt-4 h-2 overflow-hidden rounded-full ${i === 1 ? 'bg-white/10' : 'bg-forest-900/10'}`}>
                  <div className="h-full rounded-full bg-gradient-to-r from-gold-500 to-gold-400" style={{ width: `${m.investorPct}%` }} />
                </div>
                <p className={`mt-4 text-[15px] leading-relaxed ${i === 1 ? 'text-ivory/75' : 'text-forest-900/70'}`}>{t(m.note, SHARE_TA[id][1])}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── closing call ── */}
      <section className="relative overflow-hidden bg-forest-950 px-4 py-16 text-ivory sm:px-6 md:py-20">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-gold-500/15 blur-3xl" />
        <div className="mx-auto grid max-w-[1240px] items-center gap-8 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 className="font-display text-[clamp(30px,3.6vw,44px)] font-bold leading-[1.12]">{t('Start with a plot and see what it can earn.', 'ஒரு மனையில் தொடங்கி, அதன் வருமானத்தைப் பாருங்கள்.')}</h2>
            <p className="mt-3 max-w-[52ch] text-[16px] leading-relaxed text-ivory/70">{t('Plan it here and download the proposal, or message the IGO team and we will take you through it.', 'இங்கேயே திட்டமிட்டு அறிக்கையைப் பதிவிறக்கலாம், அல்லது IGO குழுவுக்குச் செய்தி அனுப்பலாம்.')}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button onClick={() => open()} className="btn-gold min-h-[48px] px-6 text-base">
                {t('Open the planner', 'திட்டமிடலைத் தொடங்கு')} <Arrow />
              </button>
              <a href={enquiry} target="_blank" rel="noopener" className="btn-ghost min-h-[48px] px-5 text-base" data-testid="whatsapp">
                {t('Ask on WhatsApp', 'WhatsApp-ல் கேளுங்கள்')}
              </a>
              <button onClick={() => setPresenting(true)} className="btn-ghost min-h-[48px] px-5 text-base">
                {t('Investor presentation', 'முதலீட்டாளர் விளக்கக்காட்சி')}
              </button>
            </div>
            <p className="num mt-4 text-[15px] text-ivory/75">WhatsApp {WHATSAPP_DISPLAY}</p>
          </div>
          <div className="aspect-[16/8] rounded-2xl border border-white/10 bg-forest-900/70 p-3">
            <EstateMini />
          </div>
        </div>
      </section>

      <footer className="bg-forest-950 px-4 pb-10 text-ivory/55 sm:px-6">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[13px]">
          <span>IGO Agri Techfarms · IGO Group of Companies</span>
          <span>{t(`Project figures are estimates from IGO ROI documents. Land at ₹${RATE_PER_SQFT}/sq.ft. + ${GST_PCT}% GST per the Agri Estate quotation.`, `திட்ட எண்கள் IGO ஆவணங்களில் உள்ள மதிப்பீடுகள். நிலம் சதுர அடிக்கு ₹${RATE_PER_SQFT} + ${GST_PCT}% GST.`)}</span>
        </div>
      </footer>
    </div>
  );
}
