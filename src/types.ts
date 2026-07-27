export type Settlement = "pending" | "paid" | "prefunded";
export type SettleMode = "item" | "amount";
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
  participantMemberIds: string[];  // 함께한 멤버 id들 (ledger_members id)
  settlement?: Settlement; // 신용카드일 때만 의미
  installmentId?: string;   // 할부 거래면 소속 할부 id
  installmentSeq?: number;  // 몇 번째 납입(1-based)
  subscriptionId?: string;  // 고정지출에서 자동 생성된 거래면 소속 구독 id
}

export interface CategoryRule {
  id?: string;
  ledgerId?: string;
  keyword: string;
  category: string;
  source: "default" | "user";
}

export interface IncomeKeyword {
  id?: string;
  ledgerId?: string;
  keyword: string;
  source: "default" | "user";
}

export interface Budget {
  id?: string;
  ledgerId?: string;
  amount: number;
  effectiveFrom: string; // "YYYY-MM"
}

export interface BudgetConfig {
  ledgerId?: string;
  enabled: boolean;
  warnPct: number; // 기본 80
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
  icon?: string;      // 이모지, null이면 UI에서 기본값(📒) 폴백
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

export interface Subscription {
  id?: string;
  ledgerId: string;
  name: string;
  amount: number;          // 1회 청구액
  intervalMonths: number;  // 1=매월, 3=분기, 12=매년, N=직접
  startDate: string;       // yyyy-mm-dd, 기준 결제일
  cardId?: string;         // 자동이체 출금처(카드)
  category?: string;       // 생성되는 지출 거래의 카테고리
}

export interface Installment {
  id?: string;
  ledgerId: string;
  name: string;
  monthlyAmount: number;
  months: number;
  startDate: string; // yyyy-mm-dd 첫 납입일
  category: string;
  cardId?: string;   // 자동이체 출금처(카드)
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
  bankAccount?: string;    // 결제 통장/은행 (자유 입력)
  settleMode?: SettleMode; // 정산 방식(신용): 건별(item) 기본 / 금액(amount)
  prepaidAmount?: number;  // 금액 정산 시 이번 회차에 통장에 넣어둔 금액
  prepaidCycle?: string;   // prepaidAmount가 적용되는 결제 회차 키(=결제일 ISO). 회차 바뀌면 무효.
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
