import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInstallments, useCategories, useCards } from "../hooks/useLiveData";
import { getCurrentLedgerId, registerInstallment, updateInstallment, deleteInstallment } from "../lib/api";
import { installmentPaidCount, isInstallmentChargedIn } from "../lib/installments";
import { Installment } from "../types";
import InstallmentEditSheet from "../components/InstallmentEditSheet";
import Header from "../components/Header";

export default function Installments() {
  const nav = useNavigate();
  const insts = useInstallments();
  const categories = useCategories();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const [editing, setEditing] = useState<Installment | "new" | null>(null);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "calendar-repeat";
  const thisMonth = insts.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);

  return (
    <>
      <Header title="할부" onBack={() => nav(-1)} />
      <div className="p-4">
        <div className="text-center mb-4">
          <p className="text-[13px] text-neutral-500">이번 달 할부금</p>
          <p className="text-3xl font-medium tracking-tight">{thisMonth.toLocaleString()}<span className="text-lg text-neutral-500">원</span></p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-neutral-200">
            <span className="text-[11px] text-neutral-500">진행 중인 할부</span>
            <button className="text-xs text-[color:var(--accent)] flex items-center gap-1" onClick={() => setEditing("new")}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {insts.length === 0 && <p className="px-3 py-3 text-xs text-neutral-400">"추가"로 할부를 등록하면 매월 지출로 자동 기록돼요.</p>}
          {insts.map((it) => {
            const paid = installmentPaidCount(it.startDate, it.months, y, m);
            const done = paid >= it.months;
            return (
              <div key={it.id} className="px-3 py-2.5 border-b border-neutral-100 last:border-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-8 h-8 rounded-lg bg-neutral-100 flex items-center justify-center shrink-0">
                    <i className={`ti ti-${iconOf(it.category)} text-base text-neutral-500`} aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">{it.name}{done && <span className="text-[10px] text-neutral-400"> · 완료</span>}</p>
                    <p className="text-[11px] text-neutral-400">{paid}/{it.months}개월 · {it.startDate.slice(8)}일{cardName(it.cardId) && ` · ${cardName(it.cardId)}`}</p>
                  </div>
                  <span className="text-sm font-medium">{it.monthlyAmount.toLocaleString()}</span>
                  <button aria-label="할부 수정" onClick={() => setEditing(it)}>
                    <i className="ti ti-edit text-neutral-400 text-base" aria-hidden="true" />
                  </button>
                  <button aria-label="할부 취소" onClick={() => { if (confirm(`'${it.name}' 할부를 취소할까요? 이미 기록된 지출은 그대로 남아요.`)) deleteInstallment(it.id!); }}>
                    <i className="ti ti-trash text-neutral-300 text-base" aria-hidden="true" />
                  </button>
                </div>
                <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.round((paid / it.months) * 100)}%`, background: "var(--accent)" }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {editing && (
        <InstallmentEditSheet
          title={editing === "new" ? "할부 추가" : "할부 수정"}
          initial={editing === "new" ? undefined : {
            name: editing.name, total: editing.monthlyAmount * editing.months,
            months: editing.months, startDate: editing.startDate, category: editing.category, cardId: editing.cardId,
          }}
          onClose={() => setEditing(null)}
          onSave={async (f) => {
            const lid = getCurrentLedgerId();
            if (lid) {
              if (editing === "new") await registerInstallment({ ledgerId: lid, ...f });
              else await updateInstallment(editing.id!, { ledgerId: lid, ...f });
            }
            setEditing(null);
          }}
        />
      )}
    </>
  );
}
