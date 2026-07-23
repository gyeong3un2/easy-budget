import { useEffect, useState } from "react";
import { useTransactions } from "../hooks/useLiveData";
import { categoryBreakdown, monthlyTotal, topNWithRest } from "../lib/aggregate";
import { Transaction } from "../types";
import TxDetailSheet from "./TxDetailSheet";

const pad = (n: number) => String(n).padStart(2, "0");
const PALETTE = ["#378add", "#5dcaa5", "#ef9f27", "#d85a30", "#7f77dd"];
const REST = "#d4d1c7";
const TOP = 5;

// 카테고리 도넛(상위5+기타) + 전체 목록(색점·%·금액·탭 펼침 → 거래 상세).
export default function CategoryDonutList({ year, month }: { year: number; month: number }) {
  const txs = useTransactions();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setDrawn(true)); return () => cancelAnimationFrame(id); }, []);

  const monthPrefix = `${year}-${pad(month)}`;
  const breakdown = categoryBreakdown(txs, year, month);
  const total = monthlyTotal(txs, year, month);
  const colorOf = (cat: string) => {
    const i = breakdown.findIndex((b) => b.category === cat);
    return i >= 0 && i < TOP ? PALETTE[i] : REST;
  };
  const txOf = (cat: string) =>
    txs.filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

  if (breakdown.length === 0) {
    return <p className="text-sm text-[color:var(--sub)] text-center mt-6">이 달엔 지출이 없어요.</p>;
  }

  let acc = 0;
  const arcs = topNWithRest(breakdown, TOP).map((s) => {
    const pct = total ? (s.amount / total) * 100 : 0;
    const arc = { pct, offset: acc, color: s.category === "기타" ? REST : colorOf(s.category) };
    acc += pct;
    return arc;
  });

  return (
    <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4">
      <div className="flex items-center gap-4 mb-3">
        <svg viewBox="0 0 42 42" className="w-[78px] h-[78px] shrink-0">
          {arcs.map((a, i) => (
            <circle key={i} cx="21" cy="21" r="15.915" fill="none" stroke={a.color} strokeWidth="7"
              pathLength={100} strokeDasharray={drawn ? `${a.pct} ${100 - a.pct}` : "0 100"} strokeDashoffset={-a.offset}
              transform="rotate(-90 21 21)"
              style={{ transition: `stroke-dasharray ${((a.pct / 100) * 0.8).toFixed(3)}s linear ${((a.offset / 100) * 0.8).toFixed(3)}s` }} />
          ))}
        </svg>
        <div className="text-[11px] text-[color:var(--sub)]">카테고리별<br /><b className="text-base text-[color:var(--ink)]">{total.toLocaleString()}원</b></div>
      </div>

      <div className="flex flex-col border-t border-[color:var(--line)] pt-1">
        {breakdown.map(({ category, amount }) => {
          const open = expanded === category;
          const pct = total ? Math.round((amount / total) * 100) : 0;
          return (
            <div key={category} className="border-t border-[color:var(--line)] first:border-t-0">
              <button className="w-full flex items-center gap-2 py-2 text-sm" onClick={() => setExpanded(open ? null : category)}>
                <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: colorOf(category) }} />
                <span className="flex-1 text-left">{category}</span>
                <span className="text-[10px] text-[color:var(--sub)]">{pct}%</span>
                <span className="font-medium min-w-[56px] text-right">{amount.toLocaleString()}</span>
                <i className={`ti ti-chevron-${open ? "up" : "down"} text-sm text-[color:var(--faint)]`} aria-hidden="true" />
              </button>
              <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
                <div className="overflow-hidden">
                  <div className="pb-2 pl-4 flex flex-col gap-2">
                    {txOf(category).map((t) => (
                      <button key={t.id} className="w-full flex items-center gap-2 text-left" onClick={() => setDetailTx(t)}>
                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] truncate">{t.description || "(내용 없음)"}</p>
                          <p className="text-[11px] text-[color:var(--sub)]">{t.date.slice(5)}</p>
                        </div>
                        <span className="text-[13px] font-medium">-{t.amount.toLocaleString()}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </div>
  );
}
