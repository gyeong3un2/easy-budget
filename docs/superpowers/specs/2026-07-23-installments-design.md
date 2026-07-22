# 할부(Installment) 설계 — 월별 실제 거래 자동 기록 (가+나)

작성일: 2026-07-23

## 배경 / 목표

할부는 "예측 고정비"가 아니라 **실제 구매(진짜 지출)**다. 그래서 매월 납입액이 **실제 지출 거래로
기록**되어 "이번 달 쓴 돈"·카테고리 통계에 자연히 잡혀야 한다(고정 지출의 투영 방식과 다름).

채택 메커니즘(사용자 확정): **1번 — 월별 실제 거래 자동 기록.** 서버 스케줄러가 없으므로,
**앱 열 때(부팅 1회) 밀린 달치 거래를 보충 생성**한다. 할부는 금액이 고정이라 확인 없이 자동 생성해도 안전.
미래 달치는 만들지 않아 내역/최근내역 오염이 없다.

입력 경로(사용자 확정): **가 + 나 둘 다.**
- **가**: 지출 입력 시트(QuickAddSheet)에 "할부 N개월" 토글 → 등록.
- **나**: 전용 할부 화면(등록 시트 + 목록 + 진행률 + 취소).
- 둘 다 같은 `registerInstallment`를 호출.

## 데이터 모델

`installments` 테이블 (신규):

```typescript
export interface Installment {
  id?: string;
  ledgerId: string;
  name: string;
  monthlyAmount: number; // 월 납입액 (= round(총액/개월))
  months: number;        // 총 개월수
  startDate: string;     // yyyy-mm-dd, 첫 납입일
  category: string;      // 생성되는 지출 거래의 카테고리
}
```

`transactions`에 컬럼 2개 추가:
- `installmentId uuid null` — 이 거래가 속한 할부(그룹/취소용). FK `on delete set null`
  (할부 취소 시 과거 납입 거래는 일반 지출로 남고 installmentId만 비워짐 = 이력 보존).
- `installmentSeq int null` — 몇 번째 납입인지(1-based, 진행률·멱등 보충용).

`Transaction` 타입에 `installmentId?: string; installmentSeq?: number` 추가.

마이그레이션 `supabase/phase3-add-installments.sql` (사용자가 Supabase에서 실행):

```sql
create table if not exists "installments" (
  id uuid primary key default gen_random_uuid(),
  "ledgerId" uuid not null references ledgers(id) on delete cascade,
  name text not null,
  "monthlyAmount" integer not null,
  months integer not null,
  "startDate" date not null,
  category text not null
);
alter table "installments" enable row level security;
create policy "member installments" on "installments"
  for all using (is_ledger_member("ledgerId")) with check (is_ledger_member("ledgerId"));

alter table transactions add column if not exists "installmentId" uuid references installments(id) on delete set null;
alter table transactions add column if not exists "installmentSeq" integer;
```

## 핵심 로직 (순수 함수, TDD) — `src/lib/installments.ts`

```typescript
const pad = (n: number) => String(n).padStart(2, "0");

// seq번째 납입일 = startDate 월 + (seq-1)개월, 일은 그대로(월말 초과 시 그 달 말일로 클램프).
export function installmentChargeDate(startDate: string, seq: number): string {
  const [y, m, d] = startDate.split("-").map(Number);
  const base = new Date(y, (m - 1) + (seq - 1), 1);
  const yy = base.getFullYear(), mm = base.getMonth();
  const lastDay = new Date(yy, mm + 1, 0).getDate();
  return `${yy}-${pad(mm + 1)}-${pad(Math.min(d, lastDay))}`;
}

// (year,month) 기준, 아직 안 만든 '납입해야 할' seq 목록. seq 1..dueCount 중 existingSeqs에 없는 것.
export function dueInstallmentSeqs(startDate: string, months: number, existingSeqs: number[], year: number, month: number): number[] {
  const [sy, sm] = startDate.split("-").map(Number);
  const elapsed = (year - sy) * 12 + (month - sm);      // 시작월=0
  const dueCount = Math.max(0, Math.min(elapsed + 1, months));
  const have = new Set(existingSeqs);
  const out: number[] = [];
  for (let s = 1; s <= dueCount; s++) if (!have.has(s)) out.push(s);
  return out;
}

// 진행률: 완료 회차 수(현재까지 청구된 회차) / 총 개월.
export function installmentPaidCount(startDate: string, months: number, year: number, month: number): number {
  const [sy, sm] = startDate.split("-").map(Number);
  const elapsed = (year - sy) * 12 + (month - sm);
  return Math.max(0, Math.min(elapsed + 1, months));
}
```

**테스트:**
- `installmentChargeDate`: 시작 2026-05-25, seq 1→2026-05-25, seq 3→2026-07-25. 월말 클램프: 2026-01-31 seq 2→2026-02-28.
- `dueInstallmentSeqs`: 시작 2026-05, 12개월, 기존 없음, 2026-07 → [1,2,3]; 기존 [1,2] → [3]; 시작 전(2026-04) → []; 종료 후(2028-01) → [1..12] − 기존.
- `installmentPaidCount`: 위와 일관 (시작 전 0, 3개월차 3, 종료 후 months).

## API (`src/lib/api.ts`)

```typescript
export async function listInstallments(ledgerId): Promise<Installment[]> { ... }
export async function addInstallment(row: Omit<Installment,"id">): Promise<string> { ...insert...; return id; }
export async function deleteInstallment(id): Promise<void> { ...delete... touch(); }

// 할부 등록: installment 저장 + 즉시 밀린 회차 보충. 반환 installment id.
export async function registerInstallment(fields: {
  ledgerId, name, total, months, startDate, category
}): Promise<string> {
  const monthlyAmount = Math.round(fields.total / fields.months);
  const id = await addInstallment({ ...fields, monthlyAmount });
  await catchUpInstallments(fields.ledgerId);   // 이번 달까지 생성
  return id;
}

// 부팅/등록 시 호출: 모든 할부의 밀린 회차 거래를 멱등 생성.
export async function catchUpInstallments(ledgerId): Promise<void> {
  const now = new Date(); const y = now.getFullYear(); const m = now.getMonth() + 1;
  const insts = await listInstallments(ledgerId);
  if (insts.length === 0) return;
  const createdBy = await getMyMemberId(ledgerId);           // RLS 편집권 위해 입력자 지정
  // 이 원장의 할부 거래들의 (installmentId→ existing seqs) 수집: 한 번 쿼리
  const { data } = await supabase.from("transactions").select("installmentId,installmentSeq")
    .eq("ledgerId", ledgerId).not("installmentId", "is", null);
  const bySeq = new Map<string, number[]>();
  for (const r of data ?? []) (bySeq.get(r.installmentId) ?? bySeq.set(r.installmentId, []).get(r.installmentId)!).push(r.installmentSeq);
  const rows = [];
  for (const it of insts) {
    for (const seq of dueInstallmentSeqs(it.startDate, it.months, bySeq.get(it.id!) ?? [], y, m)) {
      rows.push({
        ledgerId, kind: "expense", amount: it.monthlyAmount,
        description: `${it.name} (할부 ${seq}/${it.months})`, category: it.category,
        rawText: "", date: installmentChargeDate(it.startDate, seq),
        createdBy, participantMemberIds: [],
        installmentId: it.id, installmentSeq: seq,
      });
    }
  }
  if (rows.length) { await supabase.from("transactions").insert(rows); touch(); }
}
```

(`getMyMemberId(ledgerId)` 헬퍼 추가: `listLedgerMembers` + `auth.getUser`로 내 멤버 id.)

## 훅 / 부팅 (`src/hooks/useLiveData.ts`, `src/App.tsx`)

- `useInstallments()` — `useTable<Installment>("installments", id)` (기존 캐시 패턴 재사용).
- 부팅 보충: `App.tsx`에서 gate.id가 정해진 뒤 1회 `catchUpInstallments(gate.id)` 실행
  (마운트 폭주 방지 위해 App 최상위에서 1회, ledger 바뀌면 재실행).

```tsx
useEffect(() => { if (gate.id) catchUpInstallments(gate.id); }, [gate.id]);
```

## UI

### 나 — 할부 화면 `src/screens/Installments.tsx` (`/installments`)

- Header "할부", onBack `nav(-1)`.
- 상단 "이번 달 할부금" = 이번 달 활성 할부의 `monthlyAmount` 합
  (활성 = `installmentPaidCount(...) >= 1 && < months` 즉 이번 달이 납입 범위).
- 목록: 각 할부 이름 · `${paidCount}/${months}개월` · 결제일 · monthlyAmount + 진행률 막대(paidCount/months) + 삭제(취소).
- "추가" → `InstallmentEditSheet`.
- 삭제(취소): `deleteInstallment(id)` — 과거 거래는 남고(installmentId null 처리) 이후 보충 중단.

### 나 — `src/components/InstallmentEditSheet.tsx`

- 필드: 이름, 총액(CommaInput), 개월수, 시작월·결제일(주기 시트처럼 월/일 입력), 카테고리(칩).
- 하단 요약 "월 {round(총액/개월)}원 · {종료월} 종료".
- 저장 → `registerInstallment(...)`.

### 가 — QuickAddSheet 할부 토글

- 지출 모드에서 "할부" 토글 + 개월수 입력. 켜면 요약 "월 {parsed.amount/개월}원".
- 저장 시: 토글 ON이면 `addTransaction` 대신 `registerInstallment({ total: parsed.amount, months, name: parsed.description, category, startDate: date, ledgerId })`.
- 토글 OFF이면 기존 일반 지출 저장 그대로.

### 진입점

- 홈에 "할부" 진입 카드(있을 때 이번 달 할부금·건수, 없으면 숨김) 또는 고정 지출 카드 아래.
  MVP: 고정 지출 카드처럼 홈에 할부 카드 1개(`installments.length>0`일 때) → `/installments`.

## 테스트

- 순수 로직(`installmentChargeDate`/`dueInstallmentSeqs`/`installmentPaidCount`) TDD.
- 나머지(api·catch-up·화면·QuickAddSheet 토글) 타입체크 + 빌드 + 수동:
  등록(가/나) → 이번 달 거래 생김 → 홈 "쓴 돈"·카테고리요약 반영 → 목록 진행률 → 취소 시 과거 남고 중단 →
  (수동 시계 조작 대신) 다음 달 시뮬레이션은 startDate를 과거로 잡아 보충 여러 건 생성 확인.

## 영향 범위

- Create: `src/lib/installments.ts`(+테스트), `src/screens/Installments.tsx`, `src/components/InstallmentEditSheet.tsx`, `supabase/phase3-add-installments.sql`.
- Modify: `src/types.ts`(Installment + tx 필드), `src/lib/api.ts`(CRUD·registerInstallment·catchUpInstallments·getMyMemberId), `src/hooks/useLiveData.ts`(useInstallments), `src/App.tsx`(라우트 + 부팅 catch-up), `src/components/QuickAddSheet.tsx`(할부 토글), `src/screens/Home.tsx`(할부 진입 카드).

## 비목표(YAGNI)

- 할부에 카드(cardId)·결제상태 연결은 v1 제외(카테고리만). 필요 시 생성된 거래를 TxEditSheet로 개별 편집.
- 총액이 개월로 나누어떨어지지 않을 때 마지막 회차 보정은 하지 않음(모든 회차 = round(총액/개월)).

## 오픈 이슈

없음.
