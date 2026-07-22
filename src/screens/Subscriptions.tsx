import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { addSubscription, updateSubscription, deleteSubscription } from "../lib/api";
import { useSubscriptions, useCurrentLedgerId } from "../hooks/useLiveData";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import Header from "../components/Header";

type Editing = { id?: string; name: string; amount: number; day: number } | null;

export default function Subscriptions() {
  const nav = useNavigate();
  const lid = useCurrentLedgerId();
  const subs = useSubscriptions();
  const [editing, setEditing] = useState<Editing>(null);

  const monthly = subs.reduce((s, x) => s + x.amount, 0);

  return (
    <>
      <Header title="구독 · 정기결제" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">매월 고정 지출</p>
          <p className="text-3xl font-medium tracking-tight">
            {monthly.toLocaleString()}<span className="text-lg text-neutral-500">원</span>
          </p>
          {monthly > 0 && <p className="text-[11px] text-neutral-400 mt-1">연 {(monthly * 12).toLocaleString()}원</p>}
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">구독 목록</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1"
              onClick={() => setEditing({ name: "", amount: 0, day: 1 })}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {subs.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 넷플릭스 등 정기결제를 등록하세요.</p>}
          {subs.map((s) => (
            <div key={s.id} className="flex items-center gap-2 px-3 py-2.5 text-sm border-b border-neutral-100 last:border-0">
              <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                <i className="ti ti-repeat text-base text-neutral-500" aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="truncate">{s.name}</p>
                <p className="text-[11px] text-neutral-400">매월 {s.day}일</p>
              </div>
              <span className="text-sm font-medium">{s.amount.toLocaleString()}</span>
              <button aria-label="수정" onClick={() => setEditing({ id: s.id, name: s.name, amount: s.amount, day: s.day })}>
                <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
              </button>
              <button aria-label="삭제" onClick={() => deleteSubscription(s.id!)}>
                <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <SubscriptionEditSheet
          title={editing.id == null ? "구독 추가" : "구독 수정"}
          initialName={editing.name}
          initialAmount={editing.amount}
          initialDay={editing.day}
          onClose={() => setEditing(null)}
          onSave={async (name, amount, day) => {
            if (editing.id == null) { if (lid) await addSubscription(lid, name, amount, day); }
            else await updateSubscription(editing.id, { name, amount, day });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
