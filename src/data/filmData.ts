import type { Lang } from '../store/useEstateStore';

/** Files in public/. Paths stay relative so the build runs from any folder. */
const base = import.meta.env.BASE_URL;
export const media = (file: string) => `${base}media/${file}`;
export const WALKTHROUGH_URL = `${base}walkthrough/index.html`;

type Text = Record<Lang, string>;

export interface FarmUnit {
  id: string;
  name: Text;
  what: Text;
  /** IGO project estimate per year, INR; absent where IGO has no ROI document yet */
  figures?: { sales: number; profit: number; basis: Text };
  /** Where this unit starts in each film, seconds */
  at: Record<Lang, number>;
}

/** Same units, words and figures as the narrated film. */
export const FARM_UNITS: FarmUnit[] = [
  {
    id: 'broiler',
    name: { en: 'Broiler poultry', ta: 'கறிக்கோழிப் பண்ணை' },
    what: {
      en: 'Batches of 5,000 birds beside the main gate, so feed and bird trucks never enter the farm.',
      ta: 'வாசலுக்கு அருகே 5,000 கோழிகள் கொண்ட பண்ணை. தீவன வண்டிகள் பண்ணைக்குள் வரத் தேவையில்லை.',
    },
    figures: { sales: 1_21_00_000, profit: 62_80_000, basis: { en: '5,000 birds, 6 batches, ₹190 per kg', ta: '5,000 கோழிகள், 6 சுழற்சிகள், கிலோ ₹190' } },
    at: { en: 15.7, ta: 17 },
  },
  {
    id: 'dairy',
    name: { en: 'Dairy and biogas', ta: 'பால் பண்ணை, எரிவாயு' },
    what: {
      en: 'Two rows of cows on a shared feeding lane. Dung becomes cooking gas, and slurry for the fodder field.',
      ta: 'நடுவில் தீவனப் பாதையுடன் இரண்டு வரிசை மாடுகள். சாணம் எரிவாயுவாகவும், தீவனப் பயிருக்கு உரமாகவும் மாறுகிறது.',
    },
    at: { en: 42.6, ta: 46.3 },
  },
  {
    id: 'goat',
    name: { en: 'Elevated goat shed', ta: 'உயர்தள ஆட்டுப் பண்ணை' },
    what: {
      en: 'A raised, slatted floor keeps the goats dry and clean. Cycles are planned around Ramadan and Bakrid.',
      ta: 'உயர்ந்த தளத்தில் ஆடுகள் சுத்தமாக இருக்கும். ரம்ஜான், பக்ரீத் பண்டிகைகளைக் கணக்கிட்டு வளர்க்கப்படுகின்றன.',
    },
    figures: { sales: 74_00_000, profit: 26_10_000, basis: { en: '100 goats, 3 cycles a year', ta: '100 ஆடுகள், ஆண்டுக்கு 3 சுழற்சிகள்' } },
    at: { en: 66, ta: 72.4 },
  },
  {
    id: 'mushroom',
    name: { en: 'Oyster mushroom unit', ta: 'சிப்பிக் காளான் அறை' },
    what: {
      en: 'Temperature, humidity and fresh air are controlled, so mushrooms grow all year.',
      ta: 'வெப்பம், ஈரப்பதம், காற்றோட்டம் கட்டுப்பாட்டில் இருப்பதால் ஆண்டு முழுவதும் காளான் வளரும்.',
    },
    figures: { sales: 24_60_000, profit: 7_30_000, basis: { en: 'One unit, 6 crops, ₹160 per kg', ta: 'ஒரு அலகு, 6 அறுவடைகள், கிலோ ₹160' } },
    at: { en: 90.9, ta: 104.6 },
  },
  {
    id: 'seabass',
    name: { en: 'Sea bass tanks', ta: 'கொடுவா மீன் தொட்டிகள்' },
    what: {
      en: 'Water is filtered, oxygenated and used again, so a premium fish grows with little fresh water.',
      ta: 'தண்ணீர் சுத்திகரிக்கப்பட்டு மீண்டும் பயன்படுத்தப்படுகிறது. குறைந்த தண்ணீரில் அதிக விலை போகும் மீன்.',
    },
    figures: { sales: 4_50_000, profit: 2_40_000, basis: { en: 'Per two tanks, ₹800 per kg', ta: 'இரண்டு தொட்டிகளுக்கு, கிலோ ₹800' } },
    at: { en: 115.2, ta: 131.6 },
  },
  {
    id: 'rose',
    name: { en: 'Dutch rose polyhouse', ta: 'டச்சு ரோஜா பசுமைக்குடில்' },
    what: {
      en: 'Film cover keeps out heavy rain and pests. Roses are cut all year for florists, weddings and hotels.',
      ta: 'கனமழை, பூச்சிகளிலிருந்து பாதுகாப்பு. பூக்கடைகளுக்கும் திருமணங்களுக்கும் ஆண்டு முழுவதும் ரோஜாக்கள்.',
    },
    figures: { sales: 51_00_000, profit: 35_70_000, basis: { en: 'Per acre, ₹10 per flower', ta: 'ஒரு ஏக்கருக்கு, ஒரு பூ ₹10' } },
    at: { en: 157.5, ta: 183.1 },
  },
  {
    id: 'fodder',
    name: { en: 'Fodder, compost and solar', ta: 'தீவனம், மண்புழு உரம், சூரிய மின்சாரம்' },
    what: {
      en: 'Napier grass feeds the animals, compost feeds the soil and solar cuts the power bill. This plot earns by saving.',
      ta: 'நேப்பியர் புல் கால்நடைகளுக்கு, உரம் மண்ணுக்கு, சூரிய மின்சாரம் பண்ணைக்கு. இது செலவைக் குறைக்கும் பகுதி.',
    },
    at: { en: 139.5, ta: 159.1 },
  },
];

/** Rounded the way the film says it: ₹1.21 crore, ₹26.1 lakh */
export function inLakh(n: number, lang: Lang): string {
  const [v, unit] = n >= 1e7 ? [n / 1e7, lang === 'ta' ? 'கோடி' : 'crore'] : [n / 1e5, lang === 'ta' ? 'லட்சம்' : 'lakh'];
  return `₹${+v.toFixed(2)} ${unit}`;
}

/** Film order for the chapter buttons */
export const FILM_CHAPTERS = [...FARM_UNITS].sort((a, b) => a.at.en - b.at.en);
