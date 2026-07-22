import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCategories } from "../hooks/useLiveData";
import { monthlyTotal, categoryBreakdown, monthlyTrend, fixedVsVariable, biggestCategoryChange } from "../lib/aggregate";
import { Transaction } from "../types";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";

const pad = (n: number) => String(n).padStart(2, "0");
const CHART_H = 96;

// 월별 분석: 추이 + 비교 + 고정/변동 + 인사이트 + 카테고리별. 막대 탭으로 달 전환.
export default function CategorySummary() {
  const nav = useNavigate();
  const txs = useTransactions();
  const categories = useCategories();
  const now = new Date();
  const curY = now.getFullYear();
  const curM = now.getMonth() + 1;
  const [sel, setSel] = useState({ y: curY, m: curM });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

  const trend = monthlyTrend(txs, curY, curM, 6);
  const maxTrend = Math.max(1, ...trend.map((t) => t.total));
  const avg = Math.round(trend.reduce((s, t) => s + t.total, 0) / trend.length);

  const total = monthlyTotal(txs, sel.y, sel.m);
  const [py, pm] = sel.m === 1 ? [sel.y - 1, 12] : [sel.y, sel.m - 1];
  const prevTotal = monthlyTotal(txs, py, pm);
  const vsPrev = prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const vsAvg = avg > 0 ? Math.round(((total - avg) / avg) * 100) : null;

  const fv = fixedVsVariable(txs, sel.y, sel.m);
  const fvTotal = fv.fixed + fv.variable;
  const insight = biggestCategoryChange(txs, sel.y, sel.m);

  const monthPrefix = `${sel.y}-${pad(sel.m)}`;
  const breakdown = categoryBreakdown(txs, sel.y, sel.m);
  const maxCat = breakdown[0]?.amount ?? 0;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const txOf = (cat: string) =>
    txs.filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <>
      <Header title="월별 분석" onBack={() => nav(-1)} />
      <div className="p-4 flex flex-col gap-3">

        <div className="bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-[13px] font-medium">{sel.m}월 지출</span>
            <span className="text-[11px] text-neutral-400">최근 6개월</span>
          </div>
          <div className="relative flex items-end justify-between gap-2" style={{ height: CHART_H }}>
            <div className="absolute left-0 right-0 border-t border-dashed border-neutral-300" style={{ bottom: (avg / maxTrend) * CHART_H }} />
            {trend.map((t) => {
              const on = t.year === sel.y && t.month === sel.m;
              return (
                <button key={`${t.year}-${t.month}`} onClick={() => { setSel({ y: t.year, m: t.month }); setExpanded(null); }}
                  className="flex-1 flex flex-col justify-end h-full">
                  <div className="w-full rounded-t-md" style={{ height: Math.max(2, (t.total / maxTrend) * CHART_H), background: on ? "var(--accent)" : "#e5e5e5" }} />
                </button>
              );
            })}
          </div>
          <div className="flex justify-between gap-2 mt-1.5">
            {trend.map((t) => {
              const on = t.year === sel.y && t.month === sel.m;
              return <span key={`${t.year}-${t.month}`} className={`flex-1 text-center text-[10px] ${on ? "text-[color:var(--accent)] font-medium" : "text-neutral-400"}`}>{t.month}월</span>;
            })}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-4 text-center">
          <p className="text-3xl font-medium tracking-tight">{total.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
          <div className="flex justify-center gap-3.5 mt-1.5 text-xs">
            {vsPrev != null && <span className={vsPrev <= 0 ? "text-green-600" : "text-red-500"}>지난달 {vsPrev <= 0 ? "▼" : "▲"} {Math.abs(vsPrev)}%</span>}
            {vsAvg != null && <span className="text-neutral-500">평균 대비 {vsAvg >= 0 ? "+" : ""}{vsAvg}%</span>}
          </div>
        </div>

        {fvTotal > 0 && (
          <div className="bg-white border border-neutral-200 rounded-xl p-4">
            <div className="flex justify-between text-xs mb-2">
              <span className="text-neutral-500">고정 <span className="text-neutral-900 font-medium">{fv.fixed.toLocaleString()}</span></span>
              <span className="text-neutral-500">변동 <span className="text-neutral-900 font-medium">{fv.variable.toLocaleString()}</span></span>
            </div>
            <div className="flex h-2.5 rounded-full overflow-hidden bg-neutral-100">
              <div style={{ width: `${(fv.fixed / fvTotal) * 100}%`, background: "#94b8dd" }} />
              <div style={{ width: `${(fv.variable / fvTotal) * 100}%`, background: "var(--accent)" }} />
            </div>
            <div className="flex justify-between text-[10px] text-neutral-400 mt-1"><span>구독·할부</span><span>내가 쓴 돈</span></div>
          </div>
        )}

        {insight && (
          <div className="flex gap-2 items-start bg-amber-50 border border-amber-200 rounded-xl p-3">
            <i className="ti ti-bulb text-amber-600 text-lg mt-0.5" aria-hidden="true" />
            <p className="text-[12px] text-amber-800 leading-relaxed"><b>{insight.category}</b>가 지난달보다 <b>+{insight.delta.toLocaleString()}원</b> 늘어 가장 많이 증가했어요.</p>
          </div>
        )}

        {breakdown.length === 0 ? (
          <p className="text-sm text-neutral-400 text-center mt-6">이 달엔 지출이 없어요.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {breakdown.map(({ category, amount }) => {
              const open = expanded === category;
              return (
                <div key={category} className={open ? "bg-neutral-50 border border-neutral-200 rounded-xl p-2.5" : ""}>
                  <button className="w-full" onClick={() => setExpanded(open ? null : category)}>
                    <div className="flex items-center gap-3 mb-1.5">
                      <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                        <i className={`ti ti-${iconOf(category)} text-lg text-neutral-600`} aria-hidden="true" />
                      </div>
                      <span className="flex-1 text-sm text-left">{category}</span>
                      <span className="text-sm font-medium">{amount.toLocaleString()}</span>
                      <i className={`ti ti-chevron-${open ? "up" : "down"} text-base text-neutral-400`} aria-hidden="true" />
                    </div>
                    <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${maxCat ? (amount / maxCat) * 100 : 0}%`, background: "var(--accent)" }} />
                    </div>
                  </button>
                  {open && (
                    <div className="mt-2.5 pt-2.5 border-t border-neutral-200 flex flex-col gap-2">
                      {txOf(category).map((t) => (
                        <button key={t.id} className="w-full flex items-center gap-2 text-left" onClick={() => setDetailTx(t)}>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] truncate">{t.description || "(내용 없음)"}</p>
                            <p className="text-[11px] text-neutral-400">{t.date.slice(5)}</p>
                          </div>
                          <span className="text-[13px] font-medium">-{t.amount.toLocaleString()}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}
