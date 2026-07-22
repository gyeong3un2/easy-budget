import { useState } from "react";
import { useCategories, useCards, useMembers } from "../hooks/useLiveData";
import { deleteTransaction } from "../lib/api";
import { Transaction, Settlement } from "../types";
import TxEditSheet from "./TxEditSheet";

const SETTLE_LABEL: Record<Settlement, string> = { pending: "결제 예정", prefunded: "넣어둠", paid: "선결제" };
const SETTLE_DOT: Record<Settlement, string> = { pending: "bg-neutral-300", prefunded: "bg-[color:var(--accent)]", paid: "bg-green-500" };

// 내역을 탭하면 먼저 읽기전용 상세를 보여주고, '수정'을 눌러야 편집(QuickAddSheet)으로 넘어간다.
export default function TxDetailSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const categories = useCategories();
  const cards = useCards();
  const members = useMembers();

  if (editing) return <TxEditSheet tx={tx} onClose={onClose} />;

  const isIncome = tx.kind === "income";
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
  const cardName = cards.find((c) => c.id === tx.cardId)?.name;
  const who = (tx.participantMemberIds ?? []).map(nick).join(", ");
  const dateLabel = tx.date.replace(/-/g, ". ");
  const settlement = (!isIncome && tx.settlement ? tx.settlement : null) as Settlement | null;

  async function remove() {
    if (!confirm("이 내역을 삭제할까요?")) return;
    await deleteTransaction(tx.id!);
    onClose();
  }

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-sm border-b border-neutral-100 last:border-b-0">
      <span className="text-neutral-400 shrink-0">{label}</span>
      <span className="text-right text-neutral-800 min-w-0">{children}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end" onClick={onClose}>
      <div className="w-full max-w-md mx-auto bg-white rounded-t-2xl p-4 pb-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-9 h-1 bg-neutral-300 rounded-full mx-auto mb-3.5" />

        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-neutral-100 flex items-center justify-center shrink-0">
            <i className={`ti ti-${isIncome ? "cash" : iconOf(tx.category)} text-2xl ${isIncome ? "text-[color:var(--accent)]" : "text-neutral-600"}`} aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-base font-medium truncate">{tx.description || tx.category}</p>
            <p className={`text-[22px] font-semibold tabular-nums ${isIncome ? "text-[color:var(--accent)]" : "text-neutral-900"}`}>
              {isIncome ? "+" : "-"}{tx.amount.toLocaleString()}<span className="text-sm text-neutral-400 ml-0.5">원</span>
            </p>
          </div>
        </div>

        <div className="border border-neutral-200 rounded-xl mb-4">
          <Row label="날짜">{dateLabel}</Row>
          {!isIncome && <Row label="분류">{tx.category}</Row>}
          {!isIncome && cardName && (
            <Row label="카드"><span className="inline-flex items-center gap-1"><i className="ti ti-credit-card text-sm" aria-hidden="true" />{cardName}</span></Row>
          )}
          {settlement && (
            <Row label="결제상태">
              <span className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${SETTLE_DOT[settlement]}`} />{SETTLE_LABEL[settlement]}</span>
            </Row>
          )}
          {!isIncome && who && <Row label="함께한 사람">{who}</Row>}
        </div>

        <div className="flex gap-2">
          <button onClick={remove}
            className="flex items-center justify-center gap-1.5 px-4 rounded-xl py-3 text-sm font-medium text-red-500 bg-red-50">
            <i className="ti ti-trash text-lg" aria-hidden="true" /> 삭제
          </button>
          <button onClick={() => setEditing(true)}
            className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium">
            <i className="ti ti-edit text-lg" aria-hidden="true" /> 수정
          </button>
        </div>
      </div>
    </div>
  );
}
