import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCurrentLedger } from "../hooks/useLiveData";
import { monthlyTotal, topCategories, incomeRatio, monthlyIncomeSum } from "../lib/aggregate";
import { DEFAULT_CATEGORIES } from "../lib/defaults";
import LedgerSwitcher from "../components/LedgerSwitcher";

export default function Home() {
  const nav = useNavigate();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const txs = useTransactions();
  const ledger = useCurrentLedger();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;

  const income = (ledger?.monthlyIncome ?? 0) + monthlyIncomeSum(txs, y, m);
  const spent = monthlyTotal(txs, y, m);
  const prev = monthlyTotal(txs, m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
  const pct = prev > 0 ? Math.round(((spent - prev) / prev) * 100) : 0;
  const ratio = incomeRatio(spent, income);
  const top = topCategories(txs, y, m, 3);
  const iconOf = (name: string) => DEFAULT_CATEGORIES.find((c) => c.name === name)?.icon ?? "dots";

  return (
    <div className="p-4">
      {switcherOpen && <LedgerSwitcher onClose={() => setSwitcherOpen(false)} />}

      <div className="flex items-center justify-between mb-3">
        <button className="flex items-center gap-1 text-[15px] font-medium" onClick={() => setSwitcherOpen(true)}>
          {ledger?.name ?? "가계부"} · {m}월 <i className="ti ti-chevron-down text-base text-neutral-400" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-3">
          <button aria-label="캘린더" onClick={() => nav("/calendar")}>
            <i className="ti ti-calendar text-xl text-neutral-400" aria-hidden="true" />
          </button>
          <button aria-label="카드" onClick={() => nav("/cards")}>
            <i className="ti ti-credit-card text-xl text-neutral-400" aria-hidden="true" />
          </button>
          <button aria-label="설정" onClick={() => nav("/settings")}>
            <i className="ti ti-settings text-xl text-neutral-400" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="bg-white border border-neutral-200 rounded-xl p-5 text-center">
        <p className="text-[13px] text-neutral-500">이번 달 쓴 돈</p>
        <p className="text-3xl font-medium tracking-tight">{spent.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        {prev > 0 && (
          <p className={`text-xs mt-1 ${pct >= 0 ? "text-red-500" : "text-green-600"}`}>
            지난달보다 {pct >= 0 ? "+" : ""}{pct}%
          </p>
        )}
      </div>

      {income > 0 && (
        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-3">
          <div className="flex justify-between text-[13px] text-neutral-500 mb-2.5">
            <span>수입 대비 지출</span><span className="font-medium text-neutral-900">{ratio}%</span>
          </div>
          <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${Math.min(ratio, 100)}%`, background: ratio > 100 ? "#e24b4a" : "var(--accent)" }} />
          </div>
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-3">
        <p className="text-[13px] text-neutral-500 mb-3">어디서 많이 나갔나</p>
        {top.length === 0 && <p className="text-sm text-neutral-400">아직 기록이 없어요. ＋로 입력해보세요.</p>}
        {top.map((t) => (
          <div key={t.category} className="flex items-center gap-3 mb-3 last:mb-0">
            <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center">
              <i className={`ti ti-${iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
            </div>
            <span className="flex-1 text-sm">{t.category}</span>
            <span className="text-sm font-medium">{t.amount.toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
