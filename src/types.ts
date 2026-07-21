export type Settlement = "pending" | "paid" | "prefunded";
export type CardType = "credit" | "check";
export type TxKind = "expense" | "income";

export interface Transaction {
  id?: string;
  ledgerId: string;
  kind?: TxKind;         // 없으면 expense
  amount: number;
  description: string;
  category: string;
  rawText: string;
  date: string;          // yyyy-mm-dd
  createdAt?: string;    // DB 기본값(now())
  cardId?: string;
  createdBy?: string;              // 입력자 (ledger_members id)
  includesMe: boolean;             // (레거시) 내가 참여했는지 — Task 6에서 제거
  participantMemberIds: string[];  // 함께한 멤버 id들 (ledger_members id)
  settlement?: Settlement; // 신용카드일 때만 의미
}

export interface CategoryRule {
  id?: string;
  ledgerId?: string;
  keyword: string;
  category: string;
  source: "default" | "user";
}

export interface Category {
  id?: string;
  ledgerId?: string;
  name: string;
  icon: string;
  color: string;
}

export interface Ledger {
  id?: string;
  name: string;
  ownerId?: string;
  createdAt?: string;
}

export interface IncomeSource {
  id?: string;
  ledgerId: string;
  name: string;    // 예: 월급, 부업
  amount: number;
  day: number;     // 입금일 1-31
}

export interface Card {
  id?: string;
  ledgerId: string;
  name: string;
  type: CardType;
  color: string;         // tabler 색 키
  isDefault: boolean;
  paymentDay: number;      // 1-31 (신용)
  cycleStartDay: number;   // 1-31 (신용)
  paymentMonthOffset: number; // 창 종료월 + N 의 결제일 (신용, 보통 1)
}

// (레거시) 이름-only 구성원 — Task 6에서 제거
export interface Member {
  id?: string;
  ledgerId: string;
  name: string;
}

export interface Profile {
  id: string;
  name?: string;
}

export type LedgerRole = "owner" | "member";

export interface LedgerMember {
  id?: string;
  ledgerId: string;
  userId: string;
  nickname: string;
  role: LedgerRole;
  createdAt?: string;
}

export interface JoinRequest {
  id?: string;
  ledgerId: string;
  userId: string;
  nickname: string;
  name?: string;
  email?: string;
  status: "pending" | "approved" | "rejected";
  createdAt?: string;
}
