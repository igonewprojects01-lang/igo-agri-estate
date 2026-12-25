export type ModelKey = 'goat' | 'crab' | 'polyhouse' | 'hydroponics' | 'biofloc' | 'mushroom' | 'orchard' | 'trees' | 'field';

export interface Plot {
  id: string;
  label: string;
  acres: number;
  /** Land price per acre in INR */
  pricePerAcre: number;
  /** Expected yearly land appreciation, percent (e.g. 10 = 10%) */
  appreciationPct: number;
  /** Agri Estate master-plan plot details (from the quotation & layout drawing) */
  number?: number;
  cents?: number;
  /** Quoted area (drives the price) */
  sqft?: number;
  /** Area of the surveyed polygon from the layout drawing */
  drawingSqft?: number;
  /** Rectangle used when a plot has no polygon, ft (widthFt = road frontage) */
  widthFt?: number;
  depthFt?: number;
  ratePerSqft?: number;
  gstPct?: number;
  color?: string;
  /** Exact plot boundary, metres (x east, y north) */
  polygon?: [number, number][];
  /** Planning frame on the road frontage */
  frame?: PlotFrame;
}

export interface PlotFrame {
  /** metres */
  origin: [number, number];
  /** unit vector along the frontage */
  ux: [number, number];
  /** unit vector into the plot */
  uy: [number, number];
}

export interface Project {
  id: string;
  name: string;
  category: string;
  /** Footprint along the longer side, ft */
  widthFt: number;
  /** Footprint along the shorter side, ft */
  depthFt: number;
  /** Total project cost (CapEx + initial working capital), INR */
  cost: number;
  /** True when `cost` is quoted excluding GST (GST is charged extra) */
  exGst?: boolean;
  /** Net profit in Year 1 at the base scenario, before profit sharing, INR */
  year1Profit: number;
  /** Year-on-year profit growth after Year 1, percent */
  growthPct: number;
  /** Optional explicit Year 1–5 net profits (overrides growth), INR */
  yearProfits?: number[];
  /** Share of project cost that is CapEx, percent (rest = initial OpEx / working capital) */
  capexPct: number;
  /** Operating cost as a share of revenue, percent (used to build the P&L view) */
  opexRatioPct: number;
  roiSheetUrl: string;
  driveDocsUrl: string;
  model: ModelKey;
  /** Foliage / accent colour for the 3D model */
  accent: string;
  description: string;
  /** Where the figures come from, shown in the ROI drawer */
  sourceNote: string;
  /** true = taken from the IGO ROI sheet, false = indicative placeholder */
  fromSheet: boolean;
  /** Per-acre crop sold as a fixed-area module whose shape adapts to the plot */
  areaModule?: boolean;
  /** Figures as written in the ROI document (per acre / per unit), for the drawer */
  basis?: { label: string; capital: number; yearProfits: number[] };
}

export interface PresetItem {
  projectId: string;
  qty: number;
}

export interface Preset {
  id: string;
  name: string;
  tagline: string;
  items: PresetItem[];
}

export type Scenario = 'conservative' | 'base' | 'optimistic';
export type ShareModel = 'self' | 'igo80' | 'igo70';
export type ViewMode = 'plan' | 'estate3d' | '3d' | '2d' | 'heat' | 'prices';

/** projectId -> quantity, insertion order = placement priority */
export type Selections = Record<string, number>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface PlacedUnit extends Rect {
  key: string;
  projectId: string;
  index: number;
  rotated: boolean;
}

export interface SiteGeometry {
  totalSqft: number;
  widthFt: number;
  depthFt: number;
  infraSqft: number;
  /** Front strip: entry arch, internal road, borewell/tank, utility */
  infra: Rect;
  road: Rect;
  utility: Rect;
  buildable: Rect;
  setbackFt: number;
  aisleFt: number;
  /** Exact plot boundary in plan coordinates (ft, y = 0 at the frontage) */
  polygon: [number, number][];
  /** Farm-road / utility strip along the frontage (12% of the area) */
  infraPolygon: [number, number][];
  /** Boundary edges with their surveyed lengths, for dimension labels */
  edges: { a: [number, number]; b: [number, number]; lengthFt: number; front: boolean }[];
  /** Gate on the frontage (plan coordinates, ft) */
  gate: [number, number];
  /** Direction of north in plan coordinates (unit vector) */
  north: [number, number];
  /** Plan ft → estate metres: m = origin + (x + shift[0])/3.28·ux + (y + shift[1])/3.28·uy */
  frame?: PlotFrame & { shift: [number, number] };
}

export interface LayoutResult {
  site: SiteGeometry;
  placed: PlacedUnit[];
  unplaced: { projectId: string; index: number }[];
  fits: boolean;
  footprintSqft: number;
  allocatedSqft: number;
  freeSqft: number;
  utilizationPct: number;
}

export type SyncStatus =
  | { kind: 'seed' }
  | { kind: 'loading' }
  | { kind: 'synced'; at: number; projects: number; plots: number }
  | { kind: 'error'; message: string };
