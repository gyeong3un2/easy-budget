import { useRef, useState } from "react";
import { useTransactions, useCategories, useIncomeSources, useMembers, useCards, useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { dayTotals, monthlyTotal, monthlyIncomeSum } from "../lib/aggregate";
import { abbrevKRW } from "../lib/format";
import { catHex } from "../lib/categoryColor";
import { budgetForMonth, budgetStatus, projectedTotal } from "../lib/budget";
import QuickAddSheet from "../components/QuickAddSheet";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";
import BudgetBanner from "../components/BudgetBanner";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export default function Calendar() {
  const txs = useTransactions();
  const incomeSources = useIncomeSources();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() + 1 });
  const [selected, setSelected] = useState<number>(now.getDate());
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [detailTx, setDetailTx] = useState<(typeof txs)[number] | null>(null);
  const touchX = useRef<number | null>(null);

  const { y, m } = ym;
  const totals = dayTotals(txs, y, m);
  for (const s of incomeSources) {
    const cur = totals[s.day] ?? { expense: 0, income: 0 };
    totals[s.day] = { expense: cur.expense, income: cur.income + s.amount };
  }

  const fixedIncome = incomeSources.reduce((sum, i) => sum + i.amount, 0);
  const monthIncome = fixedIncome + monthlyIncomeSum(txs, y, m);
  const monthExpense = monthlyTotal(txs, y, m);

  const budgets = useBudgets();
  const budgetCfg = useBudgetConfig();
  const budget = budgetForMonth(budgets, y, m);
  const spentThisMonth = monthExpense;
  const bStatus = budgetCfg.enabled && budget != null ? budgetStatus(spentThisMonth, budget, budgetCfg.warnPct) : "ok";
  const bPct = budget && budget > 0 ? Math.round((spentThisMonth / budget) * 100) : 0;
  const bProjected = budgetCfg.enabled && budget != null ? projectedTotal(spentThisMonth, y, m, new Date()) : null;
  const projectedOver = bProjected != null && budget != null && bProjected >= budget;

  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const categories = useCategories();
  const members = useMembers();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const catOf = (name: string) => categories.find((c) => c.name === name);
  const nick = (id: string) => members.find((mm) => mm.id === id)?.nickname ?? "(나간 멤버)";
  const participantsLabel = (ids?: string[]) => (ids ?? []).map(nick).join("·");

  const move = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() + 1 });
    setSelected(1);
  };

  const onTouchStart = (e: React.TouchEvent) => { touchX.current = e.touches[0].clientX; };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1);
  };

  const selectedIso = iso(y, m, selected);
  const dayEntries = txs.filter((t) => t.date === selectedIso);
  const daySources = incomeSources.filter((s) => s.day === selected);

  return (
    <>
      <Header
        left={
          <div className="flex items-center gap-2.5 text-[15px] font-bold">
            <button aria-label="이전 달" onClick={() => move(-1)}><i className="ti ti-chevron-left text-[color:var(--sub)] text-lg" aria-hidden="true" /></button>
            {y}년 {m}월
            <button aria-label="다음 달" onClick={() => move(1)}><i className="ti ti-chevron-right text-[color:var(--sub)] text-lg" aria-hidden="true" /></button>
          </div>
        }
      />
      <div className="p-4 space-y-3">
        {budgetCfg.enabled && budget != null && bStatus !== "ok" && (
          <BudgetBanner status={bStatus} overBy={Math.max(0, spentThisMonth - budget)} pct={bPct} projectedOver={projectedOver} />
        )}

        {/* 요약 2박스 */}
        <div className="grid grid-cols-2 gap-2.5 anim-enter">
          <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-2xl p-3.5 shadow-card">
            <p className="text-[12px] text-[color:var(--sub)]">지출</p>
            <p className="text-[17px] font-bold tabular-nums mt-0.5">{monthExpense.toLocaleString()}</p>
          </div>
          <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-2xl p-3.5 shadow-card">
            <p className="text-[12px] text-[color:var(--sub)]">수입</p>
            <p className="text-[17px] font-bold tabular-nums mt-0.5 text-[color:var(--good)]">{monthIncome.toLocaleString()}</p>
          </div>
        </div>

        {/* 달력 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-3 shadow-card anim-enter" style={{ animationDelay: "60ms" }}
          onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="grid grid-cols-7 text-center text-[11px] mb-1.5">
            {WEEKDAYS.map((w, i) => (
              <span key={w} className={i === 0 ? "text-[#f04452]" : i === 6 ? "text-[color:var(--accent)]" : "text-[color:var(--faint)]"}>{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {Array.from({ length: firstWeekday }).map((_, i) => <div key={`e${i}`} className="min-h-[42px]" />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const t = totals[day];
              const on = day === selected;
              const dow = (firstWeekday + i) % 7;
              const numColor = on ? "text-white" : dow === 0 ? "text-[#f04452]" : dow === 6 ? "text-[color:var(--accent)]" : "text-[color:var(--ink)]";
              return (
                <button key={day} onClick={() => setSelected(day)}
                  className={`min-h-[42px] flex flex-col items-center pt-1 rounded-xl transition-colors ${on ? "bg-[color:var(--accent)]" : "active:bg-[color:var(--chip)]"}`}>
                  <span className={`text-[11.5px] leading-none ${numColor} ${on ? "font-bold" : "font-medium"}`}>{day}</span>
                  <span className="mt-0.5 leading-tight text-center">
                    {t?.expense ? <span className={`block text-[8px] tabular-nums ${on ? "text-white/85" : "text-[#f04452]"}`}>-{abbrevKRW(t.expense)}</span> : null}
                    {t?.income ? <span className={`block text-[8px] tabular-nums ${on ? "text-white/85" : "text-[color:var(--good)]"}`}>+{abbrevKRW(t.income)}</span> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 선택일 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "120ms" }}>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[13px] font-bold">{m}월 {selected}일</span>
            <button className="text-[12.5px] text-[color:var(--accent)] font-semibold flex items-center gap-1" onClick={() => setSheetDate(selectedIso)}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {daySources.map((s) => (
            <div key={s.id} className="flex items-center gap-3 py-2.5">
              <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: "color-mix(in srgb, #0ea5e9 16%, transparent)", color: "#0ea5e9" }}>
                <i className="ti ti-cash text-lg" aria-hidden="true" />
              </span>
              <span className="flex-1 text-sm font-medium">{s.name}</span>
              <span className="text-[color:var(--good)] font-bold text-sm tabular-nums">+{s.amount.toLocaleString()}</span>
            </div>
          ))}
          {dayEntries.length === 0 && daySources.length === 0 && (
            <p className="text-sm text-[color:var(--faint)] py-2">기록 없음</p>
          )}
          {dayEntries.map((t) => {
            const c = catOf(t.category);
            const hex = t.kind === "income" ? "#0ea5e9" : catHex(c?.color);
            const parts: string[] = [t.category];
            const cn = cardName(t.cardId); if (cn) parts.push(cn);
            if (t.kind !== "income") { const w = participantsLabel(t.participantMemberIds); if (w) parts.push(w); }
            return (
              <button key={t.id} className="w-full flex items-center gap-3 py-2.5 text-left active:scale-[0.98] transition-transform" onClick={() => setDetailTx(t)}>
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                  <i className={`ti ti-${t.kind === "income" ? "cash" : c?.icon ?? "dots"} text-lg`} aria-hidden="true" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{t.description || t.category}</p>
                  <p className="text-[11.5px] text-[color:var(--faint)] truncate">{parts.join(" · ")}</p>
                </div>
                <span className={`text-sm font-bold tabular-nums ${t.kind === "income" ? "text-[color:var(--good)]" : ""}`}>
                  {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>

        {sheetDate && <QuickAddSheet initialDate={sheetDate} onClose={() => setSheetDate(null)} />}
        {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
      </div>
    </>
  );
}
