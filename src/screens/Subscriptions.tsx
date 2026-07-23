import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  addSubscription, updateSubscription, deleteSubscription, catchUpSubscriptions,
  getCurrentLedgerId, registerInstallment, updateInstallment, deleteInstallment,
} from "../lib/api";
import { useSubscriptions, useCurrentLedgerId, useCards, useIsOwner, useCategories, useInstallments } from "../hooks/useLiveData";
import { fixedTotalForMonth, subscriptionScheduleLabel, chargedInMonth } from "../lib/subscriptions";
import { installmentPaidCount, isInstallmentChargedIn } from "../lib/installments";
import { catHex } from "../lib/categoryColor";
import { Installment } from "../types";
import AnimatedNumber from "../components/AnimatedNumber";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import InstallmentEditSheet from "../components/InstallmentEditSheet";
import Header from "../components/Header";

const pad = (n: number) => String(n).padStart(2, "0");
type SubEditing = { id?: string; name: string; amount: number; intervalMonths: number; startDate: string; cardId?: string; category?: string } | null;

export default function Subscriptions() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const subs = useSubscriptions();
  const insts = useInstallments();
  const cards = useCards();
  const categories = useCategories();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const catOf = (n?: string) => categories.find((c) => c.name === n);
  const isOwner = useIsOwner();
  const [subEditing, setSubEditing] = useState<SubEditing>(null);
  const [instEditing, setInstEditing] = useState<Installment | "new" | null>(null);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const subThisMonth = fixedTotalForMonth(subs, y, m);
  const instThisMonth = insts.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);
  const today = `${y}-${pad(m)}-${pad(now.getDate())}`;

  return (
    <>
      <Header title="고정 지출" onBack={() => nav(-1)} />
      <div className="p-4 space-y-3">
        <div className="text-center pt-3 pb-2 anim-enter">
          <p className="text-[13px] text-[color:var(--sub)]">이번 달 고정 · 구독</p>
          <p className="text-[40px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums">
            <AnimatedNumber value={subThisMonth} /><span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
          </p>
        </div>

        {/* 매월 반복(구독) */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[12.5px] text-[color:var(--sub)]">매월 반복</p>
            {isOwner && (
              <button className="text-[12.5px] font-semibold text-[color:var(--accent)] flex items-center gap-1"
                onClick={() => setSubEditing({ name: "", amount: 0, intervalMonths: 1, startDate: today })}>
                <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
              </button>
            )}
          </div>
          {subs.length === 0 && <p className="text-sm text-[color:var(--faint)] py-3">넷플릭스·월세·구독 등 매월 나가는 돈을 추가하세요.</p>}
          {subs.map((s) => {
            const due = chargedInMonth(s, y, m);
            const c = catOf(s.category);
            const hex = catHex(c?.color);
            return (
              <button key={s.id} disabled={!isOwner}
                onClick={() => setSubEditing({ id: s.id, name: s.name, amount: s.amount, intervalMonths: s.intervalMonths, startDate: s.startDate, cardId: s.cardId, category: s.category })}
                className={`w-full flex items-center gap-3 py-2.5 text-left ${isOwner ? "active:scale-[0.98] transition-transform" : ""} ${due ? "" : "opacity-50"}`}>
                <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                  <i className={`ti ti-${c?.icon ?? "repeat"} text-lg`} aria-hidden="true" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{s.name}</p>
                  <p className="text-[11.5px] text-[color:var(--faint)] truncate">{subscriptionScheduleLabel(s.intervalMonths, s.startDate)}{cardName(s.cardId) && ` · ${cardName(s.cardId)}`}{due ? "" : " · 이번 달 아님"}</p>
                </div>
                <span className="text-sm font-bold tabular-nums">{s.amount.toLocaleString()}</span>
                {isOwner && <i className="ti ti-chevron-right text-[color:var(--faint)] text-base shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {/* 할부 */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "120ms" }}>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[12.5px] text-[color:var(--sub)]">할부{insts.length ? ` · ${insts.length}건` : ""}{instThisMonth > 0 ? ` · 이번 달 ${instThisMonth.toLocaleString()}` : ""}</p>
            {isOwner && (
              <button className="text-[12.5px] font-semibold text-[color:var(--accent)] flex items-center gap-1" onClick={() => setInstEditing("new")}>
                <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
              </button>
            )}
          </div>
          {insts.length === 0 && <p className="text-sm text-[color:var(--faint)] py-3">할부를 추가하면 매월 지출로 자동 기록돼요.</p>}
          {insts.map((it) => {
            const paid = installmentPaidCount(it.startDate, it.months, y, m);
            const done = paid >= it.months;
            const c = catOf(it.category);
            const hex = catHex(c?.color);
            return (
              <button key={it.id} disabled={!isOwner} onClick={() => setInstEditing(it)}
                className={`w-full py-2.5 text-left ${isOwner ? "active:scale-[0.98] transition-transform" : ""}`}>
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                    <i className={`ti ti-${c?.icon ?? "calendar-repeat"} text-lg`} aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{it.name}{done && <span className="text-[10px] text-[color:var(--faint)] font-normal"> · 완료</span>}</p>
                    <p className="text-[11.5px] text-[color:var(--faint)] truncate">{paid}/{it.months}개월{cardName(it.cardId) && ` · ${cardName(it.cardId)}`}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{it.monthlyAmount.toLocaleString()}</span>
                  {isOwner && <i className="ti ti-chevron-right text-[color:var(--faint)] text-base shrink-0" aria-hidden="true" />}
                </div>
                <div className="h-1.5 bg-[color:var(--chip)] rounded-full overflow-hidden mt-2 ml-12">
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.round((paid / it.months) * 100)}%`, background: hex }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {subEditing && (
        <SubscriptionEditSheet
          title={subEditing.id == null ? "고정 지출 추가" : "고정 지출 수정"}
          initialName={subEditing.name}
          initialAmount={subEditing.amount}
          initialIntervalMonths={subEditing.intervalMonths}
          initialStartDate={subEditing.startDate}
          initialCardId={subEditing.cardId}
          initialCategory={subEditing.category}
          onClose={() => setSubEditing(null)}
          onDelete={subEditing.id ? () => { if (confirm(`'${subEditing.name}' 고정 지출을 삭제할까요?`)) { deleteSubscription(subEditing.id!); setSubEditing(null); } } : undefined}
          onSave={async (name, amount, intervalMonths, startDate, cardId, category) => {
            if (subEditing.id == null) {
              if (lid) { await addSubscription(lid, name, amount, intervalMonths, startDate, cardId, category); await catchUpSubscriptions(lid); }
            } else await updateSubscription(subEditing.id, { name, amount, intervalMonths, startDate, cardId: cardId ?? null, category });
            setSubEditing(null);
          }}
        />
      )}

      {instEditing && (
        <InstallmentEditSheet
          title={instEditing === "new" ? "할부 추가" : "할부 수정"}
          initial={instEditing === "new" ? undefined : {
            name: instEditing.name, total: instEditing.monthlyAmount * instEditing.months,
            months: instEditing.months, startDate: instEditing.startDate, category: instEditing.category, cardId: instEditing.cardId,
          }}
          onClose={() => setInstEditing(null)}
          onDelete={instEditing !== "new" ? () => { if (confirm(`'${instEditing.name}' 할부를 취소할까요? 이미 기록된 지출은 그대로 남아요.`)) { deleteInstallment(instEditing.id!); setInstEditing(null); } } : undefined}
          onSave={async (f) => {
            const l = getCurrentLedgerId();
            if (l) {
              if (instEditing === "new") await registerInstallment({ ledgerId: l, ...f });
              else await updateInstallment(instEditing.id!, { ledgerId: l, ...f });
            }
            setInstEditing(null);
          }}
        />
      )}
    </>
  );
}
