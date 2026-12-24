import type { Lang } from '../../store/useEstateStore';
import { formatMonths } from '../../utils/format';

const CATEGORIES: Record<string, string> = {
  Polyhouse: 'பசுமைக்குடில்',
  'Open Cultivation': 'திறந்தவெளிச் சாகுபடி',
  'Livestock & Units': 'கால்நடை, பிற அலகுகள்',
  Aquaculture: 'மீன் வளர்ப்பு',
};

const PROJECTS: Record<string, string> = {
  'snake-gourd': 'புடலங்காய் (பந்தல்)', 'small-onion': 'சின்ன வெங்காயம்', 'ridge-gourd': 'பீர்க்கங்காய் (பந்தல்)', 'bottle-gourd': 'சுரைக்காய் (பந்தல்)',
  'cluster-bean': 'கொத்தவரங்காய்', lablab: 'அவரைக்காய்', chilli: 'மிளகாய்', marigold: 'செண்டுமல்லி', muskmelon: 'முலாம்பழம்', ginger: 'இஞ்சி',
  watermelon: 'தர்பூசணி', tapioca: 'மரவள்ளிக்கிழங்கு', garlic: 'பூண்டு', soyabean: 'சோயாபீன்ஸ்', moringa: 'முருங்கை', papaya: 'பப்பாளி',
  'turkey-berry': 'சுண்டைக்காய்', 'dragon-fruit': 'டிராகன் பழம்', guava: 'கொய்யா', fig: 'அத்தி', avocado: 'அவகேடோ',
  'dutch-rose': 'டச்சு ரோஜா', 'yellow-zucchini': 'மஞ்சள் சுக்கினி', gerbera: 'ஜெர்பரா', gherkins: 'கெர்கின் வெள்ளரி', 'babys-breath': "பேபி'ஸ் பிரெத்",
  chrysanthemum: 'சாமந்தி', orchid: 'ஆர்க்கிட்', blueberry: 'புளூபெர்ரி', 'vertical-ginger': 'அடுக்கு முறை இஞ்சி', 'vertical-turmeric': 'அடுக்கு முறை மஞ்சள்',
  'mud-crab': 'சேற்று நண்டு வளர்ப்பு', 'seabass-tank': 'கொடுவா மீன் தொட்டி', goat: 'ஆட்டுப் பண்ணை (100 ஆடுகள்)', mushroom: 'சிப்பிக் காளான் (1,000 ச.அடி)', microgreens: 'மைக்ரோகிரீன்ஸ் (100 ச.அடி)',
};

/** Names from a synced sheet may have no Tamil entry; those stay in English. */
export const categoryName = (name: string, lang: Lang) => (lang === 'ta' ? (CATEGORIES[name] ?? name) : name);
export const projectName = (id: string, name: string, lang: Lang) => (lang === 'ta' ? (PROJECTS[id] ?? name) : name);

export function monthsText(months: number | null, lang: Lang): string {
  if (lang === 'en') return formatMonths(months);
  if (months === null || !isFinite(months)) return '5 ஆண்டுகளுக்கு மேல்';
  if (months < 12) return `${months.toFixed(1)} மாதங்கள்`;
  const all = Math.round(months);
  const y = Math.floor(all / 12);
  const m = all % 12;
  return `${y} ஆண்டு${m ? ` ${m} மாதம்` : ''}`;
}
