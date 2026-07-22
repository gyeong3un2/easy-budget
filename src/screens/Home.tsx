import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTransactions, useCurrentLedger, useCategories, useIncomeSources, useCards, useSubscriptions, useInstallments } from "../hooks/useLiveData";
import { monthlyTotal, topCategories, incomeRatio, monthlyIncomeSum } from "../lib/aggregate";
import { fixedTotalForMonth } from "../lib/subscriptions";
import { isInstallmentChargedIn } from "../lib/installments";
import { upcomingCardAlerts } from "../lib/billing";
import LedgerSwitcher from "../components/LedgerSwitcher";
import QuickAddSheet from "../components/QuickAddSheet";
import TxDetailSheet from "../components/TxDetailSheet";
import Header from "../components/Header";
import RefreshButton from "../components/RefreshButton";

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
  const subscriptions = useSubscriptions();
  const subsThisMonth = fixedTotalForMonth(subscriptions, y, m);
  const installments = useInstallments();
  const instThisMonth = installments.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);
  const prev = monthlyTotal(txs, m === 1 ? y - 1 : y, m === 1 ? 12 : m - 1);
  const pct = prev > 0 ? Math.round(((spent - prev) / prev) * 100) : 0;
  const ratio = incomeRatio(spent, income);
  const top = topCategories(txs, y, m, 3);
  const recent = txs.slice(0, 5);
  const isEmpty = txs.length === 0 && income === 0;
  const categories = useCategories();
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const alerts = upcomingCardAlerts(cards, txs, now);

  return (
    <>
      <Header
        left={
          <button className="flex items-center gap-1.5 text-[15px] font-medium" onClick={() => setSwitcherOpen(true)}>
            <i className={`ti ti-${ledger?.icon ?? "book"} text-base text-[color:var(--accent)]`} aria-hidden="true" />
            {ledger?.name ?? "가계부"} · {m}월 <i className="ti ti-chevron-down text-base text-neutral-400" aria-hidden="true" />
          </button>
        }
        right={
          <>
            <button aria-label="카드" onClick={() => nav("/cards")} className="p-1">
              <i className="ti ti-credit-card text-neutral-500 text-xl" aria-hidden="true" />
            </button>
            <RefreshButton />
          </>
        }
      />
      <div className="p-4">
        {switcherOpen && <LedgerSwitcher onClose={() => setSwitcherOpen(false)} />}

        {alerts.map((a) => (
          <button key={a.card.id} onClick={() => nav("/cards")}
            className="w-full flex items-start gap-2.5 text-left bg-amber-50 border border-amber-200 rounded-xl p-3 mb-3">
            <i className="ti ti-bell-ringing text-amber-600 text-lg mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-medium text-amber-800">{a.card.name} 결제일 {a.daysLeft === 0 ? "오늘" : `D-${a.daysLeft}`} ({a.bill.nextPaymentDate?.slice(5)})</p>
              <p className="text-[12px] text-amber-700 leading-relaxed">
                {a.card.bankAccount ? `${a.card.bankAccount}에 ` : "통장에 "}<span className="font-medium">{a.bill.needToDeposit.toLocaleString()}원</span> 더 필요. 넣었으면 "넣어둠"으로 바꾸세요.
              </p>
            </div>
            <i className="ti ti-chevron-right text-amber-400 mt-0.5" aria-hidden="true" />
          </button>
        ))}

        {isEmpty ? (
          <div className="text-center pt-16 pb-10">
            <div className="rounded-2xl bg-[color:var(--bg-accent)] flex items-center justify-center mx-auto mb-4" style={{ width: 60, height: 60 }}>
              <i className="ti ti-pencil-plus text-[30px] text-[color:var(--accent)]" aria-hidden="true" />
            </div>
            <p className="text-[17px] font-medium mb-1.5">첫 지출을 기록해볼까요?</p>
            <p className="text-[13px] text-neutral-500 leading-relaxed mb-6">아직 이번 달 기록이 없어요.<br />“스벅 5천”처럼 편하게 적으면 자동으로 분류돼요.</p>
            <button onClick={() => setAddOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 bg-[color:var(--accent)] text-white rounded-xl px-6 py-3 text-sm font-medium">
              <i className="ti ti-plus text-base" aria-hidden="true" /> 지출 추가
            </button>
            <p className="text-[12px] text-neutral-400 mt-5">고정 수입은 설정에서, 가계부 전환·초대는 상단 이름에서.</p>
          </div>
        ) : (
        <>
        <div className="bg-white border border-neutral-200 rounded-xl p-5 text-center">
        <p className="text-[13px] text-neutral-500">이번 달 쓴 돈</p>
        <p className="text-3xl font-medium tracking-tight">{spent.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        {prev > 0 && (
          <p className={`text-xs mt-1 ${pct >= 0 ? "text-red-500" : "text-green-600"}`}>
            지난달보다 {pct >= 0 ? "+" : ""}{pct}%
          </p>
        )}
      </div>

      {subscriptions.length > 0 ? (
        <button onClick={() => nav("/subscriptions")}
          className="w-full mt-3 bg-white border border-neutral-200 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[color:var(--bg-accent)] flex items-center justify-center shrink-0">
            <i className="ti ti-repeat text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium">고정 지출</p>
            <p className="text-[11px] text-neutral-400">{subscriptions.length}건 · 이번 달 청구</p>
          </div>
          <span className="text-[13px] font-medium">{subsThisMonth > 0 ? `${subsThisMonth.toLocaleString()}원` : "없음"}</span>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      ) : (
        <button onClick={() => nav("/subscriptions")}
          className="w-full mt-3 bg-white border border-dashed border-neutral-300 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-[9px] bg-neutral-100 flex items-center justify-center shrink-0">
            <i className="ti ti-plus text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium text-[color:var(--accent)]">고정 지출 추가</p>
            <p className="text-[11px] text-neutral-400">넷플릭스·월세·구독 등 매월 나가는 돈</p>
          </div>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      )}

      {installments.length > 0 && (
        <button onClick={() => nav("/installments")}
          className="w-full mt-3 bg-white border border-neutral-200 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-[color:var(--bg-accent)] flex items-center justify-center shrink-0">
            <i className="ti ti-calendar-repeat text-lg text-[color:var(--accent)]" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-[13px] font-medium">할부</p>
            <p className="text-[11px] text-neutral-400">{installments.length}건 · 이번 달</p>
          </div>
          <span className="text-[13px] font-medium">{instThisMonth > 0 ? `${instThisMonth.toLocaleString()}원` : "없음"}</span>
          <i className="ti ti-chevron-right text-neutral-300 text-lg" aria-hidden="true" />
        </button>
      )}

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
        <button onClick={() => nav("/category-summary")} className="w-full flex items-center justify-between mb-3">
          <span className="flex items-center gap-1.5 text-[13px] font-medium">
            <i className="ti ti-chart-bar text-base text-[color:var(--accent)]" aria-hidden="true" /> 월별 분석
          </span>
          <span className="flex items-center gap-0.5 text-[11px] text-neutral-400">어디에 많이 썼나 <i className="ti ti-chevron-right text-base" aria-hidden="true" /></span>
        </button>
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

        <div className="bg-white border border-neutral-200 rounded-xl p-4 mt-3">
          <p className="text-[13px] text-neutral-500 mb-3">최근 내역</p>
          {recent.length === 0 && <p className="text-sm text-neutral-400">아직 기록이 없어요.</p>}
          {recent.map((t) => (
            <button key={t.id} className="w-full flex items-center gap-3 mb-3 last:mb-0 text-left" onClick={() => setDetailTx(t)}>
              <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                <i className={`ti ti-${t.kind === "income" ? "cash" : iconOf(t.category)} text-lg text-neutral-600`} aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{t.description || t.category}</p>
                <p className="text-[11px] text-neutral-400">{t.date.slice(5)} · {t.category}
                  {cardName(t.cardId) && <> · <i className="ti ti-credit-card text-[10px]" aria-hidden="true" /> {cardName(t.cardId)}</>}</p>
              </div>
              <span className={`text-sm font-medium ${t.kind === "income" ? "text-[color:var(--accent)]" : ""}`}>
                {t.kind === "income" ? "+" : "-"}{t.amount.toLocaleString()}
              </span>
            </button>
          ))}
          {txs.length > recent.length && (
            <button onClick={() => nav("/history")}
              className="w-full text-center text-xs text-[color:var(--accent)] pt-2.5 mt-1 border-t border-neutral-100">
              더보기
            </button>
          )}
        </div>
        </>
        )}
      </div>
      {addOpen && <QuickAddSheet onClose={() => setAddOpen(false)} />}
      {detailTx && <TxDetailSheet tx={detailTx} onClose={() => setDetailTx(null)} />}
    </>
  );
}
