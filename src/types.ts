export type Settlement = "pending" | "paid" | "prefunded";
export type CardType = "credit" | "check";
export type TxKind = "expense" | "income";

export interface Transaction {
  id?: number;
  ledgerId: number;
  kind?: TxKind;         // 없으면 expense (기존 데이터 호환)
  amount: number;
  description: string;
  category: string;
  rawText: string;
  date: string;          // yyyy-mm-dd
  createdAt: number;
  cardId?: number;
  includesMe: boolean;             // 내가 참여했는지 (기본 true)
  participantMemberIds: number[];  // 함께한 구성원 id들
  settlement?: Settlement; // 신용카드일 때만 의미
}

export interface CategoryRule {
  id?: number;
  keyword: string;
  category: string;
  source: "default" | "user";
}

export interface Settings {
  id?: number;           // 항상 1
  currentLedgerId?: number;
}

export interface Category {
  id?: number;
  name: string;
  icon: string;
  color: string;
}

export interface Ledger {
  id?: number;
  name: string;
  monthlyIncome: number;      // 고정 수입 (0이면 없음)
  fixedIncomeDay?: number;    // 고정 수입 지정일 (기본 25)
  createdAt: number;
}

export interface Card {
  id?: number;
  ledgerId: number;
  name: string;
  type: CardType;
  color: string;         // tabler 색 키
  isDefault: boolean;
  paymentDay: number;      // 1-31 (신용)
  cycleStartDay: number;   // 1-31 (신용)
  paymentMonthOffset: number; // 창 종료월 + N 의 결제일 (신용, 보통 1)
}

export interface Member {
  id?: number;
  ledgerId: number;
  name: string;
}
