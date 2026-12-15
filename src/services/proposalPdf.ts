import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { plotCommercials } from '../data/estatePlan';
import { SCENARIOS, SHARE_MODELS } from '../data/projectsData';
import { projectMetrics, type EstateFinance } from '../engine/finance';
import type { LayoutResult, Plot, Project, Scenario, Selections, ShareModel } from '../types';
import { FT_TO_M, formatMonths, formatNum, formatPct, formatRs } from '../utils/format';

interface ProposalInput {
  plot: Plot;
  layout: LayoutResult;
  finance: EstateFinance;
  projects: Project[];
  selections: Selections;
  scenario: Scenario;
  share: ShareModel;
}

const FOREST: [number, number, number] = [6, 44, 34];
const GOLD: [number, number, number] = [212, 175, 55];
const IVORY: [number, number, number] = [247, 245, 239];

async function loadImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function snapshotEstate(): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="scene-3d"] canvas, canvas');
  if (!canvas) return null;
  try {
    return canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    return null;
  }
}

export async function generateProposalPdf(input: ProposalInput) {
  const { plot, layout, finance: f, projects, selections, scenario, share } = input;
  const pc = plotCommercials(plot);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const logo = await loadImage(`${import.meta.env.BASE_URL}igo-logo.jpeg`);
  const shot = snapshotEstate();
  const date = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

  // Header band
  doc.setFillColor(...FOREST);
  doc.rect(0, 0, W, 108, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 108, W, 3, 'F');
  if (logo) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(M, 22, 64, 64, 8, 8, 'F');
    doc.addImage(logo, 'JPEG', M + 2, 24, 60, 60);
  }
  doc.setTextColor(...IVORY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('IGO Agri Estate', M + 80, 50);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('Investor Proposal  |  Land + Turnkey Agritech Projects', M + 80, 70);
  doc.setTextColor(200, 210, 205);
  doc.setFontSize(9);
  doc.text(`Prepared ${date}`, M + 80, 86);

  // KPI strip
  let y = 132;
  const kpis: [string, string][] = [
    ['Total Investment', formatRs(f.totalInvestment)],
    ['Year-1 Net Profit', formatRs(f.year1Net)],
    ['Payback (Total)', formatMonths(f.paybackMonthsTotal)],
    ['5-Year Wealth', formatRs(f.wealth5)],
  ];
  const kw = (W - M * 2 - 18) / 4;
  kpis.forEach(([k, v], i) => {
    const x = M + i * (kw + 6);
    doc.setFillColor(i === 0 || i === 3 ? 250 : 244, i === 0 || i === 3 ? 244 : 243, i === 0 || i === 3 ? 222 : 238);
    doc.roundedRect(x, y, kw, 50, 6, 6, 'F');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 110, 105);
    doc.text(k.toUpperCase(), x + 10, y + 17);
    doc.setFontSize(12.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...FOREST);
    doc.text(v, x + 10, y + 37);
    doc.setFont('helvetica', 'normal');
  });
  y += 70;

  const tableStyle = {
    theme: 'grid' as const,
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 5, lineColor: [225, 225, 220] as [number, number, number], lineWidth: 0.5, textColor: [30, 40, 35] as [number, number, number] },
    headStyles: { fillColor: FOREST, textColor: IVORY, fontStyle: 'bold' as const },
    alternateRowStyles: { fillColor: [248, 247, 243] as [number, number, number] },
    margin: { left: M, right: M },
  };

  // Estate summary
  autoTable(doc, {
    ...tableStyle,
    startY: y,
    head: [['Estate & Investment Summary', '']],
    body: [
      ['Land parcel', `IGO Agri Estate ${plot.label}${plot.cents ? `  |  ${plot.cents} cents` : ''}  |  ${formatNum(layout.site.totalSqft, 2)} sq.ft.  |  planned as ${formatNum(layout.site.widthFt)} x ${formatNum(layout.site.depthFt)} ft (${formatNum(layout.site.widthFt * FT_TO_M)} x ${formatNum(layout.site.depthFt * FT_TO_M)} m)`],
      plot.ratePerSqft
        ? ['Land cost', `${formatRs(pc.base)} (INR ${plot.ratePerSqft}/sq.ft.)  +  GST ${plot.gstPct}% ${formatRs(pc.gst)}  =  ${formatRs(pc.total)}`]
        : ['Land cost', `${formatRs(f.landCost)}  (${formatRs(plot.pricePerAcre)} per acre)`],
      ['Selected projects cost', formatRs(f.projectsCost)],
      ['Total investment', formatRs(f.totalInvestment)],
      ['Profit-sharing model', `${SHARE_MODELS[share].label}  (investor ${SHARE_MODELS[share].investorPct}%)`],
      ['Yield scenario', `${SCENARIOS[scenario].label} (${SCENARIOS[scenario].short})`],
      ['Payback on projects only', formatMonths(f.paybackMonthsProjects)],
      ['5-year return on total investment', formatPct(f.roi5Pct)],
      ['Area utilisation', `Infrastructure ${formatNum(layout.site.infraSqft)} sq.ft. (12%)  +  Projects ${formatNum(layout.footprintSqft)} sq.ft.  |  Free ${formatNum(layout.freeSqft)} sq.ft.  (${formatPct(layout.utilizationPct, 1)} used)`],
    ],
    columnStyles: { 0: { cellWidth: 170, fontStyle: 'bold' } },
  });

  // Projects
  const map = new Map(projects.map((p) => [p.id, p]));
  const rows = Object.entries(selections)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => {
      const p = map.get(id)!;
      const m = projectMetrics(p, scenario, share);
      return [p.name + (p.fromSheet ? '' : ' *'), String(qty), formatNum(p.widthFt * p.depthFt * qty), formatRs(p.cost * qty) + (p.exGst ? ' + GST' : ''), formatRs(m.avgInvestor * qty), formatMonths(m.paybackMonths), formatPct(m.roiPct)];
    });
  autoTable(doc, {
    ...tableStyle,
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16,
    head: [['Project', 'Units', 'Area (sq.ft.)', 'Project Cost', 'Avg Investor Profit / yr', 'Payback', 'ROI / yr']],
    body: rows.length ? rows : [['No projects selected', '', '', '', '', '', '']],
    columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'center' }, 6: { halign: 'right' } },
  });

  // 5-year projection
  autoTable(doc, {
    ...tableStyle,
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16,
    head: [['Year', 'Investor Profit', 'IGO Share', 'Cumulative Profit', 'Land Value', 'Total Wealth', 'Net Position']],
    body: f.rows
      .filter((r) => r.year > 0)
      .map((r) => [`Year ${r.year}`, formatRs(r.investorProfit), formatRs(r.igoShare), formatRs(r.cumulativeProfit), formatRs(r.landValue), formatRs(r.wealth), formatRs(r.netPosition)]),
    columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' } },
  });

  // Estate visual
  let endY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  if (shot) {
    const imgW = W - M * 2;
    const imgH = imgW * 0.5;
    if (endY + imgH + 30 > H - 60) {
      doc.addPage();
      endY = M;
    }
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...FOREST);
    doc.text('Estate layout', M, endY);
    doc.addImage(shot, 'JPEG', M, endY + 8, imgW, imgH, undefined, 'FAST');
    endY += imgH + 24;
  }

  // Notes
  if (endY + 90 > H - 40) {
    doc.addPage();
    endY = M;
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(95, 105, 100);
  const notes = [
    'Notes',
    '- Project figures come from the ROI documents linked in the IGO R&D project list sheet. Per-acre crops are offered in 5-cent modules (2,178 sq.ft.) with capital and profit scaled to match; aquaculture and livestock units use their documented size.',
    '- Year 1-5 profits follow each ROI document (establishment years of perennial crops can be nil or negative). ROI / yr = average Year 1-5 investor profit / project cost.',
    `- Land: INR 210 per sq.ft. + 18% GST (INR 247.80 per sq.ft.) as per the Agri Estate quotation; 1 cent = 435.60 sq.ft. 12% of the plot is kept for farm road, borewell line & utility. Land appreciation assumed at ${plot.appreciationPct}% per year.`,
    '- Projections are estimates for discussion and are not guaranteed returns. Actual results depend on site, climate, market prices and operations.',
  ];
  notes.forEach((n, i) => {
    if (i === 0) doc.setFont('helvetica', 'bold');
    const lines = doc.splitTextToSize(n, W - M * 2);
    doc.text(lines, M, endY);
    endY += lines.length * 11 + 2;
    doc.setFont('helvetica', 'normal');
  });

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(1);
    doc.line(M, H - 32, W - M, H - 32);
    doc.setFontSize(8);
    doc.setTextColor(120, 125, 120);
    doc.text('IGO Agri Estate  |  Interactive Land & ROI Configurator', M, H - 18);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 18, { align: 'right' });
  }

  doc.save(`IGO-Agri-Estate-Proposal-${plot.label.replace(/\s+/g, '')}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
