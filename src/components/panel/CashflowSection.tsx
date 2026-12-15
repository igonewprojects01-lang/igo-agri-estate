import { motion } from 'framer-motion';
import { useState } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '../../store/selectors';
import { formatINR, formatINRAxis, formatINRShort, formatMonths } from '../../utils/format';

type Tab = 'breakeven' | 'sharing' | 'land';
const TABS: { key: Tab; label: string }[] = [
  { key: 'breakeven', label: 'Cumulative vs Investment' },
  { key: 'sharing', label: 'Profit Sharing' },
  { key: 'land', label: 'Wealth & Land' },
];

const C = { profit: '#11523F', invest: '#D4AF37', land: '#7A8B99', igo: '#C9B48A', wealth: '#062C22', grid: 'rgba(6,44,34,0.08)' };
const axis = { fontSize: 11, fill: 'rgba(6,44,34,0.55)' };

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: number }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-forest-900/10 bg-white/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 font-semibold">{label === 0 ? 'Start' : `Year ${label}`}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-forest-900/60">{p.name}</span>
          <span className="num ml-auto pl-3 font-medium">{formatINR(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function CashflowSection() {
  const f = useFinance();
  const [tab, setTab] = useState<Tab>('breakeven');
  const be = f.paybackMonthsTotal !== null && f.paybackMonthsTotal <= 60 ? f.paybackMonthsTotal / 12 : null;
  const yearRows = f.rows.filter((r) => r.year > 0);

  return (
    <section className="mt-6 px-4" data-testid="cashflow">
      <div className="glass rounded-3xl p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="eyebrow text-gold-600">Multi-Year Cashflow</div>
            <h2 className="font-display text-lg font-bold">5-Year projection</h2>
          </div>
          <div className="text-right text-xs">
            <div className="text-forest-900/50">Break-even on total investment</div>
            <div className="num font-semibold text-forest-700" data-testid="breakeven">
              {f.projectsCost > 0 ? formatMonths(f.paybackMonthsTotal) : '—'}
            </div>
          </div>
        </div>

        <div className="seg mb-3 w-full bg-forest-900/[0.06]">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`seg-btn flex-1 ${tab === t.key ? 'text-ivory' : 'text-forest-900/70'}`}>
              {tab === t.key && <motion.span layoutId="cf-pill" className="absolute inset-0 rounded-lg bg-forest-900" />}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            {tab === 'breakeven' ? (
              <ComposedChart data={f.rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={C.profit} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={C.profit} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="year" type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tickFormatter={(v: number) => (v === 0 ? 'Start' : `Y${v}`)} tick={axis} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatINRAxis} tick={axis} axisLine={false} tickLine={false} width={70} />
                <Tooltip content={<TooltipBox />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="cumulativeProfit" name="Cumulative net profit" stroke={C.profit} strokeWidth={2.5} fill="url(#gProfit)" isAnimationActive animationDuration={700} />
                <Line type="stepAfter" dataKey="investment" name="Total investment" stroke={C.invest} strokeWidth={2} strokeDasharray="6 4" dot={false} />
                {be !== null && <ReferenceLine x={be} stroke={C.invest} strokeOpacity={0.5} />}
                {be !== null && (
                  <ReferenceDot
                    x={be}
                    y={f.totalInvestment}
                    r={7}
                    fill={C.invest}
                    stroke="#fff"
                    strokeWidth={2}
                    label={{ value: `Break-even · ${formatMonths(f.paybackMonthsTotal)}`, position: 'top', fontSize: 11, fill: '#062C22', fontWeight: 600 }}
                  />
                )}
              </ComposedChart>
            ) : tab === 'sharing' ? (
              <ComposedChart data={yearRows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="year" tickFormatter={(v: number) => `Year ${v}`} tick={axis} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatINRAxis} tick={axis} axisLine={false} tickLine={false} width={70} />
                <Tooltip content={<TooltipBox />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="investorProfit" name={`Investor share (${f.investorPct}%)`} stackId="s" fill={C.profit} radius={[0, 0, 0, 0]} />
                <Bar dataKey="igoShare" name={`IGO share (${100 - f.investorPct}%)`} stackId="s" fill={C.igo} radius={[6, 6, 0, 0]} />
              </ComposedChart>
            ) : (
              <ComposedChart data={f.rows} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="year" tickFormatter={(v: number) => (v === 0 ? 'Start' : `Y${v}`)} tick={axis} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={formatINRAxis} tick={axis} axisLine={false} tickLine={false} width={70} />
                <Tooltip content={<TooltipBox />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="landValue" name="Appreciated land value" fill={C.land} radius={[6, 6, 0, 0]} barSize={22} />
                <Line type="monotone" dataKey="wealth" name="Total wealth (profit + land)" stroke={C.wealth} strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="stepAfter" dataKey="investment" name="Total investment" stroke={C.invest} strokeWidth={2} strokeDasharray="6 4" dot={false} />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="num w-full text-right text-xs" data-testid="year-table">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-forest-900/45">
                <th className="py-1.5 text-left font-semibold">Year</th>
                <th className="font-semibold">Investor Profit</th>
                <th className="font-semibold">IGO Share</th>
                <th className="font-semibold">Cumulative</th>
                <th className="font-semibold">Land Value</th>
                <th className="font-semibold">Net Position</th>
              </tr>
            </thead>
            <tbody>
              {yearRows.map((r) => (
                <tr key={r.year} className="border-t border-forest-900/[0.07]">
                  <td className="py-1.5 text-left font-medium">Y{r.year}</td>
                  <td>{formatINRShort(r.investorProfit)}</td>
                  <td className="text-forest-900/55">{formatINRShort(r.igoShare)}</td>
                  <td className="font-medium">{formatINRShort(r.cumulativeProfit)}</td>
                  <td>{formatINRShort(r.landValue)}</td>
                  <td className={r.netPosition >= 0 ? 'font-semibold text-forest-700' : 'text-red-700'}>{formatINRShort(r.netPosition)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[10px] leading-snug text-forest-900/45">
            Net position = cumulative investor profit − total investment (land retained separately). Land appreciation assumed at the plot’s yearly rate. Projections are estimates, not guaranteed returns.
          </p>
        </div>
      </div>
    </section>
  );
}
