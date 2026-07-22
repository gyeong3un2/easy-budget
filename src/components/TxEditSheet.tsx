import { useState } from "react";
import { useCategories } from "../hooks/useLiveData";
import { useTxFormMeta } from "../hooks/useTxFormMeta";
import { updateTransaction } from "../lib/api";
import { buildTxEditFields } from "../lib/buildTxEditFields";
import { Transaction, TxKind } from "../types";
import CommaInput from "./CommaInput";
import ChipSelect from "./ChipSelect";

// 기존 거래를 각 필드로 편집하는 구조화 폼. 자연어 파싱 없음(추가 흐름은 QuickAddSheet).
export default function TxEditSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const categories = useCategories();
  const { cards, members, myMemberId } = useTxFormMeta();
  const [kind, setKind] = useState<TxKind>(tx.kind ?? "expense");
  const [amount, setAmount] = useState(tx.amount);
  const [description, setDescription] = useState(tx.description);
  const [category, setCategory] = useState(tx.category);
  const [date, setDate] = useState(tx.date);
  const [cardId, setCardId] = useState<string | undefined>(tx.cardId);
  const [participantIds, setParticipantIds] = useState<string[]>(tx.participantMemberIds ?? []);
  const isIncome = kind === "income";

  async function save() {
    if (amount <= 0) return;
    const fields = buildTxEditFields({
      kind, amount, description, category, date, cardId, participantIds,
      cards, prevSettlement: tx.settlement,
    });
    await updateTransaction(tx.id!, fields);
    onClose();
  }

  const tab = (active: boolean, color: string) =>
    `flex-1 text-center text-xs py-1.5 rounded-full ${active ? `bg-white font-medium ${color}` : "text-neutral-400"}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />
        <p className="text-center text-sm font-medium mb-2.5">내역 수정</p>

        <div className="flex gap-1 bg-neutral-100 rounded-full p-1 mb-2.5">
          <button className={tab(!isIncome, "text-red-500")} onClick={() => setKind("expense")}>지출</button>
          <button className={tab(isIncome, "text-[color:var(--accent)]")} onClick={() => setKind("income")}>수입</button>
        </div>

        <label className="block text-[11px] text-neutral-400 mb-1">금액</label>
        <div className="flex items-baseline gap-1 border border-[color:var(--accent)] rounded-xl px-3.5 py-2.5 mb-2.5">
          <CommaInput value={amount} onCommit={setAmount} placeholder="0" className="flex-1 text-[15px] outline-none text-right bg-transparent" />
          <span className="text-sm text-neutral-500">원</span>
        </div>

        <label className="block text-[11px] text-neutral-400 mb-1">내용</label>
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="내용"
          className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-[15px] outline-none mb-2.5" />

        {!isIncome && categories.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">분류</label>
            <div className="mb-2.5">
              <ChipSelect options={categories.map((c) => ({ id: c.name, label: c.name }))}
                isActive={(id) => id === category} onPick={setCategory} />
            </div>
          </>
        )}

        <label className="block text-[11px] text-neutral-400 mb-1">날짜</label>
        <div className="flex items-center px-3.5 py-2 border border-neutral-200 rounded-xl mb-2.5 text-sm">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full outline-none bg-transparent" />
        </div>

        {!isIncome && cards.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">카드</label>
            <div className="mb-2.5">
              <ChipSelect options={cards.map((c) => ({ id: c.id!, label: c.name, icon: "credit-card" }))}
                isActive={(id) => id === cardId}
                onPick={(id) => setCardId((cur) => (cur === id ? undefined : id))} />
            </div>
          </>
        )}

        {!isIncome && members.length > 0 && (
          <>
            <label className="block text-[11px] text-neutral-400 mb-1">함께한 사람</label>
            <div className="mb-3">
              <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === myMemberId ? "나" : m.nickname }))}
                isActive={(id) => participantIds.includes(id)}
                onPick={(id) => setParticipantIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))} />
            </div>
          </>
        )}

        <div className="flex gap-2">
          <button onClick={onClose} className="px-4 rounded-xl py-3 text-sm font-medium text-neutral-500 bg-neutral-100">취소</button>
          <button onClick={save} disabled={amount <= 0}
            className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
            <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
          </button>
        </div>
      </div>
    </div>
  );
}
