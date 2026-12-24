import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BottomSheet from "./BottomSheet";
import { useCategories, useCards, useMembers, useMyMembership } from "../hooks/useLiveData";
import { useSubmit } from "../hooks/useSubmit";
import { deleteTransaction, updateTransaction } from "../lib/api";
import { Transaction, Settlement } from "../types";
import { catHex } from "../lib/categoryColor";
import ChipSelect from "./ChipSelect";
import TxEditSheet from "./TxEditSheet";

const SETTLE_LABEL: Record<Settlement, string> = { pending: "결제 예정", prefunded: "넣어둠", paid: "선결제" };
const SETTLE_DOT: Record<Settlement, string> = { pending: "bg-neutral-300", prefunded: "bg-[color:var(--accent)]", paid: "bg-green-500" };

// 내역을 탭하면 먼저 읽기전용 상세를 보여주고, '수정'을 눌러야 편집(TxEditSheet)으로 넘어간다.
export default function TxDetailSheet({ tx, onClose }: { tx: Transaction; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const nav = useNavigate();
  const { busy, error, run } = useSubmit();
  // 할부 회차: 삭제·수정은 원본(고정 지출의 할부)에서만. 여기선 함께한 사람만 고친다.
  const isInstallment = !!tx.installmentId;
  const [whoIds, setWhoIds] = useState<string[] | null>(null); // null이면 보기 모드
  const categories = useCategories();
  const cards = useCards();
  const members = useMembers();
  const me = useMyMembership();
  // 작성자 본인 또는 방장(owner)만 수정·삭제할 수 있다. 남이 작성한 건 읽기 전용.
  const canEdit = !!me && (tx.createdBy === me.id || me.role === "owner");

  if (editing) return <TxEditSheet tx={tx} onClose={onClose} />;

  const isIncome = tx.kind === "income";
  const catObj = categories.find((c) => c.name === tx.category);
  const iconOf = (name: string) => categories.find((c) => c.name === name)?.icon ?? "dots";
  const hex = isIncome ? "#0ea5e9" : catHex(catObj?.color);
  const nick = (id: string) => members.find((m) => m.id === id)?.nickname ?? "(나간 멤버)";
  const cardName = cards.find((c) => c.id === tx.cardId)?.name;
  const who = (tx.participantMemberIds ?? []).map(nick).join(", ");
  const dateLabel = tx.date.replace(/-/g, ". ");
  const settlement = (!isIncome && tx.settlement ? tx.settlement : null) as Settlement | null;

  async function remove() {
    if (!confirm("이 내역을 삭제할까요?")) return;
    await run(async () => { await deleteTransaction(tx.id!); onClose(); });
  }

  const saveWho = () => run(async () => {
    await updateTransaction(tx.id!, { participantMemberIds: whoIds ?? [] });
    onClose();
  });
  const manageInstallment = () => { onClose(); nav("/subscriptions", { state: { installmentId: tx.installmentId } }); };

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-3 py-3 text-sm border-t border-[color:var(--line)] first:border-t-0">
      <span className="text-[13px] text-[color:var(--sub)] shrink-0">{label}</span>
      <span className="text-right font-semibold min-w-0">{children}</span>
    </div>
  );

  return (
    <BottomSheet onClose={onClose}>

        <div className="flex items-center gap-3 mb-1">
          <div className="w-[52px] h-[52px] rounded-2xl flex items-center justify-center shrink-0"
            style={{ background: `color-mix(in srgb, ${hex} 16%, transparent)`, color: hex }}>
            <i className={`ti ti-${isIncome ? "cash" : iconOf(tx.category)} text-2xl`} aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold truncate">{tx.description || tx.category}</p>
            <p className="text-[12px] text-[color:var(--sub)]">{isIncome ? "수입" : `지출 · ${tx.category}`}</p>
          </div>
          <p className={`text-[20px] font-extrabold tabular-nums ${isIncome ? "text-[color:var(--good)]" : ""}`}>
            {isIncome ? "+" : "-"}{tx.amount.toLocaleString()}<span className="text-sm text-[color:var(--sub)] ml-0.5">원</span>
          </p>
        </div>

        <div className="mb-4">
          {!isIncome && who && <Row label="함께한 사람">{who}</Row>}
          <Row label="날짜">{dateLabel}</Row>
          {!isIncome && cardName && (
            <Row label="결제수단"><span className="inline-flex items-center gap-1"><i className="ti ti-credit-card text-sm text-[color:var(--sub)]" aria-hidden="true" />{cardName}</span></Row>
          )}
          {settlement && (
            <Row label="결제상태">
              <span className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${SETTLE_DOT[settlement]}`} />{SETTLE_LABEL[settlement]}</span>
            </Row>
          )}
        </div>

        {whoIds && (
          <div className="mb-4">
            <p className="text-[11px] text-[color:var(--sub)] mb-1">함께한 사람</p>
            <ChipSelect options={members.map((m) => ({ id: m.id!, label: m.id === me?.id ? "나" : m.nickname }))}
              isActive={(id) => whoIds.includes(id)}
              onPick={(id) => setWhoIds(whoIds.includes(id) ? whoIds.filter((x) => x !== id) : [...whoIds, id])} />
          </div>
        )}

        {error && <p role="alert" className="text-xs text-red-500 text-center mb-2">{error}</p>}

        {isInstallment ? (
          <div className="flex gap-2">
            {me && (whoIds ? (
              <button onClick={saveWho} disabled={busy}
                className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] disabled:opacity-40 text-white rounded-xl py-3 text-sm font-medium">
                <i className="ti ti-check text-lg" aria-hidden="true" /> 저장
              </button>
            ) : (
              <button onClick={() => setWhoIds(tx.participantMemberIds ?? [])}
                className="px-4 rounded-xl py-3 text-sm font-medium text-[color:var(--sub)] bg-[color:var(--chip)]">함께한 사람 수정</button>
            ))}
            {!whoIds && (
              <button onClick={manageInstallment}
                className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium">
                <i className="ti ti-calendar-repeat text-lg" aria-hidden="true" /> 할부 관리
              </button>
            )}
          </div>
        ) : canEdit ? (
          <div className="flex gap-2">
            <button onClick={remove} disabled={busy}
              className="disabled:opacity-40 flex items-center justify-center gap-1.5 px-4 rounded-xl py-3 text-sm font-medium text-red-500 bg-red-50">
              <i className="ti ti-trash text-lg" aria-hidden="true" /> 삭제
            </button>
            <button onClick={() => setEditing(true)}
              className="flex-1 flex items-center justify-center gap-1.5 bg-[color:var(--accent)] text-white rounded-xl py-3 text-sm font-medium">
              <i className="ti ti-edit text-lg" aria-hidden="true" /> 수정
            </button>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-1.5 text-xs text-[color:var(--sub)] py-2">
            <i className="ti ti-lock text-sm" aria-hidden="true" /> 작성자와 방장만 수정·삭제할 수 있어요
          </p>
        )}
    </BottomSheet>
  );
}
