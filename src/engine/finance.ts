import { SCENARIOS, SHARE_MODELS } from '../data/projectsData';
import type { Plot, Project, Scenario, Selections, ShareModel } from '../types';

export const YEARS = 5;

/** Base-scenario net profit for Year 1..5, before profit sharing. */
export function baseYearProfits(p: Project): number[] {
  if (p.yearProfits && p.yearProfits.length >= YEARS) return p.yearProfits.slice(0, YEARS);
  const g = p.growthPct / 100;
  return Array.from({ length: YEARS }, (_, i) => {
    if (p.yearProfits?.[i] !== undefined) return p.yearProfits[i];
    return p.year1Profit * Math.pow(1 + g, i);
  });
}

/**
 * Months until cumulative profit reaches `target`, spreading each year's profit evenly.
 * Beyond Year 5 the Year-5 run-rate is extended (up to 15 years).
 */
export function paybackMonths(yearly: number[], target: number): number | null {
  if (target <= 0) return 0;
  let cum = 0;
  for (let m = 0; m < 180; m++) {
    const y = Math.min(Math.floor(m / 12), yearly.length - 1);
    const monthly = yearly[y] / 12;
    if (monthly <= 0) {
      // Establishment-year losses push break-even out.
      cum += monthly;
      continue;
    }
    if (cum + monthly >= target) return m + (target - cum) / monthly;
    cum += monthly;
  }
  return null;
}

export interface ProjectMetrics {
  gross: number[];
  investor: number[];
  igo: number[];
  avgInvestor: number;
  paybackMonths: number | null;
  roiPct: number;
}

export function projectMetrics(p: Project, scenario: Scenario, share: ShareModel): ProjectMetrics {
  const f = SCENARIOS[scenario].factor;
  const s = SHARE_MODELS[share].investorPct / 100;
  const gross = baseYearProfits(p).map((v) => v * f);
  const investor = gross.map((v) => v * s);
  const igo = gross.map((v, i) => v - investor[i]);
  const avg = investor.reduce((a, b) => a + b, 0) / investor.length;
  return {
    gross,
    investor,
    igo,
    avgInvestor: avg,
    paybackMonths: paybackMonths(investor, p.cost),
    // Average annual return over Years 1–5 (perennials earn nothing in Year 1).
    roiPct: (avg / p.cost) * 100,
  };
}

export interface PnlRow {
  year: number;
  revenue: number;
  opex: number;
  netProfit: number;
  igoShare: number;
  investorProfit: number;
  cumulative: number;
}

export function projectPnl(p: Project, scenario: Scenario, share: ShareModel): PnlRow[] {
  const m = projectMetrics(p, scenario, share);
  const opexRatio = Math.min(0.9, Math.max(0, p.opexRatioPct / 100));
  let cum = 0;
  return m.gross.map((net, i) => {
    const revenue = net > 0 ? net / (1 - opexRatio) : 0;
    cum += m.investor[i];
    return { year: i + 1, revenue, opex: revenue - net, netProfit: net, igoShare: m.igo[i], investorProfit: m.investor[i], cumulative: cum };
  });
}

export interface YearRow {
  year: number;
  investorProfit: number;
  igoShare: number;
  cumulativeProfit: number;
  investment: number;
  landValue: number;
  wealth: number;
  netPosition: number;
}

export interface EstateFinance {
  landCost: number;
  projectsCost: number;
  totalInvestment: number;
  year1Net: number;
  year1Gross: number;
  paybackMonthsTotal: number | null;
  paybackMonthsProjects: number | null;
  wealth5: number;
  landValue5: number;
  cumulative5: number;
  roi5Pct: number;
  year1RoiPct: number;
  rows: YearRow[];
  investorPct: number;
}

export function computeFinance(plot: Plot, projects: Project[], selections: Selections, scenario: Scenario, share: ShareModel): EstateFinance {
  const map = new Map(projects.map((p) => [p.id, p]));
  const landCost = plot.acres * plot.pricePerAcre;
  let projectsCost = 0;
  const investor = Array(YEARS).fill(0) as number[];
  const igo = Array(YEARS).fill(0) as number[];

  for (const [id, qty] of Object.entries(selections)) {
    const p = map.get(id);
    if (!p || qty <= 0) continue;
    projectsCost += p.cost * qty;
    const m = projectMetrics(p, scenario, share);
    for (let i = 0; i < YEARS; i++) {
      investor[i] += m.investor[i] * qty;
      igo[i] += m.igo[i] * qty;
    }
  }

  const totalInvestment = landCost + projectsCost;
  const a = plot.appreciationPct / 100;
  const rows: YearRow[] = [];
  let cum = 0;
  for (let y = 0; y <= YEARS; y++) {
    if (y > 0) cum += investor[y - 1];
    const landValue = landCost * Math.pow(1 + a, y);
    rows.push({
      year: y,
      investorProfit: y > 0 ? investor[y - 1] : 0,
      igoShare: y > 0 ? igo[y - 1] : 0,
      cumulativeProfit: cum,
      investment: totalInvestment,
      landValue,
      wealth: cum + landValue,
      netPosition: cum - totalInvestment,
    });
  }

  const last = rows[YEARS];
  const wealth5 = last.wealth;
  return {
    landCost,
    projectsCost,
    totalInvestment,
    year1Net: investor[0],
    year1Gross: investor[0] + igo[0],
    paybackMonthsTotal: projectsCost > 0 ? paybackMonths(investor, totalInvestment) : null,
    paybackMonthsProjects: projectsCost > 0 ? paybackMonths(investor, projectsCost) : null,
    wealth5,
    landValue5: last.landValue,
    cumulative5: last.cumulativeProfit,
    roi5Pct: totalInvestment > 0 ? ((wealth5 - totalInvestment) / totalInvestment) * 100 : 0,
    year1RoiPct: totalInvestment > 0 ? (investor[0] / totalInvestment) * 100 : 0,
    rows,
    investorPct: SHARE_MODELS[share].investorPct,
  };
}
