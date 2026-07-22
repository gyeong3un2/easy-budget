import { Card, Settlement, Transaction, TxKind } from "../types";

export interface TxEditState {
  kind: TxKind;
  amount: number;
  description: string;
  category: string;
  date: string;
  cardId?: string;
  participantIds: string[];
  cards: Card[];
  prevSettlement?: Settlement;
}

// 수정 폼 상태 → updateTransaction용 패치. 자연어 파싱 없이 값을 그대로 조립한다.
// settlement은 사용자 입력이 아니라 선택 카드 종류에서 파생된다(신용카드면 기존 값 보존).
export function buildTxEditFields(s: TxEditState): Partial<Transaction> {
  const isIncome = s.kind === "income";
  const card = s.cards.find((c) => c.id === s.cardId);
  return {
    kind: s.kind,
    amount: s.amount,
    description: s.description,
    category: isIncome ? "수입" : s.category,
    date: s.date,
    cardId: isIncome ? undefined : s.cardId,
    participantMemberIds: isIncome ? [] : s.participantIds,
    settlement: !isIncome && card?.type === "credit" ? (s.prevSettlement ?? "pending") : undefined,
  };
}
