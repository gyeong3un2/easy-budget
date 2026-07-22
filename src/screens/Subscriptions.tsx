import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { addSubscription, updateSubscription, deleteSubscription, catchUpSubscriptions } from "../lib/api";
import { useSubscriptions, useCurrentLedgerId, useCards } from "../hooks/useLiveData";
import { fixedTotalForMonth, subscriptionScheduleLabel, chargedInMonth } from "../lib/subscriptions";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import Header from "../components/Header";

const pad = (n: number) => String(n).padStart(2, "0");
type Editing = { id?: string; name: string; amount: number; intervalMonths: number; startDate: string; cardId?: string; category?: string } | null;

export default function Subscriptions() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const subs = useSubscriptions();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const [editing, setEditing] = useState<Editing>(null);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const thisMonth = fixedTotalForMonth(subs, y, m);
  const today = `${y}-${pad(m)}-${pad(now.getDate())}`;

  return (
    <>
      <Header title="고정 지출" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 고정 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {thisMonth.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">매월 나가는 돈</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
              onClick={() => setEditing({ name: "", amount: 0, intervalMonths: 1, startDate: today })}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {subs.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 넷플릭스·월세·용돈 등 매월 나가는 돈을 등록하세요.</p>}
          {subs.map((s) => {
            const due = chargedInMonth(s, y, m);
            return (
              <div key={s.id} className={`flex items-center gap-2 px-3 py-2.5 text-sm border-b border-neutral-100 last:border-0 ${due ? "" : "opacity-55"}`}>
                <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                  <i className="ti ti-repeat text-base text-neutral-500" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate">{s.name}</p>
                  <p className="text-[11px] text-neutral-400">{subscriptionScheduleLabel(s.intervalMonths, s.startDate)}{cardName(s.cardId) && ` · ${cardName(s.cardId)}`}{due ? "" : " · 이번 달 아님"}</p>
                </div>
                <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
                <button aria-label="수정" onClick={() => setEditing({ id: s.id, name: s.name, amount: s.amount, intervalMonths: s.intervalMonths, startDate: s.startDate, cardId: s.cardId, category: s.category })}>
                  <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
                </button>
                <button aria-label="삭제" onClick={() => deleteSubscription(s.id!)}>
                  <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <SubscriptionEditSheet
          title={editing.id == null ? "고정 지출 추가" : "고정 지출 수정"}
          initialName={editing.name}
          initialAmount={editing.amount}
          initialIntervalMonths={editing.intervalMonths}
          initialStartDate={editing.startDate}
          initialCardId={editing.cardId}
          initialCategory={editing.category}
          onClose={() => setEditing(null)}
          onSave={async (name, amount, intervalMonths, startDate, cardId, category) => {
            if (editing.id == null) {
              if (lid) { await addSubscription(lid, name, amount, intervalMonths, startDate, cardId, category); await catchUpSubscriptions(lid); }
            } else await updateSubscription(editing.id, { name, amount, intervalMonths, startDate, cardId: cardId ?? null, category });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
