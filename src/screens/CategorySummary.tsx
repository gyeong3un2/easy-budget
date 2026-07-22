import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCategories } from "../hooks/useLiveData";
import { monthlyTotal, categoryBreakdown } from "../lib/aggregate";
import { Transaction } from "../types";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";

// 이번 달 카테고리별 지출 요약. 카테고리 탭 시 그 자리에서 거래를 펼치고(A-1 인라인),
// 거래 탭 시 기존 TxDetailSheet(상세·수정)를 연다.
export default function CategorySummary() {
  const nav = useNavigate();
  const txs = useTransactions();
  const categories = useCategories();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<Transaction | null>(null);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const monthPrefix = `${y}-${String(m).padStart(2, "0")}`;
  const total = monthlyTotal(txs, y, m);
  const breakdown = categoryBreakdown(txs, y, m);
  const maxAmount = breakdown[0]?.amount ?? 0;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const txOf = (cat: string) =>
    txs
      .filter((t) => t.kind !== "income" && t.date.startsWith(monthPrefix) && t.category === cat)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

  return (
    <>
      <Header title={`카테고리별 · ${m}월`} onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {total.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
        </div>

        {breakdown.length === 0 && (
          <p className="text-sm text-neutral-400 text-center mt-10">이번 달 지출이 없어요.</p>
        )}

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
                    <div className="h-full rounded-full"
                      style={{ width: `${maxAmount ? (amount / maxAmount) * 100 : 0}%`, background: "var(--accent)" }} />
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
      </div>
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}
