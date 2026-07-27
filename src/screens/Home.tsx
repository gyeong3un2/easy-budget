import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCurrentLedger, useCategories, useIncomeSources, useCards, useSubscriptions, useInstallments, useMembers, useMyMembership, useBudgets, useBudgetConfig } from "../hooks/useLiveData";
import { monthlyTotal, monthlyIncomeSum } from "../lib/aggregate";
import { fixedTotalForMonth } from "../lib/subscriptions";
import { isInstallmentChargedIn } from "../lib/installments";
import { upcomingCardAlerts } from "../lib/billing";
import { catHex } from "../lib/categoryColor";
import { budgetForMonth, budgetStatus, pacePosition, dailyAllowance, projectedTotal } from "../lib/budget";
import AnimatedNumber from "../components/AnimatedNumber";
import LedgerSwitcher from "../components/LedgerSwitcher";
import QuickAddSheet from "../components/QuickAddSheet";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";
import BudgetBar from "../components/BudgetBar";
import BudgetBanner from "../components/BudgetBanner";

export default function Home() {
  const nav = useNavigate();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<(typeof txs)[number] | null>(null);
  const txs = useTransactions();
  const ledger = useCurrentLedger();
  const incomeSources = useIncomeSources();
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;

  const fixedIncome = incomeSources.reduce((s, i) => s + i.amount, 0);
  const income = fixedIncome + monthlyIncomeSum(txs, y, m);
  const spent = monthlyTotal(txs, y, m);
  const budgets = useBudgets();
  const budgetCfg = useBudgetConfig();
  const budget = budgetForMonth(budgets, y, m);
  const budgetOn = budgetCfg.enabled && budget != null;
  const bStatus = budgetOn ? budgetStatus(spent, budget!, budgetCfg.warnPct) : "ok";
  const remaining = budgetOn ? budget! - spent : 0;
  const bPace = budgetOn ? pacePosition(y, m, now) : null;
  const bDaily = budgetOn ? dailyAllowance(spent, budget!, y, m, now) : null;
  const bPct = budgetOn && budget! > 0 ? Math.round((spent / budget!) * 100) : 0;
  const bProjected = budgetOn ? projectedTotal(spent, y, m, now) : null;
  const projectedOver = bProjected != null && budget != null && bProjected >= budget!;
  const barFrac = budgetOn && budget! > 0 ? spent / budget! : 0;
  const budgetPill = bStatus === "over" ? "초과" : bStatus === "warn" ? "주의" : (bPace != null && barFrac < bPace ? "여유 있음" : "적정");
  const pillColor = bStatus === "over" ? "var(--up)" : bStatus === "warn" ? "#b06f00" : "var(--accent)";
  const pillBg = bStatus === "over" ? "#fdecee" : bStatus === "warn" ? "#fef1dc" : "var(--bg-accent)";
  const subscriptions = useSubscriptions();
  const subsThisMonth = fixedTotalForMonth(subscriptions, y, m);
  const installments = useInstallments();
  const instThisMonth = installments.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);
  const prev = monthlyTotal(txs, m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
  const pct = prev > 0 ? Math.round(((spent - prev) / prev) * 100) : 0;
  const recent = txs.slice(0, 5);
  const isEmpty = txs.length === 0 && income === 0;
  const categories = useCategories();
  const catOf = (name: string) => categories.find((c) => c.name === name);
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const alerts = upcomingCardAlerts(cards, txs, now);
  const members = useMembers();
  const myMemberId = useMyMembership()?.id;
  const AV_COLORS = ["#3182f6", "#f59e0b", "#10b981", "#8b5cf6"];

  return (
    <>
      <Header
        left={
          <button className="flex items-center gap-1.5 text-[15px] font-bold" onClick={() => setSwitcherOpen(true)}>
            {ledger?.name ?? "가계부"} · {m}월 <i className="ti ti-chevron-down text-base text-[color:var(--faint)]" aria-hidden="true" />
          </button>
        }
        right={
          <div className="flex items-center gap-3">
            <button aria-label="카드" onClick={() => nav("/cards")} className="p-1">
              <i className="ti ti-credit-card text-[color:var(--sub)] text-xl" aria-hidden="true" />
            </button>
            {members.length > 0 && (
              <button aria-label="참여자" onClick={() => nav("/ledger")} className="flex items-center pl-0.5">
                {members.slice(0, 3).map((mem, i) => (
                  <span key={mem.id} className="w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center border-2 border-[color:var(--bg)]"
                    style={{ background: AV_COLORS[i % AV_COLORS.length], marginLeft: i ? -8 : 0 }}>
                    {(mem.nickname?.[0]) ?? (mem.id === myMemberId ? "나" : "?")}
                  </span>
                ))}
              </button>
            )}
          </div>
        }
      />
      <div className="p-4 space-y-3">
        {alerts.map((a) => (
          <button key={a.card.id} onClick={() => nav("/cards")}
            className="w-full flex items-center gap-3 text-left bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-3.5 shadow-card anim-enter active:scale-[0.98] transition-transform">
            <i className="ti ti-bell text-[color:var(--accent)] text-xl shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-bold">{a.card.name} 결제일 {a.daysLeft === 0 ? "오늘" : `D-${a.daysLeft}`} ({a.bill.nextPaymentDate?.slice(5)})</p>
              <p className="text-[11.5px] text-[color:var(--sub)] truncate">
                {a.card.bankAccount ?? "통장"}에 <span className="font-semibold">{a.bill.needToDeposit.toLocaleString()}원</span> 더 필요해요
              </p>
            </div>
            <i className="ti ti-chevron-right text-[color:var(--faint)] text-lg shrink-0" aria-hidden="true" />
          </button>
        ))}

        {isEmpty ? (
          <div className="text-center pt-16 pb-10">
            <div className="rounded-2xl bg-[color:var(--bg-accent)] flex items-center justify-center mx-auto mb-4" style={{ width: 60, height: 60 }}>
              <i className="ti ti-pencil-plus text-[30px] text-[color:var(--accent)]" aria-hidden="true" />
            </div>
            <p className="text-[17px] font-semibold mb-1.5">첫 지출을 기록해볼까요?</p>
            <p className="text-[13px] text-[color:var(--sub)] leading-relaxed mb-6">아직 이번 달 기록이 없어요.<br />“스벅 5천”처럼 편하게 적으면 자동으로 분류돼요.</p>
            <button onClick={() => setAddOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 bg-[color:var(--accent)] text-white rounded-xl px-6 py-3 text-sm font-semibold">
              <i className="ti ti-plus text-base" aria-hidden="true" /> 지출 추가
            </button>
            <p className="text-[12px] text-[color:var(--faint)] mt-5">고정 수입은 설정에서, 가계부 전환·초대는 상단 이름에서.</p>
          </div>
        ) : (
        <>
        {budgetOn ? (
          <div className="anim-enter">
            <BudgetBanner status={bStatus} overBy={Math.max(0, spent - budget!)} pct={bPct} projectedOver={projectedOver} />
            <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] shadow-card p-4 mt-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-[color:var(--sub)]">{bStatus === "over" ? "이번 달 초과" : "이번 달 남은 예산"}</span>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full" style={{ background: pillBg, color: pillColor }}>{budgetPill}</span>
                </div>
                <span className="text-[13px] text-[color:var(--sub)]">수입 {income.toLocaleString()}원</span>
              </div>
              <p className="text-[30px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums"
                 style={{ color: bStatus === "over" ? "var(--up)" : undefined }}>
                <AnimatedNumber value={bStatus === "over" ? spent - budget! : Math.max(0, remaining)} />
                <span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
              </p>
              <div className="mt-3">
                <BudgetBar spent={spent} budget={budget!} status={bStatus} pace={bPace} />
              </div>
              <div className="flex items-center justify-between mt-2 text-[12px] text-[color:var(--sub)]">
                <span>{budget!.toLocaleString()}원 중 {spent.toLocaleString()}원 사용</span>
                <span>{bPct}%</span>
              </div>
              {bDaily != null && bStatus !== "over" && (
                <p className="text-[12px] text-[color:var(--sub)] border-t border-[color:var(--line)] mt-3 pt-3">
                  남은 예산으로 하루 약 <b className="text-[color:var(--ink)]">{bDaily.toLocaleString()}원</b>
                </p>
              )}
            </div>
          </div>
        ) : (
        /* 히어로: 이번 달 쓴 돈 */
        <div className="text-center pt-3 pb-2 anim-enter">
          <p className="text-[13px] text-[color:var(--sub)]">이번 달 쓴 돈</p>
          <p className="text-[40px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums">
            <AnimatedNumber value={spent} /><span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
          </p>
          {prev > 0 && (
            <p className={`text-xs mt-2 font-medium ${pct >= 0 ? "text-[color:var(--up)]" : "text-[color:var(--good)]"}`}>
              지난달보다 {pct >= 0 ? "+" : ""}{pct}%
            </p>
          )}
        </div>
        )}

        {/* 고정지출 · 할부 */}
        <div className="grid grid-cols-2 gap-[11px] anim-enter" style={{ animationDelay: "60ms" }}>
          <button onClick={() => nav("/subscriptions")}
            className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-3.5 text-left shadow-card active:scale-[0.98] transition-transform">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center mb-2.5" style={{ background: "color-mix(in srgb, #10b981 16%, transparent)", color: "#10b981" }}>
              <i className="ti ti-repeat text-lg" aria-hidden="true" />
            </span>
            <p className="text-[12px] text-[color:var(--sub)]">고정 지출</p>
            <p className="text-[15px] font-bold mt-0.5">{subsThisMonth > 0 ? `${subsThisMonth.toLocaleString()}원` : subscriptions.length ? "이번 달 없음" : "추가하기"}</p>
          </button>
          <button onClick={() => nav("/subscriptions")}
            className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-3.5 text-left shadow-card active:scale-[0.98] transition-transform">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center mb-2.5" style={{ background: "color-mix(in srgb, #8b5cf6 16%, transparent)", color: "#8b5cf6" }}>
              <i className="ti ti-calendar-repeat text-lg" aria-hidden="true" />
            </span>
            <p className="text-[12px] text-[color:var(--sub)]">할부</p>
            <p className="text-[15px] font-bold mt-0.5">{installments.length ? `${installments.length}건 · ${instThisMonth.toLocaleString()}` : "없음"}</p>
          </button>
        </div>

        {/* 최근 내역 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "120ms" }}>
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-[12.5px] text-[color:var(--sub)]">최근 내역</p>
            {txs.length > recent.length && (
              <button onClick={() => nav("/history")} className="text-[12.5px] font-semibold text-[color:var(--accent)]">더보기</button>
            )}
          </div>
          {recent.length === 0 && <p className="text-sm text-[color:var(--faint)]">아직 기록이 없어요.</p>}
          {recent.map((t) => {
            const c = catOf(t.category);
            const hex = t.kind === "income" ? "#0ea5e9" : catHex(c?.color);
            const [, mm, dd] = t.date.split("-");
            const parts: string[] = [t.category];
            const cn = cardName(t.cardId); if (cn) parts.push(cn);
            const who = (t.participantMemberIds ?? []).map((id) => members.find((mm) => mm.id === id)?.nickname).filter(Boolean) as string[];
            if (who.length) parts.push(who.join("·"));
            return (
              <button key={t.id} className="w-full flex items-center gap-3 py-2.5 text-left active:scale-[0.98] transition-transform" onClick={() => setDetailTx(t)}>
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                  <i className={`ti ti-${t.kind === "income" ? "cash" : c?.icon ?? "dots"} text-lg`} aria-hidden="true" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{t.description || t.category}</p>
                  <p className="text-[11.5px] text-[color:var(--faint)] truncate">{parts.join(" · ")}</p>
                </div>
                <div className="flex flex-col items-end shrink-0">
                  <span className={`text-sm font-bold tabular-nums ${t.kind === "income" ? "text-[color:var(--good)]" : ""}`}>
                    {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
                  </span>
                  <span className="text-[11.5px] text-[color:var(--faint)] tabular-nums mt-0.5">{Number(mm)}월 {Number(dd)}일</span>
                </div>
              </button>
            );
          })}
        </div>
        </>
        )}
      </div>
      {switcherOpen && <LedgerSwitcher onClose={() => setSwitcherOpen(false)} />}
      {addOpen && <QuickAddSheet onClose={() => setAddOpen(false)} />}
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}
