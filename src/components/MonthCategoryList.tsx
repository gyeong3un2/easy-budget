import { useState } from "react";
import { useTransactions, useCategories } from "../hooks/useLiveData";
import { categoryBreakdown } from "../lib/aggregate";
import { Transaction } from "../types";
import TxDetailSheet from "./TxDetailSheet";

const pad = (n: number) => String(n).padStart(2, "0");

// (year,month) 카테고리별 지출 목록 + 인라인 펼침 → 거래 상세. 월이 바뀌면 key로 리마운트해 상태 초기화.
export default function MonthCategoryList({ year, month }: { year: number; month: number }) {
  const txs = useTransactions();
  const categories = useCategories();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

  const monthPrefix = `${year}-${pad(month)}`;
  const breakdown = categoryBreakdown(txs, year, month);
  const maxCat = breakdown[0]?.amount ?? 0;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const txOf = (cat: string) =>
    txs.filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

  if (breakdown.length === 0) {
    return <p className="text-sm text-[color:var(--sub)] text-center mt-6">이 달엔 지출이 없어요.</p>;
  }

  return (
    <>
      <div className="flex flex-col gap-3">
        {breakdown.map(({ category, amount }) => {
          const open = expanded === category;
          return (
            <div key={category} className={open ? "bg-[color:var(--chip)] border border-[color:var(--line)] rounded-xl p-2.5" : ""}>
              <button className="w-full" onClick={() => setExpanded(open ? null : category)}>
                <div className="flex items-center gap-3 mb-1.5">
                  <div className="w-8 h-8 rounded-lg bg-[color:var(--chip)] flex items-center justify-center shrink-0">
                    <i className={`ti ti-${iconOf(category)} text-lg text-[color:var(--sub)]`} aria-hidden="true" />
                  </div>
                  <span className="flex-1 text-sm text-left">{category}</span>
                  <span className="text-sm font-medium">{amount.toLocaleString()}</span>
                  <i className={`ti ti-chevron-${open ? "up" : "down"} text-base text-[color:var(--sub)]`} aria-hidden="true" />
                </div>
                <div className="h-1.5 bg-[color:var(--chip)] rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${maxCat ? (amount / maxCat) * 100 : 0}%`, background: "var(--accent)" }} />
                </div>
              </button>
              <div className="grid transition-[grid-template-rows] duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr" }}>
                <div className="overflow-hidden">
                  <div className="mt-2.5 pt-2.5 border-t border-[color:var(--line)] flex flex-col gap-2">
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
    </>
  );
}
