import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useInstallments, useCategories, useCards, useIsOwner } from "../hooks/useLiveData";
import { getCurrentLedgerId, registerInstallment, updateInstallment, deleteInstallment } from "../lib/api";
import { installmentPaidCount, isInstallmentChargedIn } from "../lib/installments";
import { catHex } from "../lib/categoryColor";
import { Installment } from "../types";
import AnimatedNumber from "../components/AnimatedNumber";
import InstallmentEditSheet from "../components/InstallmentEditSheet";
import Header from "../components/Header";

export default function Installments() {
  const nav = useNavigate();
  const insts = useInstallments();
  const categories = useCategories();
  const cards = useCards();
  const cardName = (id?: string) => cards.find((c) => c.id === id)?.name;
  const catOf = (n: string) => categories.find((c) => c.name === n);
  const isOwner = useIsOwner();
  const [editing, setEditing] = useState<Installment | "new" | null>(null);
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const thisMonth = insts.filter((it) => isInstallmentChargedIn(it.startDate, it.months, y, m)).reduce((s, it) => s + it.monthlyAmount, 0);

  return (
    <>
      <Header title="할부" onBack={() => nav(-1)} />
      <div className="p-4 space-y-3">
        <div className="text-center pt-3 pb-2 anim-enter">
          <p className="text-[13px] text-[color:var(--sub)]">이번 달 할부금</p>
          <p className="text-[40px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums">
            <AnimatedNumber value={thisMonth} /><span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
          </p>
        </div>

        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[12.5px] text-[color:var(--sub)]">진행 중인 할부</p>
            {isOwner && (
              <button className="text-[12.5px] font-semibold text-[color:var(--accent)] flex items-center gap-1" onClick={() => setEditing("new")}>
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
              <div key={it.id} className="py-2.5">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                    <i className={`ti ti-${c?.icon ?? "calendar-repeat"} text-lg`} aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{it.name}{done && <span className="text-[10px] text-[color:var(--faint)] font-normal"> · 완료</span>}</p>
                    <p className="text-[11.5px] text-[color:var(--faint)] truncate">{paid}/{it.months}개월 · {Number(it.startDate.slice(8))}일{cardName(it.cardId) && ` · ${cardName(it.cardId)}`}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{it.monthlyAmount.toLocaleString()}</span>
                  {isOwner && (
                    <div className="flex items-center gap-1 shrink-0 ml-1">
                      <button aria-label="할부 수정" onClick={() => setEditing(it)}>
                        <i className="ti ti-edit text-[color:var(--sub)] text-base" aria-hidden="true" />
                      </button>
                      <button aria-label="할부 취소" onClick={() => { if (confirm(`'${it.name}' 할부를 취소할까요? 이미 기록된 지출은 그대로 남아요.`)) deleteInstallment(it.id!); }}>
                        <i className="ti ti-trash text-[color:var(--faint)] text-base" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="h-1.5 bg-[color:var(--chip)] rounded-full overflow-hidden mt-2 ml-12">
                  <div className="h-full rounded-full transition-all" style={{ width: `${Math.round((paid / it.months) * 100)}%`, background: hex }} />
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
