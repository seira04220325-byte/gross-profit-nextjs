'use client';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';

// ── 型定義 ──────────────────────────────────────────────
type MonthData = {
  revenue: string; ext: string; ot: string;
  hol: string;    night: string; labor: string; ins: string;
};
const empty = (): MonthData => ({ revenue:'', ext:'', ot:'', hol:'', night:'', labor:'', ins:'' });
const p = (s: string) => parseFloat(s) || 0;
const fmt = (n: number, d = 0) => n.toLocaleString('ja-JP', { maximumFractionDigits: d });

// ── 共通 UI ────────────────────────────────────────────
const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div
    className={
      'relative rounded-xl border border-white/15 bg-slate-900/70 backdrop-blur-2xl ' +
      'shadow-[0_10px_40px_-12px_rgba(0,0,0,0.65)] transition-all duration-300 ' + className
    }
  >
    {children}
  </div>
);

const SectionLabel = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <div className="flex items-center gap-2 mb-1.5 pl-0.5">
    <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-br from-indigo-400 to-fuchsia-400 shadow-[0_0_8px_rgba(167,139,250,0.7)]" />
    <span className="text-[10px] font-bold text-slate-300 uppercase tracking-[0.2em]">{children}</span>
    <span className="flex-1 h-px bg-gradient-to-r from-white/15 via-white/5 to-transparent" />
    {right}
  </div>
);

const SummaryTile = ({
  label, value, sub, valueClass = '',
}: { label: string; value: string; sub: string; valueClass?: string }) => (
  <div className="group relative rounded-xl border border-white/15 bg-slate-900/70 backdrop-blur-2xl px-3 py-2.5 overflow-hidden
                  transition-all duration-300 hover:border-white/25 hover:-translate-y-0.5
                  hover:shadow-[0_14px_36px_-15px_rgba(99,102,241,0.45)]">
    <div className="absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-60" />
    <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/10 via-transparent to-fuchsia-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
    <div className="relative">
      <div className="text-[9.5px] font-bold text-slate-400 uppercase tracking-[0.14em] leading-tight">{label}</div>
      <div className={`text-base sm:text-lg font-bold tracking-tight tabular leading-tight mt-1 ${valueClass || 'text-white'}`}>{value}</div>
      <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">{sub}</div>
    </div>
  </div>
);

// ── 折れ線グラフ ───────────────────────────────────────
const ProfitRateChart = ({
  data,
}: { data: { m: number; rPct: number | null }[] }) => {
  const W = 880;
  const H = 280;
  const padL = 52, padR = 26, padT = 28, padB = 36;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  const values = data.map(d => d.rPct).filter((v): v is number => v !== null);
  const hasData = values.length > 0;

  let yMin = -10, yMax = 50;
  if (hasData) {
    yMin = Math.min(yMin, Math.floor(Math.min(...values) / 10) * 10 - 5);
    yMax = Math.max(yMax, Math.ceil(Math.max(...values) / 10) * 10 + 5);
  }
  const yRange = yMax - yMin;

  const x = (i: number) => padL + (data.length === 1 ? innerW / 2 : (i * innerW) / (data.length - 1));
  const y = (v: number) => padT + innerH - ((v - yMin) / yRange) * innerH;

  const tickStep = yRange <= 40 ? 10 : yRange <= 80 ? 20 : 25;
  const ticks: number[] = [];
  for (let v = Math.ceil(yMin / tickStep) * tickStep; v <= yMax; v += tickStep) ticks.push(v);

  const points = data.map((d, i) => ({ x: x(i), y: d.rPct !== null ? y(d.rPct) : null, v: d.rPct, m: d.m }));
  const linePts = points.filter(pt => pt.y !== null) as { x: number; y: number; v: number; m: number }[];

  const smoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    const d: string[] = [`M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? p2;
      const t = 0.18;
      const c1x = p1.x + (p2.x - p0.x) * t;
      const c1y = p1.y + (p2.y - p0.y) * t;
      const c2x = p2.x - (p3.x - p1.x) * t;
      const c2y = p2.y - (p3.y - p1.y) * t;
      d.push(`C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`);
    }
    return d.join(' ');
  };

  const pathD = smoothPath(linePts);
  const areaD = linePts.length
    ? `${pathD} L ${linePts[linePts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} ` +
      `L ${linePts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
    : '';
  const zeroY = y(0);
  const showZero = 0 >= yMin && 0 <= yMax;

  const pathRef = useRef<SVGPathElement | null>(null);
  const [lineLen, setLineLen] = useState(2000);
  useEffect(() => {
    if (pathRef.current) {
      try {
        const len = pathRef.current.getTotalLength();
        if (len > 0) setLineLen(len);
      } catch { /* ignore */ }
    }
  }, [pathD]);

  return (
    <div className="w-full mx-auto" style={{ maxWidth: 980 }}>
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full h-auto" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="#a78bfa" stopOpacity="0.55" />
          <stop offset="60%"  stopColor="#818cf8" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%"   stopColor="#22d3ee" />
          <stop offset="50%"  stopColor="#a855f7" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {ticks.map(t => (
        <g key={t}>
          <line
            x1={padL} x2={W - padR} y1={y(t)} y2={y(t)}
            stroke={t === 0 ? 'rgba(203,213,225,0.35)' : 'rgba(203,213,225,0.10)'}
            strokeDasharray={t === 0 ? '0' : '3 5'}
          />
          <text
            x={padL - 8} y={y(t) + 3.5}
            textAnchor="end"
            className="fill-slate-300"
            style={{ fontSize: 10, fontWeight: 500 }}
          >
            {t}%
          </text>
        </g>
      ))}

      {showZero && (
        <line
          x1={padL} x2={W - padR} y1={zeroY} y2={zeroY}
          stroke="rgba(203,213,225,0.45)" strokeWidth="1"
        />
      )}

      {data.map((d, i) => (
        <text
          key={d.m}
          x={x(i)} y={H - padB + 18}
          textAnchor="middle"
          className="fill-slate-300"
          style={{ fontSize: 11, fontWeight: 500 }}
        >
          {d.m}月
        </text>
      ))}

      {areaD && <path d={areaD} fill="url(#areaGrad)" className="chart-area" />}

      {pathD && (
        <path
          ref={pathRef}
          d={pathD}
          fill="none"
          stroke="url(#lineGrad)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#glow)"
          className="chart-line"
          style={{ ['--len' as never]: lineLen } as React.CSSProperties}
        />
      )}

      {points.map((pt, i) =>
        pt.y === null || pt.v === null ? null : (
          <g key={i} className="chart-dot" style={{ animationDelay: `${0.6 + i * 0.1}s` }}>
            <circle cx={pt.x} cy={pt.y} r="5" fill="#0f172a" stroke="url(#lineGrad)" strokeWidth="2.2" />
            <circle cx={pt.x} cy={pt.y} r="2" fill="#fce7f3" />
            <text
              x={pt.x} y={pt.y - 11}
              textAnchor="middle"
              className="fill-white font-bold tabular"
              style={{ fontSize: 10.5 }}
            >
              {pt.v.toFixed(1)}%
            </text>
          </g>
        )
      )}

      {!hasData && (
        <text
          x={W / 2} y={H / 2}
          textAnchor="middle"
          className="fill-slate-400"
          style={{ fontSize: 13 }}
        >
          売上と時間外単価を入力すると粗利率の推移が表示されます
        </text>
      )}
    </svg>
    </div>
  );
};

// ── 入力テーブル（共通化） ────────────────────────────
type Row = {
  m: number; rev: number; ext: number; ot: number; hol: number; night: number;
  otT: number; otP: number; labor: number; ins: number; cost: number; prof: number; rPct: number | null;
};

const DataTable = ({
  title, headBg, headColor, rows, any,
  cols, totals,
}: {
  title: string;
  headBg: string;
  headColor: string;
  rows: Row[];
  any: boolean;
  cols: { key: string; label: string; render: (r: Row) => React.ReactNode; cls?: string; }[];
  totals: { key: string; render: () => React.ReactNode; cls?: string }[];
}) => (
  <Card className="overflow-hidden">
    <div className={`flex items-center justify-between px-3 py-1.5 ${headBg} border-b border-white/10`}>
      <span className={`text-[10.5px] font-bold uppercase tracking-[0.18em] ${headColor}`}>{title}</span>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr>
            <th className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider whitespace-nowrap text-center text-slate-200 bg-slate-800/70 border-b border-white/10 w-12">月</th>
            {cols.map(c => (
              <th key={c.key} className="px-2 py-1.5 text-[10px] font-semibold whitespace-nowrap text-right text-slate-200 bg-slate-800/40 border-b border-white/10">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.m} className="hover:bg-indigo-500/5 transition-colors duration-150">
              <td className="px-2 py-1.5 text-center font-bold text-[12px] text-slate-100 bg-slate-800/40 border-b border-white/5 border-r border-r-white/10">
                {r.m}月
              </td>
              {cols.map(c => (
                <td key={c.key} className={`px-2 py-1 text-right text-[12.5px] align-middle border-b border-white/5 tabular ${c.cls || ''}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td className="px-2 py-1.5 text-center font-bold text-[11.5px] bg-emerald-500/15 border-t-2 border-emerald-400/40 border-r border-r-emerald-400/30 text-emerald-200">合計</td>
            {totals.map(t => (
              <td key={t.key} className={`px-2 py-1.5 text-right text-[12px] font-bold whitespace-nowrap bg-emerald-500/10 border-t-2 border-emerald-400/40 tabular ${t.cls || 'text-white'}`}>
                {any ? t.render() : '—'}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  </Card>
);

// ── メインコンポーネント ────────────────────────────────
export default function GrossProfitCalculator() {
  const [year,         setYear]         = useState('2026');
  const [half,         setHalf]         = useState<'1'|'2'>('1');
  const [overtimeRate, setOvertimeRate] = useState('');
  const [goalProfit,   setGoalProfit]   = useState('');
  const [goalRate,     setGoalRate]     = useState('');
  const [data,         setData]         = useState<Record<number, MonthData>>({});

  const months = useMemo(() => half === '1' ? [1,2,3,4,5,6] : [7,8,9,10,11,12], [half]);

  const calc = useMemo(() => {
    const rate = p(overtimeRate);
    let sRev=0, sExt=0, sOt=0, sHol=0, sNight=0, sOtT=0, sOtP=0, sLab=0, sIns=0, sCost=0, sProfit=0;
    let any = false;

    const rows: Row[] = months.map(m => {
      const d = data[m] ?? empty();
      const rev = p(d.revenue), ext = p(d.ext), ot = p(d.ot),
            hol = p(d.hol),   night = p(d.night),
            labor = p(d.labor), ins = p(d.ins);
      const otT = ot + hol + night;
      const otP = Math.round(otT * rate);
      const cost = otP + labor + ins;
      const prof = rev - cost;
      const rPct = rev !== 0 ? prof / rev * 100 : null;
      sRev+=rev; sExt+=ext; sOt+=ot; sHol+=hol; sNight+=night;
      sOtT+=otT; sOtP+=otP; sLab+=labor; sIns+=ins; sCost+=cost; sProfit+=prof;
      if (rev||ext||ot||hol||night||labor||ins) any = true;
      return { m, rev, ext, ot, hol, night, otT, otP, labor, ins, cost, prof, rPct };
    });

    const tRate = sRev !== 0 ? sProfit / sRev * 100 : null;
    return { rows, sRev, sExt, sOt, sHol, sNight, sOtT, sOtP, sLab, sIns, sCost, sProfit, tRate, any };
  }, [data, overtimeRate, months]);

  const blockInvalid = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['e','E','+'].includes(e.key)) { e.preventDefault(); return; }
    if (e.key === '-' && (e.target as HTMLInputElement).value.includes('-')) e.preventDefault();
  };

  const updateData = useCallback((m: number, col: keyof MonthData, val: string) => {
    setData(prev => ({ ...prev, [m]: { ...(prev[m] ?? empty()), [col]: val } }));
  }, []);

  const clearAll = () => setData({});

  const downloadCSV = () => {
    const halfLabel = half === '1' ? '上期' : '下期';
    const rate = p(overtimeRate);
    const { rows, sRev, sExt, sOt, sHol, sNight, sOtT, sOtP, sLab, sIns, sCost, sProfit, tRate } = calc;

    const csvRows: (string|number)[][] = [
      [`半期粗利計算（${year}年${halfLabel}）`],
      ['時間外手当単価（円/h）', rate],
      [],
      ['月','売上高','社外合計(h)','定時外(h)','休日(h)','深夜(h)','残業時間計(h)','残業額','人件費','社会保険等','コスト計','粗利額','粗利率(%)'],
    ];
    rows.forEach(r => csvRows.push([
      `${r.m}月`, r.rev, r.ext, r.ot, r.hol, r.night,
      r.otT, r.otP, r.labor, r.ins, r.cost, r.prof,
      r.rPct !== null ? r.rPct.toFixed(1) : '',
    ]));
    csvRows.push(['合計', sRev, sExt, sOt, sHol, sNight, sOtT, sOtP, sLab, sIns, sCost, sProfit,
      tRate !== null ? tRate.toFixed(1) : '']);

    const gp = p(goalProfit), gr = p(goalRate);
    csvRows.push([], ['目標粗利額', gp || ''], ['目標粗利率(%)', gr || '']);
    if (gp > 0) {
      csvRows.push(['粗利額 達成度(%)', (sProfit/gp*100).toFixed(1)]);
      csvRows.push(['粗利額 差額', sProfit - gp]);
    }
    if (gr > 0 && tRate !== null) {
      csvRows.push(['粗利率 達成度(%)', (tRate/gr*100).toFixed(1)]);
      csvRows.push(['粗利率 差(pt)', (tRate - gr).toFixed(1)]);
    }

    const csv = csvRows.map(r => r.map(c => `"${c ?? ''}"`).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(blob),
      download: `粗利計算_${year}年${halfLabel}.csv`,
    });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const NumInput = ({
    m, col, step = '1',
  }: { m: number; col: keyof MonthData; step?: string }) => (
    <input
      type="number"
      step={step}
      value={data[m]?.[col] ?? ''}
      placeholder="0"
      onKeyDown={blockInvalid}
      onChange={e => updateData(m, col, e.target.value)}
      className="w-full min-w-[64px] rounded-md border border-white/15 bg-slate-950/60 px-1.5 py-1 text-right text-[12px]
                 text-white placeholder:text-slate-500 tabular
                 outline-none transition-all duration-200
                 hover:border-white/25
                 focus:border-indigo-400 focus:bg-indigo-500/10 focus:ring-2 focus:ring-indigo-500/30"
    />
  );

  const { rows, sRev, sExt, sOt, sHol, sNight, sOtT, sOtP, sLab, sIns, sCost, sProfit, tRate, any } = calc;

  const gp = p(goalProfit), gr = p(goalRate);
  const profitPct  = gp > 0 && any ? sProfit / gp * 100 : null;
  const ratePct    = gr > 0 && any && tRate !== null ? tRate / gr * 100 : null;
  const profitDiff = profitPct !== null ? sProfit - gp : null;
  const rateDiff   = ratePct  !== null && tRate !== null ? tRate - gr : null;

  const halfLabel = half === '1' ? '上期（1〜6月）' : '下期（7〜12月）';

  return (
    <div className="max-w-[1400px] mx-auto stagger">
      {/* ── 1. ヘッダーバー（全コントロール統合） ── */}
      <Card className="px-4 py-2.5 mb-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 shadow-md shadow-indigo-500/40 transition-transform duration-300 hover:scale-105 hover:rotate-3">
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 text-white" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3v18h18" />
              <path d="M7 14l4-4 4 4 5-6" />
            </svg>
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight bg-gradient-to-r from-white via-indigo-200 to-fuchsia-200 bg-clip-text text-transparent gradient-text-anim leading-tight">
              半期粗利計算ツール
            </h1>
            <p className="text-[10.5px] text-slate-400 font-medium leading-tight">
              <span className="text-indigo-300 font-bold tabular">{year}年</span> {halfLabel}
            </p>
          </div>
        </div>

        <div className="h-7 w-px bg-white/10" />

        <div className="flex items-center gap-1.5">
          <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">年度</label>
          <input
            type="number" value={year} onChange={e => setYear(e.target.value)}
            onKeyDown={blockInvalid}
            className="w-20 h-8 rounded-md border border-white/15 bg-slate-950/60 px-2 text-[12.5px] text-white tabular outline-none transition-all duration-200 hover:border-white/25 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">半期</label>
          <select
            value={half} onChange={e => setHalf(e.target.value as '1'|'2')}
            className="h-8 rounded-md border border-white/15 bg-slate-950/60 px-2 text-[12.5px] text-white outline-none transition-all duration-200 hover:border-white/25 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
          >
            <option value="1">上期（1〜6月）</option>
            <option value="2">下期（7〜12月）</option>
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider whitespace-nowrap">時間外単価</label>
          <input
            type="number" value={overtimeRate} placeholder="例：2500"
            onKeyDown={blockInvalid}
            onChange={e => setOvertimeRate(e.target.value)}
            className="w-28 h-8 rounded-md border border-white/15 bg-slate-950/60 px-2 text-[12.5px] text-right text-white placeholder:text-slate-500 tabular outline-none transition-all duration-200 hover:border-white/25 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
          />
          <span className="text-[10px] text-slate-400 font-medium">円/h</span>
        </div>

        <div className="flex-1" />

        <button
          onClick={clearAll}
          className="h-8 px-3 rounded-md border border-white/15 bg-white/[0.05] text-slate-100 text-[12px] font-semibold
                     transition-all duration-200 hover:bg-white/[0.12] hover:border-white/30 hover:-translate-y-0.5 active:translate-y-0"
        >
          クリア
        </button>
        <button
          onClick={downloadCSV}
          className="relative h-8 px-3.5 rounded-md text-[12px] font-semibold text-white overflow-hidden
                     bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500
                     shadow-md shadow-indigo-500/40
                     transition-all duration-300 hover:shadow-indigo-500/60 hover:-translate-y-0.5 hover:brightness-110
                     active:translate-y-0"
        >
          <span className="relative z-10 flex items-center gap-1.5">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3v12m0 0l-4-4m4 4l4-4M5 21h14" />
            </svg>
            CSV
          </span>
        </button>
      </Card>

      {/* ── 2. サマリー + 目標達成度（折れ線グラフの上） ── */}
      <div className="grid grid-cols-12 gap-3 mb-3">
        {/* サマリー: 6 tiles */}
        <div className="col-span-12 lg:col-span-8">
          <SectionLabel>サマリー</SectionLabel>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 stagger">
            <SummaryTile label="売上高 合計"  value={any ? fmt(sRev)    + ' 円' : '—'} sub="半期累計" valueClass="text-indigo-200" />
            <SummaryTile label="コスト 合計"  value={any ? fmt(sCost)   + ' 円' : '—'} sub="人件費＋社保＋残業" valueClass="text-rose-200" />
            <SummaryTile label="粗利額 合計"  value={any ? fmt(sProfit) + ' 円' : '—'} sub="半期累計"
              valueClass={any ? (sProfit >= 0 ? 'text-emerald-200' : 'text-rose-300') : ''} />
            <SummaryTile label="粗利率"        value={any && tRate !== null ? tRate.toFixed(1) + '%' : '—'} sub="半期平均"
              valueClass={any && tRate !== null ? (tRate >= 0 ? 'text-emerald-200' : 'text-rose-300') : ''} />
            <SummaryTile label="残業時間 合計" value={any ? fmt(sOtT,1) + ' h'  : '—'} sub="定時外＋休日＋深夜" valueClass="text-amber-200" />
            <SummaryTile label="残業額 合計"   value={any ? fmt(sOtP)   + ' 円' : '—'} sub="単価 × 残業時間" valueClass="text-rose-200" />
          </div>
        </div>

        {/* 目標 + 達成度 */}
        <div className="col-span-12 lg:col-span-4">
          <SectionLabel>目標 ・ 達成度</SectionLabel>
          <Card className="p-3">
            {/* 目標入力 */}
            <div className="flex items-center gap-2 mb-2.5">
              <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider w-12 whitespace-nowrap">粗利額</label>
              <input
                type="number" value={goalProfit} placeholder="例：3000000"
                onKeyDown={blockInvalid}
                onChange={e => setGoalProfit(e.target.value)}
                className="flex-1 h-8 rounded-md border border-white/15 bg-slate-950/60 px-2 text-[12.5px] text-right text-white placeholder:text-slate-500 tabular outline-none transition-all duration-200 hover:border-white/25 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
              />
              <span className="text-[10px] text-slate-400 font-medium w-4">円</span>
            </div>
            <div className="flex items-center gap-2 mb-3">
              <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wider w-12 whitespace-nowrap">粗利率</label>
              <input
                type="number" value={goalRate} placeholder="例：30"
                onKeyDown={blockInvalid}
                onChange={e => setGoalRate(e.target.value)}
                className="flex-1 h-8 rounded-md border border-white/15 bg-slate-950/60 px-2 text-[12.5px] text-right text-white placeholder:text-slate-500 tabular outline-none transition-all duration-200 hover:border-white/25 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
              />
              <span className="text-[10px] text-slate-400 font-medium w-4">%</span>
            </div>

            {/* 達成度バー 2 本 */}
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-[9.5px] text-slate-300 uppercase tracking-[0.14em] mb-0.5 font-bold">
                  <span>粗利額 達成</span>
                  <span className={`tabular ${profitPct === null ? 'text-slate-500' : profitPct >= 100 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {profitPct !== null ? profitPct.toFixed(1) + '%' : '—'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden border border-white/5">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-out ${
                      profitPct === null
                        ? 'bg-slate-700'
                        : profitPct >= 100
                          ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]'
                          : 'bg-gradient-to-r from-rose-400 to-pink-400'
                    }`}
                    style={{ width: profitPct !== null ? Math.min(profitPct, 100) + '%' : '0%' }}
                  />
                </div>
                <div className={`text-[10px] font-semibold mt-0.5 ${profitDiff === null ? 'text-slate-400' : profitDiff >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {profitDiff !== null
                    ? (profitDiff >= 0 ? '達成 ＋' : '未達 ') + fmt(Math.abs(profitDiff)) + ' 円'
                    : '目標未設定'}
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[9.5px] text-slate-300 uppercase tracking-[0.14em] mb-0.5 font-bold">
                  <span>粗利率 達成</span>
                  <span className={`tabular ${ratePct === null ? 'text-slate-500' : ratePct >= 100 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {ratePct !== null ? ratePct.toFixed(1) + '%' : '—'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-800/80 overflow-hidden border border-white/5">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-out ${
                      ratePct === null
                        ? 'bg-slate-700'
                        : ratePct >= 100
                          ? 'bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]'
                          : 'bg-gradient-to-r from-rose-400 to-pink-400'
                    }`}
                    style={{ width: ratePct !== null ? Math.min(ratePct, 100) + '%' : '0%' }}
                  />
                </div>
                <div className={`text-[10px] font-semibold mt-0.5 ${rateDiff === null ? 'text-slate-400' : rateDiff >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {rateDiff !== null
                    ? (rateDiff >= 0 ? '達成 ＋' : '未達 ') + Math.abs(rateDiff).toFixed(1) + ' pt'
                    : '目標未設定'}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* ── 3. 折れ線グラフ ── */}
      <SectionLabel right={
        <span className="text-[10px] text-slate-400 font-medium">
          半期平均
          <span className={`ml-2 text-[13px] font-bold tabular ${tRate === null ? 'text-slate-500' : tRate >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {any && tRate !== null ? tRate.toFixed(1) + '%' : '—'}
          </span>
        </span>
      }>粗利率 ・ 月次推移</SectionLabel>
      <Card className="p-3 mb-3 hover:border-white/25 hover:shadow-[0_18px_50px_-15px_rgba(168,85,247,0.35)] transition-all duration-300">
        <ProfitRateChart data={rows.map(r => ({ m: r.m, rPct: r.rPct }))} />
      </Card>

      {/* ── 4. テーブル群（横並び） ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <DataTable
          title="売上 ・ 時間管理"
          headBg="bg-indigo-500/10"
          headColor="text-indigo-200"
          rows={rows}
          any={any}
          cols={[
            { key: 'rev',   label: '売上高（円）',     render: r => <NumInput m={r.m} col="revenue" /> },
            { key: 'ext',   label: '社外計（h）',      render: r => <NumInput m={r.m} col="ext" step=".5" /> },
            { key: 'ot',    label: '定時外（h）',      render: r => <NumInput m={r.m} col="ot" step=".5" /> },
            { key: 'hol',   label: '休日（h）',         render: r => <NumInput m={r.m} col="hol" step=".5" /> },
            { key: 'night', label: '深夜（h）',         render: r => <NumInput m={r.m} col="night" step=".5" /> },
            { key: 'otT',   label: '残業計（h）',      render: r => fmt(r.otT, 1) + ' h', cls: 'font-semibold text-amber-200' },
          ]}
          totals={[
            { key: 'rev',   render: () => fmt(sRev) + ' 円' },
            { key: 'ext',   render: () => fmt(sExt,1) + ' h' },
            { key: 'ot',    render: () => fmt(sOt,1) + ' h' },
            { key: 'hol',   render: () => fmt(sHol,1) + ' h' },
            { key: 'night', render: () => fmt(sNight,1) + ' h' },
            { key: 'otT',   render: () => fmt(sOtT,1) + ' h', cls: 'text-amber-200' },
          ]}
        />
        <DataTable
          title="コスト ・ 粗利"
          headBg="bg-rose-500/10"
          headColor="text-rose-200"
          rows={rows}
          any={any}
          cols={[
            { key: 'otP',   label: '残業額（円）',     render: r => fmt(r.otP) + ' 円', cls: 'font-semibold text-rose-200' },
            { key: 'labor', label: '人件費（円）',     render: r => <NumInput m={r.m} col="labor" /> },
            { key: 'ins',   label: '社保等（円）',     render: r => <NumInput m={r.m} col="ins" /> },
            { key: 'cost',  label: 'コスト計（円）',  render: r => fmt(r.cost) + ' 円', cls: 'font-semibold text-rose-200' },
            { key: 'prof',  label: '粗利（円）',        render: r => <span className={r.prof >= 0 ? 'text-emerald-200 font-semibold' : 'text-rose-300 font-semibold'}>{fmt(r.prof)} 円</span> },
            { key: 'rPct',  label: '粗利率',
              render: r => r.rPct !== null
                ? <span className={`font-bold ${r.rPct >= 0 ? 'text-emerald-200' : 'text-rose-300'}`}>{r.rPct.toFixed(1)}%</span>
                : <span className="text-slate-600">—</span>
            },
          ]}
          totals={[
            { key: 'otP',   render: () => fmt(sOtP) + ' 円', cls: 'text-rose-200' },
            { key: 'labor', render: () => fmt(sLab) + ' 円' },
            { key: 'ins',   render: () => fmt(sIns) + ' 円' },
            { key: 'cost',  render: () => fmt(sCost) + ' 円', cls: 'text-rose-200' },
            { key: 'prof',  render: () => fmt(sProfit) + ' 円', cls: sProfit >= 0 ? 'text-emerald-200' : 'text-rose-300' },
            { key: 'rPct',  render: () => tRate !== null ? tRate.toFixed(1) + '%' : '—',
              cls: tRate !== null ? (tRate >= 0 ? 'text-emerald-200' : 'text-rose-300') : '' },
          ]}
        />
      </div>
    </div>
  );
}
