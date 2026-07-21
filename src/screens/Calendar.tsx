import { useRef, useState } from "react";
import { useTransactions, useCategories, useIncomeSources, useMembers, useCards } from "../hooks/useLiveData";
import { dayTotals, monthlyTotal, monthlyIncomeSum } from "../lib/aggregate";
import { abbrevKRW } from "../lib/format";
import QuickAddSheet from "../components/QuickAddSheet";
import Header from "../components/Header";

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
  const [editTx, setEditTx] = useState<(typeof txs)[number] | null>(null);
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

  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const categories = useCategories();
  const members = useMembers();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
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
    if (Math.abs(dx) > 50) move(dx < 0 ? 1 : -1); // 왼쪽=다음, 오른쪽=이전
  };

  const selectedIso = iso(y, m, selected);
  const dayEntries = txs.filter((t) => t.date === selectedIso);
  const daySources = incomeSources.filter((s) => s.day === selected);

  return (
    <>
      <Header title="캘린더" />
      <div className="p-4">
        <div className="flex items-center justify-center gap-5 mb-3">
          <button aria-label="이전 달" onClick={() => move(-1)}><i className="ti ti-chevron-left text-neutral-500" aria-hidden="true" /></button>
          <span className="text-sm font-medium">{y}년 {m}월</span>
          <button aria-label="다음 달" onClick={() => move(1)}><i className="ti ti-chevron-right text-neutral-500" aria-hidden="true" /></button>
        </div>

        <div className="px-1 pb-3.5 mb-3 border-b border-neutral-100 tabular-nums">
          <div className="flex items-end justify-between gap-2">
            <div>
              <p className="text-[12px] text-neutral-400 mb-1">{m}월에 쓴 돈</p>
              <p className="text-[28px] font-medium text-neutral-900 leading-none tracking-tight">
                {monthExpense.toLocaleString()}<span className="text-[15px] text-neutral-400 ml-0.5">원</span>
              </p>
            </div>
            {monthIncome > 0 && (
              <div className="flex items-center gap-1.5 bg-[color:var(--bg-accent)] rounded-full px-2.5 py-1 shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--accent)]" />
                <span className="text-[12px] text-[color:var(--accent)]">수입 {monthIncome.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="grid grid-cols-7 text-center text-[10px] text-neutral-400 mb-1">
            {WEEKDAYS.map((w) => <span key={w}>{w}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: firstWeekday }).map((_, i) => <div key={`e${i}`} />)}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const t = totals[day];
              const on = day === selected;
              return (
                <button key={day} onClick={() => setSelected(day)}
                  className={`min-h-[46px] p-1 rounded-lg text-left ${on ? "bg-[color:var(--bg-accent)]" : ""}`}>
                  <div className={`text-[11px] ${on ? "font-medium text-[color:var(--accent)]" : ""}`}>{day}</div>
                  {t?.expense ? <div className="text-[9px] text-red-500 leading-tight">-{abbrevKRW(t.expense)}</div> : null}
                  {t?.income ? <div className="text-[9px] text-[color:var(--accent)] leading-tight">+{abbrevKRW(t.income)}</div> : null}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 bg-white border border-neutral-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">{m}월 {selected}일</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setSheetDate(selectedIso)}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 이 날짜에 추가
            </button>
          </div>
          {daySources.map((s) => (
            <div key={s.id} className="flex items-center gap-2 py-1.5 text-sm">
              <i className="ti ti-cash text-[color:var(--accent)] text-base" aria-hidden="true" />
              <span className="flex-1">{s.name}</span>
              <span className="text-[color:var(--accent)] font-medium">+{s.amount.toLocaleString()}</span>
            </div>
          ))}
          {dayEntries.length === 0 && daySources.length === 0 && (
            <p className="text-sm text-neutral-400">기록 없음</p>
          )}
          {dayEntries.map((t) => (
            <button key={t.id} className="w-full flex items-center gap-2 py-1.5 text-sm text-left" onClick={() => setEditTx(t)}>
              <i className={`ti ti-${t.kind === "income" ? "cash" : iconOf(t.category)} text-base ${t.kind === "income" ? "text-[color:var(--accent)]" : "text-neutral-500"}`} aria-hidden="true" />
              <span className="flex-1">{t.description || t.category}
                {cardName(t.cardId) && (
                  <span className="text-[10px] text-neutral-400"> · <i className="ti ti-credit-card text-[10px]" aria-hidden="true" /> {cardName(t.cardId)}</span>
                )}
                {t.kind !== "income" && participantsLabel(t.participantMemberIds) && (
                  <span className="text-[10px] text-neutral-400"> · {participantsLabel(t.participantMemberIds)}</span>
                )}
              </span>
              <span className={t.kind === "income" ? "text-[color:var(--accent)] font-medium" : "font-medium"}>
                {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
              </span>
            </button>
          ))}
        </div>

        {sheetDate && <QuickAddSheet initialDate={sheetDate} onClose={() => setSheetDate(null)} />}
        {editTx && <QuickAddSheet editTx={editTx} onClose={() => setEditTx(null)} />}
      </div>
    </>
  );
}
