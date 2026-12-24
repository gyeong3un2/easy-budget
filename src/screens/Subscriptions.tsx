import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  addSubscription, updateSubscription, deleteSubscription, catchUpSubscriptions,
  getCurrentLedgerId, registerInstallment, updateInstallment, stopInstallment,
  loadInstallment, deleteInstallmentWithRecords,
} from "../lib/api";
import { useSubscriptions, useCurrentLedgerId, useCards, useIsOwner, useCategories, useInstallments, useTransactions } from "../hooks/useLiveData";
import { fixedTotalForMonth, subscriptionScheduleLabel, chargedInMonth } from "../lib/subscriptions";
import { installmentEditNotices, installmentMonthTotal, installmentPaidCount, nextMonthStart, planInstallmentEdit } from "../lib/installments";
import { errorMessage, UserError } from "../lib/errors";
import { uuid } from "../lib/uid";
import { catHex } from "../lib/categoryColor";
import { Installment, Transaction } from "../types";
import AnimatedNumber from "../components/AnimatedNumber";
import SubscriptionEditSheet from "../components/SubscriptionEditSheet";
import InstallmentEditSheet from "../components/InstallmentEditSheet";
import Header from "../components/Header";

const pad = (n: number) => String(n).padStart(2, "0");
type SubEditing = { id?: string; name: string; amount: number; intervalMonths: number; startDate: string; cardId?: string; category?: string } | null;

type InstEditing = { newId: string } | { inst: Installment; records: Transaction[] };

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
  const [instEditing, setInstEditing] = useState<InstEditing | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null); // 누른 뒤 응답을 기다리는 할부
  const txs = useTransactions();
  const loc = useLocation();

  // 기록된 회차까지 서버에서 새로 읽은 뒤 수정 시트를 연다(총액·지워질 건수가 정확해야 하므로).
  // 마지막으로 누른 요청의 응답만 쓴다. 그 사이 다른 시트를 열거나 닫거나 가계부를 바꾸면 버린다.
  const openSeq = useRef(0);
  function cancelOpening() { openSeq.current++; setOpeningId(null); }
  async function openInstallment(id: string) {
    const seq = ++openSeq.current;
    setOpeningId(id);
    try {
      const loaded = await loadInstallment(id);
      if (seq === openSeq.current) setInstEditing(loaded);
    } catch (e) {
      if (seq === openSeq.current) window.alert(errorMessage(e));
    } finally {
      if (seq === openSeq.current) setOpeningId(null);
    }
  }
  useEffect(() => () => cancelOpening(), [lid]); // 가계부 전환·화면 이탈
  function openNew() { cancelOpening(); setInstEditing({ newId: uuid() }); }
  function openSub(s: SubEditing) { cancelOpening(); setSubEditing(s); }
  // 저장 중 시트를 닫고 다른 할부를 열었을 때, 늦게 끝난 저장이 새 시트를 닫지 않게 한다.
  function closeInst(target: InstEditing) { setInstEditing((cur) => (cur === target ? null : cur)); }
  // 회차 거래 상세의 "할부 관리"로 들어온 경우 해당 할부를 바로 연다(1회).
  const linkedId = (loc.state as { installmentId?: string } | null)?.installmentId;
  useEffect(() => {
    if (!linkedId) return;
    nav(".", { replace: true, state: null });
    openInstallment(linkedId);
  }, [linkedId]);

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const subThisMonth = fixedTotalForMonth(subs, y, m);
  const instThisMonth = installmentMonthTotal(insts, txs, y, m);
  const today = `${y}-${pad(m)}-${pad(now.getDate())}`;

  return (
    <>
      <Header title="고정 지출" onBack={() => nav(-1)} />
      <div className="p-4 space-y-3">
        <div className="text-center pt-3 pb-2 anim-enter">
          <p className="text-[13px] text-[color:var(--sub)]">이번 달 고정 지출</p>
          <p className="text-[40px] font-extrabold tracking-tight leading-none mt-1.5 tabular-nums">
            <AnimatedNumber value={subThisMonth + instThisMonth} /><span className="text-lg font-semibold text-[color:var(--sub)]">원</span>
          </p>
          <p className="text-[13px] text-[color:var(--sub)] mt-1.5 tabular-nums">구독 {subThisMonth.toLocaleString()}원 · 할부 {instThisMonth.toLocaleString()}원</p>
        </div>

        {/* 매월 반복(구독) */}
        <div className="bg-[color:var(--card)] border border-[color:var(--line)] rounded-[18px] p-4 shadow-card anim-enter" style={{ animationDelay: "60ms" }}>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[12.5px] text-[color:var(--sub)]">매월 반복</p>
            {isOwner && (
              <button className="text-[12.5px] font-semibold text-[color:var(--accent)] flex items-center gap-1"
                onClick={() => openSub({ name: "", amount: 0, intervalMonths: 1, startDate: today })}>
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
                onClick={() => openSub({ id: s.id, name: s.name, amount: s.amount, intervalMonths: s.intervalMonths, startDate: s.startDate, cardId: s.cardId, category: s.category })}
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
            <p className="text-[12.5px] text-[color:var(--sub)]">할부{insts.length ? ` · ${insts.length}건` : ""}</p>
            <button className="text-[12.5px] font-semibold text-[color:var(--accent)] flex items-center gap-1" onClick={openNew}>
              <i className="ti ti-plus text-sm" aria-hidden="true" /> 추가
            </button>
          </div>
          {insts.length === 0 && <p className="text-sm text-[color:var(--faint)] py-3">할부를 추가하면 매월 지출로 자동 기록돼요.</p>}
          {insts.map((it) => {
            const paid = installmentPaidCount(it.startDate, it.months, y, m);
            const done = paid >= it.months;
            const c = catOf(it.category);
            const hex = catHex(c?.color);
            return (
              <button key={it.id} onClick={() => openInstallment(it.id!)} aria-busy={openingId === it.id}
                className={`w-full py-2.5 text-left active:scale-[0.98] transition-transform ${openingId === it.id ? "opacity-50" : ""}`}>
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
                    <i className={`ti ti-${c?.icon ?? "calendar-repeat"} text-lg`} aria-hidden="true" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{it.name}{done && <span className="text-[10px] text-[color:var(--faint)] font-normal"> · 완료</span>}</p>
                    <p className="text-[11.5px] text-[color:var(--faint)] truncate">{paid}/{it.months}개월{cardName(it.cardId) && ` · ${cardName(it.cardId)}`}</p>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{it.monthlyAmount.toLocaleString()}</span>
                  <i className="ti ti-chevron-right text-[color:var(--faint)] text-base shrink-0" aria-hidden="true" />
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

      {instEditing && ("newId" in instEditing ? (
        <InstallmentEditSheet
          key={instEditing.newId}
          onClose={() => closeInst(instEditing)}
          onSave={async (f) => {
            const l = getCurrentLedgerId();
            if (l) await registerInstallment({ id: instEditing.newId, ledgerId: l, ...f });
            closeInst(instEditing);
          }}
        />
      ) : (
        <InstallmentEditSheet
          key={instEditing.inst.id}
          title="할부 수정"
          editing={instEditing}
          onClose={() => closeInst(instEditing)}
          onStop={async () => {
            const { inst, records } = await loadInstallment(instEditing.inst.id!);
            const from = nextMonthStart(new Date());
            const future = records.filter((r) => r.date >= from);
            const sum = future.reduce((s, r) => s + r.amount, 0);
            if (!confirm(future.length === 0
              ? `'${inst.name}' 할부를 앞으로만 중단할까요? 이미 기록된 지출은 그대로 남아요.`
              : `'${inst.name}' 할부를 앞으로만 중단할까요? 다음 달 이후 회차 ${future.length}건(합계 ${sum.toLocaleString()}원)은 지워지고, 이번 달까지의 지출은 그대로 남아요.`)) return;
            await stopInstallment(inst.id!, from, { count: future.length, sum });
            closeInst(instEditing);
          }}
          onDeleteAll={async () => {
            const { inst, records } = await loadInstallment(instEditing.inst.id!);
            const sum = records.reduce((s, r) => s + r.amount, 0);
            if (!confirm(`'${inst.name}' 할부와 기록된 지출 ${records.length}건(합계 ${sum.toLocaleString()}원)을 모두 삭제할까요? 되돌릴 수 없어요.`)) return;
            await deleteInstallmentWithRecords(inst.id!, { count: records.length, sum });
            closeInst(instEditing);
          }}
          onSave={async (f, opts) => {
            // 시트를 연 뒤 기록이 늘었을 수 있어 최신 상태로 계획을 다시 세운다.
            const { inst, records } = await loadInstallment(instEditing.inst.id!);
            const plan = planInstallmentEdit(inst, records, f, opts);
            if (plan.error) throw new UserError(plan.error);
            const notices = installmentEditNotices(plan);
            if (notices.length && !confirm(`${notices.join("\n")}\n저장할까요?`)) return;
            await updateInstallment(inst, f, plan);
            closeInst(instEditing);
          }}
        />
      ))}
    </>
  );
}
